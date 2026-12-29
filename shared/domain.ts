import { z } from 'zod';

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

export interface Project {
  id: string;
  input: ProjectInput;
  result: EstimateResult;
  photoCount: number;
  aiNotes: AiNotes | null;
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
