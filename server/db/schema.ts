import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  customType,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import {
  LABOUR_ROLES,
  LEAD_STATUSES,
  LEVELS,
  PHOTO_STAGES,
  ROLES,
  STORY_STATUSES,
  type AiDesign,
  type AiNotes,
  type EstimateResult,
  type Material,
  type ProjectInput,
} from '../../shared/domain.js';
import type { HouseInput } from '../../shared/house-maker.js';
import type { CatalogPart } from '../../shared/domain.js';
import type { BotAct, BotAlbum, BotEntry, BotQuestion } from '../services/bot-talk.js';

export const levelEnum = pgEnum('level', LEVELS);
export const roleEnum = pgEnum('material_role', ROLES);
export const labourEnum = pgEnum('labour_role', LABOUR_ROLES);
export const usageEnum = pgEnum('usage_kind', ['catalog', 'recalculate', 'pdf', 'ai', 'lead', 'chat']);
export const leadStatusEnum = pgEnum('lead_status', LEAD_STATUSES);

export const storyStatusEnum = pgEnum('story_status', STORY_STATUSES);
export const mediaKindEnum = pgEnum('media_kind', ['rasm', 'video']);
export const photoStageEnum = pgEnum('photo_stage', PHOTO_STAGES);
const bytea = customType<{ data: Buffer }>({ dataType: () => 'bytea' });

const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp('updated_at', { withTimezone: true }).notNull().defaultNow();

export const users = pgTable('users', {
  telegramId: bigint('telegram_id', { mode: 'number' }).primaryKey(),
  firstName: text('first_name').notNull(),
  username: text('username'),
  /** First ?start= payload, tells which video or advert brought the customer. */
  source: text('source'),
  /** null: not asked yet. */
  aiConsent: boolean('ai_consent'),
  aiConsentAt: timestamp('ai_consent_at', { withTimezone: true }),
  createdAt: createdAt(),
});

/** The talk with the bot. Telegram shows it, but a bot cannot read it back, so its last part is kept here. */
export const botTalks = pgTable('bot_talks', {
  userId: bigint('user_id', { mode: 'number' })
    .primaryKey()
    .references(() => users.telegramId, { onDelete: 'cascade' }),
  /** When the customer allowed their words and photos to go to the AI. */
  agreedAt: timestamp('agreed_at', { withTimezone: true }),
  messages: jsonb('messages').$type<BotEntry[]>().notNull().default([]),
  /** The house made in the bot, or the one whose drawings were sent there last. */
  house: jsonb('house').$type<HouseInput>(),
  /** What the buttons under the last answers do: a button itself holds only 64 bytes. */
  acts: jsonb('acts').$type<{ id: string; act: BotAct }[]>().notNull().default([]),
  /** Asked before the permission was given. */
  waiting: jsonb('waiting').$type<BotQuestion>(),
  /** Photos sent together come as separate messages. */
  album: jsonb('album').$type<BotAlbum>(),
  updatedAt: updatedAt(),
});

/** Somebody is signing in on the web page: the row lives for minutes, until the bot has said who it is. */
export const webLogins = pgTable(
  'web_logins',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** Only the browser that asked knows the secret itself. */
    secretHash: text('secret_hash').notNull(),
    /** Goes to the bot. */
    code: text('code').notNull().unique(),
    /** Stands on the web page; the customer has to pick the same one in the bot. */
    number: integer('number').notNull(),
    userId: bigint('user_id', { mode: 'number' }).references(() => users.telegramId, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => [index('web_logins_created_idx').on(t.createdAt)],
);

export const projects = pgTable(
  'projects',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: bigint('user_id', { mode: 'number' })
      .notNull()
      .references(() => users.telegramId, { onDelete: 'cascade' }),
    input: jsonb('input').$type<ProjectInput>().notNull(),
    result: jsonb('result').$type<EstimateResult>().notNull(),
    /** Telegram file ids; the photos themselves stay in Telegram. */
    photoFileIds: text('photo_file_ids')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    aiNotes: jsonb('ai_notes').$type<AiNotes>(),
    /** Set when the app chose everything from the customer's own words. */
    aiDesign: jsonb('ai_design').$type<AiDesign>(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('projects_user_idx').on(t.userId, t.createdAt)],
);

/** Customers who asked to be called back. */
export const leads = pgTable(
  'leads',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: bigint('user_id', { mode: 'number' })
      .notNull()
      .references(() => users.telegramId, { onDelete: 'cascade' }),
    projectId: uuid('project_id').references(() => projects.id, { onDelete: 'set null' }),
    phone: text('phone').notNull(),
    note: text('note').notNull().default(''),
    status: leadStatusEnum('status').notNull().default('yangi'),
    createdAt: createdAt(),
  },
  (t) => [index('leads_created_idx').on(t.createdAt), index('leads_user_idx').on(t.userId)],
);

/** What customers say about their finished home. Nothing is public until an admin approves it. */
export const stories = pgTable(
  'stories',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** Whoever wrote it: the customer, or an admin on behalf of a customer who agreed. */
    userId: bigint('user_id', { mode: 'number' })
      .notNull()
      .references(() => users.telegramId, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    city: text('city').notNull(),
    text: text('text').notNull(),
    rating: integer('rating'),
    videoUrl: text('video_url').notNull().default(''),
    status: storyStatusEnum('status').notNull().default('yangi'),
    /** When permission to show it was given; a story cannot exist without it. */
    consentAt: timestamp('consent_at', { withTimezone: true }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('stories_status_idx').on(t.status, t.createdAt), index('stories_user_idx').on(t.userId)],
);
/** Photos, made small on the phone, are in the file storage. Videos stay in Telegram. */
export const storyMedia = pgTable(
  'story_media',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    storyId: uuid('story_id')
      .notNull()
      .references(() => stories.id, { onDelete: 'cascade' }),
    kind: mediaKindEnum('kind').notNull(),
    stage: photoStageEnum('stage'),
    /** Waits here only while the file storage has no keys or does not answer, see services/files.ts. */
    data: bytea('data'),
    /** Where the file storage keeps it. */
    fileKey: text('file_key'),
    fileBytes: integer('file_bytes'),
    fileId: text('file_id'),
    createdAt: createdAt(),
  },
  (t) => [index('story_media_story_idx').on(t.storyId)],
);

export const shops = pgTable('shops', {
  id: uuid('id').primaryKey().defaultRandom(),
  /** Set for shops that came with a price collection, so that loading it again changes nothing. */
  key: text('key').unique(),
  name: text('name').notNull(),
  city: text('city').notNull(),
  /** Empty when the shop publishes no number. */
  phone: text('phone').notNull(),
  address: text('address').notNull().default(''),
  sells: text('sells').notNull().default(''),
  /** Sells to the whole country: its prices are used in every city. */
  national: boolean('national').notNull().default(false),
  isDemo: boolean('is_demo').notNull().default(false),
  active: boolean('active').notNull().default(true),
  createdAt: createdAt(),
});

export const materials = pgTable('materials', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  role: roleEnum('role').notNull(),
  level: levelEnum('level'),
  unit: text('unit').notNull(),
  packName: text('pack_name').notNull(),
  packSize: real('pack_size').notNull(),
  tile: jsonb('tile').$type<Material['tile']>(),
  sort: integer('sort').notNull().default(0),
});

export const prices = pgTable(
  'prices',
  {
    materialId: text('material_id')
      .notNull()
      .references(() => materials.id, { onDelete: 'cascade' }),
    shopId: uuid('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    /** So‘m for one pack. */
    price: integer('price').notNull(),
    /** What exactly is sold at this price, when it was taken from a web page. */
    product: text('product').notNull().default(''),
    note: text('note').notNull().default(''),
    sourceUrl: text('source_url').notNull().default(''),
    /** "From" price: the real one can be higher. */
    priceFrom: boolean('price_from').notNull().default(false),
    /** The page shows no date, so the age of the price is unknown. */
    undated: boolean('undated').notNull().default(false),
    isDemo: boolean('is_demo').notNull().default(false),
    updatedAt: updatedAt(),
  },
  (t) => [primaryKey({ columns: [t.materialId, t.shopId] })],
);

export const labourRates = pgTable('labour_rates', {
  id: labourEnum('id').primaryKey(),
  name: text('name').notNull(),
  unit: text('unit').notNull(),
  min: integer('min').notNull(),
  max: integer('max').notNull(),
  isDemo: boolean('is_demo').notNull().default(false),
  sort: integer('sort').notNull().default(0),
  updatedAt: updatedAt(),
});

export const usageEvents = pgTable(
  'usage_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: bigint('user_id', { mode: 'number' })
      .notNull()
      .references(() => users.telegramId, { onDelete: 'cascade' }),
    kind: usageEnum('kind').notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('usage_user_idx').on(t.userId, t.kind, t.createdAt)],
);

export const orderStatusEnum = pgEnum('order_status', ['navbatda', 'chizilmoqda', 'yuborildi', 'xato']);
/** A house catalog the customer asked for. Another computer draws its pictures one by one, then the PDF goes to the chat. */
export const catalogOrders = pgTable(
  'catalog_orders',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: bigint('user_id', { mode: 'number' })
      .notNull()
      .references(() => users.telegramId, { onDelete: 'cascade' }),
    house: jsonb('house').$type<HouseInput>().notNull(),
    part: text('part').$type<CatalogPart>().notNull(),
    status: orderStatusEnum('status').notNull().default('navbatda'),
    /** How often its PDF was made and sent. */
    tries: integer('tries').notNull().default(0),
    /** The finished PDF, which stays with Telegram: the app shows it from there. */
    fileId: text('file_id'),
    fileSize: integer('file_size'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('catalog_orders_status_idx').on(t.status, t.createdAt), index('catalog_orders_user_idx').on(t.userId, t.createdAt)],
);
/** The pictures wait here only until the PDF is sent, then they are deleted. */
export const catalogPictures = pgTable(
  'catalog_pictures',
  {
    orderId: uuid('order_id')
      .notNull()
      .references(() => catalogOrders.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    /** Pictures of one scene are drawn together. */
    scene: text('scene').notNull(),
    sort: integer('sort').notNull(),
    /** Waits here only while the file storage has no keys or does not answer, see services/files.ts. */
    data: bytea('data'),
    /** Where the file storage keeps it. */
    fileKey: text('file_key'),
    fileBytes: integer('file_bytes'),
    /** Could not be drawn: the catalog goes without it. */
    skipped: boolean('skipped').notNull().default(false),
    takenAt: timestamp('taken_at', { withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.orderId, t.name] })],
);
/** Files whose rows are gone. Triggers (migration 0009) write here, so that no way of deleting a row leaves its file behind. */
export const oldFiles = pgTable('old_files', { key: text('key').primaryKey() });
