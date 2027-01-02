import { and, asc, count, desc, eq, inArray, isNull, lt, or, sql } from 'drizzle-orm';
import type { AdminOrder, CatalogOrder } from '../../shared/domain.js';
import { makeHouse, type House } from '../../shared/house-maker.js';
import type { Database } from '../db/client.js';
import { catalogOrders, catalogPictures, users } from '../db/schema.js';
import { forget, inGroups, keep, readFile, type Files } from './files.js';
import type { CatalogScope, PictureSet } from '../scene/catalog.js';

type Row = typeof catalogOrders.$inferSelect;
const OPEN = ['navbatda', 'chizilmoqda'] as const;
/** A scene that was taken and never came back, because the computer was switched off, is given out again. */
const FORGOTTEN_MS = 60 * 60_000;
/** The scenes need three.js, which the rest of the server does not. */
const scenes = () => import('../scene/catalog.js');
const missing = and(isNull(catalogPictures.data), isNull(catalogPictures.fileKey));
const waiting = and(missing, eq(catalogPictures.skipped, false));

const houseOf = (row: Pick<Row, 'house'>): House => {
  const house = makeHouse(row.house);
  if (!house) throw new Error('The house of an order no longer fits its plot');
  return house;
};

/** One open order for one person: a second one would only wait behind the first. */
export async function createOrder(db: Database, userId: number, house: House, part: CatalogScope): Promise<string | null> {
  const { pictureSets } = await scenes();
  const pictures = pictureSets(house, part).flatMap((set) => set.pictures.map((name) => ({ name, scene: set.id })));
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(${userId}::bigint)`);
    const [open] = await tx
      .select({ id: catalogOrders.id })
      .from(catalogOrders)
      .where(and(eq(catalogOrders.userId, userId), inArray(catalogOrders.status, [...OPEN])))
      .limit(1);
    if (open) return null;
    const [order] = await tx.insert(catalogOrders).values({ userId, house: house.input, part }).returning({ id: catalogOrders.id });
    if (!order) throw new Error('Order was not saved');
    await tx.insert(catalogPictures).values(pictures.map((p, sort) => ({ orderId: order.id, sort, ...p })));
    return order.id;
  });
}

export async function cancelOrder(db: Database, userId: number, id: string): Promise<boolean> {
  const gone = await db
    .delete(catalogOrders)
    .where(and(eq(catalogOrders.id, id), eq(catalogOrders.userId, userId), inArray(catalogOrders.status, [...OPEN])))
    .returning({ id: catalogOrders.id });
  return gone.length > 0;
}

const progress = async (db: Database, ids: string[]) => {
  const rows = ids.length
    ? await db
        .select({ id: catalogPictures.orderId, all: count(), left: sql<number>`count(*) filter (where ${waiting})`.mapWith(Number) })
        .from(catalogPictures)
        .where(inArray(catalogPictures.orderId, ids))
        .groupBy(catalogPictures.orderId)
    : [];
  return new Map(rows.map((r) => [r.id, r]));
};
/** A bot can read files of up to 20 MB back from Telegram; a larger catalog is only in the bot's chat. */
const MOST_BYTES = 20 * 1024 * 1024;
const canOpen = (row: Pick<Row, 'fileId' | 'fileSize'>): boolean => Boolean(row.fileId) && (row.fileSize ?? 0) <= MOST_BYTES;
const view = (row: Row, p?: { all: number; left: number }): CatalogOrder => ({
  id: row.id,
  part: row.part,
  status: row.status,
  house: row.house,
  pictures: p?.all ?? 0,
  drawn: p ? p.all - p.left : 0,
  file: canOpen(row),
  createdAt: row.createdAt.toISOString(),
});
/** What the customer has ordered so far, the newest first. */
export async function ownOrders(db: Database, userId: number): Promise<CatalogOrder[]> {
  const rows = await db.select().from(catalogOrders).where(eq(catalogOrders.userId, userId)).orderBy(desc(catalogOrders.createdAt)).limit(20);
  const done = await progress(db, rows.map((r) => r.id));
  return rows.map((r) => view(r, done.get(r.id)));
}
/** Where Telegram keeps the PDF of a finished order. */
export async function orderFile(db: Database, userId: number, id: string): Promise<string | null> {
  const [row] = await db.select().from(catalogOrders).where(and(eq(catalogOrders.id, id), eq(catalogOrders.userId, userId)));
  return row && canOpen(row) ? row.fileId : null;
}
export async function lastOrder(db: Database, userId: number): Promise<CatalogOrder | null> {
  const [row] = await db.select().from(catalogOrders).where(eq(catalogOrders.userId, userId)).orderBy(desc(catalogOrders.createdAt)).limit(1);
  return row ? view(row, (await progress(db, [row.id])).get(row.id)) : null;
}
const PAGE = 50;
/** Newest first; the open ones oldest first, as they are drawn. */
export async function listOrders(db: Database, want: { status?: 'ochiq' | 'yuborildi' | 'xato'; userId?: number } = {}): Promise<AdminOrder[]> {
  const open = want.status === 'ochiq';
  const rows = await db
    .select({ order: catalogOrders, firstName: users.firstName, username: users.username })
    .from(catalogOrders)
    .innerJoin(users, eq(catalogOrders.userId, users.telegramId))
    .where(
      and(
        want.status && (open ? inArray(catalogOrders.status, [...OPEN]) : eq(catalogOrders.status, want.status as 'yuborildi' | 'xato')),
        want.userId === undefined ? undefined : eq(catalogOrders.userId, want.userId),
      ),
    )
    .orderBy(open ? asc(catalogOrders.createdAt) : desc(catalogOrders.createdAt))
    .limit(PAGE);
  const done = await progress(db, rows.map((r) => r.order.id));
  return rows.map(({ order, firstName, username }) => ({
    ...view(order, done.get(order.id)),
    userId: order.userId,
    firstName,
    username,
    updatedAt: order.updatedAt.toISOString(),
  }));
}
/** A failed order goes back into the queue as a new one of the same customer. */
export async function repeatOrder(db: Database, id: string): Promise<'ok' | 'gone' | 'open'> {
  const [order] = await db.select().from(catalogOrders).where(and(eq(catalogOrders.id, id), eq(catalogOrders.status, 'xato')));
  if (!order) return 'gone';
  if (!(await createOrder(db, order.userId, houseOf(order), order.part))) return 'open';
  await db.delete(catalogOrders).where(eq(catalogOrders.id, id));
  return 'ok';
}
export async function openOrders(db: Database): Promise<number> {
  const [row] = await db.select({ n: count() }).from(catalogOrders).where(inArray(catalogOrders.status, [...OPEN]));
  return row?.n ?? 0;
}

export type Job =
  | { kind: 'draw'; order: string; scene: string; names: string[]; left: number; make: () => Promise<ReturnType<PictureSet['make']>> }
  /** All pictures are there: the PDF can be made. */
  | { kind: 'finish'; order: string };

/** The next thing for the drawing computer: the oldest order first, its first pictures first. */
export async function nextJob(db: Database, { now = new Date(), restart = false } = {}): Promise<Job | null> {
  // The computer has just been switched on: what it had taken before is not being drawn by anyone.
  // What did not come out then gets another chance.
  if (restart) await db.update(catalogPictures).set({ takenAt: null, skipped: false }).where(missing);
  const orders = await db.select().from(catalogOrders).where(inArray(catalogOrders.status, [...OPEN])).orderBy(asc(catalogOrders.createdAt)).limit(20);
  for (const order of orders) {
    const own = eq(catalogPictures.orderId, order.id);
    const rows = await db
      .select({ name: catalogPictures.name, scene: catalogPictures.scene, takenAt: catalogPictures.takenAt })
      .from(catalogPictures)
      .where(and(own, waiting))
      .orderBy(asc(catalogPictures.sort));
    if (!rows.length) return { kind: 'finish', order: order.id };
    const old = now.getTime() - FORGOTTEN_MS;
    const first = rows.find((r) => !r.takenAt || r.takenAt.getTime() < old);
    if (!first) continue;
    // Two computers asking at once: only one gets the scene.
    const taken = await db
      .update(catalogPictures)
      .set({ takenAt: now })
      .where(and(own, eq(catalogPictures.scene, first.scene), waiting, or(isNull(catalogPictures.takenAt), lt(catalogPictures.takenAt, new Date(old)))))
      .returning({ name: catalogPictures.name });
    if (!taken.length) continue;
    if (order.status === 'navbatda') await setStatus(db, order.id, 'chizilmoqda');
    const names = taken.map((t) => t.name);
    const set = (await scenes()).pictureSets(houseOf(order), order.part).find((x) => x.id === first.scene);
    if (!set) {
      // A new version of the app no longer has this picture.
      for (const name of names) await skipPicture(db, order.id, name);
      return nextJob(db, { now });
    }
    return { kind: 'draw', order: order.id, scene: first.scene, names, left: rows.length, make: async () => set.make() };
  }
  return null;
}

const setStatus = (db: Database, id: string, status: Row['status']) => db.update(catalogOrders).set({ status, updatedAt: new Date() }).where(eq(catalogOrders.id, id));

const one = (order: string, name: string) => and(eq(catalogPictures.orderId, order), eq(catalogPictures.name, name));
export async function savePicture(db: Database, order: string, name: string, data: Buffer, files: Files | null = null): Promise<boolean> {
  const kept = await keep(files, 'katalog', data);
  const saved = await db.update(catalogPictures).set({ ...kept, skipped: false }).where(one(order, name)).returning({ name: catalogPictures.name });
  if (!saved.length) await forget(files, kept);
  return saved.length > 0;
}
export async function skipPicture(db: Database, order: string, name: string): Promise<boolean> {
  return (await db.update(catalogPictures).set({ skipped: true }).where(one(order, name)).returning({ name: catalogPictures.name })).length > 0;
}

/** Making the PDF costs seconds of server time: an order that never arrives must not use up the month's share. */
const MAX_TRIES = 4;
/** A catalog may go without a picture or two, not without its pictures. */
const MOST_MISSING = 0.1;
/** again: too many pictures are missing, they are drawn once more. */
export type Finish = 'sent' | 'again' | 'failed' | 'waiting';
/** A file as Telegram keeps it. */
export type SentFile = { id: string; size: number };
/** Makes the PDF of an order whose pictures are ready, gives it to `send`, and forgets the pictures. */
export async function finishOrder(db: Database, id: string, send: (userId: number, house: House, pdf: Buffer, part: CatalogScope) => Promise<SentFile | null>, files: Files | null = null): Promise<Finish> {
  const [order] = await db.select().from(catalogOrders).where(and(eq(catalogOrders.id, id), inArray(catalogOrders.status, [...OPEN])));
  if (!order) return 'waiting';
  const rows = await db.select().from(catalogPictures).where(eq(catalogPictures.orderId, id));
  const drawn = (r: (typeof rows)[number]) => Boolean(r.data || r.fileKey);
  if (rows.some((r) => !drawn(r) && !r.skipped)) return 'waiting';
  // Before the try is counted: a storage that does not answer must not cost the order.
  const pictures = await inGroups(rows.filter(drawn), async (r) => [r.name, await readFile(files, r)] as const);
  const lost = pictures.filter(([, data]) => !data).map(([name]) => name);
  if (lost.length) {
    // Someone emptied the storage: these are drawn once more.
    await db.update(catalogPictures).set({ fileKey: null, fileBytes: null, takenAt: null }).where(and(eq(catalogPictures.orderId, id), inArray(catalogPictures.name, lost)));
    return 'again';
  }
  await db.update(catalogOrders).set({ tries: order.tries + 1 }).where(eq(catalogOrders.id, id));
  if (rows.filter((r) => !drawn(r)).length > Math.max(1, rows.length * MOST_MISSING)) {
    if (order.tries + 1 < MAX_TRIES) {
      await db.update(catalogPictures).set({ takenAt: null, skipped: false }).where(and(eq(catalogPictures.orderId, id), missing));
      return 'again';
    }
    await setStatus(db, id, 'xato');
    await db.delete(catalogPictures).where(eq(catalogPictures.orderId, id));
    return 'failed';
  }
  const house = houseOf(order);
  const [{ renderHousePdf }, { pictureMarks }] = await Promise.all([import('../pdf/house.js'), scenes()]);
  const drawings = Object.fromEntries(pictures.flatMap(([name, data]) => (data ? [[name, data]] : [])));
  let status: Row['status'] = 'yuborildi';
  try {
    const file = await send(order.userId, house, await renderHousePdf(house, { files: drawings, marks: pictureMarks(house, order.part) }, order.part), order.part);
    if (file) await db.update(catalogOrders).set({ fileId: file.id, fileSize: file.size }).where(eq(catalogOrders.id, id));
  } catch (error) {
    // The customer blocked the bot, or the numbers do not agree: asking again would not help. Anything else is tried again later, a few times.
    const { code } = error as { code?: string };
    if (code === 'catalog_mistake') console.error('Catalog check failed:', id, (error as Error).message);
    if (code !== 'bot_blocked' && code !== 'catalog_mistake' && order.tries + 1 < MAX_TRIES) throw error;
    status = 'xato';
  }
  await setStatus(db, id, status);
  await db.delete(catalogPictures).where(eq(catalogPictures.orderId, id));
  return status === 'yuborildi' ? 'sent' : 'failed';
}
