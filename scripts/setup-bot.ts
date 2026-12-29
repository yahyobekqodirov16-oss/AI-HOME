/** Points the bot at this deployment. On Vercel scripts/vercel-prepare.ts does it by itself. */
import { setupBot } from '../server/bot/setup.js';
import { loadEnv } from '../server/env.js';

console.log('Bot sozlandi:', await setupBot(loadEnv()));
