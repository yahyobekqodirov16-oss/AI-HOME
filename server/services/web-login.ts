import { and, eq, gt, isNotNull, isNull, lte, sql } from 'drizzle-orm';
import { createHash, randomBytes, randomInt } from 'node:crypto';
import type { WebLogin } from '../../shared/domain.js';
import type { Database } from '../db/client.js';
import { webLogins } from '../db/schema.js';

const MINUTES = 10;
/** Asking needs no account, so the table must not be fillable from outside. */
const MAX_OPEN = 1000;
const CHOICES = 3;

const hash = (secret: string) => createHash('sha256').update(secret).digest('hex');
const oldest = () => new Date(Date.now() - MINUTES * 60_000);
const twoDigits = () => randomInt(10, 100);

/** Null when far too many people are signing in at once. */
export async function startLogin(db: Database): Promise<Omit<WebLogin, 'botUsername'> | null> {
  await db.delete(webLogins).where(lte(webLogins.createdAt, oldest()));
  if ((await db.$count(webLogins)) >= MAX_OPEN) return null;
  const secret = randomBytes(32).toString('base64url');
  for (let i = 0; i < 5; i++) {
    const [row] = await db
      .insert(webLogins)
      .values({ secretHash: hash(secret), code: String(randomInt(100_000, 1_000_000)), number: twoDigits() })
      .onConflictDoNothing()
      .returning();
    if (row) return { id: row.id, secret, code: row.code, number: row.number };
  }
  return null;
}

/** What the bot asks: the right number among others. Null for a code that is unknown, used or old. */
export async function loginChoices(db: Database, code: string): Promise<{ id: string; numbers: number[] } | null> {
  const [row] = await db
    .select()
    .from(webLogins)
    .where(and(eq(webLogins.code, code), isNull(webLogins.userId), gt(webLogins.createdAt, oldest())));
  if (!row) return null;
  const others = new Set<number>();
  while (others.size < CHOICES - 1) {
    const n = twoDigits();
    if (n !== row.number) others.add(n);
  }
  const numbers = [...others];
  numbers.splice(randomInt(CHOICES), 0, row.number);
  return { id: row.id, numbers };
}

/** One answer only: a wrong number ends this sign-in, so nobody can try them all. */
export async function confirmLogin(db: Database, id: string, number: number, userId: number): Promise<boolean> {
  const open = and(eq(webLogins.id, id), isNull(webLogins.userId));
  const [row] = await db
    .update(webLogins)
    .set({ userId })
    .where(and(open, eq(webLogins.number, number), gt(webLogins.createdAt, oldest())))
    .returning({ id: webLogins.id });
  if (row) return true;
  await db.delete(webLogins).where(open);
  return false;
}

/** The browser asks this until there is an answer. A user id is given out once. */
export async function finishLogin(db: Database, id: string, secret: string): Promise<number | 'waiting' | 'gone'> {
  const mine = and(eq(webLogins.id, id), eq(webLogins.secretHash, hash(secret)), gt(webLogins.createdAt, oldest()));
  const [done] = await db.delete(webLogins).where(and(mine, isNotNull(webLogins.userId))).returning({ userId: webLogins.userId });
  if (done?.userId) return done.userId;
  const [open] = await db.select({ found: sql<number>`1` }).from(webLogins).where(mine);
  return open ? 'waiting' : 'gone';
}
