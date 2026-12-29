/** Points the bot at this deployment. Run once after the first deploy. */
import { Bot } from 'grammy';
import { loadEnv } from '../server/env.js';

const env = loadEnv();
const bot = new Bot(env.BOT_TOKEN);
await bot.api.setWebhook(new URL('/api/telegram', env.APP_URL).href, {
  secret_token: env.TELEGRAM_WEBHOOK_SECRET,
  allowed_updates: ['message', 'callback_query'],
});
await bot.api.setMyCommands([
  { command: 'start', description: 'Katalog tayyorlash' },
  { command: 'maxfiylik', description: 'Ma’lumotlarim va rasm tahlili' },
]);
await bot.api.setChatMenuButton({
  menu_button: { type: 'web_app', text: 'Katalog', web_app: { url: env.APP_URL } },
});
console.log('Bot sozlandi:', (await bot.api.getMe()).username);
