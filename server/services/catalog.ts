import { and, asc, eq } from 'drizzle-orm';
import type { LabourRate, Material, Offer, ProjectInput } from '../../shared/domain.js';
import { estimate } from '../../shared/estimate.js';
import type { Database } from '../db/client.js';
import { labourRates, materials, prices, shops } from '../db/schema.js';
import { ApiError } from '../errors.js';

export async function listMaterials(db: Database): Promise<Material[]> {
  const rows = await db.select().from(materials).orderBy(asc(materials.sort), asc(materials.id));
  // Postgres "real" comes back as e.g. 1.44 already; no further rounding needed.
  return rows.map(({ sort: _sort, ...m }) => m);
}

export async function listOffers(db: Database, filter: { city?: string } = {}): Promise<Offer[]> {
  const rows = await db
    .select({
      materialId: prices.materialId,
      shopId: prices.shopId,
      shopName: shops.name,
      shopPhone: shops.phone,
      price: prices.price,
      updatedAt: prices.updatedAt,
      isDemo: prices.isDemo,
    })
    .from(prices)
    .innerJoin(shops, eq(prices.shopId, shops.id))
    .where(filter.city === undefined ? undefined : and(eq(shops.city, filter.city), eq(shops.active, true)));
  return rows.map((r) => ({ ...r, updatedAt: r.updatedAt.toISOString() }));
}

export async function listLabour(db: Database): Promise<LabourRate[]> {
  const rows = await db.select().from(labourRates).orderBy(asc(labourRates.sort));
  return rows.map(({ sort: _sort, ...r }) => ({ ...r, updatedAt: r.updatedAt.toISOString() }));
}

export async function listCities(db: Database): Promise<{ name: string; isDemo: boolean }[]> {
  const rows = await db.select({ name: shops.city, isDemo: shops.isDemo }).from(shops).where(eq(shops.active, true));
  const cities = new Map<string, boolean>();
  for (const r of rows) cities.set(r.name, (cities.get(r.name) ?? true) && r.isDemo);
  return [...cities].map(([name, isDemo]) => ({ name, isDemo })).sort((a, b) => a.name.localeCompare(b.name));
}

export async function calculate(db: Database, input: ProjectInput, now = new Date()) {
  const [mats, offers, labour] = await Promise.all([listMaterials(db), listOffers(db, { city: input.city }), listLabour(db)]);
  if (offers.length === 0) {
    throw ApiError.badRequest('unknown_city', 'Bu shahar uchun hozircha narxlar yo‘q');
  }
  return estimate(input, { materials: mats, offers, labour }, now);
}
