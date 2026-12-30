import { and, count, countDistinct, desc, eq, gte, inArray, lt, or, sql } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import type { AdminStats } from '../../shared/domain.js';
import { RULES } from '../../shared/estimate.js';
import type { Database } from '../db/client.js';
import { catalogOrders, leads, prices, projects, shops, stories, usageEvents, users } from '../db/schema.js';

const DAY = 86_400_000;

export async function adminStats(db: Database, now = new Date()): Promise<AdminStats> {
  const weekAgo = new Date(now.getTime() - 7 * DAY);
  const totals = (createdAt: AnyPgColumn) => ({
    total: count(),
    week: sql<number>`count(*) filter (where ${gte(createdAt, weekAgo)})`.mapWith(Number),
  });
  const none = { total: 0, week: 0 };
  const [[userRow], [projectRow], [pdfRow], [leadRow], [staleRow], [storyRow], [orderRow], sources] = await Promise.all([
    db.select(totals(users.createdAt)).from(users),
    db.select(totals(projects.createdAt)).from(projects),
    db.select(totals(usageEvents.createdAt)).from(usageEvents).where(eq(usageEvents.kind, 'pdf')),
    db
      .select({
        ...totals(leads.createdAt),
        waiting: sql<number>`count(*) filter (where ${eq(leads.status, 'yangi')})`.mapWith(Number),
      })
      .from(leads),
    db
      .select({ stale: count() })
      .from(prices)
      .innerJoin(shops, eq(prices.shopId, shops.id))
      .where(
        and(
          eq(shops.active, true),
          or(eq(prices.undated, true), lt(prices.updatedAt, new Date(now.getTime() - RULES.staleDays * DAY))),
        ),
      ),
    db.select({ waiting: count() }).from(stories).where(eq(stories.status, 'yangi')),
    db
      .select({
        ...totals(catalogOrders.createdAt),
        open: sql<number>`count(*) filter (where ${inArray(catalogOrders.status, ['navbatda', 'chizilmoqda'])})`.mapWith(Number),
        failed: sql<number>`count(*) filter (where ${eq(catalogOrders.status, 'xato')})`.mapWith(Number),
      })
      .from(catalogOrders),
    db
      .select({
        source: users.source,
        users: countDistinct(users.telegramId),
        projects: countDistinct(projects.id),
        leads: countDistinct(leads.id),
      })
      .from(users)
      .leftJoin(projects, eq(projects.userId, users.telegramId))
      .leftJoin(leads, eq(leads.userId, users.telegramId))
      .groupBy(users.source)
      .orderBy(desc(countDistinct(users.telegramId)))
      .limit(20),
  ]);
  return {
    users: userRow ?? none,
    projects: projectRow ?? none,
    pdfs: pdfRow ?? none,
    leads: leadRow ?? { ...none, waiting: 0 },
    orders: orderRow ?? { ...none, open: 0, failed: 0 },
    waitingStories: storyRow?.waiting ?? 0,
    stalePrices: staleRow?.stale ?? 0,
    sources,
  };
}
