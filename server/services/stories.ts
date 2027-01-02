/** Homes of real customers: shown only with their permission and after an admin approved them. */
import { and, asc, count, countDistinct, desc, eq, inArray, notInArray, sql } from 'drizzle-orm';
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { z } from 'zod';
import {
  MAX_STORY_PHOTOS,
  type HomeData,
  type PhotoStage,
  type Story,
  type StoryStatus,
  type storyInput,
} from '../../shared/domain.js';
import type { Database } from '../db/client.js';
import { stories, storyMedia, usageEvents } from '../db/schema.js';
import type { Kept } from './files.js';

const MAX_VIDEOS = 2;
export const MAX_OWN_STORIES = 3;

/** An <img> cannot send the session token, so the address itself carries the permission to open the file. */
export const mediaKey = (id: string, secret: string): string =>
  createHmac('sha256', secret).update(`media:${id}`).digest('base64url').slice(0, 22);
export function isMediaKey(id: string, key: string | undefined, secret: string): boolean {
  const a = Buffer.from(key ?? '');
  const b = Buffer.from(mediaKey(id, secret));
  return a.length === b.length && timingSafeEqual(a, b);
}

async function withMedia(db: Database, rows: (typeof stories.$inferSelect)[], secret: string): Promise<Story[]> {
  if (rows.length === 0) return [];
  // Not the pictures themselves: only their addresses are needed here.
  const files = await db
    .select({ id: storyMedia.id, storyId: storyMedia.storyId, kind: storyMedia.kind, stage: storyMedia.stage })
    .from(storyMedia)
    .where(
      inArray(
        storyMedia.storyId,
        rows.map((r) => r.id),
      ),
    )
    .orderBy(asc(storyMedia.createdAt));
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    city: r.city,
    text: r.text,
    rating: r.rating,
    videoUrl: r.videoUrl,
    status: r.status,
    createdAt: r.createdAt.toISOString(),
    media: files
      .filter((f) => f.storyId === r.id)
      .map(({ id, kind, stage }) => ({ id, kind, stage, url: `/api/media/${id}?k=${mediaKey(id, secret)}` })),
  }));
}

export async function homeData(db: Database, admins: number[], secret: string): Promise<HomeData> {
  const made = and(eq(usageEvents.kind, 'catalog'), admins.length > 0 ? notInArray(usageEvents.userId, admins) : undefined);
  const [[used], rows] = await Promise.all([
    db
      .select({ people: countDistinct(usageEvents.userId), catalogs: count() })
      .from(usageEvents)
      .where(made),
    db.select().from(stories).where(eq(stories.status, 'chiqdi')).orderBy(desc(stories.createdAt)).limit(30),
  ]);
  return { people: used?.people ?? 0, catalogs: used?.catalogs ?? 0, stories: await withMedia(db, rows, secret) };
}
export async function ownStories(db: Database, userId: number, secret: string): Promise<Story[]> {
  const rows = await db.select().from(stories).where(eq(stories.userId, userId)).orderBy(desc(stories.createdAt)).limit(20);
  return withMedia(db, rows, secret);
}
export async function allStories(db: Database, secret: string): Promise<Story[]> {
  const rows = await db.select().from(stories).orderBy(desc(stories.createdAt)).limit(200);
  return withMedia(db, rows, secret);
}

/** Null when this person has written as many as one person may. */
export async function createStory(
  db: Database,
  userId: number,
  { consent: _consent, ...story }: z.output<typeof storyInput>,
  isAdmin: boolean,
): Promise<string | null> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(${userId}::bigint)`);
    const [own] = await tx.select({ n: count() }).from(stories).where(eq(stories.userId, userId));
    if (!isAdmin && (own?.n ?? 0) >= MAX_OWN_STORIES) return null;
    const [row] = await tx
      .insert(stories)
      .values({ ...story, userId, consentAt: new Date() })
      .returning({ id: stories.id });
    return row?.id ?? null;
  });
}
export async function canEditStory(db: Database, id: string, userId: number, isAdmin: boolean): Promise<boolean> {
  const [row] = await db.select({ userId: stories.userId }).from(stories).where(eq(stories.id, id));
  return row !== undefined && (isAdmin || row.userId === userId);
}
export async function setStoryStatus(db: Database, id: string, status: StoryStatus): Promise<boolean> {
  return (await db.update(stories).set({ status }).where(eq(stories.id, id)).returning({ id: stories.id })).length > 0;
}
export async function deleteStory(db: Database, id: string): Promise<void> {
  await db.delete(stories).where(eq(stories.id, id));
}
/** The next video sent to the bot belongs to the story chosen or written last. */
export async function chooseVideoStory(db: Database, id: string, userId: number): Promise<boolean> {
  const mine = and(eq(stories.id, id), eq(stories.userId, userId));
  return (await db.update(stories).set({ updatedAt: new Date() }).where(mine).returning({ id: stories.id })).length > 0;
}

type NewFile = ({ kind: 'rasm'; stage: PhotoStage } & Kept) | { kind: 'video'; fileId: string };
/** Adds a file, or returns false when there are enough. What a customer adds later has to be approved again. */
export async function addStoryFile(db: Database, storyId: string, file: NewFile, isAdmin: boolean): Promise<boolean> {
  return db.transaction(async (tx) => {
    // The row lock makes simultaneous uploads wait for each other.
    await tx
      .update(stories)
      .set({ updatedAt: new Date(), ...(isAdmin ? {} : { status: 'yangi' as const }) })
      .where(eq(stories.id, storyId));
    const [have] = await tx
      .select({ n: count() })
      .from(storyMedia)
      .where(and(eq(storyMedia.storyId, storyId), eq(storyMedia.kind, file.kind)));
    if ((have?.n ?? 0) >= (file.kind === 'rasm' ? MAX_STORY_PHOTOS : MAX_VIDEOS)) return false;
    await tx.insert(storyMedia).values({ storyId, ...file });
    return true;
  });
}
export async function deleteStoryFile(db: Database, storyId: string, id: string): Promise<void> {
  await db.delete(storyMedia).where(and(eq(storyMedia.id, id), eq(storyMedia.storyId, storyId)));
}
/** Returns the story that took the video, 'full' when it has enough videos, or null when this person has no story. */
export async function addVideo(db: Database, userId: number, fileId: string, isAdmin: boolean): Promise<string | null> {
  const story = await db.query.stories.findFirst({ where: eq(stories.userId, userId), orderBy: desc(stories.updatedAt) });
  if (!story) return null;
  return (await addStoryFile(db, story.id, { kind: 'video', fileId }, isAdmin)) ? story.name : 'full';
}
export async function findFile(db: Database, id: string) {
  const [row] = await db
    .select({ kind: storyMedia.kind, data: storyMedia.data, fileKey: storyMedia.fileKey, fileId: storyMedia.fileId, status: stories.status })
    .from(storyMedia)
    .innerJoin(stories, eq(storyMedia.storyId, stories.id))
    .where(eq(storyMedia.id, id));
  return row;
}
