import { Bot } from 'grammy';
import type { Env } from '../env.js';

/** Points the bot at this deployment: webhook, commands and the menu button. Safe to repeat. */
export async function setupBot(env: Env) {
  const bot = new Bot(env.BOT_TOKEN);
  await bot.api.setWebhook(new URL('/api/telegram', env.APP_URL).href, {
    secret_token: env.TELEGRAM_WEBHOOK_SECRET,
    allowed_updates: ['message', 'callback_query'],
  });
  await bot.api.setMyCommands([
    { command: 'start', description: 'Boshlash' },
    { command: 'ishlarim', description: 'Uyim va tayyor kataloglarim' },
    { command: 'yangi', description: 'Yangi suhbat' },
    { command: 'maxfiylik', description: 'Ma’lumotlarim va AI roziligi' },
  ]);
  await bot.api.setChatMenuButton({
    menu_button: { type: 'web_app', text: 'Ilova', web_app: { url: env.APP_URL } },
  });
  return (await bot.api.getMe()).username;
}
