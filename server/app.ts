import { zValidator } from '@hono/zod-validator';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { createMiddleware } from 'hono/factory';
import { timingSafeEqual } from 'node:crypto';
import type { Update } from 'grammy/types';
import { z } from 'zod';
import {
  labourInput,
  leadInput,
  priceImport,
  priceInput,
  projectInput,
  shopInput,
  LABOUR_ROLES,
  LEAD_STATUSES,
  LEVELS,
  type AdminData,
  type AppConfig,
  type SessionUser,
} from '../shared/domain.js';
import { validateInitData } from './auth/init-data.js';
import { signSession, verifySession } from './auth/jwt.js';
import type { AppBot } from './bot/bot.js';
import type { Database } from './db/client.js';
import { labourRates, materials, prices, shops } from './db/schema.js';
import type { Env } from './env.js';
import { ApiError, errorResponse } from './errors.js';
import { listCities, listLabour, listMaterials, listOffers } from './services/catalog.js';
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
import { takeQuota } from './services/usage.js';
import { upsertUser } from './services/users.js';

export interface AppDeps {
  env: Env;
  db: Database;
  bot: AppBot;
  /** Lets work finish after the response is sent (waitUntil on Vercel). */
  defer: (work: Promise<unknown>) => void;
}
type Bindings = { Variables: { userId: number } };

const RECALCULATIONS_PER_DAY = 30;
const PDFS_PER_DAY = 10;
const LEADS_PER_DAY = 3;

function sameSecret(a: string | undefined, b: string): boolean {
  const x = Buffer.from(a ?? '');
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Validates and answers with the first problem as readable text. */
const check = <T extends z.ZodType, K extends 'json' | 'param'>(target: K, schema: T) =>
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

export function createApp({ env, db, bot, defer }: AppDeps) {
  const app = new Hono<Bindings>().basePath('/api');
  const isAdmin = (id: number) => env.ADMIN_TELEGRAM_IDS.includes(id);

  app.onError((error, c) => {
    if (error instanceof ApiError) return errorResponse(c, error);
    // Foreign key: the user deleted their data while the app was still open.
    if ((error.cause as { code?: string } | undefined)?.code === '23503') {
      return errorResponse(c, ApiError.unauthorized('Ilovani Telegram ichidan qayta oching'));
    }
    console.error('Request failed:', c.req.method, c.req.path, error);
    return errorResponse(c, new ApiError(500, 'internal', 'Xatolik yuz berdi. Birozdan keyin qayta urinib ko‘ring.'));
  });
  app.notFound((c) => errorResponse(c, ApiError.notFound('Topilmadi')));
  app.use(
    bodyLimit({ maxSize: 512 * 1024, onError: (c) => errorResponse(c, new ApiError(413, 'too_large', 'So‘rov juda katta')) }),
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
    const user: SessionUser = { telegramId: row.telegramId, firstName: row.firstName, isAdmin: isAdmin(row.telegramId) };
    return c.json({ token: await signSession(row.telegramId, env.JWT_SECRET, env.JWT_TTL_SECONDS), user });
  });

  app.get('/config', auth, async (c) => {
    const config: AppConfig = {
      cities: customerCities(await listCities(db)),
      aiEnabled: bot.aiEnabled,
      botUsername: env.BOT_USERNAME,
    };
    return c.json(config);
  });

  app.get('/projects', auth, async (c) => c.json(await listProjects(db, c.get('userId'))));
  app.post('/projects', auth, check('json', projectInput), async (c) => {
    const input = c.req.valid('json');
    if (!(await listCities(db)).some((x) => x.name === input.city)) {
      throw ApiError.badRequest('unknown_city', 'Bu shahar uchun hozircha narxlar yo‘q');
    }
    if (!(await takeQuota(db, c.get('userId'), 'catalog', env.DAILY_CATALOG_LIMIT))) {
      throw new ApiError(
        429,
        'daily_limit',
        `Bir kunda ${env.DAILY_CATALOG_LIMIT} ta katalog tayyorlash mumkin. Ertaga davom eting yoki tayyor katalogni o‘zgartiring.`,
      );
    }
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
  app.post('/projects/:id/pdf', auth, check('param', idParam), async (c) => {
    const row = await findProject(db, c.req.valid('param').id, c.get('userId'));
    if (!row) throw ApiError.notFound('Bunday loyiha topilmadi');
    if (!(await takeQuota(db, c.get('userId'), 'pdf', PDFS_PER_DAY))) {
      throw new ApiError(429, 'daily_limit', 'Bugun juda ko‘p PDF yuborildi. Ertaga davom eting.');
    }
    await bot.sendCatalog(c.get('userId'), toProject(row));
    return c.json({ ok: true });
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

  app.use('/admin/*', auth, admin);
  app.get('/admin/stats', async (c) => c.json(await adminStats(db)));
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
