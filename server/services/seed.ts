import type { Database } from '../db/client.js';
import { labourRates, materials, prices, shops } from '../db/schema.js';
import { DEMO_LABOUR, DEMO_MATERIALS, DEMO_SHOPS } from '../../shared/demo-data.js';

/** Adds what is missing and never overwrites prices an admin already changed. */
export async function seed(db: Database): Promise<void> {
  await db.transaction(async (tx) => {
    await tx
      .insert(materials)
      .values(DEMO_MATERIALS.map(({ price: _price, ...m }, sort) => ({ ...m, sort })))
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
