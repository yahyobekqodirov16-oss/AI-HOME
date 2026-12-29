import { createDb } from '../server/db/client.js';
import { loadCollection, seed } from '../server/services/seed.js';

const { db, pool } = createDb(process.env.DATABASE_URL ?? '');
await seed(db);
await loadCollection(db);
await pool.end();
console.log('Namunaviy va yig‘ilgan ma’lumotlar qo‘shildi.');
