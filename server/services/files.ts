/**
 * Where the pictures are kept: in a storage that speaks S3 (Cloudflare R2), not in the small free database.
 * Without its keys, or while it does not answer, a picture waits in the database and moves over later.
 */
import { AwsClient } from 'aws4fetch';
import { and, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import type { Database } from '../db/client.js';
import { catalogPictures, oldFiles, storyMedia } from '../db/schema.js';
import type { Env } from '../env.js';

export interface Files {
  /** Production and the previews share one bucket: each only deletes under its own folder. */
  folder: string;
  put(key: string, data: Buffer): Promise<void>;
  /** null: there is no such file. */
  get(key: string): Promise<Buffer | null>;
  remove(key: string): Promise<void>;
}
/** One file as its row in the database describes it. */
export type Kept = { data: Buffer; fileKey: null; fileBytes: null } | { data: null; fileKey: string; fileBytes: number };

const PATIENCE_MS = 15_000;
export function s3Files(set: NonNullable<Env['FILES']>, folder: string): Files {
  const client = new AwsClient({ accessKeyId: set.id, secretAccessKey: set.secret, service: 's3', retries: 2, ...(set.region && { region: set.region }) });
  const ask = (method: string, key: string, body?: Buffer) =>
    client.fetch(`${set.endpoint}/${set.bucket}/${key}`, {
      method,
      signal: AbortSignal.timeout(PATIENCE_MS),
      ...(body && { body: new Uint8Array(body), headers: { 'Content-Type': 'image/jpeg' } }),
    });
  const refuse = async (res: Response, what: string): Promise<never> => {
    throw new Error(`Storage refused ${what}: ${res.status} ${/<Code>([^<]*)/.exec(await res.text())?.[1] ?? ''}`);
  };
  return {
    folder,
    async put(key, data) {
      const res = await ask('PUT', key, data);
      if (!res.ok) await refuse(res, 'a file');
    },
    async get(key) {
      const res = await ask('GET', key);
      if (res.ok) return Buffer.from(await res.arrayBuffer());
      const text = await res.text();
      // A wrong bucket is also a 404, but it must not look like a lost picture.
      if (res.status === 404 && text.includes('NoSuchKey')) return null;
      throw new Error(`Storage refused to read: ${res.status} ${/<Code>([^<]*)/.exec(text)?.[1] ?? ''}`);
    },
    async remove(key) {
      const res = await ask('DELETE', key);
      if (!res.ok && res.status !== 404) await refuse(res, 'to delete');
    },
  };
}

/** Puts a picture into the storage, or leaves it for the database when that does not work: no picture may be lost. */
export async function keep(files: Files | null, kind: 'katalog' | 'fikr', data: Buffer): Promise<Kept> {
  if (files) {
    const fileKey = `${files.folder}/${kind}/${randomUUID()}.jpg`;
    try {
      await files.put(fileKey, data);
      return { data: null, fileKey, fileBytes: data.length };
    } catch (error) {
      console.error('Picture stays in the database:', (error as Error).message);
    }
  }
  return { data, fileKey: null, fileBytes: null };
}
/** A picture that was put away but is not needed after all. */
export const forget = async (files: Files | null, kept: Kept): Promise<void> => {
  if (kept.fileKey) await files?.remove(kept.fileKey).catch((error: unknown) => console.error('File was not deleted:', error));
};
export async function readFile(files: Files | null, row: { data: Buffer | null; fileKey: string | null }): Promise<Buffer | null> {
  if (row.data || !row.fileKey) return row.data;
  if (!files) throw new Error('The picture is in a storage whose keys are missing');
  return files.get(row.fileKey);
}

/** Runs `work` on all, a few at a time. */
export async function inGroups<T, R>(list: T[], work: (one: T) => Promise<R>, size = 8): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < list.length; i += size) out.push(...(await Promise.all(list.slice(i, i + size).map(work))));
  return out;
}

const AT_ONCE = 60;
/**
 * Deletes the files whose rows are gone (a trigger of the database lists them) and moves pictures out of the database.
 * Does a part each time, so it is called after everything that leaves something behind.
 */
export async function tidyFiles(db: Database, files: Files | null): Promise<{ moved: number; deleted: number }> {
  if (!files) return { moved: 0, deleted: 0 };
  const gone = await db.select({ key: oldFiles.key }).from(oldFiles).where(sql`starts_with(${oldFiles.key}, ${`${files.folder}/`})`).limit(AT_ONCE * 5);
  const deleted = (
    await inGroups(gone, async ({ key }) => {
      try {
        await files.remove(key);
        return key;
      } catch (error) {
        console.error('File was not deleted:', (error as Error).message);
        return null;
      }
    })
  ).filter((key) => key !== null);
  if (deleted.length) await db.delete(oldFiles).where(inArray(oldFiles.key, deleted));

  let moved = 0;
  /** One after another: the pictures are large. Stops when the storage does not take them. */
  const move = async (kind: 'katalog' | 'fikr', data: Buffer | null | undefined, save: (kept: Kept) => Promise<unknown[]>): Promise<boolean> => {
    if (!data) return true;
    const kept = await keep(files, kind, data);
    if (!kept.fileKey) return false;
    // Deleted or moved by someone else meanwhile.
    if ((await save(kept)).length) moved++;
    else await forget(files, kept);
    return true;
  };
  for (const { id } of await db.select({ id: storyMedia.id }).from(storyMedia).where(isNotNull(storyMedia.data)).limit(AT_ONCE)) {
    const one = and(eq(storyMedia.id, id), isNotNull(storyMedia.data));
    const [row] = await db.select({ data: storyMedia.data }).from(storyMedia).where(one);
    if (!(await move('fikr', row?.data, (kept) => db.update(storyMedia).set(kept).where(one).returning({ id: storyMedia.id })))) break;
  }
  for (const { order, name } of await db
    .select({ order: catalogPictures.orderId, name: catalogPictures.name })
    .from(catalogPictures)
    .where(isNotNull(catalogPictures.data))
    .limit(AT_ONCE)) {
    const one = and(eq(catalogPictures.orderId, order), eq(catalogPictures.name, name), isNotNull(catalogPictures.data));
    const [row] = await db.select({ data: catalogPictures.data }).from(catalogPictures).where(one);
    if (!(await move('katalog', row?.data, (kept) => db.update(catalogPictures).set(kept).where(one).returning({ name: catalogPictures.name })))) break;
  }
  return { moved, deleted: deleted.length };
}
