import { createDb } from '../server/db/client.js';
import { seed } from '../server/services/seed.js';

const { db, pool } = createDb(process.env.DATABASE_URL ?? '');
await seed(db);
await pool.end();
console.log('Namunaviy ma’lumotlar qo‘shildi.');
