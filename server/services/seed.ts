import fargona from '../../data/fargona.json' with { type: 'json' };
import type { Database } from '../db/client.js';
import { labourRates, materials, prices, shops } from '../db/schema.js';
import { RAW_MATERIALS } from '../../shared/raw-materials.js';
import { DEMO_LABOUR, DEMO_MATERIALS, DEMO_SHOPS } from '../../shared/demo-data.js';

/** Adds what is missing and never overwrites prices an admin already changed. */
export async function seed(db: Database): Promise<void> {
  await db.transaction(async (tx) => {
    await tx
      .insert(materials)
      .values(DEMO_MATERIALS.map(({ price: _price, ...m }, sort) => ({ ...m, sort })))
      .onConflictDoNothing();
    // Raw materials come after the bathroom's own, without a price until a shop gives one.
    await tx
      .insert(materials)
      .values(RAW_MATERIALS.map((m, i) => ({ ...m, sort: 1000 + i })))
      .onConflictDoNothing();
    await tx
      .insert(labourRates)
      .values(DEMO_LABOUR.map((l, sort) => ({ ...l, sort, isDemo: true })))
      .onConflictDoNothing();
    if ((await tx.select({ id: shops.id }).from(shops).limit(1)).length > 0) return;
    for (const { factor, ...shop } of DEMO_SHOPS) {
      const [row] = await tx
        .insert(shops)
        .values({ ...shop, isDemo: true })
        .returning();
      if (!row) throw new Error('Failed to add sample shop');
      await tx.insert(prices).values(
        DEMO_MATERIALS.map((m) => ({
          materialId: m.id,
          shopId: row.id,
          isDemo: true,
          price: Math.round((m.price * factor) / 1000) * 1000,
        })),
      );
    }
  });
}

export interface PriceCollection {
  /** Day the pages were looked at; stands in where a page shows no date. */
  checkedAt: string;
  sellers: { key: string; name: string; city: string; phone: string }[];
  localShops: { name: string; city: string; phone: string; address: string; sells: string }[];
  offers: {
    materialId: string;
    seller: string;
    price: number;
    priceFrom: boolean;
    product: string;
    note: string;
    url: string;
    sourceDate: string | null;
  }[];
}

/**
 * Adds real shops and the prices found on their pages. Each shop is added once, together with its prices,
 * so that a price an admin changed or removed later is never brought back.
 */
export async function loadCollection(db: Database, data: PriceCollection = fargona): Promise<void> {
  await db.transaction(async (tx) => {
    await tx
      .insert(shops)
      .values(data.localShops.map((s) => ({ ...s, key: `${s.city}/${s.name}` })))
      .onConflictDoNothing({ target: shops.key });
    const added = await tx
      .insert(shops)
      .values(data.sellers.map((s) => ({ ...s, national: true })))
      .onConflictDoNothing({ target: shops.key })
      .returning({ id: shops.id, key: shops.key });
    const idOf = new Map(added.map((s) => [s.key, s.id]));
    const rows = data.offers.flatMap(({ seller, url, sourceDate, ...offer }) => {
      const shopId = idOf.get(seller);
      return shopId
        ? [{ ...offer, shopId, sourceUrl: url, undated: !sourceDate, updatedAt: new Date(sourceDate ?? data.checkedAt) }]
        : [];
    });
    if (rows.length > 0) await tx.insert(prices).values(rows);
  });
}
