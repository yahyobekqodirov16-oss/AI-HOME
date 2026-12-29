import { and, asc, eq, or } from 'drizzle-orm';
import type { LabourRate, Material, MaterialsData, Offer, ProjectInput, ShopContact } from '../../shared/domain.js';
import { estimate } from '../../shared/estimate.js';
import type { Database } from '../db/client.js';
import { labourRates, materials, prices, shops } from '../db/schema.js';
import { ApiError } from '../errors.js';

export async function listMaterials(db: Database): Promise<Material[]> {
  const rows = await db.select().from(materials).orderBy(asc(materials.sort), asc(materials.id));
  // Postgres "real" comes back as e.g. 1.44 already; no further rounding needed.
  return rows.map(({ sort: _sort, ...m }) => m);
}

export async function listOffers(db: Database, filter: { city?: string; withNational?: boolean } = {}): Promise<Offer[]> {
  const inCity =
    filter.city === undefined
      ? undefined
      : and(
          eq(shops.active, true),
          filter.withNational ? or(eq(shops.city, filter.city), eq(shops.national, true)) : eq(shops.city, filter.city),
        );
  const rows = await db
    .select({
      materialId: prices.materialId,
      shopId: prices.shopId,
      shopName: shops.name,
      shopPhone: shops.phone,
      price: prices.price,
      updatedAt: prices.updatedAt,
      isDemo: prices.isDemo,
      shopCity: shops.city,
      national: shops.national,
      product: prices.product,
      note: prices.note,
      sourceUrl: prices.sourceUrl,
      priceFrom: prices.priceFrom,
      undated: prices.undated,
    })
    .from(prices)
    .innerJoin(shops, eq(prices.shopId, shops.id))
    .where(inCity);
  return rows.map((r) => ({ ...r, updatedAt: r.updatedAt.toISOString() }));
}

export async function listLabour(db: Database): Promise<LabourRate[]> {
  const rows = await db.select().from(labourRates).orderBy(asc(labourRates.sort));
  return rows.map(({ sort: _sort, ...r }) => ({ ...r, updatedAt: r.updatedAt.toISOString() }));
}

/** Cities with a shop of their own; sellers to the whole country do not add theirs. */
export async function listCities(db: Database): Promise<{ name: string; isDemo: boolean }[]> {
  const rows = await db
    .select({ name: shops.city, isDemo: shops.isDemo })
    .from(shops)
    .where(and(eq(shops.active, true), eq(shops.national, false)));
  const cities = new Map<string, boolean>();
  for (const r of rows) cities.set(r.name, (cities.get(r.name) ?? true) && r.isDemo);
  return [...cities].map(([name, isDemo]) => ({ name, isDemo })).sort((a, b) => a.name.localeCompare(b.name));
}

async function listContacts(db: Database, city: string): Promise<ShopContact[]> {
  return db
    .select({ name: shops.name, phone: shops.phone, address: shops.address, sells: shops.sells })
    .from(shops)
    .where(and(eq(shops.city, city), eq(shops.active, true), eq(shops.national, false), eq(shops.isDemo, false)))
    .orderBy(asc(shops.createdAt), asc(shops.name));
}

/** Everything an estimate in this city is made of. */
export async function cityData(db: Database, city: string): Promise<MaterialsData> {
  const localShops = await listContacts(db, city);
  const [mats, offers, labour] = await Promise.all([
    listMaterials(db),
    // Real national prices are not mixed into a city that has only sample shops.
    listOffers(db, { city, withNational: localShops.length > 0 }),
    listLabour(db),
  ]);
  return { materials: mats, offers, labour, localShops };
}

export async function calculate(db: Database, input: ProjectInput, now = new Date()) {
  const { localShops, ...data } = await cityData(db, input.city);
  if (data.offers.length === 0) {
    throw ApiError.badRequest('unknown_city', 'Bu shahar uchun hozircha narxlar yo‘q');
  }
  return { ...estimate(input, data, now), localShops };
}
