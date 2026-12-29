import { waitUntil } from '@vercel/functions';
import { createApp } from './app.js';
import { createBot } from './bot/bot.js';
import { createDb } from './db/client.js';
import { loadEnv } from './env.js';
import { renderCatalogPdf } from './pdf/catalog.js';
import { geminiDesigner } from './services/design.js';
import { geminiAnalyser } from './services/vision.js';

export function buildApp() {
  const env = loadEnv();
  const { db } = createDb(env.DATABASE_URL);
  const analyse = env.GEMINI_API_KEY ? geminiAnalyser(env.GEMINI_API_KEY, env.GEMINI_MODEL) : null;
  const design = env.GEMINI_API_KEY ? geminiDesigner(env.GEMINI_API_KEY, env.GEMINI_MODEL) : null;
  const bot = createBot({ env, db, analyse, renderPdf: renderCatalogPdf });
  return createApp({ env, db, bot, design, defer: waitUntil });
}
