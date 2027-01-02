/** What the bot remembers of a talk: the last messages, the house and what its buttons do. */
import { randomBytes } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { CHAT_MEMORY, type ChatAction } from '../../shared/chat.js';
import { houseInput, type HouseInput } from '../../shared/house-maker.js';
import type { Database } from '../db/client.js';
import { botTalks } from '../db/schema.js';

export interface BotEntry {
  from: 'men' | 'ai';
  text: string;
  /** Telegram file ids; the photos themselves stay in Telegram. */
  photos?: string[];
}
export interface BotQuestion {
  text: string;
  photos: string[];
}
export interface BotAlbum extends BotQuestion {
  id: string;
}
export type BotAct =
  | ChatAction
  /** Back to the house before the last change; null: there was none. */
  | { kind: 'qaytar'; house: HouseInput | null }
  /** Puts these photos into a bathroom catalog. */
  | { kind: 'rasm'; project: string; photos: string[] };

type Row = typeof botTalks.$inferSelect;
export type BotTalk = Pick<Row, 'agreedAt' | 'messages' | 'house' | 'acts' | 'waiting'>;
const EMPTY: BotTalk = { agreedAt: null, messages: [], house: null, acts: [], waiting: null };
const ACTS = 24;
const ALBUM = 4;

export async function readTalk(db: Database, userId: number): Promise<BotTalk> {
  const row = await db.query.botTalks.findFirst({ where: eq(botTalks.userId, userId) });
  if (!row) return EMPTY;
  // A newer version may not know every answer about the house any more.
  return { ...row, house: houseInput.safeParse(row.house).data ?? null };
}

/** Changes the talk; two messages sent at once wait for each other. */
async function change<T>(db: Database, userId: number, make: (row: Row) => { set: Partial<Row>; give: T }): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.insert(botTalks).values({ userId }).onConflictDoNothing();
    const [row] = await tx.select().from(botTalks).where(eq(botTalks.userId, userId)).for('update');
    if (!row) throw new Error('The talk was deleted');
    const { set, give } = make(row);
    await tx.update(botTalks).set({ ...set, updatedAt: sql`now()` }).where(eq(botTalks.userId, userId));
    return give;
  });
}
/** Adds to the talk and gives the ids of the new buttons, in the same order. `house` is left as it is when not given. */
export function remember(db: Database, userId: number, news: { entries?: BotEntry[]; acts?: BotAct[]; house?: HouseInput | null }): Promise<string[]> {
  const acts = (news.acts ?? []).map((act) => ({ id: randomBytes(6).toString('hex'), act }));
  return change(db, userId, (row) => ({
    set: {
      messages: [...row.messages, ...(news.entries ?? [])].slice(-CHAT_MEMORY),
      acts: [...row.acts, ...acts].slice(-ACTS),
      ...(news.house !== undefined && { house: news.house }),
    },
    give: acts.map((a) => a.id),
  }));
}
export const agree = (db: Database, userId: number): Promise<BotQuestion | null> =>
  change(db, userId, (row) => ({ set: { agreedAt: new Date(), waiting: null }, give: row.waiting }));
export const disagree = (db: Database, userId: number): Promise<BotQuestion | null> =>
  change(db, userId, (row) => ({ set: { agreedAt: null, waiting: null, messages: [] }, give: row.waiting }));
export const wait = (db: Database, userId: number, waiting: BotQuestion): Promise<void> => change(db, userId, () => ({ set: { waiting }, give: undefined }));
/** A new talk; the house stays. */
export const forget = (db: Database, userId: number): Promise<void> => change(db, userId, () => ({ set: { messages: [], waiting: null }, give: undefined }));

/** True for the first photo of an album: its message answers for all of them. */
export const addToAlbum = (db: Database, userId: number, id: string, photo: string, caption: string): Promise<boolean> =>
  change(db, userId, ({ album }) => {
    const first = album?.id !== id;
    const now = first ? { id, text: '', photos: [] } : album;
    return { set: { album: { id, text: now.text || caption, photos: [...now.photos, photo].slice(0, ALBUM) } }, give: first };
  });
export const readAlbum = async (db: Database, userId: number): Promise<BotAlbum | null> =>
  (await db.query.botTalks.findFirst({ where: eq(botTalks.userId, userId), columns: { album: true } }))?.album ?? null;
