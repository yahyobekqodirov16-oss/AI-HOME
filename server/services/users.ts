import { eq } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import { users } from '../db/schema.js';

export type UserRow = typeof users.$inferSelect;
interface TelegramProfile {
  id: number;
  first_name: string;
  username?: string | undefined;
}

export async function upsertUser(db: Database, tg: TelegramProfile, source?: string): Promise<UserRow> {
  const profile = { firstName: tg.first_name.slice(0, 128), username: tg.username ?? null };
  const [row] = await db
    .insert(users)
    .values({ telegramId: tg.id, ...profile, source: source?.slice(0, 64) || null })
    // The first source is kept: it says where the customer originally came from.
    .onConflictDoUpdate({ target: users.telegramId, set: profile })
    .returning();
  if (!row) throw new Error('Failed to save user');
  return row;
}

export async function findUser(db: Database, telegramId: number): Promise<UserRow | undefined> {
  const [row] = await db.select().from(users).where(eq(users.telegramId, telegramId));
  return row;
}

export async function setAiConsent(db: Database, telegramId: number, consent: boolean): Promise<void> {
  await db.update(users).set({ aiConsent: consent, aiConsentAt: new Date() }).where(eq(users.telegramId, telegramId));
}

export async function deleteUser(db: Database, telegramId: number): Promise<void> {
  await db.delete(users).where(eq(users.telegramId, telegramId));
}
