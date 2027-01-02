import type { CatalogPart } from '../../shared/domain.js';
import { THINGS, isBuilding, sized } from '../../shared/yard-things.js';
import { Bot, GrammyError, InlineKeyboard, InputFile, type BotConfig, type Context } from 'grammy';
import type { Update } from 'grammy/types';
import { sizeText } from '../../shared/drawing.js';
import { bedroomCount, type House } from '../../shared/house-maker.js';
import { LEVEL_NAMES, styleById, type AiNotes, type Project } from '../../shared/domain.js';
import { totalName } from '../../shared/estimate.js';
import { formatNumber, formatRange } from '../../shared/format.js';
import type { Database } from '../db/client.js';
import type { Env } from '../env.js';
import { ApiError } from '../errors.js';
import { addPhoto, clearPhotos, findProject, photoProject, MAX_PHOTOS, saveNotes } from '../services/projects.js';
import { addVideo } from '../services/stories.js';
import type { SentFile } from '../services/orders.js';
import { remember } from '../services/bot-talk.js';
import type { AnswerChat } from '../services/talk.js';
import { takeQuota } from '../services/usage.js';
import { confirmLogin, loginChoices } from '../services/web-login.js';
import { deleteUser, upsertUser } from '../services/users.js';
import { NotBathroomError, type AnalysePhotos, type Photo } from '../services/vision.js';
import { botTalk } from './talk.js';

export interface AppBot {
  aiEnabled: boolean;
  handle(update: Update): Promise<void>;
  /** The bot's name for t.me links. */
  username(): Promise<string>;
  /** `picture`: the 3D view as the customer saw it, a JPEG data address. */
  sendCatalog(chatId: number, project: Project, picture?: string): Promise<void>;
  /** Gives back where Telegram keeps the file. */
  sendHouse(chatId: number, house: House, pdf: Buffer, part: CatalogPart): Promise<SentFile | null>;
  /** Tells every admin that a customer asked for a call. */
  notifyLead(project: Project | null, lead: { phone: string; note: string }): Promise<void>;
  notifyAdmins(text: string): Promise<void>;
  /** Reads a file kept in Telegram, whole or one range of it. */
  openFile(fileId: string, range?: string): Promise<Response>;
}
interface Deps {
  env: Env;
  db: Database;
  analyse: AnalysePhotos | null;
  /** null without a Gemini key: then the bot only points to the app. */
  answer?: AnswerChat | null;
  albumWait?: number;
  renderPdf: (project: Project, picture?: string) => Promise<Buffer>;
  downloadPhoto?: (fileId: string) => Promise<Photo>;
  openFile?: AppBot['openFile'];
  configure?: (bot: Bot) => void;
}

const ROOM_FILES = { living: 'mehmonxona', bedroom: 'yotoqxona', kitchen: 'oshxona', office: 'ish-xonasi' } as const;
export function notesText(notes: AiNotes): string {
  const list = (title: string, items: string[]) => (items.length ? `\n\n${title}\n${items.map((x) => `• ${x}`).join('\n')}` : '');
  return (
    `Rasm bo‘yicha izoh (sun’iy intellekt yozdi, xato bo‘lishi mumkin)\n\n${notes.summary}` +
    list('Ko‘ringan holatlar:', notes.observations) +
    list('Usta tekshirsin:', notes.askMaster)
  ).slice(0, 4000);
}

export function createBot({ env, db, analyse, answer = null, albumWait, renderPdf, downloadPhoto, openFile, configure }: Deps): AppBot {
  // Only the id is needed here; giving it avoids a getMe call on every cold start.
  const botInfo = {
    id: Number(env.BOT_TOKEN.split(':')[0]),
    is_bot: true,
    first_name: 'AI HOME',
    username: env.BOT_USERNAME || 'bot',
  } as NonNullable<BotConfig<Context>['botInfo']>;
  const bot = new Bot(env.BOT_TOKEN, { botInfo });
  configure?.(bot);

  const openButton = () => new InlineKeyboard().webApp('Ilovani ochish', env.APP_URL);
  const fetchPhoto =
    downloadPhoto ??
    (async (fileId: string): Promise<Photo> => {
      const file = await bot.api.getFile(fileId);
      // The address contains the bot token, so it must never be logged.
      const res = await fetch(`https://api.telegram.org/file/bot${env.BOT_TOKEN}/${file.file_path}`, {
        signal: AbortSignal.timeout(20_000),
      });
      if (!res.ok) throw new Error(`Photo download failed with status ${res.status}`);
      return { mimeType: 'image/jpeg', base64: Buffer.from(await res.arrayBuffer()).toString('base64') };
    });

  const fetchFile =
    openFile ??
    (async (fileId: string, range?: string): Promise<Response> => {
      const file = await bot.api.getFile(fileId);
      // The address contains the bot token, so it must never be logged.
      return fetch(`https://api.telegram.org/file/bot${env.BOT_TOKEN}/${file.file_path}`, {
        headers: range ? { Range: range } : {},
        signal: AbortSignal.timeout(50_000),
      });
    });

  const named = ({ input }: Pick<Project, 'input'>) =>
    `“${formatNumber(input.length, 2)} × ${formatNumber(input.width, 2)} m, ${styleById(input.style).name}”`;
  async function runAnalysis(ctx: Context, userId: number, projectId: string): Promise<void> {
    if (!analyse) return;
    const project = await findProject(db, projectId, userId);
    if (!project || project.photoFileIds.length === 0) {
      await ctx.reply('Bu loyihada rasm yo‘q. Avval hammom rasmini yuboring.');
      return;
    }
    if (!(await takeQuota(db, userId, 'ai', env.DAILY_AI_LIMIT))) {
      await ctx.reply(`Bir kunda ${env.DAILY_AI_LIMIT} marta rasm tahlili mumkin. Katalogingiz tahlilsiz ham tayyor.`);
      return;
    }
    await ctx.reply('Rasmni ko‘ryapman, odatda bir daqiqagacha vaqt oladi.');
    try {
      const photos = await Promise.all(project.photoFileIds.map(fetchPhoto));
      const notes = await analyse(photos, project.input);
      await saveNotes(db, project.id, notes);
      await ctx.reply(notesText(notes));
    } catch (error) {
      if (error instanceof NotBathroomError) {
        await clearPhotos(db, project.id, userId);
        await ctx.reply('Rasmda hammom ko‘rinmadi. Hammomning umumiy ko‘rinishini yuborib ko‘ring.');
        return;
      }
      console.error('Photo analysis failed:', error instanceof Error ? error.name : 'unknown');
      await ctx.reply('Hozir rasmni tahlil qilib bo‘lmadi. Katalogingiz tahlilsiz ham tayyor, keyinroq qayta urinib ko‘ring.');
    }
  }

  const chat = bot.chatType('private');
  const talk =
    answer &&
    botTalk({ env, db, answer, fetchPhoto, sendCatalog, sendHouse: (chatId, house, pdf) => sendHouse(chatId, house, pdf, 'uy'), notifyAdmins, photosAdded, ...(albumWait !== undefined && { albumWait }) });


  /** The web page has no Telegram data of its own, so the bot says who is signing in there. */
  async function askLogin(ctx: Context, from: { id: number; first_name: string; username?: string | undefined }, code: string): Promise<void> {
    await upsertUser(db, from, 'sayt');
    const login = await loginChoices(db, code);
    if (!login) return void (await ctx.reply('Bu kod eskirgan yoki noto‘g‘ri. Saytda “Kirish” tugmasini qayta bosing.'));
    const keyboard = new InlineKeyboard();
    for (const n of login.numbers) keyboard.text(String(n), `kirish:${login.id}:${n}`);
    await ctx.reply(
      'AI HOME saytiga kirish\n\nSaytda ko‘rinib turgan raqamni tanlang.\n\nSaytni o‘zingiz ochmagan bo‘lsangiz, hech narsani bosmang: kimdir sizning nomingizdan kirmoqchi.',
      { reply_markup: keyboard.row().text('Bu men emasman', `kirish:${login.id}:0`) },
    );
  }

  chat.command('start', async (ctx) => {
    const code = /^kirish_(\d{6})$/.exec(ctx.match)?.[1];
    if (code) return askLogin(ctx, ctx.from, code);
    await upsertUser(db, ctx.from, ctx.match);
    await ctx.reply(
      talk
        ? 'Assalomu alaykum! Men AI HOME yordamchisiman. Uy, hovli, ta’mir va narx haqida shu yerda gaplashamiz.\n\n' +
            'Nima kerakligini oddiy so‘z bilan yozing:\n' +
            '• 20 × 30 m yerga 2 qavatli uy tuz\n' +
            '• Sement qancha turadi?\n' +
            '• 2,5 × 2 m hammom qancha turadi?\n\n' +
            'Hovli, tom, fasad yoki xona rasmini ham yuboring, unga qarab maslahat beraman. Reja, ko‘rinish va PDF katalog shu suhbatga keladi.'
        : 'Assalomu alaykum! AI HOME uy loyihasi, material narxi va hammom ta’miri hisobini tayyorlab beradi. Ilovani oching.',
      { reply_markup: openButton() },
    );
  });
  chat.command('ishlarim', (ctx) => (talk ? upsertUser(db, ctx.from).then(() => talk.mine(ctx)) : ctx.reply('Ishlaringiz ilovada turadi.', { reply_markup: openButton() })));
  chat.command('yangi', (ctx) => (talk ? upsertUser(db, ctx.from).then(() => talk.fresh(ctx)) : ctx.reply('Ilovani oching.', { reply_markup: openButton() })));
  // The number an admin needs for ADMIN_TELEGRAM_IDS.
  chat.command('id', (ctx) => ctx.reply(`Telegram ID raqamingiz: ${ctx.from.id}`));
  // What the drawing program on the admin's computer needs: a file to put beside it.
  chat.command('kompyuter', async (ctx) => {
    if (!env.ADMIN_TELEGRAM_IDS.includes(ctx.from.id)) return void (await ctx.reply('Bu buyruq faqat admin uchun.'));
    const settings = Buffer.from(`${env.APP_URL}\r\n${env.WORKER_KEY}\r\n`);
    await ctx.replyWithDocument(new InputFile(settings, 'sozlama.txt'), {
      caption: 'Shu faylni kompyuterdagi rasm chizuvchi dastur papkasiga qo‘ying, keyin “Boshlash” faylini ikki marta bosing.\n\nFaylni hech kimga bermang: ichida maxfiy kalit bor.',
    });
  });
  chat.command('maxfiylik', async (ctx) => {
    const user = await upsertUser(db, ctx.from);
    const status = user.aiConsent ? 'yoqilgan' : 'o‘chirilgan';
    const keyboard = new InlineKeyboard();
    if (talk)
      keyboard
        .text(user.aiConsent ? 'AI’ga yuborishni o‘chirish' : 'AI’ga yuborishga rozilik berish', user.aiConsent ? 'ai:off' : 'ai:on')
        .row();
    keyboard.text('Barcha ma’lumotlarimni o‘chirish', 'wipe:ask');
    await ctx.reply(
      `Saqlanadigan ma’lumotlar: ismingiz, Telegram raqamingiz (ID), xona o‘lchamlari, AI’ga yozgan istagingiz, rasmlarga havola, botdagi suhbatning oxirgi 12 xabari va botda tuzilgan uy, ariza qoldirgan bo‘lsangiz telefon raqamingiz, fikr yozgan bo‘lsangiz fikringiz, rasm va videolaringiz. Ilovadagi AI chat suhbati bazaga yozilmaydi, u faqat telefoningizda turadi. Botdagi suhbatni /yangi buyrug‘i o‘chiradi.\n\nBotda AI (Google Gemini): ${status}.`,
      { reply_markup: keyboard },
    );
  });

  async function photosAdded(ctx: Context, project: Pick<Project, 'id' | 'input'>, total: number): Promise<void> {
    await ctx.reply(`Rasm ${named(project)} katalogiga biriktirildi (${total}/${MAX_PHOTOS}).`, {
      ...(analyse && { reply_markup: new InlineKeyboard().text('Hammomni tahlil qilish', `ai:run:${project.id}`) }),
    });
  }
  chat.on('message:photo', async (ctx) => {
    await upsertUser(db, ctx.from);
    const best = ctx.message.photo.at(-1);
    if (!best) return;
    if (talk) return talk.photo(ctx, best.file_id, ctx.message.caption ?? '', ctx.message.media_group_id);
    const project = await photoProject(db, ctx.from.id);
    if (!project) return void (await ctx.reply('Avval xona o‘lchamlarini kiriting, keyin rasm yuboring.', { reply_markup: openButton() }));
    const total = await addPhoto(db, project.id, best.file_id);
    if (total !== null) return photosAdded(ctx, project, total);
    await ctx.reply(`${named(project)} katalogiga ${MAX_PHOTOS} ta rasm yetarli.`, {
      reply_markup: new InlineKeyboard().text('Rasmlarni almashtirish', `photos:clear:${project.id}`),
    });
  });
  chat.on('message:video', async (ctx) => {
    const { file_id, file_size = 0 } = ctx.message.video;
    // Telegram gives bots only files up to 20 MB.
    if (file_size > 20 * 1024 * 1024) {
      await ctx.reply(
        'Video 20 MB dan katta. Qisqaroq video yuboring yoki uni YouTube yoki Instagram’ga qo‘yib, havolasini fikringizga yozing.',
      );
      return;
    }
    await upsertUser(db, ctx.from);
    const story = await addVideo(db, ctx.from.id, file_id, env.ADMIN_TELEGRAM_IDS.includes(ctx.from.id));
    if (story === null) {
      await ctx.reply(
        'Videoni uyingiz haqidagi fikrga biriktiraman. Avval ilovada “Uyingizni ko‘rsating” bo‘limida bir-ikki gap yozing, keyin videoni yuboring.',
        {
          reply_markup: openButton(),
        },
      );
    } else if (story === 'full') {
      await ctx.reply('Bu fikrga 2 ta video yetarli.');
    } else {
      await ctx.reply('Video fikringizga qo‘shildi. Admin ko‘rib chiqqach, u ilovada chiqadi.');
    }
  });
  // For whoever has Telegram on another device: the code is typed in by hand.
  chat.hears(/^\s*(\d{6})\s*$/, (ctx) => askLogin(ctx, ctx.from, ctx.match[1] ?? ''));
  chat.on('message:document', (ctx) => ctx.reply('Rasmni fayl emas, oddiy rasm sifatida yuboring.'));

  bot.callbackQuery(/^kirish:([0-9a-f-]{36}):(\d{1,2})$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    await ctx.editMessageReplyMarkup().catch(() => undefined);
    await upsertUser(db, ctx.from);
    const right = await confirmLogin(db, ctx.match[1] ?? '', Number(ctx.match[2]), ctx.from.id);
    await ctx.reply(right ? 'Tayyor. Saytga qayting, u o‘zi ochiladi.' : 'Kirish bekor qilindi. Kerak bo‘lsa, saytda “Kirish” tugmasini qayta bosing.');
  });
  bot.callbackQuery(/^ai:run:([0-9a-f-]{36})$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    // Take the button away first, so a second tap does not start a second analysis.
    await ctx.editMessageReplyMarkup().catch(() => undefined);
    const user = await upsertUser(db, ctx.from);
    if (user.aiConsent) await runAnalysis(ctx, ctx.from.id, ctx.match[1] ?? '');
  });
  bot.callbackQuery(/^(?:suhbat:(ha|yoq)|ai:(on|off))$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    // A second tap would ask the same question twice.
    await ctx.editMessageReplyMarkup().catch(() => undefined);
    await upsertUser(db, ctx.from);
    if (ctx.match[2] === 'on') return void (await talk?.askConsent(ctx));
    await talk?.consent(ctx, ctx.match[1] === 'ha');
  });
  bot.callbackQuery(/^ish:([0-9a-f]{12})$/, async (ctx) => {
    await ctx.answerCallbackQuery({ text: 'Tayyorlanmoqda…' });
    await upsertUser(db, ctx.from);
    await talk?.press(ctx, ctx.match[1] ?? '');
  });
  bot.callbackQuery(/^photos:clear:([0-9a-f-]{36})$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    await clearPhotos(db, ctx.match[1] ?? '', ctx.from.id);
    await ctx.reply('Eski rasmlar olib tashlandi. Endi yangilarini yuboring.');
  });
  bot.callbackQuery('wipe:ask', async (ctx) => {
    await ctx.answerCallbackQuery();
    await ctx.reply('Barcha kataloglaringiz va ma’lumotlaringiz butunlay o‘chiriladi. Ularni qaytarib bo‘lmaydi.', {
      reply_markup: new InlineKeyboard().text('Ha, o‘chirilsin', 'wipe:yes').text('Bekor qilish', 'wipe:no'),
    });
  });
  bot.callbackQuery(/^wipe:(yes|no)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    await ctx.editMessageReplyMarkup().catch(() => undefined);
    if (ctx.match[1] === 'no') return void (await ctx.reply('Hech narsa o‘chirilmadi.'));
    await deleteUser(db, ctx.from.id);
    await ctx.reply('Barcha ma’lumotlaringiz o‘chirildi.');
  });

  chat.on('message:text', async (ctx) => {
    await upsertUser(db, ctx.from);
    if (talk && !ctx.message.text.startsWith('/')) return talk.ask(ctx, { text: ctx.message.text, photos: [] });
    await ctx.reply(talk ? 'Bunday buyruq yo‘q. Nima kerakligini oddiy so‘z bilan yozing.' : 'Uy, narx va kataloglar ilovada. Hammom rasmini shu yerga yuborishingiz ham mumkin.', { reply_markup: openButton() });
  });
  chat.on('message', (ctx) => ctx.reply('Men hozircha yozuv va rasmni tushunaman. Savolingizni yozib yuboring.'));
  // A button of an older version: without an answer it would keep turning.
  bot.on('callback_query', (ctx) => ctx.answerCallbackQuery({ text: 'Bu tugma eskirgan. Kerakli narsani yozib so‘rang.' }));

  async function notifyAdmins(text: string): Promise<void> {
    const sent = await Promise.allSettled(env.ADMIN_TELEGRAM_IDS.map((id) => bot.api.sendMessage(id, text)));
    const failed = sent.filter((r) => r.status === 'rejected').length;
    if (failed > 0) throw new Error(`${failed} of ${sent.length} admins could not be reached`);
  }
  const about = ({ input, result }: Project): string =>
    `Hammom: ${formatNumber(input.length, 2)} × ${formatNumber(input.width, 2)} m, ${styleById(input.style).name}, ${LEVEL_NAMES[input.level].toLowerCase()}, ${input.city}\n` +
    `${totalName(result.levels[input.level])}: ${formatRange(result.levels[input.level].total)}`;

  async function sendPdf(chatId: number, pdf: Buffer, name: string, caption: string): Promise<SentFile | null> {
    try {
      const { document } = await bot.api.sendDocument(chatId, new InputFile(pdf, name), { caption });
      return document ? { id: document.file_id, size: document.file_size ?? pdf.length } : null;
    } catch (error) {
      if (error instanceof GrammyError && (error.error_code === 403 || error.error_code === 400)) {
        throw ApiError.conflict('bot_blocked', 'Bot sizga yoza olmadi. Botni ochib /start bosing va qayta urinib ko‘ring.');
      }
      throw error;
    }
  }

  async function sendCatalog(chatId: number, project: Project, picture?: string): Promise<void> {
    const pdf = await renderPdf(project, picture);
    const level = project.result.levels[project.input.level];
    const caption =
      `Hammom katalogi: ${styleById(project.input.style).name}, ${project.input.length} × ${project.input.width} m\n` +
      `${totalName(level)}: ${formatRange(level.total)}` +
      (level.missingPrices > 0 ? `\nYana ${level.missingPrices} ta material narxi topilmagan, jamiga kirmagan.` : '') +
      (project.result.isDemo ? '\n\nDiqqat: narxlar NAMUNA, haqiqiy emas.' : '') +
      (project.result.labourIsDemo ? '\n\nIsh haqi namuna raqam, ustadan so‘rang.' : '');
    await sendPdf(chatId, pdf, 'hammom-katalogi.pdf', caption);
  }
  async function sendHouse(chatId: number, house: House, pdf: Buffer, part: CatalogPart): Promise<SentFile | null> {
    const { storeys, plotWidth, plotLength, yard } = house.input;
    const size = isBuilding(part) ? sized(part, yard?.things?.[part] || undefined) : { w: 0, d: 0 };
    const [what, file] = isBuilding(part)
      ? [`${THINGS[part].name} loyihasi: ${sizeText(size.w, size.d)}`, `${part}-loyihasi.pdf`]
      : part === 'xona' && house.floors[0]?.rooms[0]
        ? [`${house.floors[0].rooms[0].name} loyihasi: ${sizeText(house.floors[0].rooms[0].w, house.floors[0].rooms[0].d)}`, `${ROOM_FILES[house.input.room?.use ?? 'living']}-loyihasi.pdf`]
      : part === 'hovli'
        ? [`Hovli loyihasi katalogi: ${sizeText(plotWidth * 1000, plotLength * 1000)}`, 'hovli-loyihasi.pdf']
        : [`Uy loyihasi katalogi: ${sizeText(house.outerW, house.outerD)}, ${storeys} qavat, ${bedroomCount(house.input)} yotoqxona`, 'uy-loyihasi.pdf'];
    const sent = await sendPdf(chatId, pdf, file, `${what}\n\n${part === 'xona' ? 'Bu eskiz. Material va mebel olishdan oldin xonani joyida qayta o‘lchang.' : 'Bu eskiz. Qurilishdan oldin arxitektor va muhandis tasdiqlashi shart.'}`);
    // The talk goes on about the house whose drawings have just come.
    if (answer && !isBuilding(part) && part !== 'xona') await remember(db, chatId, { house: house.input }).catch(() => undefined);
    return sent;
  }

  let name = env.BOT_USERNAME;
  return {
    aiEnabled: analyse !== null,
    username: async () => (name ||= (await bot.api.getMe()).username ?? ''),
    handle: (update) => bot.handleUpdate(update),
    openFile: fetchFile,
    notifyAdmins,
    async notifyLead(project, lead) {
      const text =
        `Yangi ariza\n\nTelefon: ${lead.phone}\n` +
        (project ? about(project) : 'Katalogsiz, umumiy savol') +
        (lead.note ? `\n\nIzoh: ${lead.note}` : '');
      await notifyAdmins(text);
    },
    sendCatalog,
    sendHouse,
  };
}
