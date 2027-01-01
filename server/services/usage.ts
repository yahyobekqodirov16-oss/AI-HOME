import { and, count, eq, gte, sql } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import { usageEvents } from '../db/schema.js';

export type UsageKind = (typeof usageEvents.$inferSelect)['kind'];

/** Start of the current day in Tashkent (UTC+5, no daylight saving). */
export function tashkentDayStart(now: Date): Date {
  const shift = 5 * 3600_000;
  return new Date(Math.floor((now.getTime() + shift) / 86_400_000) * 86_400_000 - shift);
}

/**
 * Takes one unit of today's allowance; false when it is used up. The lock makes
 * two simultaneous requests of one user wait for each other.
 */
export async function takeQuota(
  db: Database,
  userId: number,
  kind: UsageKind,
  limit: number,
  now = new Date(),
): Promise<boolean> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(${userId}::bigint)`);
    const [row] = await tx
      .select({ used: count() })
      .from(usageEvents)
      .where(and(eq(usageEvents.userId, userId), eq(usageEvents.kind, kind), gte(usageEvents.createdAt, tashkentDayStart(now))));
    if ((row?.used ?? 0) >= limit) return false;
    await tx.insert(usageEvents).values({ userId, kind, createdAt: now });
    return true;
  });
}

export async function usedToday(db: Database, userId: number, kind: UsageKind, now = new Date()): Promise<number> {
  const [row] = await db
    .select({ used: count() })
    .from(usageEvents)
    .where(and(eq(usageEvents.userId, userId), eq(usageEvents.kind, kind), gte(usageEvents.createdAt, tashkentDayStart(now))));
  return row?.used ?? 0;
}
