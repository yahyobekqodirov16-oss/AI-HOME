import { zValidator } from '@hono/zod-validator';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { createMiddleware } from 'hono/factory';
import { HTTPException } from 'hono/http-exception';
import { timingSafeEqual } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import type { Update } from 'grammy/types';
import { z } from 'zod';
import {
  aiDesignInput,
  labourInput,
  houseCatalogInput,
  pdfInput,
  storyInput,
  storyPhotoInput,
  STORY_STATUSES,
  leadInput,
  priceImport,
  priceInput,
  projectInput,
  shopInput,
  LABOUR_ROLES,
  LEAD_STATUSES,
  LEVELS,
  type AdminData,
  type AiDesign,
  type AppConfig,
  ORDER_STATUS_NAMES,
  type SessionUser,
  type WebLogin,
} from '../shared/domain.js';
import { validateInitData } from './auth/init-data.js';
import { signSession, verifySession } from './auth/jwt.js';
import type { AppBot } from './bot/bot.js';
import type { Database } from './db/client.js';
import { labourRates, materials, prices, shops } from './db/schema.js';
import type { Env } from './env.js';
import { ApiError, errorResponse } from './errors.js';
import { ApiError as GeminiError } from '@google/genai';
import { chatInput, type ChatAnswer } from '../shared/chat.js';
import type { Chat } from './services/chat.js';
import { estimate } from '../shared/estimate.js';
import { cityData, listCities, listLabour, listMaterials, listOffers } from './services/catalog.js';
import { composeDesign, ruleChoice, type Choice, type ChooseDesign } from './services/design.js';
import { createLead, leadProject, listLeads, setLeadStatus } from './services/leads.js';
import {
  choosePhotoProject,
  createProject,
  deleteProject,
  findProject,
  isOutdated,
  listProjects,
  setLevel,
  toProject,
  updateProject,
} from './services/projects.js';
import { adminStats } from './services/stats.js';
import {
  MAX_OWN_STORIES,
  addStoryFile,
  allStories,
  canEditStory,
  chooseVideoStory,
  createStory,
  deleteStory,
  deleteStoryFile,
  findFile,
  homeData,
  isMediaKey,
  ownStories,
  setStoryStatus,
} from './services/stories.js';
import { makeHouse, type House } from '../shared/house-maker.js';
import { cancelOrder, createOrder, finishOrder, lastOrder, orderFile, ownOrders, listOrders, nextJob, repeatOrder, savePicture, skipPicture } from './services/orders.js';
import { adminLimits, customerPage, listCustomers } from './services/customers.js';
import { takeQuota, usedToday } from './services/usage.js';
import { findUser, upsertUser, type UserRow } from './services/users.js';
import { finishLogin, startLogin } from './services/web-login.js';

export interface AppDeps {
  env: Env;
  db: Database;
  bot: AppBot;
  /** null without a Gemini key: simple rules choose instead. */
  design?: ChooseDesign | null;
  /** null without a Gemini key: then there is no chat. */
  chat?: Chat | null;
  /** Lets work finish after the response is sent (waitUntil on Vercel). */
  defer: (work: Promise<unknown>) => void;
}
type Bindings = { Variables: { userId: number } };

/** On the web nothing signs the customer in again by itself, so that session lasts longer. */
const WEB_SESSION_SECONDS = 30 * 86_400;
const RECALCULATIONS_PER_DAY = 30;
const PDF_HEADERS = { 'Content-Type': 'application/pdf', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
/** Sent to the bot or opened in the app. */
const PDFS_PER_DAY = 20;
const LEADS_PER_DAY = 3;
const PICTURE_NAME = /^[\p{L}\d_-]{1,40}$/u;
/** Safari plays a video only in ranges, and a function may not answer with more than 4.5 MB at once. */
const VIDEO_CHUNK = 3 * 1024 * 1024;

function sameSecret(a: string | undefined, b: string): boolean {
  const x = Buffer.from(a ?? '');
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Validates and answers with the first problem as readable text. */
const check = <T extends z.ZodType, K extends 'json' | 'param' | 'query'>(target: K, schema: T) =>
  zValidator(target, schema, (result) => {
    if (!result.success) {
      throw ApiError.badRequest('invalid_input', result.error.issues[0]?.message ?? 'Ma’lumot noto‘g‘ri');
    }
  });
const idParam = z.object({ id: z.uuid('Bunday loyiha topilmadi') });

/** Sample cities are only for trying the app out, so they go away once a real one exists. */
const customerCities = (cities: AppConfig['cities']) =>
  cities.some((x) => !x.isDemo) ? cities.filter((x) => !x.isDemo) : cities;
/** A price typed in by an admin no longer is the one from the web page. */
const NO_SOURCE = { product: '', note: '', sourceUrl: '', priceFrom: false, undated: false };

export function createApp({ env, db, bot, design = null, chat = null, defer }: AppDeps) {
  const app = new Hono<Bindings>().basePath('/api');
  const isAdmin = (id: number) => env.ADMIN_TELEGRAM_IDS.includes(id);
  const sessionUser = (row: UserRow): SessionUser => ({ telegramId: row.telegramId, firstName: row.firstName, isAdmin: isAdmin(row.telegramId) });

  app.onError((error, c) => {
    if (error instanceof ApiError) return errorResponse(c, error);
    if (error instanceof HTTPException && error.status < 500) {
      return errorResponse(c, new ApiError(error.status, 'bad_request', 'So‘rov noto‘g‘ri'));
    }
    // Foreign key: the user deleted their data while the app was still open.
    if ((error.cause as { code?: string } | undefined)?.code === '23503') {
      return errorResponse(c, ApiError.unauthorized('Ilovani Telegram ichidan qayta oching'));
    }
    console.error('Request failed:', c.req.method, c.req.path, error);
    return errorResponse(c, new ApiError(500, 'internal', 'Xatolik yuz berdi. Birozdan keyin qayta urinib ko‘ring.'));
  });
  app.notFound((c) => errorResponse(c, ApiError.notFound('Topilmadi')));
  const limit = (kilobytes: number) =>
    bodyLimit({
      maxSize: kilobytes * 1024,
      onError: (c) => errorResponse(c, new ApiError(413, 'too_large', 'So‘rov juda katta')),
    });
  // Vercel takes at most 4.5 MB.
  const [small, withPhoto, withAlbum] = [limit(512), limit(1700), limit(4300)];
  app.use((c, next) => (c.req.path.includes('/worker/') ? withAlbum : /\/(photos|pdf|design|chat)$/.test(c.req.path) ? withPhoto : small)(c, next));

  const catalogLimit = () =>
    new ApiError(
      429,
      'daily_limit',
      `Bir kunda ${env.DAILY_CATALOG_LIMIT} ta katalog tayyorlash mumkin. Ertaga davom eting yoki tayyor katalogni o‘zgartiring.`,
    );

  const auth = createMiddleware<Bindings>(async (c, next) => {
    const token = c.req.header('Authorization')?.replace(/^Bearer /, '');
    try {
      c.set('userId', await verifySession(token ?? '', env.JWT_SECRET));
    } catch {
      throw ApiError.unauthorized('Ilovani Telegram ichidan qayta oching');
    }
    await next();
  });
  const admin = createMiddleware<Bindings>(async (c, next) => {
    if (!isAdmin(c.get('userId'))) throw ApiError.forbidden('Bu bo‘lim faqat admin uchun');
    await next();
  });

  app.get('/health', async (c) => {
    await db.execute(sql`select 1`);
    return c.json({ ok: true });
  });

  app.post('/telegram', async (c) => {
    if (!sameSecret(c.req.header('X-Telegram-Bot-Api-Secret-Token'), env.TELEGRAM_WEBHOOK_SECRET)) {
      throw ApiError.unauthorized();
    }
    const update = await c.req.json<Update>();
    // Telegram repeats an update that is answered slowly, so answer first.
    defer(bot.handle(update).catch((error: unknown) => console.error('Update failed:', update.update_id, error)));
    return c.json({ ok: true });
  });

  app.post('/auth', check('json', z.object({ initData: z.string().max(8192) })), async (c) => {
    const result = validateInitData(c.req.valid('json').initData, env.BOT_TOKEN, {
      maxAgeSeconds: env.INITDATA_MAX_AGE_SECONDS,
    });
    if (!result.ok || !result.data.user) {
      // Only the reason: the data itself is personal.
      console.warn('Sign-in rejected:', result.ok ? 'no-user' : result.error.code);
      throw ApiError.unauthorized('Ilovani Telegram ichidan qayta oching');
    }
    const row = await upsertUser(db, result.data.user, result.data.startParam);
    return c.json({ token: await signSession(row.telegramId, env.JWT_SECRET, env.JWT_TTL_SECONDS), user: sessionUser(row) });
  });

  // Outside Telegram: the page shows a code, the customer confirms it in the bot, the page then gets its session.
  app.post('/auth/web', async (c) => {
    const login = await startLogin(db);
    if (!login) throw new ApiError(429, 'busy', 'Hozir juda ko‘p odam kirmoqda. Birozdan keyin urinib ko‘ring.');
    return c.json({ ...login, botUsername: await bot.username() } satisfies WebLogin, 201);
  });
  app.post('/auth/web/check', check('json', z.object({ id: z.uuid(), secret: z.string().max(100) })), async (c) => {
    const { id, secret } = c.req.valid('json');
    const who = await finishLogin(db, id, secret);
    if (who === 'waiting') return c.json({ waiting: true });
    const row = who === 'gone' ? undefined : await findUser(db, who);
    if (!row) throw new ApiError(410, 'login_gone', 'Bu kod eskirdi yoki kirish bekor qilindi.');
    // An admin's session opens customers' phone numbers, so it stays short.
    const seconds = isAdmin(row.telegramId) ? env.JWT_TTL_SECONDS : WEB_SESSION_SECONDS;
    return c.json({ token: await signSession(row.telegramId, env.JWT_SECRET, seconds), user: sessionUser(row) });
  });
  app.get('/me', auth, async (c) => {
    const row = await findUser(db, c.get('userId'));
    if (!row) throw ApiError.unauthorized('Qayta kiring');
    return c.json(sessionUser(row));
  });

  // The next three show nothing personal, so the web page opens them before anybody signs in.
  app.get('/config', async (c) => {
    const config: AppConfig = {
      cities: customerCities(await listCities(db)),
      aiEnabled: bot.aiEnabled,
      botUsername: await bot.username().catch(() => ''),
    };
    return c.json(config);
  });

  app.get('/home', async (c) => c.json(await homeData(db, env.ADMIN_TELEGRAM_IDS, env.JWT_SECRET)));
  app.get('/materials', async (c) => {
    const cities = await listCities(db);
    const city = customerCities(cities).find((x) => x.name === c.req.query('city')) ?? customerCities(cities)[0];
    return c.json(await cityData(db, city?.name ?? ''));
  });

  app.post('/design', auth, check('json', aiDesignInput), async (c) => {
    const userId = c.get('userId');
    const wish = c.req.valid('json');
    const data = await cityData(db, wish.city);
    if (data.offers.length === 0) throw ApiError.badRequest('unknown_city', 'Bu shahar uchun hozircha narxlar yo‘q');
    if (!(await takeQuota(db, userId, 'catalog', env.DAILY_CATALOG_LIMIT))) throw catalogLimit();
    let choice: Choice | null = null;
    if (design && wish.consent && (await takeQuota(db, userId, 'ai', env.DAILY_AI_LIMIT))) {
      choice = await design(wish).catch((error: unknown) => {
        // Not the message: it can repeat what the customer wrote.
        console.error('AI design failed:', error instanceof Error ? error.name : 'unknown');
        return null;
      });
    }
    const by: AiDesign['by'] = choice ? 'gemini' : 'qoida';
    const now = new Date();
    const made = composeDesign(wish, choice ?? ruleChoice(wish.wish), by, (input) => estimate(input, data, now));
    return c.json(await createProject(db, userId, projectInput.parse(made.input), made.design), 201);
  });

  app.post('/chat', auth, check('json', chatInput), async (c) => {
    const userId = c.get('userId');
    const asked = c.req.valid('json');
    if (!chat) throw new ApiError(503, 'ai_off', 'AI xizmati hozir ulanmagan.');
    if (!(await takeQuota(db, userId, 'chat', env.DAILY_CHAT_LIMIT))) {
      throw new ApiError(429, 'daily_limit', `Bir kunda ${env.DAILY_CHAT_LIMIT} ta savol berish mumkin. Ertaga davom eting yoki “Yordam so‘rash” orqali odamga yozing.`);
    }
    const cities = customerCities(await listCities(db));
    const city = (cities.find((x) => x.name === asked.city) ?? cities[0])?.name ?? '';
    const [data, projects, order, used] = await Promise.all([
      cityData(db, city),
      listProjects(db, userId),
      lastOrder(db, userId),
      usedToday(db, userId, 'chat'),
    ]);
    const now = new Date();
    try {
      const answer = await chat(asked, { data, city, projects, now, order: order ? `${ORDER_STATUS_NAMES[order.status]}, ${order.drawn} / ${order.pictures} rasm chizilgan` : '' });
      return c.json({ ...answer, left: Math.max(0, env.DAILY_CHAT_LIMIT - used) } satisfies ChatAnswer);
    } catch (error) {
      // Not the message: it can repeat what the customer wrote.
      console.error('AI chat failed:', error instanceof Error ? error.name : 'unknown', error instanceof GeminiError ? error.status : '');
      throw error instanceof GeminiError && error.status === 429
        ? new ApiError(503, 'ai_busy', 'AI’ning bugungi bepul limiti tugadi. Birozdan keyin yoki ertaga urinib ko‘ring.')
        : new ApiError(502, 'ai_failed', 'AI javob bermadi. Birozdan keyin qayta yuboring.');
    }
  });

  app.get('/projects', auth, async (c) => c.json(await listProjects(db, c.get('userId'))));
  app.post('/projects', auth, check('json', projectInput), async (c) => {
    const input = c.req.valid('json');
    if (!(await listCities(db)).some((x) => x.name === input.city)) {
      throw ApiError.badRequest('unknown_city', 'Bu shahar uchun hozircha narxlar yo‘q');
    }
    if (!(await takeQuota(db, c.get('userId'), 'catalog', env.DAILY_CATALOG_LIMIT))) throw catalogLimit();
    return c.json(await createProject(db, c.get('userId'), input), 201);
  });
  app.get('/projects/:id', auth, check('param', idParam), async (c) => {
    const row = await findProject(db, c.req.valid('param').id, c.get('userId'));
    if (!row) throw ApiError.notFound('Bunday loyiha topilmadi');
    const project = toProject(row);
    return c.json({ ...project, outdated: await isOutdated(db, project) });
  });
  app.put('/projects/:id', auth, check('param', idParam), check('json', projectInput), async (c) => {
    if (!(await takeQuota(db, c.get('userId'), 'recalculate', RECALCULATIONS_PER_DAY))) {
      throw new ApiError(429, 'daily_limit', 'Bugun juda ko‘p qayta hisoblandi. Ertaga davom eting.');
    }
    const project = await updateProject(db, c.req.valid('param').id, c.get('userId'), c.req.valid('json'));
    if (!project) throw ApiError.notFound('Bunday loyiha topilmadi');
    return c.json(project);
  });
  app.post('/projects/:id/photo-target', auth, check('param', idParam), async (c) => {
    if (!(await choosePhotoProject(db, c.req.valid('param').id, c.get('userId'))))
      throw ApiError.notFound('Bunday loyiha topilmadi');
    return c.json({ ok: true });
  });
  app.put('/projects/:id/level', auth, check('param', idParam), check('json', z.object({ level: z.enum(LEVELS) })), async (c) => {
    if (!(await setLevel(db, c.req.valid('param').id, c.get('userId'), c.req.valid('json').level)))
      throw ApiError.notFound('Bunday loyiha topilmadi');
    return c.json({ ok: true });
  });
  app.delete('/projects/:id', auth, check('param', idParam), async (c) => {
    if (!(await deleteProject(db, c.req.valid('param').id, c.get('userId')))) throw ApiError.notFound('Bunday loyiha topilmadi');
    return c.body(null, 204);
  });
  app.post('/projects/:id/pdf', auth, check('param', idParam), check('json', pdfInput), async (c) => {
    const row = await findProject(db, c.req.valid('param').id, c.get('userId'));
    if (!row) throw ApiError.notFound('Bunday loyiha topilmadi');
    if (!(await takeQuota(db, c.get('userId'), 'pdf', PDFS_PER_DAY))) {
      throw new ApiError(429, 'daily_limit', 'Bugun juda ko‘p PDF yuborildi. Ertaga davom eting.');
    }
    const { picture } = c.req.valid('json');
    await bot.sendCatalog(c.get('userId'), toProject(row), picture);
    return c.json({ ok: true });
  });

  /** The house is looked through before anything is drawn: nobody should wait a day for a catalog that cannot go out. */
  const refuseMistakes = async (house: House) => {
    const { mistakes } = await import('../shared/house-check.js');
    const wrong = mistakes(house);
    if (!wrong.length) return;
    console.error('Catalog check failed:', JSON.stringify(house.input), wrong.join(' | '));
    defer(
      bot
        .notifyAdmins(`Katalog tekshiruvdan o‘tmadi, mijozga yuborilmadi.\n${wrong.join('\n')}\n${JSON.stringify(house.input)}`)
        .catch((error: unknown) => console.error('Check notice failed:', error)),
    );
    throw new ApiError(422, 'catalog_mistake', 'Bu uyning hisobida xato topildi, shuning uchun katalog chiqarilmadi. Xabar bizga yetdi, tuzatamiz.');
  };
  const pdfAnswer = (pdf: Uint8Array) =>
    // A stream may be larger than the 4.5 MB of a plain answer.
    new Response(
      new ReadableStream<Uint8Array>({
        start(out) {
          for (let i = 0; i < pdf.length; i += 65_536) out.enqueue(pdf.subarray(i, i + 65_536));
          out.close();
        },
      }),
      { headers: PDF_HEADERS },
    );
  const pdfQuota = async (userId: number) => {
    if (!(await takeQuota(db, userId, 'pdf', PDFS_PER_DAY))) throw new ApiError(429, 'daily_limit', 'Bugun juda ko‘p PDF ochildi. Ertaga davom eting.');
  };
  /** The same PDFs inside the app, for reading without leaving it. */
  app.post('/houses/drawings', auth, check('json', houseCatalogInput), async (c) => {
    const { house: answers, part } = c.req.valid('json');
    const house = makeHouse(answers);
    if (!house) throw ApiError.badRequest('does_not_fit', 'Bunday uy bu yerga sig‘maydi');
    await refuseMistakes(house);
    await pdfQuota(c.get('userId'));
    const { renderHousePdf } = await import('./pdf/house.js');
    return pdfAnswer(await renderHousePdf(house, {}, part));
  });
  app.get('/projects/:id/file', auth, check('param', idParam), async (c) => {
    const row = await findProject(db, c.req.valid('param').id, c.get('userId'));
    if (!row) throw ApiError.notFound('Bunday loyiha topilmadi');
    await pdfQuota(c.get('userId'));
    const { renderCatalogPdf } = await import('./pdf/catalog.js');
    return pdfAnswer(await renderCatalogPdf(toProject(row)));
  });
  app.get('/houses/orders', auth, async (c) => c.json(await ownOrders(db, c.get('userId'))));
  app.get('/houses/orders/:id/file', auth, check('param', idParam), async (c) => {
    const fileId = await orderFile(db, c.get('userId'), c.req.valid('param').id);
    if (!fileId) throw ApiError.notFound('Bu PDF ilovada ochilmaydi, uni botdan oching');
    const file = await bot.openFile(fileId).catch(() => null);
    if (!file?.ok || !file.body) throw new ApiError(502, 'file_unavailable', 'PDF hozir ochilmadi. U botda ham turibdi.');
    return new Response(file.body, { headers: PDF_HEADERS });
  });
  /** Only the drawings, at once. */
  app.post('/houses/pdf', auth, check('json', houseCatalogInput), async (c) => {
    const { house: answers, part } = c.req.valid('json');
    const house = makeHouse(answers);
    if (!house) throw ApiError.badRequest('does_not_fit', 'Bunday uy bu yerga sig‘maydi');
    await refuseMistakes(house);
    if (!(await takeQuota(db, c.get('userId'), 'pdf', PDFS_PER_DAY))) {
      throw new ApiError(429, 'daily_limit', 'Bugun juda ko‘p PDF yuborildi. Ertaga davom eting.');
    }
    const { renderHousePdf } = await import('./pdf/house.js');
    await bot.sendHouse(c.get('userId'), house, await renderHousePdf(house, {}, part), part);
    return c.json({ ok: true });
  });
  /** The whole catalog with renders: another computer draws them, the PDF comes to the chat later. */
  app.post('/houses/orders', auth, check('json', houseCatalogInput), async (c) => {
    const { house: answers, part } = c.req.valid('json');
    const userId = c.get('userId');
    const house = makeHouse(answers);
    if (!house) throw ApiError.badRequest('does_not_fit', 'Bunday uy bu yerga sig‘maydi');
    await refuseMistakes(house);
    if (!(await takeQuota(db, userId, 'pdf', PDFS_PER_DAY))) {
      throw new ApiError(429, 'daily_limit', 'Bugun juda ko‘p buyurtma berildi. Ertaga davom eting.');
    }
    if (!(await createOrder(db, userId, house, part))) throw ApiError.conflict('order_open', 'Bitta buyurtmangiz tayyorlanmoqda. U kelgach yangisini bering yoki uni bekor qiling.');
    defer(bot.notifyAdmins('Yangi katalog buyurtmasi keldi. Kompyuterda “Boshlash” dasturi yoqilgan bo‘lsa, rasmlarni o‘zi chizadi.').catch((error: unknown) => console.error('Order notice failed:', error)));
    return c.json(await lastOrder(db, userId), 201);
  });
  app.get('/houses/orders/last', auth, async (c) => c.json(await lastOrder(db, c.get('userId'))));
  app.delete('/houses/orders/:id', auth, check('param', idParam), async (c) => {
    if (!(await cancelOrder(db, c.get('userId'), c.req.valid('param').id))) throw ApiError.notFound('Bunday buyurtma topilmadi');
    return c.body(null, 204);
  });

  // The computer that draws. It asks for work, so it needs no address of its own.
  const worker = createMiddleware<Bindings>(async (c, next) => {
    if (!sameSecret(c.req.header('X-Worker-Key'), env.WORKER_KEY)) throw ApiError.unauthorized('Kalit noto‘g‘ri');
    await next();
  });
  const picture = z.object({ id: z.uuid(), name: z.string().regex(PICTURE_NAME) });
  app.post('/worker/next', worker, async (c) => {
    const job = await nextJob(db, { restart: c.req.query('restart') === '1' });
    if (!job) return c.body(null, 204);
    if (job.kind === 'finish') return c.json(job);
    const { make, ...rest } = job;
    const { scene, shots } = await make();
    const body = gzipSync(JSON.stringify({ ...rest, scene_data: scene, shots }));
    // A stream may be larger than the 4.5 MB of a plain answer.
    const pieces = new ReadableStream<Uint8Array>({
      start(out) {
        for (let i = 0; i < body.length; i += 65_536) out.enqueue(body.subarray(i, i + 65_536));
        out.close();
      },
    });
    return new Response(pieces, { headers: { 'Content-Type': 'application/gzip', 'Cache-Control': 'no-store' } });
  });
  app.put('/worker/orders/:id/:name', worker, check('param', picture), async (c) => {
    const { id, name } = c.req.valid('param');
    const data = Buffer.from(await c.req.arrayBuffer());
    if (data[0] !== 0xff || data[1] !== 0xd8) throw ApiError.badRequest('bad_picture', 'JPEG kerak');
    // The customer may have cancelled meanwhile.
    return c.json({ kept: await savePicture(db, id, name, data) });
  });
  app.delete('/worker/orders/:id/:name', worker, check('param', picture), async (c) => {
    const { id, name } = c.req.valid('param');
    return c.json({ skipped: await skipPicture(db, id, name) });
  });
  app.post('/worker/orders/:id/finish', worker, check('param', idParam), async (c) => {
    const { id } = c.req.valid('param');
    const end = await finishOrder(db, id, (userId, house, pdf, part) => bot.sendHouse(userId, house, pdf, part));
    if (end === 'failed')
      defer(
        bot
          .notifyAdmins(`Katalog buyurtmasi ${id.slice(0, 8)} mijozga yuborilmadi: rasmlari chiqmagan, hisobi mos kelmagan yoki mijoz botni to‘xtatgan.`)
          .catch((error: unknown) => console.error('Order notice failed:', error)),
      );
    return c.json({ sent: end === 'sent', again: end === 'again' });
  });

  app.post('/projects/:id/lead', auth, check('param', idParam), check('json', leadInput), async (c) => {
    const userId = c.get('userId');
    const row = await findProject(db, c.req.valid('param').id, userId);
    if (!row) throw ApiError.notFound('Bunday loyiha topilmadi');
    if (!(await takeQuota(db, userId, 'lead', LEADS_PER_DAY))) {
      throw new ApiError(429, 'daily_limit', 'Arizangiz qabul qilingan. Tez orada bog‘lanamiz.');
    }
    const input = c.req.valid('json');
    await createLead(db, userId, row.id, input);
    // The request is saved already, so a Telegram failure must not be shown to the customer.
    defer(bot.notifyLead(toProject(row), input).catch((error: unknown) => console.error('Lead notice failed:', error)));
    return c.json({ ok: true }, 201);
  });

  app.post('/lead', auth, check('json', leadInput), async (c) => {
    const userId = c.get('userId');
    if (!(await takeQuota(db, userId, 'lead', LEADS_PER_DAY))) {
      throw new ApiError(429, 'daily_limit', 'Arizangiz qabul qilingan. Tez orada bog‘lanamiz.');
    }
    const input = c.req.valid('json');
    await createLead(db, userId, null, input);
    defer(bot.notifyLead(null, input).catch((error: unknown) => console.error('Lead notice failed:', error)));
    return c.json({ ok: true }, 201);
  });

  const noStory = () => ApiError.notFound('Bunday fikr topilmadi');
  const editStory = createMiddleware<Bindings>(async (c, next) => {
    const id = z.uuid().safeParse(c.req.param('id'));
    const userId = c.get('userId');
    if (!id.success || !(await canEditStory(db, id.data, userId, isAdmin(userId)))) throw noStory();
    await next();
  });
  app.get('/stories/mine', auth, async (c) => c.json(await ownStories(db, c.get('userId'), env.JWT_SECRET)));
  app.post('/stories', auth, check('json', storyInput), async (c) => {
    const userId = c.get('userId');
    const input = c.req.valid('json');
    const id = await createStory(db, userId, input, isAdmin(userId));
    if (!id) throw new ApiError(429, 'story_limit', `Bir kishi ko‘pi bilan ${MAX_OWN_STORIES} ta fikr yoza oladi.`);
    if (!isAdmin(userId)) {
      const notice = `Yangi fikr keldi\n\n${input.name}, ${input.city}\n${input.text}\n\nKo‘rib chiqish: Boshqaruv, Mijozlar fikri.`;
      defer(bot.notifyAdmins(notice).catch((error: unknown) => console.error('Story notice failed:', error)));
    }
    return c.json({ id }, 201);
  });
  app.post('/stories/:id/photos', auth, editStory, check('param', idParam), check('json', storyPhotoInput), async (c) => {
    const { stage, photo } = c.req.valid('json');
    const data = Buffer.from(photo.slice(photo.indexOf(',') + 1), 'base64');
    if (data[0] !== 0xff || data[1] !== 0xd8) throw ApiError.badRequest('bad_photo', 'Rasm o‘qilmadi, boshqasini tanlang');
    const added = await addStoryFile(db, c.req.valid('param').id, { kind: 'rasm', stage, data }, isAdmin(c.get('userId')));
    if (!added) throw ApiError.badRequest('enough_photos', 'Rasmlar yetarli, avval bittasini o‘chiring');
    return c.json({ ok: true }, 201);
  });
  app.post('/stories/:id/video-target', auth, check('param', idParam), async (c) => {
    if (!(await chooseVideoStory(db, c.req.valid('param').id, c.get('userId')))) throw noStory();
    return c.json({ ok: true });
  });
  app.delete('/stories/:id', auth, editStory, check('param', idParam), async (c) => {
    await deleteStory(db, c.req.valid('param').id);
    return c.body(null, 204);
  });
  app.delete(
    '/stories/:id/media/:file',
    auth,
    editStory,
    check('param', z.object({ id: z.uuid(), file: z.uuid() })),
    async (c) => {
      const { id, file } = c.req.valid('param');
      await deleteStoryFile(db, id, file);
      return c.body(null, 204);
    },
  );
  app.get('/media/:id', check('param', idParam), async (c) => {
    const { id } = c.req.valid('param');
    const file = isMediaKey(id, c.req.query('k'), env.JWT_SECRET) ? await findFile(db, id) : undefined;
    if (!file) throw ApiError.notFound('Topilmadi');
    // Only approved files may stay in the shared cache, and not for long: permission can be taken back.
    c.header('Cache-Control', file.status === 'chiqdi' ? 'public, max-age=3600, s-maxage=3600' : 'private, no-store');
    c.header('X-Content-Type-Options', 'nosniff');
    if (file.data) return c.body(new Uint8Array(file.data), 200, { 'Content-Type': 'image/jpeg' });
    if (!file.fileId) throw ApiError.notFound('Topilmadi');
    const asked = /^bytes=(\d+)-(\d*)$/.exec(c.req.header('Range') ?? '');
    const from = Number(asked?.[1] ?? 0);
    const to = Math.min(asked?.[2] ? Number(asked[2]) : Infinity, from + VIDEO_CHUNK - 1);
    const video = await bot.openFile(file.fileId, asked ? `bytes=${from}-${to}` : undefined);
    if (video.status === 416) return c.body(null, 416);
    if (!video.ok || !video.body) throw new ApiError(502, 'video_unavailable', 'Video hozir ochilmadi');
    for (const name of ['Content-Length', 'Content-Range']) {
      const value = video.headers.get(name);
      if (value) c.header(name, value);
    }
    c.header('Accept-Ranges', 'bytes');
    return c.body(video.body, video.status === 206 ? 206 : 200, { 'Content-Type': 'video/mp4' });
  });

  app.use('/admin/*', auth, admin);
  app.get('/admin/stories', async (c) => c.json(await allStories(db, env.JWT_SECRET)));
  app.put(
    '/admin/stories/:id',
    check('param', idParam),
    check('json', z.object({ status: z.enum(STORY_STATUSES) })),
    async (c) => {
      if (!(await setStoryStatus(db, c.req.valid('param').id, c.req.valid('json').status))) throw noStory();
      return c.json({ ok: true });
    },
  );
  app.get('/admin/stats', async (c) => c.json(await adminStats(db)));
  app.get('/admin/orders', check('query', z.object({ status: z.enum(['ochiq', 'yuborildi', 'xato']).default('ochiq') })), async (c) =>
    c.json(await listOrders(db, c.req.valid('query'))),
  );
  app.post('/admin/orders/:id/repeat', check('param', idParam), async (c) => {
    const done = await repeatOrder(db, c.req.valid('param').id);
    if (done === 'gone') throw ApiError.notFound('Bu buyurtma qayta navbatga qo‘yilmaydi');
    if (done === 'open') throw ApiError.badRequest('order_open', 'Mijozning boshqa buyurtmasi navbatda turibdi');
    return c.json({ ok: true });
  });
  app.get(
    '/admin/customers',
    check('query', z.object({ q: z.string().trim().max(60).default(''), skip: z.coerce.number().int().min(0).max(100_000).default(0) })),
    async (c) => c.json(await listCustomers(db, c.req.valid('query'))),
  );
  app.get('/admin/customers/:id', check('param', z.object({ id: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER) })), async (c) => {
    const page = await customerPage(db, c.req.valid('param').id);
    if (!page) throw ApiError.notFound('Mijoz topilmadi');
    return c.json(page);
  });
  app.get('/admin/limits', async (c) =>
    c.json(
      await adminLimits(db, {
        ai: { model: env.GEMINI_MODEL, keys: env.GEMINI_API_KEYS.length },
        perCustomer: { ai: env.DAILY_AI_LIMIT, chat: env.DAILY_CHAT_LIMIT, catalog: env.DAILY_CATALOG_LIMIT, pdf: PDFS_PER_DAY },
      }),
    ),
  );
  app.get('/admin/leads', async (c) => c.json(await listLeads(db)));
  app.get('/admin/leads/:id/project', check('param', idParam), async (c) => {
    const project = await leadProject(db, c.req.valid('param').id);
    if (!project) throw ApiError.notFound('Mijoz bu katalogni o‘chirgan');
    return c.json(project);
  });
  app.put('/admin/leads/:id', check('param', idParam), check('json', z.object({ status: z.enum(LEAD_STATUSES) })), async (c) => {
    if (!(await setLeadStatus(db, c.req.valid('param').id, c.req.valid('json').status)))
      throw ApiError.notFound('Ariza topilmadi');
    return c.json({ ok: true });
  });
  app.post('/admin/prices/import', check('json', priceImport), async (c) => {
    const { shopId, rows } = c.req.valid('json');
    // The last row wins when a material is listed twice.
    const wanted = new Map(rows.map((r) => [r.materialId, r.price]));
    const ids = [...wanted.keys()];
    const [known, [shop]] = await Promise.all([
      db.select({ id: materials.id }).from(materials).where(inArray(materials.id, ids)),
      db.select({ isDemo: shops.isDemo }).from(shops).where(eq(shops.id, shopId)),
    ]);
    if (!shop) throw ApiError.notFound('Do‘kon topilmadi');
    if (known.length !== ids.length) throw ApiError.badRequest('unknown_material', 'Jadvalda noma’lum material bor');
    await db
      .insert(prices)
      .values(
        [...wanted].map(([materialId, price]) => ({
          materialId,
          shopId,
          price,
          isDemo: shop.isDemo,
          updatedAt: new Date(),
        })),
      )
      .onConflictDoUpdate({
        target: [prices.materialId, prices.shopId],
        set: {
          ...NO_SOURCE,
          price: sql`excluded.price`,
          isDemo: sql`excluded.is_demo`,
          updatedAt: sql`excluded.updated_at`,
        },
        // The copied table repeats collected prices; one that was not changed keeps its source and date.
        setWhere: sql`${prices.sourceUrl} = '' or ${prices.price} <> excluded.price`,
      });
    return c.json({ saved: wanted.size });
  });
  app.get('/admin/data', async (c) => {
    const [mats, shopRows, offers, labour] = await Promise.all([
      listMaterials(db),
      db.select().from(shops).orderBy(shops.createdAt),
      listOffers(db),
      listLabour(db),
    ]);
    const data: AdminData = {
      materials: mats,
      shops: shopRows.map(({ createdAt: _c, ...s }) => s),
      offers,
      labour,
    };
    return c.json(data);
  });
  app.post('/admin/shops', check('json', shopInput), async (c) => {
    const [row] = await db.insert(shops).values(c.req.valid('json')).returning();
    return c.json(row, 201);
  });
  app.put('/admin/shops/:id', check('param', idParam), check('json', shopInput), async (c) => {
    const [row] = await db
      .update(shops)
      .set(c.req.valid('json'))
      .where(eq(shops.id, c.req.valid('param').id))
      .returning();
    if (!row) throw ApiError.notFound('Do‘kon topilmadi');
    return c.json(row);
  });
  app.put('/admin/prices', check('json', priceInput), async (c) => {
    const { materialId, shopId, price } = c.req.valid('json');
    if (price === null) {
      await db.delete(prices).where(and(eq(prices.materialId, materialId), eq(prices.shopId, shopId)));
      return c.json({ ok: true });
    }
    const [[material], [shop]] = await Promise.all([
      db.select({ id: materials.id }).from(materials).where(eq(materials.id, materialId)),
      db.select({ isDemo: shops.isDemo }).from(shops).where(eq(shops.id, shopId)),
    ]);
    if (!material || !shop) throw ApiError.notFound('Material yoki do‘kon topilmadi');
    // A price typed into a sample shop is still a sample price.
    const values = { ...NO_SOURCE, price, isDemo: shop.isDemo, updatedAt: new Date() };
    await db
      .insert(prices)
      .values({ materialId, shopId, ...values })
      .onConflictDoUpdate({ target: [prices.materialId, prices.shopId], set: values });
    return c.json({ ok: true });
  });
  app.put('/admin/labour/:id', check('param', z.object({ id: z.enum(LABOUR_ROLES) })), check('json', labourInput), async (c) => {
    await db
      .update(labourRates)
      .set({ ...c.req.valid('json'), isDemo: false, updatedAt: new Date() })
      .where(eq(labourRates.id, c.req.valid('param').id));
    return c.json({ ok: true });
  });

  return app;
}
