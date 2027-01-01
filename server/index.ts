import { waitUntil } from '@vercel/functions';
import { createApp } from './app.js';
import { createBot } from './bot/bot.js';
import { createDb } from './db/client.js';
import { loadEnv } from './env.js';
import { renderCatalogPdf } from './pdf/catalog.js';
import { geminiChat } from './services/chat.js';
import { geminiDesigner } from './services/design.js';
import { geminiKeys } from './services/gemini.js';
import { geminiAnalyser } from './services/vision.js';

export function buildApp() {
  const env = loadEnv();
  const { db } = createDb(env.DATABASE_URL);
  const gemini = env.GEMINI_API_KEYS.length > 0 ? geminiKeys(env.GEMINI_API_KEYS) : null;
  const analyse = gemini && geminiAnalyser(gemini, env.GEMINI_MODEL);
  const design = gemini && geminiDesigner(gemini, env.GEMINI_MODEL);
  const chat = gemini && geminiChat(gemini, env.GEMINI_MODEL);
  const bot = createBot({ env, db, analyse, renderPdf: renderCatalogPdf });
  return createApp({ env, db, bot, design, chat, defer: waitUntil });
}
