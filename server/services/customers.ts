import { and, count, desc, eq, gte, ilike, or, sql, sum } from 'drizzle-orm';
import type { AnyPgColumn, PgTable } from 'drizzle-orm/pg-core';
import type { AdminLimits, Customer, CustomerPage } from '../../shared/domain.js';
import type { Database } from '../db/client.js';
import { catalogOrders, catalogPictures, leads, projects, storyMedia, usageEvents, users } from '../db/schema.js';
import { listOrders } from './orders.js';
import { tashkentDayStart } from './usage.js';

const PAGE = 30;
const countOf = (db: Database, table: PgTable, owner: AnyPgColumn) =>
  sql<number>`(${db.select({ n: count() }).from(table).where(eq(owner, users.telegramId))})`.mapWith(Number);
const columns = (db: Database) => ({
  id: users.telegramId,
  firstName: users.firstName,
  username: users.username,
  source: users.source,
  createdAt: users.createdAt,
  orders: countOf(db, catalogOrders, catalogOrders.userId),
  projects: countOf(db, projects, projects.userId),
  leads: countOf(db, leads, leads.userId),
  phone: sql<string | null>`(${db.select({ phone: leads.phone }).from(leads).where(eq(leads.userId, users.telegramId)).orderBy(desc(leads.createdAt)).limit(1)})`,
});
const view = <T extends { createdAt: Date }>(row: T) => ({ ...row, createdAt: row.createdAt.toISOString() });

/** What is typed is text to look for, not a pattern. */
const like = (text: string) => `%${text.replace(/[\\%_]/g, '\\$&')}%`;
export async function listCustomers(db: Database, { q, skip }: { q: string; skip: number }): Promise<{ list: Customer[]; more: boolean }> {
  const name = q.replace(/^@/, '');
  const digits = q.replace(/\D/g, '');
  const rows = await db
    .select(columns(db))
    .from(users)
    .where(
      name
        ? or(
            ilike(users.firstName, like(name)),
            ilike(users.username, like(name)),
            digits.length >= 4
              ? sql`exists (${db.select({ id: leads.id }).from(leads).where(and(eq(leads.userId, users.telegramId), ilike(leads.phone, like(digits))))})`
              : undefined,
            digits === name ? sql`${users.telegramId}::text = ${digits}` : undefined,
          )
        : undefined,
    )
    .orderBy(desc(users.createdAt), desc(users.telegramId))
    .limit(PAGE + 1)
    .offset(skip);
  return { list: rows.slice(0, PAGE).map(view), more: rows.length > PAGE };
}

export async function customerPage(db: Database, id: number, now = new Date()): Promise<CustomerPage | null> {
  const [[row], lastOrders, homes, calls, used] = await Promise.all([
    db.select(columns(db)).from(users).where(eq(users.telegramId, id)),
    listOrders(db, { userId: id }),
    db
      .select({ id: projects.id, input: projects.input, result: projects.result, createdAt: projects.createdAt })
      .from(projects)
      .where(eq(projects.userId, id))
      .orderBy(desc(projects.createdAt))
      .limit(20),
    db
      .select({ id: leads.id, phone: leads.phone, note: leads.note, status: leads.status, createdAt: leads.createdAt })
      .from(leads)
      .where(eq(leads.userId, id))
      .orderBy(desc(leads.createdAt))
      .limit(20),
    db
      .select({ kind: usageEvents.kind, n: count() })
      .from(usageEvents)
      .where(and(eq(usageEvents.userId, id), gte(usageEvents.createdAt, tashkentDayStart(now))))
      .groupBy(usageEvents.kind),
  ]);
  if (!row) return null;
  const today = (kind: string) => used.find((u) => u.kind === kind)?.n ?? 0;
  return {
    ...view(row),
    lastOrders,
    lastProjects: homes.map(({ result, ...p }) => ({ ...view(p), total: result.levels[p.input.level].total })),
    lastLeads: calls.map(view),
    today: { ai: today('ai'), chat: today('chat'), catalog: today('catalog'), pdf: today('pdf') },
  };
}

export async function adminLimits(
  db: Database,
  set: { storage: boolean; ai: { model: string; keys: number }; perCustomer: AdminLimits['perCustomer'] },
  now = new Date(),
): Promise<AdminLimits> {
  const day = tashkentDayStart(now);
  const month = new Date(now.getTime() - 30 * 86_400_000);
  const [size, tables, used, orders, [drawing], ...stored] = await Promise.all([
    db.execute<{ bytes: string }>(sql`select pg_database_size(current_database()) as bytes`),
    db.execute<{ name: string; bytes: string }>(
      sql`select relname as name, pg_total_relation_size(relid) as bytes from pg_stat_user_tables where schemaname = 'public' order by 2 desc limit 5`,
    ),
    db
      .select({ kind: usageEvents.kind, month: count(), today: sql<number>`count(*) filter (where ${gte(usageEvents.createdAt, day)})`.mapWith(Number) })
      .from(usageEvents)
      .where(gte(usageEvents.createdAt, month))
      .groupBy(usageEvents.kind),
    db.select({ status: catalogOrders.status, n: count() }).from(catalogOrders).where(gte(catalogOrders.updatedAt, month)).groupBy(catalogOrders.status),
    db
      .select({
        waiting: sql<number>`count(*) filter (where ${catalogPictures.data} is null and ${catalogPictures.fileKey} is null and not ${catalogPictures.skipped})`.mapWith(Number),
        lastTaken: sql<string | null>`to_char(max(${catalogPictures.takenAt}) at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`,
      })
      .from(catalogPictures),
    ...[catalogPictures, storyMedia].map((t) => db.select({ files: count(t.fileKey), bytes: sum(t.fileBytes).mapWith(Number) }).from(t)),
  ]);
  const use = (kind: string) => used.find((u) => u.kind === kind) ?? { month: 0, today: 0 };
  const made = (status: string) => orders.find((o) => o.status === status)?.n ?? 0;
  return {
    database: { bytes: Number(size.rows[0]?.bytes ?? 0), tables: tables.rows.map((t) => ({ name: t.name, bytes: Number(t.bytes) })) },
    storage: { on: set.storage, files: stored.reduce((n, [s]) => n + (s?.files ?? 0), 0), bytes: stored.reduce((n, [s]) => n + (s?.bytes ?? 0), 0) },
    ai: { ...set.ai, today: use('ai').today, month: use('ai').month },
    chat: { today: use('chat').today, month: use('chat').month },
    perCustomer: set.perCustomer,
    today: { catalog: use('catalog').today, pdf: use('pdf').today },
    month: { sent: made('yuborildi'), failed: made('xato') },
    drawing: drawing ?? { waiting: 0, lastTaken: null },
  };
}
