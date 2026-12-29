/**
 * Runs at the end of every Vercel build: creates the tables, adds the sample data and the collected prices and connects the bot.
 * Production always does this. A preview shares the database with production, so it only fills an empty one.
 */
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import { setupBot } from '../server/bot/setup.js';
import * as schema from '../server/db/schema.js';
import { loadEnv } from '../server/env.js';
import { loadCollection, seed } from '../server/services/seed.js';

const production = process.env.VERCEL_ENV === 'production';
// Migrations need a direct connection; Neon's integration provides one next to the pooled address.
const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;

if (!url) {
  console.log('DATABASE_URL yo‘q: baza tayyorlanmadi.');
} else {
  const pool = new Pool({ connectionString: url, max: 1 });
  try {
    const { rows } = await pool.query<{ found: boolean }>(
      "select to_regclass('drizzle.__drizzle_migrations') is not null as found",
    );
    if (production || !rows[0]?.found) {
      const db = drizzle({ client: pool, schema });
      await migrate(db, { migrationsFolder: './drizzle' });
      await seed(db);
      await loadCollection(db);
      console.log('Baza tayyor.');
    } else {
      console.log('Sinov versiyasi: baza allaqachon tayyor, o‘zgartirilmadi.');
    }
  } finally {
    await pool.end();
  }
}

if (production && process.env.BOT_TOKEN) {
  console.log('Bot sozlandi:', await setupBot(loadEnv()));
} else {
  console.log('Bot sozlanmadi:', production ? 'BOT_TOKEN kiritilmagan.' : 'bu sinov versiyasi.');
}
