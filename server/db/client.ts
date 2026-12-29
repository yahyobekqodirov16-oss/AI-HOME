import { attachDatabasePool } from '@vercel/functions';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.js';

export function createDb(url: string) {
  const pool = new Pool({ connectionString: url, max: 5, idleTimeoutMillis: 5_000 });
  // On Vercel this closes idle connections before the function is suspended.
  attachDatabasePool(pool);
  return { pool, db: drizzle({ client: pool, schema }) };
}
export type Database = ReturnType<typeof createDb>['db'];
