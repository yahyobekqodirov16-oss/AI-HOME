import { z } from 'zod';
import { houseInput } from './house-maker.js';
import { BUILDINGS } from './yard-things.js';

export const LEVELS = ['tejamkor', 'ortacha', 'premium'] as const;
export type Level = (typeof LEVELS)[number];
export const LEVEL_NAMES: Record<Level, string> = {
  tejamkor: 'Tejamkor',
  ortacha: 'O‘rtacha',
  premium: 'Premium',
};

export const STYLES = [
  {
    id: 'oq-minimal',
    name: 'Oq minimal',
    about: 'Oq devor, och kulrang pol, ortiqcha bezaksiz.',
    wall: '#f4f4f1',
    accent: '#dcdcd6',
    floor: '#b9bab7',
    metal: '#8d9499',
  },
  {
    id: 'tabiiy-yogoch',
    name: 'Tabiiy yog‘och',
    about: 'Krem rang devor va yog‘och ko‘rinishidagi pol.',
    wall: '#f1e9dc',
    accent: '#c9a77c',
    floor: '#a57c52',
    metal: '#6b5a48',
  },
  {
    id: 'kulrang-beton',
    name: 'Kulrang beton',
    about: 'Beton ko‘rinishidagi yirik plitka, qora jihozlar.',
    wall: '#c4c6c7',
    accent: '#8f9396',
    floor: '#75797c',
    metal: '#24272a',
  },
  {
    id: 'moviy-milliy',
    name: 'Moviy naqsh',
    about: 'Oq devor va moviy naqshli bitta bezak devori.',
    wall: '#f6f5ef',
    accent: '#2f6f9f',
    floor: '#c9c2b2',
    metal: '#b08d4c',
  },
  {
    id: 'marmar',
    name: 'Marmar',
    about: 'Oq marmar ko‘rinishi, tilla rang jihozlar.',
    wall: '#f7f6f4',
    accent: '#d5d0c8',
    floor: '#e6e2db',
    metal: '#b8954f',
  },
  {
    id: 'yashil-sokin',
    name: 'Sokin yashil',
    about: 'Och yashil devor, tosh rang pol.',
    wall: '#dbe5d8',
    accent: '#7f9c82',
    floor: '#a8a496',
    metal: '#5e6660',
  },
] as const;
export type Style = (typeof STYLES)[number];
export type StyleId = Style['id'];
const styleIds = STYLES.map((s) => s.id) as [StyleId, ...StyleId[]];
export function styleById(id: string): Style {
  return STYLES.find((s) => s.id === id) ?? STYLES[0];
}

const metres = (label: string, min: number, max: number) =>
  z
    .number({ error: `${label}ni raqam bilan kiriting` })
    .min(min, `${label} kamida ${min} m bo‘lishi kerak`)
    .max(max, `${label} ko‘pi bilan ${max} m bo‘lishi mumkin`);

/** Length of the bathtub in the catalog, in metres. */
export const BATH_LENGTH = 1.7;
export const bathFits = (room: { length: number; width: number }): boolean => Math.max(room.length, room.width) >= BATH_LENGTH;

export const FIXTURES = ['dush', 'vanna', 'unitaz', 'rakovina'] as const;
export type FixtureKind = (typeof FIXTURES)[number];
/** Named as on the drawing: the door is always in the bottom wall. */
export const WALL_SIDES = ['top', 'left', 'right', 'bottom'] as const;
export type WallSide = (typeof WALL_SIDES)[number];
/** Where the customer put a fixture: the wall behind it and the distance of its near edge from the left or the top, in metres. */
export interface Placed {
  kind: FixtureKind;
  wall: WallSide;
  at: number;
}
/** Things whose level can be chosen one by one, whatever the level of the rest. */
export const PICKS = [
  ['wall_tile', 'Devor plitkasi'],
  ['floor_tile', 'Pol plitkasi'],
  ['toilet', 'Unitaz'],
  ['basin', 'Rakovina'],
  ['basin_mixer', 'Rakovina krani'],
  ['shower_mixer', 'Dush krani'],
  ['shower_enclosure', 'Dush oynasi'],
  ['bathtub', 'Vanna'],
] as const;
export type PickRole = (typeof PICKS)[number][0];
const pickRoles = PICKS.map(([role]) => role) as [PickRole, ...PickRole[]];
const isPick = (role: Role): role is PickRole => PICKS.some(([x]) => x === role);

/** Surfaces the customer can colour, with the colours on offer. */
export const SURFACES = [
  ['wall', 'Devor', ['#f4f4f1', '#f1e9dc', '#dbe5d8', '#d3e2ea', '#ecd9d0', '#c4c6c7', '#8f9396']],
  ['accent', 'Bezak devor', ['#dcdcd6', '#c9a77c', '#7f9c82', '#2f6f9f', '#0b6e7f', '#c45e30', '#4b5054']],
  ['floor', 'Pol', ['#b9bab7', '#e6e2db', '#c9c2b2', '#a8a496', '#a57c52', '#75797c', '#3f4548']],
  ['metal', 'Kran va tutqich', ['#8d9499', '#b8954f', '#6b5a48', '#24272a']],
] as const;
export type Surface = (typeof SURFACES)[number][0];
const color = z.string().regex(/^#[0-9a-f]{6}$/, 'Rang noto‘g‘ri');

export const projectInput = z
  .object({
    city: z.string().trim().min(1, 'Shaharni tanlang').max(80),
    level: z.enum(LEVELS),
    style: z.enum(styleIds),
    wet: z.enum(['dush', 'vanna']),
    length: metres('Uzunlik', 1, 10),
    width: metres('Kenglik', 0.9, 10),
    height: metres('Balandlik', 2, 4),
    doorWidth: metres('Eshik eni', 0.5, 1.5),
    doorHeight: metres('Eshik bo‘yi', 1.7, 2.6),
    // Everything below is chosen in the 3D workshop. Missing means: the app decides.
    layout: z
      .array(z.object({ kind: z.enum(FIXTURES), wall: z.enum(WALL_SIDES), at: z.number().min(0).max(10) }))
      .max(3)
      .optional(),
    doorAt: z.number().min(0).max(10).optional(),
    colors: z.object({ wall: color, accent: color, floor: color, metal: color }).partial().optional(),
    picks: z.partialRecord(z.enum(pickRoles), z.enum(LEVELS)).optional(),
  })
  .refine((v) => v.doorHeight <= v.height, {
    path: ['doorHeight'],
    message: 'Eshik xonadan baland bo‘lolmaydi',
  })
  .refine((v) => v.doorWidth < Math.max(v.length, v.width), {
    path: ['doorWidth'],
    message: 'Eshik devordan keng bo‘lolmaydi',
  })
  .refine((v) => v.wet === 'dush' || bathFits(v), {
    path: ['wet'],
    message: 'Vanna bu xonaga sig‘maydi, dush tanlang',
  });
export type ProjectInput = z.infer<typeof projectInput>;

/** The style with the customer's own colours on top. */
export function lookOf(input: Pick<ProjectInput, 'style' | 'colors'>): Record<Surface, string> & { name: string; about: string } {
  const { name, about, wall, accent, floor, metal } = styleById(input.style);
  return { name, about, wall, accent, floor, metal, ...input.colors };
}
/** Level of one thing when the rest is of `level`. */
export function levelOf(input: Pick<ProjectInput, 'picks'>, role: Role, level: Level): Level {
  return (isPick(role) ? input.picks?.[role] : undefined) ?? level;
}

/** Which quantity rule a material follows. */
export const ROLES = [
  'wall_tile',
  'floor_tile',
  'glue',
  'grout',
  'waterproofing',
  'waterproof_tape',
  'primer',
  'silicone',
  'tile_spacers',
  'ceiling_panel',
  'ceiling_profile',
  'lamp',
  'fan',
  'door',
  'sewer_set',
  'water_set',
  'floor_drain',
  'siphon',
  'toilet',
  'basin',
  'basin_mixer',
  'shower_mixer',
  'shower_enclosure',
  'bathtub',
  // Not part of a bathroom: listed among raw materials and used by the calculators.
  'raw',
] as const;
export type Role = (typeof ROLES)[number];

export interface Material {
  id: string;
  name: string;
  role: Role;
  /** null: the same material is used at every level. */
  level: Level | null;
  /** Unit the quantity is calculated in, for example m² or kg. */
  unit: string;
  /** How it is sold, for example "qop (25 kg)". */
  packName: string;
  /** How many units one pack holds. */
  packSize: number;
  tile?: { lengthMm: number; widthMm: number; thicknessMm: number } | null;
}

export interface Offer {
  materialId: string;
  shopId: string;
  shopName: string;
  /** Empty when the shop publishes no number. */
  shopPhone: string;
  /** So‘m for one pack. */
  price: number;
  updatedAt: string;
  isDemo: boolean;
  // Everything below is missing in catalogs calculated before real prices were collected.
  shopCity?: string;
  /** The seller is in another city and sells to the whole country. */
  national?: boolean;
  product?: string;
  /** What the source leaves unclear and the customer has to ask. */
  note?: string;
  sourceUrl?: string;
  priceFrom?: boolean;
  /** The source shows no date; updatedAt is only the day it was looked at. */
  undated?: boolean;
}

/** A shop in the customer's city, listed so that they can call it. */
export interface ShopContact {
  name: string;
  phone: string;
  address: string;
  sells: string;
}

export const LABOUR_ROLES = ['demolition', 'waterproofing', 'tiling', 'ceiling', 'plumbing', 'electric'] as const;
export type LabourRole = (typeof LABOUR_ROLES)[number];
export interface LabourRate {
  id: LabourRole;
  name: string;
  unit: string;
  /** So‘m for one unit. */
  min: number;
  max: number;
  isDemo: boolean;
  updatedAt: string;
}

export interface Range {
  min: number;
  max: number;
}
export interface EstimateLine {
  materialId: string;
  name: string;
  role: Role;
  unit: string;
  packName: string;
  /** Missing in catalogs calculated before the 3D view existed. */
  tile?: Material['tile'];
  quantity: number;
  packs: number;
  /** null when no shop in this city has a price. */
  cost: Range | null;
  stale: boolean;
  offers: Offer[];
}
export interface LabourLine {
  id: LabourRole;
  name: string;
  unit: string;
  quantity: number;
  cost: Range;
}
export interface LevelEstimate {
  level: Level;
  lines: EstimateLine[];
  materials: Range;
  labour: Range;
  total: Range;
  missingPrices: number;
}
export interface Measures {
  wallArea: number;
  floorArea: number;
  waterproofArea: number;
  perimeter: number;
}
export interface EstimateResult {
  calculatedAt: string;
  measures: Measures;
  levels: Record<Level, LevelEstimate>;
  labourLines: LabourLine[];
  warnings: string[];
  /** Some shop prices are invented samples. */
  isDemo: boolean;
  /** Labour rates are invented samples. */
  labourIsDemo?: boolean;
  localShops?: ShopContact[];
}

export interface AiNotes {
  summary: string;
  observations: string[];
  askMaster: string[];
  createdAt: string;
}

/** Why the app chose what it chose, for catalogs made from the customer's own words. */
export interface AiDesign {
  /** What the customer wrote. */
  wish: string;
  budget: number | null;
  reasons: string[];
  /** 'qoida': simple rules in this app, nothing was sent to an AI service. */
  by: 'gemini' | 'qoida';
}
export interface Project {
  id: string;
  input: ProjectInput;
  result: EstimateResult;
  photoCount: number;
  aiNotes: AiNotes | null;
  aiDesign: AiDesign | null;
  /** Prices changed after this catalog was calculated. Set only when one catalog is opened. */
  outdated?: boolean;
  createdAt: string;
  updatedAt: string;
}
export interface SessionUser {
  telegramId: number;
  firstName: string;
  isAdmin: boolean;
}
/** A sign-in begun on the web page. The code goes to the bot, the number is compared there, the secret stays in the browser. */
export interface WebLogin {
  id: string;
  secret: string;
  code: string;
  number: number;
  botUsername: string;
}
export interface AppConfig {
  cities: { name: string; isDemo: boolean }[];
  aiEnabled: boolean;
  botUsername: string;
}
export interface Shop {
  id: string;
  name: string;
  city: string;
  phone: string;
  national: boolean;
  isDemo: boolean;
  active: boolean;
}
export const shopInput = z.object({
  name: z.string().trim().min(2, 'Do‘kon nomini kiriting').max(80),
  city: z.string().trim().min(2, 'Shaharni kiriting').max(80),
  /** Some shops publish no number, so it may be empty, but not half typed. */
  phone: z
    .string()
    .trim()
    .max(40)
    .refine((x) => x === '' || x.length >= 5, 'Telefonni to‘liq kiriting yoki bo‘sh qoldiring'),
  national: z.boolean().default(false),
  active: z.boolean().default(true),
});
export type ShopInput = z.infer<typeof shopInput>;
const som = z.number().int().min(0).max(1_000_000_000);
export const priceInput = z.object({
  materialId: z.string().min(1).max(80),
  shopId: z.uuid(),
  /** null removes the price. */
  price: som.min(1).nullable(),
});
export const labourInput = z
  .object({ min: som, max: som })
  .refine((v) => v.min <= v.max, { message: 'Eng kam narx eng ko‘pidan katta bo‘lmasin' });
export const priceImport = z.object({
  shopId: z.uuid(),
  rows: z
    .array(z.object({ materialId: z.string().min(1).max(80), price: som.min(1) }))
    .min(1, 'Jadvalda narx topilmadi')
    .max(500, 'Bir martada ko‘pi bilan 500 qator'),
});
export type PriceImport = z.infer<typeof priceImport>;

export const LEAD_STATUSES = ['yangi', 'boglanildi', 'yopildi'] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];
export const LEAD_STATUS_NAMES: Record<LeadStatus, string> = {
  yangi: 'Yangi',
  boglanildi: 'Bog‘lanildi',
  yopildi: 'Yopildi',
};
export const leadInput = z.object({
  phone: z
    .string()
    .trim()
    .transform((s) => s.replace(/[\s()-]/g, ''))
    // Nine digits is how people write a local number; keep one form in the database.
    .transform((s) => (/^\d{9}$/.test(s) ? `+998${s}` : /^998\d{9}$/.test(s) ? `+${s}` : s))
    .pipe(z.string().regex(/^\+\d{9,15}$/, 'Telefon raqamini to‘liq yozing, masalan 90 123 45 67')),
  note: z.string().trim().max(500, 'Izoh juda uzun').default(''),
});
export type LeadInput = z.input<typeof leadInput>;
export interface Lead {
  id: string;
  firstName: string;
  username: string | null;
  phone: string;
  note: string;
  status: LeadStatus;
  /** null when the customer deleted the catalog. */
  project: { input: ProjectInput; total: Range } | null;
  createdAt: string;
}
export interface AdminStats {
  users: { total: number; week: number };
  projects: { total: number; week: number };
  pdfs: { total: number; week: number };
  leads: { total: number; week: number; waiting: number };
  orders: { total: number; week: number; open: number; failed: number };
  /** Customer stories nobody has looked at yet. */
  waitingStories: number;
  /** Prices of visible shops that are older than 30 days. */
  stalePrices: number;
  sources: { source: string | null; users: number; projects: number; leads: number }[];
}
export interface AdminData {
  materials: Material[];
  shops: Shop[];
  offers: Offer[];
  labour: LabourRate[];
}

/** A photo made small on the phone, as a data address. */
export const photo = z
  .string()
  .max(1_600_000, 'Rasm juda katta')
  .regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/, 'Rasm o‘qilmadi, boshqasini tanlang');
export const pdfInput = z.object({ picture: photo.optional() });
/** The whole house, one side of it, the yard, one room, or one building of the yard by itself. */
export const CATALOG_PARTS = ['uy', 'interyer', 'eksteryer', 'hovli', 'xona', ...BUILDINGS] as const;
export type CatalogPart = (typeof CATALOG_PARTS)[number];
/** The house itself is made again on the server from the answers, so that nobody can send other numbers. */
export const houseCatalogInput = z
  .object({
  house: houseInput,
  /** The whole album, or only what is needed for the rooms or the outside. */
  part: z.enum(CATALOG_PARTS).default('uy'),
})
  .refine(({ house, part }) => (part === 'xona') === !!house.room, 'Bitta xona faqat xona katalogi bo‘lib chiqadi');
export type HouseCatalogInput = z.output<typeof houseCatalogInput>;
/** A catalog with renders, prepared in the background and sent to the chat. */
export interface CatalogOrder extends HouseCatalogInput {
  id: string;
  status: 'navbatda' | 'chizilmoqda' | 'yuborildi' | 'xato';
  pictures: number;
  drawn: number;
  /** The finished PDF can be opened in the app. */
  file: boolean;
  createdAt: string;
}
export const ORDER_STATUS_NAMES: Record<CatalogOrder['status'], string> = {
  navbatda: 'Navbatda',
  chizilmoqda: 'Chizilmoqda',
  yuborildi: 'Yuborildi',
  xato: 'Chiqmadi',
};
/** An order as the admin sees it. */
export interface AdminOrder extends CatalogOrder {
  userId: number;
  firstName: string;
  username: string | null;
  updatedAt: string;
}
export interface Customer {
  id: number;
  firstName: string;
  username: string | null;
  source: string | null;
  createdAt: string;
  orders: number;
  projects: number;
  leads: number;
  phone: string | null;
}
export interface CustomerPage extends Customer {
  lastOrders: AdminOrder[];
  lastProjects: { id: string; input: ProjectInput; total: Range; createdAt: string }[];
  lastLeads: { id: string; phone: string; note: string; status: LeadStatus; createdAt: string }[];
  /** What is used up today. */
  today: { ai: number; chat: number; catalog: number; pdf: number };
}
/** Only what the app can measure by itself; the rest is read on the pages of the services. */
export interface AdminLimits {
  database: { bytes: number; tables: { name: string; bytes: number }[] };
  /** Pictures outside the database. */
  storage: { on: boolean; files: number; bytes: number };
  ai: { model: string; keys: number; today: number; month: number };
  /** Questions in the AI chat; one question can take several requests to Gemini. */
  chat: { today: number; month: number };
  /** For one customer in one day. */
  perCustomer: { ai: number; chat: number; catalog: number; pdf: number };
  today: { catalog: number; pdf: number };
  month: { sent: number; failed: number };
  drawing: { waiting: number; lastTaken: string | null };
}
export const aiDesignInput = z.object({
  city: z.string().trim().min(1, 'Shaharni tanlang').max(80),
  length: metres('Uzunlik', 1, 10),
  width: metres('Kenglik', 0.9, 10),
  height: metres('Balandlik', 2, 4),
  doorWidth: metres('Eshik eni', 0.5, 1.5),
  doorHeight: metres('Eshik bo‘yi', 1.7, 2.6),
  wish: z.string().trim().min(3, 'Istagingizni bir-ikki so‘z bilan yozing').max(1000, 'Matn juda uzun'),
  budget: z.number().int().min(500_000, 'Byudjet juda kichik').max(1_000_000_000).nullable(),
  /** Without consent nothing leaves this app and simple rules choose. */
  consent: z.boolean(),
  photo: photo.nullable(),
});
export type AiDesignInput = z.infer<typeof aiDesignInput>;

/** What a customer sees when browsing materials and using the calculators and the 3D workshop. */
export interface MaterialsData {
  materials: Material[];
  offers: Offer[];
  labour: LabourRate[];
  localShops: ShopContact[];
}

export const STORY_STATUSES = ['yangi', 'chiqdi', 'yashirin'] as const;
export type StoryStatus = (typeof STORY_STATUSES)[number];
export const STORY_STATUS_NAMES: Record<StoryStatus, string> = {
  yangi: 'Yangi',
  chiqdi: 'Ko‘rinadi',
  yashirin: 'Yashirin',
};
export const PHOTO_STAGES = ['oldin', 'keyin'] as const;
export type PhotoStage = (typeof PHOTO_STAGES)[number];
export const MAX_STORY_PHOTOS = 6;
export interface StoryMedia {
  id: string;
  kind: 'rasm' | 'video';
  stage: PhotoStage | null;
  url: string;
}
/** A customer's finished home: shown only with their permission and after an admin looked at it. */
export interface Story {
  id: string;
  name: string;
  city: string;
  text: string;
  rating: number | null;
  /** Page of the video on YouTube, Instagram or Telegram. */
  videoUrl: string;
  status: StoryStatus;
  media: StoryMedia[];
  createdAt: string;
}
export const storyInput = z.object({
  name: z.string().trim().min(2, 'Ismingizni yozing').max(60),
  city: z.string().trim().min(2, 'Shahar yoki tumanni yozing').max(80),
  text: z.string().trim().min(10, 'Fikringizni bir-ikki gap bilan yozing').max(1000, 'Fikr juda uzun'),
  rating: z.number().int().min(1).max(5).nullable(),
  videoUrl: z
    .string()
    .trim()
    .max(300)
    .refine(
      (x) => x === '' || /^https:\/\/((www|m)\.)?(youtube\.com|youtu\.be|instagram\.com|t\.me)\//.test(x),
      'YouTube, Instagram yoki Telegram havolasini qo‘ying',
    )
    .default(''),
  consent: z.literal(true, { error: 'Ko‘rsatishga rozilik belgisini qo‘ying' }),
});
export type StoryInput = z.input<typeof storyInput>;
export const storyPhotoInput = z.object({ stage: z.enum(PHOTO_STAGES), photo });

/** Everything on the first screen that shows whether the app can be trusted. Counted from the database. */
export interface HomeData {
  /** Customers who made at least one catalog; admins are not counted. */
  people: number;
  catalogs: number;
  stories: Story[];
}
