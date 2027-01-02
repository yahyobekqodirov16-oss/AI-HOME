/** The talk with the bot: the same AI as in the app's chat, and the work itself done here: drawings, amounts, PDF. */
import { InlineKeyboard, InputFile, InputMediaBuilder, type Context } from 'grammy';
import { CHAT_TEXT, cardOf, wishText, wishedHouse, type ChatAction } from '../../shared/chat.js';
import { LEVEL_NAMES, type Project } from '../../shared/domain.js';
import { sizeText } from '../../shared/drawing.js';
import { totalName } from '../../shared/estimate.js';
import { formatDate, formatNumber, formatRange, formatSom } from '../../shared/format.js';
import { FOR_ENGINEER, quantities } from '../../shared/house-lists.js';
import { bedroomCount, frontOf, makeHouse, type House, type HouseInput } from '../../shared/house-maker.js';
import { plotItems } from '../../shared/system-drawings.js';
import type { Database } from '../db/client.js';
import type { Env } from '../env.js';
import { ApiError } from '../errors.js';
import { addToAlbum, agree, disagree, forget, readAlbum, readTalk, remember, wait, type BotAct, type BotEntry, type BotQuestion } from '../services/bot-talk.js';
import { cityData } from '../services/catalog.js';
import { bathRoom } from '../services/chat-tools.js';
import { MISTAKE_TEXT, PDFS_PER_DAY, catalogMistakes } from '../services/house-pdf.js';
import { lastOrder } from '../services/orders.js';
import { MAX_PHOTOS, addPhoto, createProject, findProject, listProjects, photoProject, toProject } from '../services/projects.js';
import { chatCity, type AnswerChat } from '../services/talk.js';
import { takeQuota } from '../services/usage.js';
import { setAiConsent } from '../services/users.js';
import type { Photo } from '../services/vision.js';
import type { HouseView } from './pictures.js';

export interface TalkDeps {
  env: Env;
  db: Database;
  answer: AnswerChat;
  fetchPhoto: (fileId: string) => Promise<Photo>;
  sendCatalog: (chatId: number, project: Project) => Promise<void>;
  sendHouse: (chatId: number, house: House, pdf: Buffer) => Promise<unknown>;
  notifyAdmins: (text: string) => Promise<void>;
  /** After photos were put into a bathroom catalog. */
  photosAdded: (ctx: Context, project: Project, total: number) => Promise<void>;
  /** How long the other photos of an album are waited for. */
  albumWait?: number;
}

/** Telegram takes 4096 letters in one message. */
const LONGEST = 4000;
/** A photo is looked at again while the talk may still be about it. */
const PHOTO_MEMORY = 6;
const ASK_PLOT = 'Yeringiz eni va uzunligini yozing, qolganini o‘zim tuzaman.\n\nMasalan: 20 × 30 m yer, 2 qavat, 4 yotoqxona.';
const CONSENT =
  'Savolingizga sun’iy intellekt (Google Gemini) javob beradi.\n\n' +
  'Buning uchun yozganingiz, rasmlaringiz, uy va katalog o‘lchamlaringiz Google’ga yuboriladi. Google bepul tarifdagi ma’lumotdan o‘z mahsulotlarini yaxshilashda foydalanadi. Ismingiz yuborilmaydi. Telefon raqam, hujjat va odamlar rasmini yubormang.\n\n' +
  'Suhbat davom etishi uchun oxirgi 12 ta xabar bizda saqlanadi, /yangi buyrug‘i ularni o‘chiradi.\n\nRozimisiz?';

function pieces(text: string): string[] {
  const list: string[] = [];
  let rest = text;
  while (rest.length > LONGEST) {
    const at = rest.lastIndexOf('\n', LONGEST);
    const end = at > LONGEST / 2 ? at : LONGEST;
    list.push(rest.slice(0, end));
    rest = rest.slice(end).trimStart();
  }
  return [...list, rest];
}
const about = (house: House) =>
  `${sizeText(house.outerW, house.outerD)}, ${house.input.storeys} qavat, ${bedroomCount(house.input)} yotoqxona, “${frontOf(house).name}” ko‘rinish`;

export function botTalk({ env, db, answer, fetchPhoto, sendCatalog, sendHouse, notifyAdmins, photosAdded, albumWait = 2500 }: TalkDeps) {
  const idOf = (ctx: Context) => ctx.from?.id ?? 0;
  /** An address of the app, opened at one section. */
  const section = (to: string, more = '') => `${env.APP_URL}/?och=${encodeURIComponent(to)}${more}`;

  /** "Typing" goes out of itself after five seconds. */
  async function busy<T>(ctx: Context, doing: 'typing' | 'upload_photo' | 'upload_document', work: () => Promise<T>): Promise<T> {
    const show = () => void ctx.replyWithChatAction(doing).catch(() => undefined);
    show();
    const timer = setInterval(show, 4500);
    try {
      return await work();
    } finally {
      clearInterval(timer);
    }
  }
  async function say(ctx: Context, text: string, keyboard?: InlineKeyboard): Promise<void> {
    const list = pieces(text);
    for (const [i, part] of list.entries()) await ctx.reply(part, i === list.length - 1 && keyboard ? { reply_markup: keyboard } : {});
  }
  /** What is known to be wrong is said in its own words, the rest is logged by its kind only. */
  async function explain(ctx: Context, error: unknown): Promise<void> {
    if (!(error instanceof ApiError)) console.error('Bot talk failed:', error instanceof Error ? error.name : 'unknown');
    await ctx.reply(error instanceof ApiError ? error.message : 'Hozir bajarib bo‘lmadi. Birozdan keyin qayta urinib ko‘ring.');
  }

  /** The house of the talk, or of the last order from the app. */
  async function houseNow(userId: number, kept: HouseInput | null): Promise<HouseInput | null> {
    if (kept) return kept;
    const order = await lastOrder(db, userId);
    return order && !order.house.room && ['uy', 'interyer', 'eksteryer', 'hovli'].includes(order.part) ? order.house : null;
  }

  type Button = { name: string; act: BotAct } | { name: string; url: string };
  async function keyboardOf(userId: number, buttons: Button[]): Promise<InlineKeyboard | undefined> {
    if (buttons.length === 0) return undefined;
    const ids = await remember(db, userId, { acts: buttons.flatMap((b) => ('act' in b ? [b.act] : [])) });
    return InlineKeyboard.from(buttons.map((b) => ['act' in b ? InlineKeyboard.text(b.name, `ish:${ids.shift()}`) : InlineKeyboard.webApp(b.name, b.url)]));
  }
  const open = (name: string, to: string): Button => ({ name, act: { kind: 'och', name, to } });
  /** What can be done here stays here; the rest opens in the app. */
  function buttonOf(action: ChatAction, hasHouse: boolean): Button {
    if (action.kind !== 'och') return { name: action.name, act: action };
    const card = cardOf(action.to, hasHouse);
    if (card?.card === 'uy' && card.tab === 'olcham') return { name: action.name, url: section(action.to, '&uy=bot') };
    if (card?.card === 'uy' && card.tab === 'ichi') return { name: 'Ichini 3D ko‘rish', url: section('/house/design', '&uy=bot') };
    if (card?.card === 'buyurtma') return { name: 'PDF katalogni olish', act: action };
    if ((card && card.card !== 'royxat' && card.card !== 'pdf') || /^\/projects\/[0-9a-f-]{36}$/.test(action.to)) return { name: action.name, act: action };
    return { name: action.name, url: section(action.to) };
  }
  const houseButtons = (seen: HouseView, before?: HouseInput | null): Button[] => [
    ...(seen === 'reja' ? [] : [open('Xonalar rejasi', '/house/plan')]),
    ...(seen === 'tashqi' ? [] : [open('Tashqi ko‘rinish', '/house/front')]),
    ...(seen === 'hovli' ? [] : [open('Hovli rejasi', '/house/plot')]),
    open('Material miqdori', '/house/materials'),
    open('PDF katalogni olish', '/house/catalog'),
    { name: '3D ko‘rish', url: section('/house/front', '&uy=bot') },
    ...(before !== undefined ? [{ name: 'Oldingi holatga qaytarish', act: { kind: 'qaytar', house: before } } as const] : []),
  ];

  async function showHouse(ctx: Context, house: House, view: HouseView, more?: HouseView): Promise<void> {
    await busy(ctx, 'upload_photo', async () => {
      try {
        // Loaded only when something is drawn.
        const { housePictures } = await import('./pictures.js');
        const list = [...(await housePictures(house, view)), ...(more ? (await housePictures(house, more)).slice(0, 1) : [])];
        const items = list.map((p) => InputMediaBuilder.photo(new InputFile(p.png, 'chizma.png'), { caption: p.name }));
        if (items.length === 1) await ctx.replyWithPhoto(items[0]!.media, { caption: list[0]!.name });
        else await ctx.replyWithMediaGroup(items);
      } catch (error) {
        console.error('House pictures failed:', error instanceof Error ? error.message : 'unknown');
        await ctx.reply('Chizmani rasm qilib yuborib bo‘lmadi. Uni “3D ko‘rish” tugmasi orqali ilovada ko‘ring.');
      }
    });
  }

  /** Photos sent now, or the last ones of the talk. One that cannot be fetched any more is left out. */
  async function photosFor(question: BotQuestion, messages: BotEntry[]): Promise<{ list: string[]; before: boolean } | undefined> {
    const before = question.photos.length === 0;
    const ids = before ? (messages.slice(-PHOTO_MEMORY).findLast((m) => m.photos?.length)?.photos ?? []) : question.photos;
    const got = await Promise.allSettled(ids.map(fetchPhoto));
    const list = got.flatMap((r) => (r.status === 'fulfilled' ? [r.value.base64] : []));
    if (!before && list.length === 0) throw new ApiError(502, 'photo_failed', 'Rasmni Telegram’dan olib bo‘lmadi. Uni qayta yuboring.');
    return list.length ? { list, before } : undefined;
  }

  async function reply(ctx: Context, question: BotQuestion): Promise<void> {
    const userId = idOf(ctx);
    const text = question.text.trim() || 'Rasmga qarab maslahat bering';
    try {
      const talk = await readTalk(db, userId);
      const input = await houseNow(userId, talk.house);
      const projects = await listProjects(db, userId);
      const said = await busy(ctx, 'typing', async () => {
        const photos = await photosFor(question, talk.messages);
        const before: { from: 'men' | 'ai'; text: string }[] = [];
        for (const m of talk.messages) {
          const line = m.photos?.length ? `[Rasm yuborildi] ${m.text}` : m.text;
          const last = before.at(-1);
          // The model takes turns with the customer, and the customer begins.
          if (last?.from === m.from) last.text += `\n${line}`;
          else if (last || m.from === 'men') before.push({ from: m.from, text: line });
        }
        return answer(userId, { messages: [...before, { from: 'men', text }], city: projects[0]?.input.city ?? '', place: '', house: input, parts: [], photo: null, auto: false, consent: true }, { bot: true, ...(photos && { photos }) });
      });

      // A change is done at once: the drawings show it, and one button takes it back.
      const change = said.actions.find((a) => a.kind === 'uy');
      const house = change ? wishedHouse(input, change.wish) : null;
      const entries: BotEntry[] = [{ from: 'men', text, ...(question.photos.length && { photos: question.photos }) }, { from: 'ai', text: said.text }];
      if (house) entries.push({ from: 'ai', text: `[Dastur uyni tuzdi va chizmalarini yubordi: ${about(house)}]` });
      await remember(db, userId, { entries, ...(house && { house: house.input }) });

      let buttons: Button[];
      if (house && change) {
        const view = change.goal ?? (change.wish.front && Object.keys(change.wish).length === 1 ? 'tashqi' : 'reja');
        await showHouse(ctx, house, view, view === 'reja' ? 'tashqi' : undefined);
        buttons = houseButtons(view, input);
      } else buttons = said.actions.filter((a) => a.kind !== 'uy').map((a) => buttonOf(a, Boolean(input)));
      // Photos go into a bathroom catalog only when the talk is about one.
      const project = question.photos.length ? await photoProject(db, userId) : undefined;
      if (project && /hammom|vanna|dush|unitaz|ванн|душ/i.test(`${question.text} ${said.text}`))
        buttons.push({ name: `Rasmni ${formatNumber(project.input.length, 2)} × ${formatNumber(project.input.width, 2)} m hammom katalogiga qo‘shish`, act: { kind: 'rasm', project: project.id, photos: question.photos } });
      const left = said.left <= 3 ? `\n\nBugun yana ${said.left} ta savol qoldi.` : '';
      await say(ctx, said.text + left, await keyboardOf(userId, buttons));
    } catch (error) {
      await explain(ctx, error);
    }
  }

  async function ask(ctx: Context, question: BotQuestion): Promise<void> {
    const userId = idOf(ctx);
    if (question.text.length > CHAT_TEXT) return void (await ctx.reply(`Xabar juda uzun. ${CHAT_TEXT} ta harfdan qisqaroq qilib yozing.`));
    if ((await readTalk(db, userId)).agreedAt) return reply(ctx, question);
    await wait(db, userId, question);
    await askConsent(ctx);
  }

  async function sendMaterials(ctx: Context, house: House): Promise<void> {
    const groups = quantities(house).map((g) => `${g.name}\n${g.lines.map((l) => `• ${l.name}: ${formatNumber(l.value, l.digits)} ${l.unit}${l.packs ? ` (${l.packs})` : ''}`).join('\n')}`);
    await say(ctx, `Uyga ketadigan material\n${about(house)}\n\n${groups.join('\n\n')}\n\n${FOR_ENGINEER}`, await keyboardOf(idOf(ctx), [open('PDF katalogni olish', '/house/catalog')]));
  }
  async function sendPrice(ctx: Context, id: string): Promise<void> {
    const userId = idOf(ctx);
    const data = await cityData(db, await chatCity(db, (await listProjects(db, userId))[0]?.input.city ?? ''));
    const material = data.materials.find((m) => m.id === id);
    if (!material) throw ApiError.notFound('Bu material ro‘yxatdan olib tashlangan.');
    const offers = data.offers.filter((o) => o.materialId === id).sort((a, b) => a.price - b.price).slice(0, 6);
    const lines = offers.map((o) => `• ${formatSom(o.price)}${o.priceFrom ? ' dan' : ''}: ${o.shopName}, ${o.shopCity}${o.shopPhone ? `, ${o.shopPhone}` : ''} (${o.undated ? 'sanasi noma’lum' : formatDate(o.updatedAt)})`);
    await say(
      ctx,
      `${material.name}, ${material.packName}\n\n${lines.length ? lines.join('\n') : 'Narxi topilmagan, do‘kondan so‘rash kerak.'}${offers.some((o) => o.isDemo) ? '\n\nDiqqat: narxlar NAMUNA, haqiqiy emas.' : ''}`,
    );
  }
  async function sendHousePdf(ctx: Context, house: House): Promise<void> {
    const userId = idOf(ctx);
    const wrong = await catalogMistakes(house);
    if (wrong) {
      await notifyAdmins(wrong).catch((error: unknown) => console.error('Check notice failed:', error));
      throw new ApiError(422, 'catalog_mistake', MISTAKE_TEXT);
    }
    if (!(await takeQuota(db, userId, 'pdf', PDFS_PER_DAY))) throw new ApiError(429, 'daily_limit', 'Bugun juda ko‘p PDF yuborildi. Ertaga davom eting.');
    await busy(ctx, 'upload_document', async () => {
      const { renderHousePdf } = await import('../pdf/house.js');
      await sendHouse(userId, house, await renderHousePdf(house));
    });
  }

  async function carryOut(ctx: Context, act: BotAct): Promise<void> {
    const userId = idOf(ctx);
    const input = await houseNow(userId, (await readTalk(db, userId)).house);
    const house = input && makeHouse(input);
    if (act.kind === 'qaytar') {
      const old = act.house && makeHouse(act.house);
      await remember(db, userId, { house: act.house, entries: [{ from: 'ai', text: old ? `[Uy oldingi holatga qaytdi: ${about(old)}]` : '[Uy olib tashlandi]' }] });
      await ctx.reply(old ? `Qaytarildi: ${about(old)}.` : 'Uy olib tashlandi. Yangisi uchun yer o‘lchamini yozing.');
    } else if (act.kind === 'uy') {
      const next = wishedHouse(input, act.wish);
      if (!next) throw ApiError.conflict('does_not_fit', 'Uy keyin o‘zgargan, bu endi sig‘maydi. Qayta so‘rab ko‘ring.');
      await remember(db, userId, { house: next.input });
      await showHouse(ctx, next, 'reja', 'tashqi');
      await say(ctx, `Tayyor: ${wishText(act.wish)}.`, await keyboardOf(userId, houseButtons('reja', input)));
    } else if (act.kind === 'hammom') {
      const city = await chatCity(db, (await listProjects(db, userId))[0]?.input.city ?? '');
      const room = bathRoom(act.bath, city);
      if (!room.success) throw ApiError.badRequest('invalid_input', room.error.issues[0]?.message ?? 'O‘lcham noto‘g‘ri');
      if (!(await takeQuota(db, userId, 'catalog', env.DAILY_CATALOG_LIMIT))) throw new ApiError(429, 'daily_limit', `Bir kunda ${env.DAILY_CATALOG_LIMIT} ta hammom katalogi tuzish mumkin. Ertaga davom eting.`);
      await busy(ctx, 'upload_document', async () => {
        const project = await createProject(db, userId, room.data);
        await sendCatalog(userId, project);
        const level = project.result.levels[project.input.level];
        await remember(db, userId, { entries: [{ from: 'ai', text: `[Hammom katalogi PDF yuborildi: ${LEVEL_NAMES[project.input.level]}, ${totalName(level)} ${formatRange(level.total)}]` }] });
      });
    } else if (act.kind === 'rasm') {
      const project = await findProject(db, act.project, userId);
      if (!project) throw ApiError.notFound('Bu katalog o‘chirilgan.');
      let total: number | null = null;
      for (const photo of act.photos.filter((x) => !project.photoFileIds.includes(x))) total = (await addPhoto(db, project.id, photo)) ?? total;
      if (total === null) await ctx.reply(project.photoFileIds.length >= MAX_PHOTOS ? `Bu katalogda ${MAX_PHOTOS} ta rasm bor, bu yetarli.` : 'Bu rasm katalogda bor.');
      else await photosAdded(ctx, toProject(project), total);
    } else if (act.kind === 'pdf') {
      if (!house) return void (await ctx.reply(ASK_PLOT));
      await sendHousePdf(ctx, house);
    } else {
      const bath = /^\/projects\/([0-9a-f-]{36})$/.exec(act.to)?.[1];
      if (bath) {
        const project = await findProject(db, bath, userId);
        if (!project) throw ApiError.notFound('Bu katalog o‘chirilgan.');
        if (!(await takeQuota(db, userId, 'pdf', PDFS_PER_DAY))) throw new ApiError(429, 'daily_limit', 'Bugun juda ko‘p PDF yuborildi. Ertaga davom eting.');
        return busy(ctx, 'upload_document', () => sendCatalog(userId, toProject(project)));
      }
      const card = cardOf(act.to, Boolean(house));
      if (card?.card === 'narx') return sendPrice(ctx, card.id);
      if (card?.card === 'ishlar') return mine(ctx);
      if (!house || !card || card.card === 'boshlash') return void (await ctx.reply(ASK_PLOT));
      if (card.card === 'miqdor') return sendMaterials(ctx, house);
      if (card.card === 'buyurtma') return sendHousePdf(ctx, house);
      if (card.card !== 'uy') return void (await ctx.reply('Bu ilovada ochiladi.', { reply_markup: new InlineKeyboard().webApp('Ilovada ochish', section(act.to)) }));
      const view = card.tab === 'ichi' || card.tab === 'olcham' ? 'reja' : card.tab;
      await showHouse(ctx, house, view);
      const key = view === 'hovli' ? `\n\n${plotItems(house).map((i) => `${i.n}. ${i.name}: ${i.size}`).join('\n')}` : '';
      await say(ctx, `${about(house)}${key}\n\nO‘zgartirish uchun shunchaki yozing, masalan: “milliy ko‘rinish qil” yoki “yana bitta yotoqxona qo‘sh”.`, await keyboardOf(userId, houseButtons(view)));
    }
  }

  /** The house and the finished catalogs of the customer. */
  async function mine(ctx: Context): Promise<void> {
    const userId = idOf(ctx);
    const input = await houseNow(userId, (await readTalk(db, userId)).house);
    const house = input && makeHouse(input);
    const projects = (await listProjects(db, userId)).slice(0, 5);
    if (!house && projects.length === 0) return void (await ctx.reply(`Hali ishingiz yo‘q. ${ASK_PLOT}`));
    const baths = projects.map((p) => open(`Hammom ${formatNumber(p.input.length, 2)} × ${formatNumber(p.input.width, 2)} m, PDF`, `/projects/${p.id}`));
    await say(ctx, `Ishlaringiz${house ? `\n\nUy: ${about(house)}` : ''}${projects.length ? `\n\nHammom kataloglari: ${projects.length} ta` : ''}`, await keyboardOf(userId, [...(house ? [open('Xonalar rejasi', '/house/plan'), ...houseButtons('reja')] : []), ...baths]));
  }

  const askConsent = (ctx: Context) => ctx.reply(CONSENT, { reply_markup: new InlineKeyboard().text('Roziman', 'suhbat:ha').text('Yo‘q', 'suhbat:yoq') });

  return {
    ask,
    askConsent,
    /** An album comes as separate messages; the first of them answers for all. */
    async photo(ctx: Context, photo: string, caption: string, album: string | undefined): Promise<void> {
      if (!album) return ask(ctx, { text: caption, photos: [photo] });
      if (!(await addToAlbum(db, idOf(ctx), album, photo, caption))) return;
      await new Promise((done) => setTimeout(done, albumWait));
      const all = await readAlbum(db, idOf(ctx));
      await ask(ctx, all?.id === album ? { text: all.text, photos: all.photos } : { text: caption, photos: [photo] });
    },
    async consent(ctx: Context, yes: boolean): Promise<void> {
      await setAiConsent(db, idOf(ctx), yes);
      if (!yes) {
        await disagree(db, idOf(ctx));
        return void (await ctx.reply('Yaxshi, hech narsa yuborilmaydi. Uy, narx va kataloglarni ilovada AI’siz ham ko‘rasiz. Fikringiz o‘zgarsa, savolingizni yozing.', { reply_markup: new InlineKeyboard().webApp('Ilovani ochish', env.APP_URL) }));
      }
      const waiting = await agree(db, idOf(ctx));
      if (waiting) await reply(ctx, waiting);
      else await ctx.reply('Rahmat. Savolingizni yozing yoki uy, hovli, xona rasmini yuboring.');
    },
    async press(ctx: Context, id: string): Promise<void> {
      const act = (await readTalk(db, idOf(ctx))).acts.find((a) => a.id === id)?.act;
      if (!act) return void (await ctx.reply('Bu tugma eskirgan. Kerakli narsani yozib so‘rang.'));
      await carryOut(ctx, act).catch((error: unknown) => explain(ctx, error));
    },
    mine,
    async fresh(ctx: Context): Promise<void> {
      await forget(db, idOf(ctx));
      await ctx.reply('Yangi suhbat boshlandi, oldingi xabarlar o‘chirildi. Uyingiz va kataloglaringiz joyida. Nima qilamiz?');
    },
  };
}
