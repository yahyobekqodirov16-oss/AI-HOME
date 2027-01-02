import { waitUntil } from '@vercel/functions';
import { createApp } from './app.js';
import { createBot } from './bot/bot.js';
import { createDb } from './db/client.js';
import { loadEnv } from './env.js';
import { renderCatalogPdf } from './pdf/catalog.js';
import { geminiChat } from './services/chat.js';
import { geminiDesigner } from './services/design.js';
import { s3Files } from './services/files.js';
import { geminiKeys } from './services/gemini.js';
import { chatAnswers } from './services/talk.js';
import { geminiAnalyser } from './services/vision.js';

export function buildApp() {
  const env = loadEnv();
  const { db } = createDb(env.DATABASE_URL);
  const gemini = env.GEMINI_API_KEYS.length > 0 ? geminiKeys(env.GEMINI_API_KEYS) : null;
  const analyse = gemini && geminiAnalyser(gemini, env.GEMINI_MODEL);
  const design = gemini && geminiDesigner(gemini, env.GEMINI_MODEL);
  const chat = gemini && geminiChat(gemini, env.GEMINI_MODEL);
  const answer = chatAnswers(db, chat, env.DAILY_CHAT_LIMIT);
  const bot = createBot({ env, db, analyse, answer: chat && answer, renderPdf: renderCatalogPdf });
  const files = env.FILES ? s3Files(env.FILES, env.FILES_FOLDER) : null;
  return createApp({ env, db, files, bot, design, answer, defer: waitUntil });
}
