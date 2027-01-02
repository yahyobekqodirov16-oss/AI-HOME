/** End to end through the real HTTP app, bot and Postgres. Only Telegram and Gemini are replaced. */
import { ApiError as GeminiError } from '@google/genai';
import { drizzle } from 'drizzle-orm/node-postgres';
import { eq } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { createHmac } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { tidyFiles, type Files } from '../server/services/files.js';
import { createOrder, finishOrder, lastOrder, nextJob, savePicture } from '../server/services/orders.js';
import { makeHouse } from '../shared/house-maker.js';
import { gunzipSync } from 'node:zlib';
import type { AdminLimits, AdminOrder, CatalogOrder, Customer, CustomerPage, AdminData, AdminStats, AiNotes, HomeData, Lead, MaterialsData, Project, Story } from '../shared/domain.js';
import { DEMO_CITY } from '../shared/demo-data.js';
import { createApp } from '../server/app.js';
import { createBot } from '../server/bot/bot.js';
import * as schema from '../server/db/schema.js';
import { loadEnv } from '../server/env.js';
import { renderCatalogPdf } from '../server/pdf/catalog.js';
import fargona from '../data/fargona.json' with { type: 'json' };
import type { Chat } from '../server/services/chat.js';
import type { ChooseDesign } from '../server/services/design.js';
import { loadCollection, seed } from '../server/services/seed.js';
import { chatAnswers } from '../server/services/talk.js';
import { takeQuota, tashkentDayStart } from '../server/services/usage.js';
import { NotBathroomError, parseAnswer } from '../server/services/vision.js';

const url = process.env.TEST_DATABASE_URL ?? '';
if (url && !new URL(url).pathname.endsWith('_test')) throw new Error('TEST_DATABASE_URL must name a database ending in _test');

const env = loadEnv({
  DATABASE_URL: url || 'unused',
  BOT_TOKEN: '1:test',
  APP_URL: 'https://example.test',
  JWT_SECRET: 'j'.repeat(32),
  TELEGRAM_WEBHOOK_SECRET: 'w'.repeat(24),
  ADMIN_TELEGRAM_IDS: '99',
});
const room = {
  city: DEMO_CITY,
  level: 'ortacha',
  style: 'marmar',
  wet: 'dush',
  length: 2.5,
  width: 3,
  height: 2.7,
  doorWidth: 0.7,
  doorHeight: 2,
};

/** The smallest JPEG that opens. */
const sharpDot = async (): Promise<Buffer> => {
  const text = (await readFile(new URL('./house-stages.test.ts', import.meta.url), 'utf8')).match(/base64,([A-Za-z0-9+/=]{100,})/)?.[1] ?? '';
  return Buffer.from(text, 'base64');
};
function initData(id: number, startParam?: string): string {
  const params = new URLSearchParams({
    auth_date: String(Math.floor(Date.now() / 1000)),
    user: JSON.stringify({ id, first_name: 'Test' }),
  });
  if (startParam) params.set('start_param', startParam);
  const text = [...params]
    .map(([k, v]) => `${k}=${v}`)
    .sort()
    .join('\n');
  const key = createHmac('sha256', 'WebAppData').update(env.BOT_TOKEN).digest();
  params.set('hash', createHmac('sha256', key).update(text).digest('hex'));
  return params.toString();
}

describe('photo answer', () => {
  it('keeps the note short and refuses photos of something else', () => {
    const body = { isBathroom: true, summary: 's', observations: ['1', '2', '3', '4', '5', '6'], askMaster: [] };
    expect(parseAnswer(JSON.stringify(body)).observations).toHaveLength(5);
    expect(() => parseAnswer(JSON.stringify({ ...body, isBathroom: false }))).toThrow(NotBathroomError);
    expect(() => parseAnswer('not json')).toThrow();
  });
  it('starts the day at midnight in Tashkent', () => {
    expect(tashkentDayStart(new Date('2026-12-29T18:59:00Z')).toISOString()).toBe('2026-12-28T19:00:00.000Z');
    expect(tashkentDayStart(new Date('2026-12-29T19:00:00Z')).toISOString()).toBe('2026-12-29T19:00:00.000Z');
  });
});

describe.skipIf(!url)('app with Postgres', () => {
  const pool = new Pool({ connectionString: url });
  const db = drizzle({ client: pool, schema });
  const calls: { method: string; payload: Record<string, unknown> }[] = [];
  let work: Promise<unknown>[] = [];
  let telegramError: { error_code: number; description: string } | null = null;
  let opened: string | undefined;
  let design: ChooseDesign;
  let analyse: () => Promise<AiNotes>;
  let chat: Chat;
  const notes: AiNotes = {
    summary: 'Izoh',
    observations: ['Plitka eski'],
    askMaster: ['Quvur'],
    createdAt: new Date().toISOString(),
  };

  const answer = chatAnswers(db, (x, facts) => chat(x, facts), env.DAILY_CHAT_LIMIT);
  const bot = createBot({
    env,
    db,
    analyse: () => analyse(),
    answer,
    albumWait: 50,
    renderPdf: renderCatalogPdf,
    downloadPhoto: async () => ({ mimeType: 'image/jpeg', base64: 'AA==' }),
    openFile: async (_id, range) => {
      opened = range;
      return new Response('video', { status: range ? 206 : 200, headers: { 'Content-Range': 'bytes 0-4/5' } });
    },
    configure: (b) =>
      b.api.config.use(async (_prev, method, payload) => {
        calls.push({ method, payload: payload as Record<string, unknown> });
        return (telegramError ? { ok: false, ...telegramError } : { ok: true, result: { message_id: 1, ...(method === 'sendDocument' && { document: { file_id: 'pdf-1', file_size: 5 } }) } }) as never;
      }),
  });
  const app = createApp({ env, db, bot, design: (x) => design(x), answer, defer: (p) => void work.push(p) });

  const call = (method: string, path: string, token?: string, body?: unknown) =>
    app.request(`/api${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const signIn = async (id: number) =>
    ((await (await call('POST', '/auth', undefined, { initData: initData(id) })).json()) as { token: string }).token;
  const create = async (token: string) => (await (await call('POST', '/projects', token, room)).json()) as Project;
  const texts = () => calls.filter((c) => c.method === 'sendMessage').map((c) => String(c.payload.text));

  let updateId = 0;
  const from = (id: number) => ({ id, is_bot: false, first_name: 'Test' });
  async function telegram(update: object, secret = env.TELEGRAM_WEBHOOK_SECRET) {
    const res = await app.request('/api/telegram', {
      method: 'POST',
      headers: { 'X-Telegram-Bot-Api-Secret-Token': secret },
      body: JSON.stringify({ update_id: ++updateId, ...update }),
    });
    await Promise.all(work);
    work = [];
    return res;
  }
  const message = (id: number, extra: object) =>
    telegram({
      message: { message_id: 1, date: 1, chat: { id, type: 'private', first_name: 'Test' }, from: from(id), ...extra },
    });
  const command = (id: number, text: string) =>
    message(id, { text, entities: [{ type: 'bot_command', offset: 0, length: text.split(' ')[0]!.length }] });
  const photo = (id: number, file: string) =>
    message(id, { photo: [{ file_id: file, file_unique_id: file, width: 9, height: 9 }] });
  const press = (id: number, data: string) =>
    telegram({
      callback_query: {
        id: '1',
        chat_instance: '1',
        from: from(id),
        data,
        message: { message_id: 1, date: 1, chat: { id, type: 'private', first_name: 'T' } },
      },
    });

  /** Allows the AI in the bot. */
  const agreed = async (id: number) => {
    await command(id, '/start');
    await press(id, 'suhbat:ha');
  };
  /** What the newest button with these words does. */
  const button = (name: string): string =>
    calls
      .flatMap((c) => ((c.payload.reply_markup as { inline_keyboard?: { text: string; callback_data?: string }[][] } | undefined)?.inline_keyboard ?? []).flat())
      .findLast((b) => b.text.includes(name) && b.callback_data)?.callback_data ?? '';

  beforeAll(async () => {
    await pool.query('drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public');
    await migrate(db, { migrationsFolder: './drizzle' });
    await seed(db);
    await seed(db);
  });
  beforeEach(async () => {
    await pool.query('delete from users');
    calls.length = 0;
    telegramError = null;
    analyse = async () => notes;
    design = async () => {
      throw new Error('off');
    };
  });
  afterAll(() => pool.end());

  it('seeds once: 40 bathroom and 20 raw materials, 3 shops, 120 prices, all marked as sample', async () => {
    const { rows } = await pool.query(
      'select (select count(*)::int from materials) m, (select count(*)::int from shops where is_demo) s, (select count(*)::int from prices where is_demo) p',
    );
    expect(rows[0]).toEqual({ m: 60, s: 3, p: 120 });
  });

  it('rejects forged sign-in, missing tokens and a wrong webhook secret', async () => {
    expect((await call('POST', '/auth', undefined, { initData: initData(5).replace('Test', 'Evil') })).status).toBe(401);
    expect((await call('GET', '/projects')).status).toBe(401);
    expect((await call('GET', '/projects', 'x.y.z')).status).toBe(401);
    expect((await telegram({}, 'wrong')).status).toBe(401);
  });

  it('lets a browser in only after the right number was chosen in the bot, and only once', async () => {
    type Asked = { id: string; secret: string; code: string; number: number };
    const begin = async () => (await (await call('POST', '/auth/web')).json()) as Asked;
    const check = (x: Asked, secret = x.secret) => call('POST', '/auth/web/check', undefined, { id: x.id, secret });
    const offered = () =>
      (calls.at(-1)?.payload.reply_markup as { inline_keyboard: { callback_data: string }[][] }).inline_keyboard[0]!.map((b) => b.callback_data);

    const login = await begin();
    expect(await (await check(login)).json()).toEqual({ waiting: true });
    await command(5, `/start kirish_${login.code}`);
    const right = `kirish:${login.id}:${login.number}`;
    expect(offered()).toHaveLength(3);
    expect(offered()).toContain(right);
    // Opening the link alone lets nobody in.
    expect(await (await check(login)).json()).toEqual({ waiting: true });
    await press(5, right);
    expect((await check(login, 'x')).status).toBe(410);
    const { token, user } = (await (await check(login)).json()) as { token: string; user: { telegramId: number } };
    expect(user.telegramId).toBe(5);
    expect((await call('GET', '/me', token)).status).toBe(200);
    expect((await call('GET', '/projects', token)).status).toBe(200);
    expect((await check(login)).status).toBe(410);

    // The code can also be typed in; a wrong number ends the attempt.
    const second = await begin();
    await message(5, { text: second.code });
    await press(5, offered().find((x) => x !== `kirish:${second.id}:${second.number}`)!);
    await press(5, `kirish:${second.id}:${second.number}`);
    expect((await check(second)).status).toBe(410);

    const old = await begin();
    await pool.query("update web_logins set created_at = now() - interval '11 minutes' where id = $1", [old.id]);
    await command(5, `/start kirish_${old.code}`);
    expect(texts().at(-1)).toContain('eskirgan');
    expect((await check(old)).status).toBe(410);
  });
  it('shows prices and customers’ homes before anybody signs in, and nothing personal', async () => {
    for (const path of ['/config', '/home', '/materials']) expect((await call('GET', path)).status, path).toBe(200);
    for (const path of ['/me', '/projects', '/stories/mine', '/houses/orders/last', '/houses/orders', '/admin/stats']) expect((await call('GET', path)).status, path).toBe(401);
  });

  it('creates, reads, recalculates and deletes a catalog', async () => {
    const token = await signIn(5);
    const project = await create(token);
    expect(project.result.measures).toEqual({ wallArea: 28.3, floorArea: 7.5, waterproofArea: 13.48, perimeter: 11 });
    expect(project.result.isDemo).toBe(true);
    const glue = project.result.levels.ortacha.lines.find((l) => l.role === 'glue');
    expect(glue?.packs).toBe(8);
    expect(glue?.offers).toHaveLength(3);
    const changed = (await (await call('PUT', `/projects/${project.id}`, token, { ...room, wet: 'vanna' })).json()) as Project;
    expect(changed.result.levels.ortacha.lines.some((l) => l.role === 'bathtub')).toBe(true);
    expect((await call('DELETE', `/projects/${project.id}`, token)).status).toBe(204);
    expect((await call('GET', `/projects/${project.id}`, token)).status).toBe(404);
  });

  it('remembers the chosen level without recalculating or spending the daily limit', async () => {
    const token = await signIn(1);
    const project = (await (await call('POST', '/projects', token, room)).json()) as Project;
    expect((await call('PUT', `/projects/${project.id}/level`, token, { level: 'premium' })).status).toBe(200);
    const after = (await (await call('GET', `/projects/${project.id}`, token)).json()) as Project;
    expect(after.input).toEqual({ ...project.input, level: 'premium' });
    expect(after.result).toEqual(project.result);
    expect((await call('PUT', `/projects/${project.id}/level`, token, { level: 'oltin' })).status).toBe(400);
    expect((await call('PUT', `/projects/${project.id}/level`, await signIn(2), { level: 'premium' })).status).toBe(404);
  });
  it('says when prices changed after the catalog was made, until it is calculated again', async () => {
    const token = await signIn(5);
    const project = await create(token);
    const outdated = async () => ((await (await call('GET', `/projects/${project.id}`, token)).json()) as Project).outdated;
    expect(await outdated()).toBe(false);
    const change = (by: number) =>
      pool.query(
        "update prices set price = price + $1 where material_id = 'yelim' and price = (select max(price) from prices where material_id = 'yelim')",
        [by],
      );
    await change(5000);
    expect(await outdated()).toBe(true);
    await call('PUT', `/projects/${project.id}`, token, room);
    expect(await outdated()).toBe(false);
    await change(-5000);
  });
  it('refuses a bathtub in a room too small for it', async () => {
    const res = await call('POST', '/projects', await signIn(5), { ...room, wet: 'vanna', length: 1.6, width: 1.5 });
    expect(res.status).toBe(400);
    expect(await res.text()).toContain('sig‘maydi');
  });
  it('puts photos into the catalog chosen for them, not the newest one', async () => {
    const token = await signIn(5);
    const older = await create(token);
    const newer = await create(token);
    expect((await call('POST', `/projects/${older.id}/photo-target`, await signIn(6))).status).toBe(404);
    expect((await call('POST', `/projects/${older.id}/photo-target`, token)).status).toBe(200);
    await agreed(5);
    chat = async () => ({ text: 'Bu hammom', actions: [] });
    await photo(5, 'f1');
    await press(5, button('katalogiga'));
    const count = async (id: string) => ((await (await call('GET', `/projects/${id}`, token)).json()) as Project).photoCount;
    expect([await count(older.id), await count(newer.id)]).toEqual([1, 0]);
    expect(texts().at(-1)).toContain('Marmar');
  });
  it('keeps catalogs of different users apart', async () => {
    const project = await create(await signIn(5));
    const other = await signIn(6);
    expect((await call('GET', `/projects/${project.id}`, other)).status).toBe(404);
    expect((await call('PUT', `/projects/${project.id}`, other, room)).status).toBe(404);
    expect((await call('DELETE', `/projects/${project.id}`, other)).status).toBe(404);
    expect((await call('POST', `/projects/${project.id}/pdf`, other, {})).status).toBe(404);
  });

  it('gives readable errors for bad input and unknown cities, without spending the daily limit', async () => {
    const token = await signIn(5);
    const bad = await call('POST', '/projects', token, { ...room, length: 50 });
    expect(bad.status).toBe(400);
    expect(((await bad.json()) as { error: { message: string } }).error.message).toContain('Uzunlik');
    for (let i = 0; i < 4; i++) expect((await call('POST', '/projects', token, { ...room, city: 'Yo‘q' })).status).toBe(400);
    expect((await call('POST', '/projects', token, room)).status).toBe(201);
  });

  it('allows three catalogs a day, also when requests come at once', async () => {
    const token = await signIn(5);
    const codes = await Promise.all(Array.from({ length: 6 }, async () => (await call('POST', '/projects', token, room)).status));
    expect(codes.filter((c) => c === 201)).toHaveLength(3);
    expect(codes.filter((c) => c === 429)).toHaveLength(3);
    expect(await takeQuota(db, 5, 'catalog', 3, new Date(Date.now() + 86_400_000))).toBe(true);
  });

  it('sends the PDF to the chat and explains when the bot is blocked', async () => {
    const token = await signIn(5);
    const project = await create(token);
    expect((await call('POST', `/projects/${project.id}/pdf`, token, {})).status).toBe(200);
    const sent = calls.find((c) => c.method === 'sendDocument');
    expect(sent?.payload.chat_id).toBe(5);
    expect(sent?.payload.caption).toContain('NAMUNA');
    telegramError = { error_code: 403, description: 'blocked' };
    expect((await call('POST', `/projects/${project.id}/pdf`, token, {})).status).toBe(409);
  });

  it('lets only the admin edit prices, and recalculation uses the new price', async () => {
    const user = await signIn(5);
    expect((await call('GET', '/admin/data', user)).status).toBe(403);
    const admin = await signIn(99);
    const city = 'Sinov shahri';
    const shop = (await (await call('POST', '/admin/shops', admin, { name: 'Do‘kon', city, phone: '+998 90 000' })).json()) as {
      id: string;
    };
    expect((await call('PUT', '/admin/prices', admin, { materialId: 'yelim', shopId: shop.id, price: 50_000 })).status).toBe(200);
    expect((await call('PUT', '/admin/prices', admin, { materialId: 'yo‘q', shopId: shop.id, price: 1 })).status).toBe(404);
    const p = (await (await call('POST', '/projects', user, { ...room, city })).json()) as Project;
    expect(p.result.levels.ortacha.lines.find((l) => l.role === 'glue')?.cost).toEqual({ min: 400_000, max: 400_000 });
    expect(p.result.levels.ortacha.missingPrices).toBe(p.result.levels.ortacha.lines.length - 1);
    expect(p.result.levels.ortacha.lines.find((l) => l.role === 'glue')?.offers[0]?.isDemo).toBe(false);
    const data = (await (await call('GET', '/admin/data', admin)).json()) as AdminData;
    expect(data.shops.find((s) => s.id === shop.id)?.isDemo).toBe(false);
    expect((await call('PUT', '/admin/labour/tiling', admin, { min: 9, max: 1 })).status).toBe(400);
  });

  it('/start remembers the first source and offers the app', async () => {
    await command(7, '/start instagram_1');
    await command(7, '/start boshqa');
    const { rows } = await pool.query('select source from users where telegram_id = 7');
    expect(rows).toEqual([{ source: 'instagram_1' }]);
    expect(JSON.stringify(calls[0]?.payload)).toContain('https://example.test');
  });

  it('asks for permission once, then answers what was asked before it', async () => {
    const asked: Parameters<Chat>[] = [];
    chat = async (...given) => {
      asked.push(given);
      return { text: 'Hovlingiz keng, tom yaxshi.', actions: [] };
    };
    // A bathroom catalog is there, but the photo is of a yard: it must not go into it.
    const token = await signIn(5);
    const project = await create(token);
    await photo(5, 'hovli');
    expect(texts().at(-1)).toContain('Google Gemini');
    expect(asked).toHaveLength(0);
    await press(5, 'suhbat:ha');
    expect(texts().at(-1)).toContain('Hovlingiz keng');
    expect(asked[0]![1]).toMatchObject({ bot: true, photos: { list: ['AA=='], before: false } });
    expect(calls.at(-1)?.payload.reply_markup).toBeUndefined();
    expect(((await (await call('GET', `/projects/${project.id}`, token)).json()) as Project).photoCount).toBe(0);

    // The next question is still about the same photo and the same talk.
    await message(5, { text: 'Qanday daraxt ekay?' });
    expect(asked[1]![0].messages.map((m) => m.from)).toEqual(['men', 'ai', 'men']);
    expect(asked[1]![1].photos).toEqual({ list: ['AA=='], before: true });
    await command(5, '/yangi');
    await message(5, { text: 'Salom' });
    expect(asked[2]![0].messages).toHaveLength(1);
    expect(asked[2]![1].photos).toBeUndefined();
  });

  it('sends nothing to the AI after a refusal', async () => {
    chat = async () => {
      throw new Error('must not run');
    };
    await message(5, { text: 'Sement qancha?' });
    await press(5, 'suhbat:yoq');
    expect(texts().at(-1)).toContain('hech narsa yuborilmaydi');
    await message(5, { text: 'Sement qancha?' });
    expect(texts().at(-1)).toContain('Rozimisiz');
    await press(5, 'ai:on');
    expect(texts().at(-1)).toContain('Rozimisiz');
  });

  it('answers an album once, with all its photos', async () => {
    const asked: Parameters<Chat>[] = [];
    chat = async (...given) => {
      asked.push(given);
      return { text: 'Javob', actions: [] };
    };
    await agreed(5);
    const one = (file: string, caption?: string) => message(5, { photo: [{ file_id: file, file_unique_id: file, width: 9, height: 9 }], media_group_id: 'g1', ...(caption && { caption }) });
    await Promise.all([one('a', 'Tomni qanday yopay?'), one('b'), one('c')]);
    await Promise.all(work);
    expect(asked).toHaveLength(1);
    expect(asked[0]![0].messages.at(-1)?.text).toBe('Tomni qanday yopay?');
    expect(asked[0]![1].photos?.list).toHaveLength(3);
  });

  it('makes the house in the talk, sends its drawings and the PDF, and takes a change back', async () => {
    const wish = async (w: object) => {
      chat = async () => ({ text: 'Tayyor', actions: [{ kind: 'uy', name: 'x', wish: w }] });
      calls.length = 0;
      await message(5, { text: 'Uy tuz' });
    };
    const token = await signIn(5);
    const house = async () => ((await (await call('GET', '/bot/house', token)).json()) as { house: { storeys: number; front: string } | null }).house;
    const sent = (method: string) => calls.filter((c) => c.method === method);
    await agreed(5);
    expect(await house()).toBeNull();
    await wish({ plotWidth: 20, plotLength: 30, storeys: 2 });
    expect(await house()).toMatchObject({ storeys: 2, front: 'zamonaviy' });
    // Two storeys and the front.
    expect(sent('sendMediaGroup')[0]?.payload.media).toHaveLength(3);
    await wish({ front: 'milliy' });
    expect(await house()).toMatchObject({ front: 'milliy' });
    await press(5, button('qaytarish'));
    expect(await house()).toMatchObject({ front: 'zamonaviy' });
    await press(5, button('Hovli'));
    expect(sent('sendPhoto')).toHaveLength(1);
    expect(texts().at(-1)).toContain('1. Darvoza');
    await press(5, button('Material'));
    expect(texts().at(-1)).toContain('Uyga ketadigan material');
    const pdf = button('PDF');
    await press(5, pdf);
    expect(sent('sendDocument')[0]?.payload.caption).toContain('Uy loyihasi katalogi');
    await command(5, '/ishlarim');
    expect(texts().at(-1)).toContain('2 qavat');
    // Buttons belong to their owner.
    await press(6, pdf);
    expect(texts().at(-1)).toContain('eskirgan');
  }, 60_000);

  it('makes a bathroom catalog in the talk and sends its PDF', async () => {
    chat = async () => ({ text: 'Hisobladim', actions: [{ kind: 'hammom', name: 'Shu hammomga katalog tuzish', bath: { length: 2.5, width: 2 } }] });
    await agreed(5);
    await message(5, { text: '2,5 x 2 hammom' });
    await press(5, button('katalog'));
    expect(calls.find((c) => c.method === 'sendDocument')?.payload.caption).toContain('Hammom katalogi');
    chat = async () => ({
      text: 'Narxi bor',
      actions: [
        { kind: 'och', name: 'Yelim: narx', to: '/materials/yelim' },
        { kind: 'och', name: 'Kalkulyator', to: '/tools/calc' },
      ],
    });
    await message(5, { text: 'Yelim qancha?' });
    expect(JSON.stringify(calls.at(-1)?.payload.reply_markup)).toContain('https://example.test/?och=%2Ftools%2Fcalc');
    await press(5, button('Yelim'));
    expect(texts().at(-1)).toMatch(/Plitka yelimi[^]*so‘m/);
  }, 60_000);

  it('says why there is no answer, and stops at the daily limit', async () => {
    await agreed(5);
    chat = async () => {
      throw new Error('off');
    };
    await message(5, { text: 'Savol' });
    expect(texts().at(-1)).toContain('AI javob bermadi');
    for (let i = 1; i < env.DAILY_CHAT_LIMIT; i++) await takeQuota(db, 5, 'chat', env.DAILY_CHAT_LIMIT);
    await message(5, { text: 'Savol' });
    expect(texts().at(-1)).toContain('ta savol berish mumkin');
  });

  it('puts bathroom photos into the catalog on request and looks them through, at most three', async () => {
    const token = await signIn(5);
    const project = await create(token);
    await agreed(5);
    chat = async () => ({ text: 'Bu hammom', actions: [] });
    for (const f of ['1', '2', '3', '4']) {
      await photo(5, f);
      await press(5, button('katalogiga'));
    }
    expect(texts().at(-1)).toContain('3 ta rasm bor');
    await press(5, `ai:run:${project.id}`);
    expect(((await (await call('GET', `/projects/${project.id}`, token)).json()) as Project).aiNotes?.summary).toBe('Izoh');
    analyse = async () => {
      throw new Error('quota');
    };
    await press(5, `ai:run:${project.id}`);
    expect(texts().at(-1)).toContain('tahlilsiz ham tayyor');
    await press(5, `ai:run:${project.id}`);
    await press(5, `ai:run:${project.id}`);
    expect(texts().at(-1)).toContain('Bir kunda 3 marta');
    await press(6, `ai:run:${project.id}`);
    expect(texts().at(-1)).toContain('Bir kunda 3 marta');
    await press(5, `photos:clear:${project.id}`);
    const { rows } = await pool.query('select photo_file_ids from projects');
    expect(rows[0].photo_file_ids).toEqual([]);
  });

  it('erases everything on request, and an open app is asked to sign in again', async () => {
    const token = await signIn(5);
    await create(token);
    await press(5, 'wipe:yes');
    const { rows } = await pool.query(
      'select (select count(*)::int from users) u, (select count(*)::int from projects) p, (select count(*)::int from usage_events) e',
    );
    expect(rows[0]).toEqual({ u: 0, p: 0, e: 0 });
    expect((await call('POST', '/projects', token, room)).status).toBe(401);
  });

  it('takes a request for a call, tells the admin and lets them close it', async () => {
    const token = await signIn(5);
    const project = await create(token);
    const lead = (phone: string, who = token) => call('POST', `/projects/${project.id}/lead`, who, { phone, note: 'Kechqurun' });
    expect((await lead('12')).status).toBe(400);
    expect((await lead('90 123 45 67', await signIn(6))).status).toBe(404);
    expect((await lead('90 123-45-67')).status).toBe(201);
    await Promise.all(work);
    const notice = calls.find((c) => c.method === 'sendMessage');
    expect(notice?.payload.chat_id).toBe(99);
    expect(String(notice?.payload.text)).toContain('+998901234567');

    expect((await call('GET', '/admin/leads', token)).status).toBe(403);
    expect((await call('GET', '/admin/stats', token)).status).toBe(403);
    const admin = await signIn(99);
    const leads = async () => (await (await call('GET', '/admin/leads', admin)).json()) as Lead[];
    const [first] = await leads();
    expect(first).toMatchObject({ phone: '+998901234567', note: 'Kechqurun', status: 'yangi', project: { input: room } });
    expect((await call('GET', `/admin/leads/${first!.id}/project`, token)).status).toBe(403);
    expect(await (await call('GET', `/admin/leads/${first!.id}/project`, admin)).json()).toMatchObject({
      id: project.id,
      input: room,
    });
    expect((await call('PUT', `/admin/leads/${first!.id}`, admin, { status: 'yopildi' })).status).toBe(200);
    // The request stays when the customer only deletes the catalog.
    await call('DELETE', `/projects/${project.id}`, token);
    expect(await leads()).toMatchObject([{ status: 'yopildi', project: null }]);
    await press(5, 'wipe:yes');
    expect(await leads()).toEqual([]);
  });

  it('keeps the request when the admin cannot be reached', async () => {
    const token = await signIn(5);
    const project = await create(token);
    telegramError = { error_code: 403, description: 'blocked' };
    expect((await call('POST', `/projects/${project.id}/lead`, token, { phone: '+998901234567' })).status).toBe(201);
    await Promise.all(work);
    expect((await pool.query('select count(*)::int n from leads')).rows[0].n).toBe(1);
  });

  it('counts customers by the link they came from', async () => {
    await command(5, '/start video1');
    await command(6, '/start video1');
    const token = await signIn(5);
    await create(token);
    const project = await create(token);
    await call('POST', `/projects/${project.id}/lead`, token, { phone: '+998901234567' });
    await call('POST', `/projects/${project.id}/lead`, token, { phone: '+998901234567' });
    const stats = (await (await call('GET', '/admin/stats', await signIn(99))).json()) as AdminStats;
    expect(stats).toMatchObject({
      users: { total: 3, week: 3 },
      projects: { total: 2, week: 2 },
      leads: { total: 2, week: 2, waiting: 2 },
      stalePrices: 0,
    });
    expect(stats.sources).toEqual([
      { source: 'video1', users: 2, projects: 2, leads: 2 },
      { source: null, users: 1, projects: 0, leads: 0 },
    ]);
  });

  it('saves a whole price table at once, or nothing when a material is unknown', async () => {
    const admin = await signIn(99);
    const shop = (await (
      await call('POST', '/admin/shops', admin, { name: 'Jadval', city: 'Jadval shahri', phone: '+998 90 000' })
    ).json()) as { id: string };
    const send = (rows: object[]) => call('POST', '/admin/prices/import', admin, { shopId: shop.id, rows });
    const saved = async () =>
      ((await (await call('GET', '/admin/data', admin)).json()) as AdminData).offers
        .filter((o) => o.shopId === shop.id)
        .map((o) => [o.materialId, o.price, o.isDemo]);
    expect(
      (
        await send([
          { materialId: 'yelim', price: 1000 },
          { materialId: 'yo‘q', price: 5 },
        ])
      ).status,
    ).toBe(400);
    expect(await saved()).toEqual([]);
    expect((await send([{ materialId: 'yelim', price: 1000 }])).status).toBe(200);
    expect(
      (
        await send([
          { materialId: 'yelim', price: 2000 },
          { materialId: 'yelim', price: 3000 },
        ])
      ).status,
    ).toBe(200);
    expect(await saved()).toEqual([['yelim', 3000, false]]);
    expect((await call('POST', '/admin/prices/import', await signIn(5), { shopId: shop.id, rows: [] })).status).toBe(403);
  });

  it('uses collected prices in Farg‘ona with their source, and keeps admin changes', async () => {
    const ids = new Set((await pool.query('select id from materials')).rows.map((r: { id: string }) => r.id));
    expect(fargona.offers.filter((o) => !ids.has(o.materialId) || !o.url.startsWith('https://'))).toEqual([]);
    await loadCollection(db);
    const admin = await signIn(99);
    const user = await signIn(5);
    const cities = async () =>
      ((await (await call('GET', '/config', user)).json()) as { cities: { name: string }[] }).cities.map((x) => x.name);
    expect(await cities()).toEqual(expect.arrayContaining(['Farg‘ona', 'Qo‘qon']));
    expect(await cities()).not.toContain('Toshkent');
    expect(await cities()).not.toContain(DEMO_CITY);

    const project = (await (await call('POST', '/projects', user, { ...room, city: 'Farg‘ona' })).json()) as Project;
    const { result } = project;
    expect([result.isDemo, result.labourIsDemo]).toEqual([false, true]);
    expect(result.localShops?.map((x) => x.name)).toContain('Vodiy Kafel Savdo');
    const line = (role: string) => result.levels.ortacha.lines.find((l) => l.role === role);
    expect(line('wall_tile')?.cost).toBeNull();
    expect(line('floor_tile')).toMatchObject({
      stale: true,
      offers: [
        { undated: true, national: true, shopCity: 'Toshkent', shopPhone: '', note: expect.stringContaining('sirpanish') },
      ],
    });
    expect(line('silicone')?.offers[0]).toMatchObject({ price: 34_000, updatedAt: '2026-12-16T00:00:00.000Z' });
    expect((await renderCatalogPdf(project)).length).toBeGreaterThan(20_000);
    await call('POST', `/projects/${project.id}/pdf`, user, {});
    const caption = String(calls.find((c) => c.method === 'sendDocument')?.payload.caption);
    expect(caption).toContain('Narxi topilgan qismi');
    expect(caption).toContain('Ish haqi namuna');

    // Sample catalogs stay purely sample.
    const sample = (await (await call('POST', '/projects', user, room)).json()) as Project;
    expect(sample.result.levels.ortacha.lines.flatMap((l) => l.offers).some((o) => !o.isDemo)).toBe(false);

    const data = async () => (await (await call('GET', '/admin/data', admin)).json()) as AdminData;
    const shop = (await data()).shops.find((s) => s.name === 'TEPLODOM (qurilish do‘koni)')!;
    const rows = [
      { materialId: 'yelim', price: 28_000 },
      { materialId: 'grunt', price: 60_000 },
    ];
    await call('POST', '/admin/prices/import', admin, { shopId: shop.id, rows });
    await call('PUT', '/admin/prices', admin, { materialId: 'rakovina-kran-tejamkor', shopId: shop.id, price: null });
    await loadCollection(db);
    const offers = (await data()).offers.filter((o) => o.shopId === shop.id);
    expect(offers).toHaveLength(2);
    expect(offers.find((o) => o.materialId === 'yelim')).toMatchObject({
      updatedAt: '2026-10-15T00:00:00.000Z',
      product: expect.stringContaining('Elita'),
    });
    expect(offers.find((o) => o.materialId === 'grunt')).toMatchObject({ price: 60_000, sourceUrl: '', product: '' });
    // A shop without a phone can still be edited.
    const { name, city, national, active } = shop;
    expect((await call('PUT', `/admin/shops/${shop.id}`, admin, { name, city, national, active, phone: '' })).status).toBe(200);
  });

  describe('customer stories', () => {
    const story = { name: 'Aziza', city: 'Farg‘ona', text: 'Hammomimiz juda chiroyli chiqdi.', rating: 5, consent: true };
    const jpeg = `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2]).toString('base64')}`;
    const home = async (token: string) => (await (await call('GET', '/home', token)).json()) as HomeData;
    const mine = async (token: string) => ((await (await call('GET', '/stories/mine', token)).json()) as Story[])[0]!;
    const add = async (token: string) => ((await (await call('POST', '/stories', token, story)).json()) as { id: string }).id;

    it('appear only with consent and after an admin approved them', async () => {
      const [user, other, admin] = [await signIn(5), await signIn(6), await signIn(99)];
      expect((await call('POST', '/stories', user, { ...story, consent: false })).status).toBe(400);
      const id = await add(user);
      expect((await call('POST', `/stories/${id}/photos`, user, { stage: 'keyin', photo: jpeg })).status).toBe(201);
      expect((await home(other)).stories).toEqual([]);
      expect((await call('PUT', `/admin/stories/${id}`, user, { status: 'chiqdi' })).status).toBe(403);
      expect((await call('PUT', `/admin/stories/${id}`, admin, { status: 'chiqdi' })).status).toBe(200);
      expect((await home(other)).stories).toMatchObject([{ id, name: 'Aziza', media: [{ kind: 'rasm', stage: 'keyin' }] }]);
      // A photo added later has not been looked at yet.
      await call('POST', `/stories/${id}/photos`, user, { stage: 'oldin', photo: jpeg });
      expect((await home(other)).stories).toEqual([]);
    });
    it('belong to their author', async () => {
      const [user, other] = [await signIn(5), await signIn(6)];
      const id = await add(user);
      expect((await call('POST', `/stories/${id}/photos`, other, { stage: 'keyin', photo: jpeg })).status).toBe(404);
      expect((await call('DELETE', `/stories/${id}`, other)).status).toBe(404);
      expect((await call('DELETE', `/stories/${id}`, user)).status).toBe(204);
    });
    it('open files only with the key, and refuse what is not a photo', async () => {
      const user = await signIn(5);
      const id = await add(user);
      const fake = `data:image/jpeg;base64,${Buffer.from('<svg/>').toString('base64')}`;
      expect((await call('POST', `/stories/${id}/photos`, user, { stage: 'keyin', photo: fake })).status).toBe(400);
      await call('POST', `/stories/${id}/photos`, user, { stage: 'keyin', photo: jpeg });
      const { url: address } = (await mine(user)).media[0]!;
      const res = await app.request(address);
      expect([res.status, res.headers.get('Content-Type'), res.headers.get('Cache-Control')]).toEqual([
        200,
        'image/jpeg',
        'private, no-store',
      ]);
      expect((await app.request(address.replace(/k=.*/, 'k=x'))).status).toBe(404);
    });
    it('take a video sent to the bot and play it in parts', async () => {
      const user = await signIn(5);
      const video = { file_id: 'v1', file_unique_id: 'v1', width: 9, height: 9, duration: 3, file_size: 5 };
      await message(5, { video });
      expect(texts().at(-1)).toContain('Avval ilovada');
      await add(user);
      await message(5, { video });
      const { url: address } = (await mine(user)).media[0]!;
      const res = await app.request(address, { headers: { Range: 'bytes=0-' } });
      expect([res.status, res.headers.get('Content-Type'), opened]).toEqual([206, 'video/mp4', 'bytes=0-3145727']);
    });
    it('are counted next to real use: admins do not make the numbers bigger', async () => {
      const [user, admin] = [await signIn(5), await signIn(99)];
      await create(user);
      await create(user);
      await create(admin);
      expect(await home(user)).toMatchObject({ people: 1, catalogs: 2 });
    });
  });

  it('makes a catalog from words, with AI only after consent', async () => {
    const token = await signIn(5);
    const { level: _l, style: _s, wet: _w, ...size } = room;
    const wish = { ...size, wish: 'dush, yashil', budget: null, photo: null };
    const make = async (consent: boolean) =>
      (await (await call('POST', '/design', token, { ...wish, consent })).json()) as Project;
    let asked = 0;
    design = async () => {
      asked++;
      return { wet: 'vanna', style: 'marmar', level: 'premium', focus: [], reasons: ['Sabab'] };
    };
    expect(await make(false)).toMatchObject({ input: { style: 'yashil-sokin' }, aiDesign: { by: 'qoida' } });
    expect(asked).toBe(0);
    expect(await make(true)).toMatchObject({ input: { style: 'marmar', wet: 'vanna' }, aiDesign: { by: 'gemini' } });
    design = async () => {
      throw new Error('down');
    };
    expect(await make(true)).toMatchObject({ input: { style: 'yashil-sokin' }, aiDesign: { by: 'qoida' } });
  });

  it('lists raw materials and takes a request without a catalog', async () => {
    const token = await signIn(5);
    const data = (await (await call('GET', `/materials?city=${encodeURIComponent(DEMO_CITY)}`, token)).json()) as MaterialsData;
    expect(data.materials.map((m) => m.id)).toContain('sement');
    expect((await call('POST', '/lead', token, { phone: '901234567' })).status).toBe(201);
    const leads = (await (await call('GET', '/admin/leads', await signIn(99))).json()) as Lead[];
    expect(leads[0]).toMatchObject({ phone: '+998901234567', project: null });
  });

  it('renders a PDF with an AI note', async () => {
    const project = await create(await signIn(5));
    const pdf = await renderCatalogPdf({ ...project, aiNotes: notes });
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pdf.length).toBeGreaterThan(20_000);
  });
  it('sends the catalog of a whole house, and refuses one that does not fit', async () => {
    const token = await signIn(77);
    const house = { plotLength: 30, plotWidth: 20, storeys: 2, bedrooms: 4, front: 'milliy' };
    expect((await call('POST', '/houses/pdf', undefined, { house })).status).toBe(401);
    expect((await call('POST', '/houses/pdf', token, { house: { ...house, plotLength: 9, plotWidth: 9 } })).status).toBe(400);
    expect((await call('POST', '/houses/pdf', token, { house: { ...house, front: 'x' } })).status).toBe(400);
    calls.length = 0;
    expect((await call('POST', '/houses/pdf', token, { house })).status).toBe(200);
    const sent = calls.find((c) => c.method === 'sendDocument');
    expect(sent?.payload.chat_id).toBe(77);
    expect(String(sent?.payload.caption)).toContain('4 yotoqxona');
  }, 20_000);
  it('gives the pictures of an order to the drawing computer and sends the PDF when all are ready', async () => {
    const token = await signIn(78);
    const wanted = { house: { plotLength: 30, plotWidth: 20, storeys: 1, bedrooms: 2, front: 'zamonaviy' }, part: 'eksteryer' };
    const jpeg = await sharpDot();
    const ask = (method: string, path: string, body?: Buffer, key = env.WORKER_KEY) =>
      app.request(`/api/worker/${path}`, { method, headers: { 'X-Worker-Key': key }, ...(body && { body: new Uint8Array(body) }) });
    const next = async () => {
      const res = await ask('POST', 'next');
      if (res.status === 204) return null;
      const raw = Buffer.from(await res.arrayBuffer());
      return JSON.parse((raw[0] === 0x1f ? gunzipSync(raw) : raw).toString()) as { kind: string; order: string; names: string[]; scene_data: { meshes: unknown[] }; shots: Record<string, unknown> };
    };
    expect((await ask('POST', 'next', undefined, 'x'.repeat(64))).status).toBe(401);
    expect(await next()).toBeNull();
    const order = (await (await call('POST', '/houses/orders', token, wanted)).json()) as CatalogOrder;
    expect(order).toMatchObject({ status: 'navbatda', drawn: 0, part: 'eksteryer' });
    // One at a time, and only its owner can cancel it.
    expect((await call('POST', '/houses/orders', token, wanted)).status).toBe(409);
    expect((await call('DELETE', `/houses/orders/${order.id}`, await signIn(79))).status).toBe(404);
    calls.length = 0;
    let drawn = 0;
    for (let job = await next(); job; job = await next()) {
      if (job.kind === 'finish') {
        expect(await (await ask('POST', `orders/${job.order}/finish`)).json()).toEqual({ sent: true, again: false });
        break;
      }
      expect(job.scene_data.meshes.length).toBeGreaterThan(0);
      for (const name of job.names) {
        expect(job.shots[name]).toBeTruthy();
        const path = `orders/${job.order}/${encodeURIComponent(name)}`;
        expect((await ask('PUT', path, Buffer.from('not a picture'))).status).toBe(400);
        // The first one cannot be drawn: the catalog goes without it.
        expect((await (drawn++ ? ask('PUT', path, jpeg) : ask('DELETE', path))).status).toBe(200);
      }
    }
    expect(drawn).toBe(order.pictures);
    expect(calls.find((c) => c.method === 'sendDocument')?.payload.chat_id).toBe(78);
    expect(await (await call('GET', '/houses/orders/last', token)).json()).toMatchObject({ status: 'yuborildi', file: true });
    // The finished PDF opens in the app, for its owner only.
    expect(await (await call('GET', '/houses/orders', token)).json()).toMatchObject([{ id: order.id, file: true }]);
    const file = await call('GET', `/houses/orders/${order.id}/file`, token);
    expect([file.headers.get('Content-Type'), await file.text()]).toEqual(['application/pdf', 'video']);
    const stranger = await signIn(79);
    expect((await call('GET', `/houses/orders/${order.id}/file`, stranger)).status).toBe(404);
    expect(await (await call('GET', '/houses/orders', stranger)).json()).toEqual([]);
    const sent = calls.length;
    const drawings = Buffer.from(await (await call('POST', '/houses/drawings', token, wanted)).arrayBuffer());
    expect([drawings.subarray(0, 5).toString(), drawings.subarray(-8).toString().includes('EOF'), calls.length]).toEqual(['%PDF-', true, sent]);
    expect(await db.select().from(schema.catalogPictures)).toHaveLength(0);
    expect(await next()).toBeNull();
    // A new one can be cancelled.
    const second = (await (await call('POST', '/houses/orders', token, wanted)).json()) as CatalogOrder;
    expect((await call('DELETE', `/houses/orders/${second.id}`, token)).status).toBe(204);
    expect(await next()).toBeNull();
  }, 60_000);
  it('gives up on an order that cannot be sent after a few tries', async () => {
    const house = makeHouse({ plotLength: 30, plotWidth: 20, storeys: 1, bedrooms: 2, front: 'zamonaviy' });
    if (!house) throw new Error('No house');
    await signIn(78);
    const id = await createOrder(db, 78, house, 'eksteryer');
    if (!id) throw new Error('No order');
    await db.update(schema.catalogPictures).set({ data: await sharpDot() });
    const fails = async () => {
      throw new Error('Telegram does not answer');
    };
    for (let k = 0; k < 3; k++) await expect(finishOrder(db, id, fails)).rejects.toThrow();
    expect(await finishOrder(db, id, fails)).toBe('failed');
    expect((await lastOrder(db, 78))?.status).toBe('xato');
    expect(await nextJob(db)).toBeNull();
  }, 60_000);
  it('never sends a catalog whose pictures did not come out', async () => {
    const house = makeHouse({ plotLength: 30, plotWidth: 20, storeys: 1, bedrooms: 2, front: 'zamonaviy' });
    if (!house) throw new Error('No house');
    await signIn(78);
    const id = await createOrder(db, 78, house, 'eksteryer');
    if (!id) throw new Error('No order');
    const send = async () => {
      throw new Error('Must not be sent');
    };
    const lose = () => db.update(schema.catalogPictures).set({ skipped: true });
    for (let k = 0; k < 3; k++) {
      await lose();
      expect(await finishOrder(db, id, send)).toBe('again');
      expect(await nextJob(db)).toMatchObject({ kind: 'draw', order: id });
    }
    // Switching the drawing computer on again gives lost pictures another chance.
    await lose();
    expect(await nextJob(db, { restart: true })).toMatchObject({ kind: 'draw', order: id });
    await lose();
    expect(await finishOrder(db, id, send)).toBe('failed');
    expect((await lastOrder(db, 78))?.status).toBe('xato');
  }, 60_000);
  it('answers in the chat with the facts of this customer only, and stops at the daily limit', async () => {
    const [token, other] = [await signIn(61), await signIn(62)];
    const mine = await create(token);
    await create(other);
    const question = { messages: [{ from: 'men', text: 'Hammomim qancha?' }], city: DEMO_CITY, consent: true };
    let seen: Parameters<Chat> | undefined;
    chat = async (...given) => {
      seen = given;
      return { text: 'Javob', actions: [] };
    };
    expect((await call('POST', '/chat', undefined, question)).status).toBe(401);
    expect((await call('POST', '/chat', token, { ...question, consent: false })).status).toBe(400);
    expect((await call('POST', '/chat', token, { ...question, messages: [{ from: 'ai', text: 'x' }] })).status).toBe(400);
    const res = await call('POST', '/chat', token, question);
    expect(await res.json()).toEqual({ text: 'Javob', actions: [], left: env.DAILY_CHAT_LIMIT - 1 });
    expect(seen![1].projects.map((p) => p.id)).toEqual([mine.id]);
    expect(seen![1].data.offers.length).toBeGreaterThan(0);
    chat = async () => {
      throw new GeminiError({ status: 429, message: 'limit' });
    };
    const busy = await call('POST', '/chat', token, question);
    expect([busy.status, ((await busy.json()) as { error: { code: string } }).error.code]).toEqual([503, 'ai_busy']);
    for (let i = 2; i < env.DAILY_CHAT_LIMIT; i++) await takeQuota(db, 61, 'chat', env.DAILY_CHAT_LIMIT);
    expect((await call('POST', '/chat', token, question)).status).toBe(429);
  });

  it('shows an admin the orders, the customers and the limits', async () => {
    const house = makeHouse({ plotLength: 30, plotWidth: 20, storeys: 1, bedrooms: 2, front: 'zamonaviy' });
    if (!house) throw new Error('No house');
    const [user, admin] = [await signIn(81), await signIn(99)];
    for (const path of ['orders', 'customers', 'customers/81', 'limits']) expect((await call('GET', `/admin/${path}`, user)).status).toBe(403);
    const read = async <T>(path: string) => (await (await call('GET', `/admin/${path}`, admin)).json()) as T;
    const id = await createOrder(db, 81, house, 'garaj');
    if (!id) throw new Error('No order');
    expect((await read<AdminOrder[]>('orders')).find((o) => o.id === id)).toMatchObject({ part: 'garaj', userId: 81, drawn: 0, status: 'navbatda' });
    // Only a failed order can be repeated.
    expect((await call('POST', `/admin/orders/${id}/repeat`, admin)).status).toBe(404);
    await db.update(schema.catalogOrders).set({ status: 'xato' }).where(eq(schema.catalogOrders.id, id));
    await db.delete(schema.catalogPictures).where(eq(schema.catalogPictures.orderId, id));
    expect((await read<AdminStats>('stats')).orders.failed).toBeGreaterThan(0);
    expect((await call('POST', `/admin/orders/${id}/repeat`, admin)).status).toBe(200);
    const [again] = (await read<AdminOrder[]>('orders')).filter((o) => o.userId === 81);
    expect(again).toMatchObject({ part: 'garaj', status: 'navbatda' });
    expect(again!.pictures).toBeGreaterThan(0);
    await db.update(schema.users).set({ firstName: 'Dil_noza' }).where(eq(schema.users.telegramId, 81));
    await db.insert(schema.leads).values({ userId: 81, phone: '+998901112233' });
    const find = async (q: string) => (await read<{ list: Customer[] }>(`customers?q=${encodeURIComponent(q)}`)).list.map((c) => c.id);
    for (const q of ['dil_', '1112233', '81']) expect(await find(q)).toContain(81);
    // An underscore is a letter here, not "any letter".
    expect(await find('dil_o')).toEqual([]);
    expect(await read<CustomerPage>('customers/81')).toMatchObject({ orders: 1, leads: 1, phone: '+998901112233', lastOrders: [{ part: 'garaj' }] });
    expect((await call('GET', '/admin/customers/123456', admin)).status).toBe(404);
    const limits = await read<AdminLimits>('limits');
    expect(limits.database.bytes).toBeGreaterThan(1_000_000);
    expect(limits.drawing.waiting).toBe(again!.pictures);
    expect(JSON.stringify(limits)).not.toContain(env.BOT_TOKEN);
    await db.delete(schema.catalogOrders).where(eq(schema.catalogOrders.userId, 81));
  }, 60_000);
  it('keeps pictures in the file storage, moves the old ones there and leaves nothing behind', async () => {
    const kept = new Map<string, Buffer>();
    let down = false;
    const files: Files = {
      folder: 'production',
      put: async (key, data) => {
        if (down) throw new Error('down');
        kept.set(key, data);
      },
      get: async (key) => kept.get(key) ?? null,
      remove: async (key) => void kept.delete(key),
    };
    const jobs: Promise<unknown>[] = [];
    const stored = createApp({ env, db, files, bot, answer, defer: (p) => void jobs.push(p) });
    const ask = async (method: string, path: string, token: string, body?: unknown) => {
      const res = await stored.request(`/api${path}`, {
        method,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        ...(body !== undefined && { body: JSON.stringify(body) }),
      });
      await Promise.all(jobs.splice(0));
      return res;
    };
    const inDatabase = async () => (await pool.query<{ n: number }>('select (select count(data) from story_media)::int + (select count(data) from catalog_pictures)::int n')).rows[0]!.n;
    const [user, admin] = [await signIn(91), await signIn(99)];
    const jpeg = await sharpDot();
    const photo = { stage: 'keyin', photo: `data:image/jpeg;base64,${jpeg.toString('base64')}` };
    const { id } = (await (await ask('POST', '/stories', user, { name: 'Aziza', city: 'Farg‘ona', text: 'Hammomimiz juda chiroyli chiqdi.', rating: 5, consent: true })).json()) as { id: string };
    const media = async () => ((await (await ask('GET', '/stories/mine', user)).json()) as Story[])[0]!.media;

    // One from before the storage, one while it is down, one as usual.
    await call('POST', `/stories/${id}/photos`, user, photo);
    down = true;
    expect((await ask('POST', `/stories/${id}/photos`, user, photo)).status).toBe(201);
    down = false;
    expect([await inDatabase(), kept.size]).toEqual([2, 0]);
    await ask('POST', `/stories/${id}/photos`, user, photo);
    expect([await inDatabase(), kept.size]).toEqual([2, 1]);
    await ask('GET', '/admin/limits', admin);
    expect([await inDatabase(), kept.size]).toEqual([0, 3]);
    expect(((await (await ask('GET', '/admin/limits', admin)).json()) as AdminLimits).storage).toEqual({ on: true, files: 3, bytes: 3 * jpeg.length });
    for (const m of await media()) expect(Buffer.from(await (await stored.request(m.url)).arrayBuffer())).toEqual(jpeg);
    await ask('DELETE', `/stories/${id}/media/${(await media())[0]!.id}`, user);
    expect(kept.size).toBe(2);

    // A catalog: drawn into the storage, one picture is lost there and drawn again, then all are deleted.
    const house = makeHouse({ plotLength: 30, plotWidth: 20, storeys: 1, bedrooms: 2, front: 'zamonaviy' });
    const order = house && (await createOrder(db, 91, house, 'eksteryer'));
    if (!order) throw new Error('No order');
    const rows = await db.select().from(schema.catalogPictures);
    for (const r of rows) expect(await savePicture(db, order, r.name, jpeg, files)).toBe(true);
    expect([await inDatabase(), kept.size]).toEqual([0, 2 + rows.length]);
    expect(await savePicture(db, order, 'yo-q', jpeg, files)).toBe(false);
    expect(kept.size).toBe(2 + rows.length);
    expect(await nextJob(db)).toMatchObject({ kind: 'finish', order });
    const [one] = await db.select().from(schema.catalogPictures).limit(1);
    kept.delete(one!.fileKey!);
    const send = async () => ({ id: 'f', size: 1 });
    expect(await finishOrder(db, order, send, files)).toBe('again');
    expect(await nextJob(db)).toMatchObject({ kind: 'draw', names: [one!.name] });
    await savePicture(db, order, one!.name, jpeg, files);
    expect(await finishOrder(db, order, send, files)).toBe('sent');
    // Files of another deployment are left to it.
    await db.insert(schema.oldFiles).values({ key: 'preview/katalog/x.jpg' });
    await tidyFiles(db, files);
    expect(kept.size).toBe(2);
    expect(await db.select().from(schema.oldFiles)).toEqual([{ key: 'preview/katalog/x.jpg' }]);

    // Whoever deletes their data takes the photos along.
    await stored.request('/api/telegram', {
      method: 'POST',
      headers: { 'X-Telegram-Bot-Api-Secret-Token': env.TELEGRAM_WEBHOOK_SECRET },
      body: JSON.stringify({ update_id: 900_001, callback_query: { id: '1', chat_instance: '1', from: from(91), data: 'wipe:yes', message: { message_id: 1, date: 1, chat: { id: 91, type: 'private', first_name: 'T' } } } }),
    });
    await Promise.all(jobs);
    expect(kept.size).toBe(0);
  }, 60_000);
  it('gives the key of the drawing computer only to an admin', async () => {
    calls.length = 0;
    await command(5, '/kompyuter');
    expect(calls.some((c) => c.method === 'sendDocument')).toBe(false);
    await command(99, '/kompyuter');
    expect(calls.some((c) => c.method === 'sendDocument')).toBe(true);
  });
});
