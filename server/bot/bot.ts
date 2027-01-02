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
import { takeQuota } from '../services/usage.js';
import { confirmLogin, loginChoices } from '../services/web-login.js';
import { deleteUser, setAiConsent, upsertUser } from '../services/users.js';
import { NotBathroomError, type AnalysePhotos, type Photo } from '../services/vision.js';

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
  renderPdf: (project: Project, picture?: string) => Promise<Buffer>;
  downloadPhoto?: (fileId: string) => Promise<Photo>;
  openFile?: AppBot['openFile'];
  configure?: (bot: Bot) => void;
}

const ROOM_FILES = { living: 'mehmonxona', bedroom: 'yotoqxona', kitchen: 'oshxona', office: 'ish-xonasi' } as const;
const CONSENT_TEXT =
  'Rasmni sun’iy intellekt ko‘rib, qisqa izoh yozib berishi mumkin.\n\n' +
  'Buning uchun rasm Google Gemini xizmatiga yuboriladi. Google bepul tarifdagi ma’lumotlardan o‘z mahsulotlarini yaxshilashda foydalanadi. ' +
  'Rasmda odamlar, hujjatlar yoki shaxsiy narsalar bo‘lmasin.\n\nRozimisiz? Rozi bo‘lmasangiz ham katalog to‘liq tayyorlanadi.';

export function notesText(notes: AiNotes): string {
  const list = (title: string, items: string[]) => (items.length ? `\n\n${title}\n${items.map((x) => `• ${x}`).join('\n')}` : '');
  return (
    `Rasm bo‘yicha izoh (sun’iy intellekt yozdi, xato bo‘lishi mumkin)\n\n${notes.summary}` +
    list('Ko‘ringan holatlar:', notes.observations) +
    list('Usta tekshirsin:', notes.askMaster)
  ).slice(0, 4000);
}

export function createBot({ env, db, analyse, renderPdf, downloadPhoto, openFile, configure }: Deps): AppBot {
  // Only the id is needed here; giving it avoids a getMe call on every cold start.
  const botInfo = {
    id: Number(env.BOT_TOKEN.split(':')[0]),
    is_bot: true,
    first_name: 'AI HOME',
    username: env.BOT_USERNAME || 'bot',
  } as NonNullable<BotConfig<Context>['botInfo']>;
  const bot = new Bot(env.BOT_TOKEN, { botInfo });
  configure?.(bot);

  // Not in the address hash: Telegram writes its own data there.
  const chatButton = () => new InlineKeyboard().webApp('AI chatni ochish', `${env.APP_URL}/?bolim=chat`).row().webApp('Ilovani ochish', env.APP_URL);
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
  const consentButtons = (projectId: string) =>
    new InlineKeyboard().text('Roziman', `ai:yes:${projectId}`).text('Yo‘q, kerak emas', `ai:no:${projectId}`);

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
      'Assalomu alaykum! AI HOME hammom ta’miriga nima kerak va qancha turishini aytib beradi.\n\n' +
        '1. Hammom o‘lchamini yozasiz\n' +
        '2. Ko‘rinishini tanlaysiz yoki tanlashni dasturga topshirasiz\n' +
        '3. PDF katalog olasiz: materiallar, taxminiy narx, do‘konlar, ish tartibi',
      { reply_markup: openButton() },
    );
  });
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
    if (analyse)
      keyboard
        .text(user.aiConsent ? 'Rasm tahlilini o‘chirish' : 'Rasm tahliliga rozilik berish', user.aiConsent ? 'ai:off' : 'ai:on')
        .row();
    keyboard.text('Barcha ma’lumotlarimni o‘chirish', 'wipe:ask');
    await ctx.reply(
      `Saqlanadigan ma’lumotlar: ismingiz, Telegram raqamingiz (ID), xona o‘lchamlari, AI’ga yozgan istagingiz, rasmlarga havola, ariza qoldirgan bo‘lsangiz telefon raqamingiz, fikr yozgan bo‘lsangiz fikringiz, rasm va videolaringiz. AI chatdagi suhbat bazaga yozilmaydi, u faqat telefoningizda turadi.\n\nRasm tahlili (Google Gemini): ${status}.`,
      { reply_markup: keyboard },
    );
  });

  chat.on('message:photo', async (ctx) => {
    const user = await upsertUser(db, ctx.from);
    const project = await photoProject(db, ctx.from.id);
    if (!project) {
      await ctx.reply('Avval xona o‘lchamlarini kiriting, keyin rasm yuboring.', { reply_markup: openButton() });
      return;
    }
    const best = ctx.message.photo.at(-1);
    const total = best ? await addPhoto(db, project.id, best.file_id) : null;
    if (total === null) {
      await ctx.reply(`${named(project)} katalogiga ${MAX_PHOTOS} ta rasm yetarli.`, {
        reply_markup: new InlineKeyboard().text('Rasmlarni almashtirish', `photos:clear:${project.id}`),
      });
      return;
    }
    if (!analyse) {
      await ctx.reply(`Rasm ${named(project)} katalogiga biriktirildi (${total}/${MAX_PHOTOS}).`);
    } else if (user.aiConsent === null) {
      // An album arrives as separate messages; ask only on its first photo.
      if (total === 1)
        await ctx.reply(`Rasm ${named(project)} katalogiga biriktirildi.\n\n${CONSENT_TEXT}`, {
          reply_markup: consentButtons(project.id),
        });
    } else if (user.aiConsent) {
      await ctx.reply(
        `Rasm ${named(project)} katalogiga biriktirildi (${total}/${MAX_PHOTOS}). Yana yuborishingiz yoki tahlilni boshlashingiz mumkin.`,
        {
          reply_markup: new InlineKeyboard().text('Tahlil qilish', `ai:run:${project.id}`),
        },
      );
    } else {
      await ctx.reply(
        `Rasm ${named(project)} katalogiga biriktirildi (${total}/${MAX_PHOTOS}). Tahlil o‘chirilgan, uni /maxfiylik orqali yoqish mumkin.`,
      );
    }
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
  bot.callbackQuery(/^ai:(yes|no|run):([0-9a-f-]{36})$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    const [, action, projectId = ''] = ctx.match;
    // Take the buttons away first, so a second tap does not start a second analysis.
    await ctx.editMessageReplyMarkup().catch(() => undefined);
    const user = await upsertUser(db, ctx.from);
    if (action === 'no') {
      await setAiConsent(db, ctx.from.id, false);
      await ctx.reply('Yaxshi, rasm hech qayerga yuborilmaydi. Fikringiz o‘zgarsa, /maxfiylik buyrug‘ini bosing.');
      return;
    }
    if (action === 'yes') await setAiConsent(db, ctx.from.id, true);
    else if (!user.aiConsent) return;
    await runAnalysis(ctx, ctx.from.id, projectId);
  });
  bot.callbackQuery(/^ai:(on|off)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    await upsertUser(db, ctx.from);
    if (ctx.match[1] === 'on') {
      const project = await photoProject(db, ctx.from.id);
      if (project) {
        await ctx.reply(CONSENT_TEXT, { reply_markup: consentButtons(project.id) });
      } else {
        await ctx.reply('Avval katalog tayyorlang, rasm yuborganingizda rozilik so‘raladi.', { reply_markup: openButton() });
      }
      return;
    }
    await setAiConsent(db, ctx.from.id, false);
    await ctx.reply('Rasm tahlili o‘chirildi.');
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

  chat.on('message', (ctx) =>
    ctx.reply(`${analyse ? 'Savolingizga AI chat javob beradi: narx, material va uyingiz haqida so‘rang. ' : ''}Katalog tayyorlash uchun ilovani oching. Hammom rasmini shu yerga yuborishingiz ham mumkin.`, {
      reply_markup: analyse ? chatButton() : openButton(),
    }),
  );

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
    async sendCatalog(chatId, project, picture) {
      const pdf = await renderPdf(project, picture);
      const level = project.result.levels[project.input.level];
      const caption =
        `Hammom katalogi: ${styleById(project.input.style).name}, ${project.input.length} × ${project.input.width} m\n` +
        `${totalName(level)}: ${formatRange(level.total)}` +
        (level.missingPrices > 0 ? `\nYana ${level.missingPrices} ta material narxi topilmagan, jamiga kirmagan.` : '') +
        (project.result.isDemo ? '\n\nDiqqat: narxlar NAMUNA, haqiqiy emas.' : '') +
        (project.result.labourIsDemo ? '\n\nIsh haqi namuna raqam, ustadan so‘rang.' : '');
      await sendPdf(chatId, pdf, 'hammom-katalogi.pdf', caption);
    },
    async sendHouse(chatId, house, pdf, part) {
      const { storeys, plotWidth, plotLength, yard } = house.input;
      const size = isBuilding(part) ? sized(part, yard?.things?.[part] || undefined) : { w: 0, d: 0 };
      const [what, file] = isBuilding(part)
        ? [`${THINGS[part].name} loyihasi: ${sizeText(size.w, size.d)}`, `${part}-loyihasi.pdf`]
        : part === 'xona' && house.floors[0]?.rooms[0]
          ? [`${house.floors[0].rooms[0].name} loyihasi: ${sizeText(house.floors[0].rooms[0].w, house.floors[0].rooms[0].d)}`, `${ROOM_FILES[house.input.room?.use ?? 'living']}-loyihasi.pdf`]
        : part === 'hovli'
          ? [`Hovli loyihasi katalogi: ${sizeText(plotWidth * 1000, plotLength * 1000)}`, 'hovli-loyihasi.pdf']
          : [`Uy loyihasi katalogi: ${sizeText(house.outerW, house.outerD)}, ${storeys} qavat, ${bedroomCount(house.input)} yotoqxona`, 'uy-loyihasi.pdf'];
      return sendPdf(chatId, pdf, file, `${what}\n\n${part === 'xona' ? 'Bu eskiz. Material va mebel olishdan oldin xonani joyida qayta o‘lchang.' : 'Bu eskiz. Qurilishdan oldin arxitektor va muhandis tasdiqlashi shart.'}`);
    },
  };
}
