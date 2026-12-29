/**
 * SAMPLE DATA. Shops, phones, prices and labour rates below are invented so the app
 * can be tried out. Every row is stored with is_demo = true and shown as "NAMUNA".
 */
import type { LabourRate, Level, Material, Role } from './domain.js';

export const DEMO_CITY = 'Namuna shahar';
export const DEMO_SHOPS = [
  { name: 'Namuna do‘kon A', city: DEMO_CITY, phone: '+998 00 000 00 01', factor: 0.94 },
  { name: 'Namuna do‘kon B', city: DEMO_CITY, phone: '+998 00 000 00 02', factor: 1 },
  { name: 'Namuna do‘kon C', city: DEMO_CITY, phone: '+998 00 000 00 03', factor: 1.09 },
];

type DemoMaterial = Material & { price: number };
const tile = (lengthMm: number, widthMm: number, thicknessMm: number) => ({ lengthMm, widthMm, thicknessMm });
const single = (
  id: string,
  role: Role,
  name: string,
  unit: string,
  packName: string,
  packSize: number,
  price: number,
): DemoMaterial => ({ id, role, name, unit, packName, packSize, price, level: null });
const tiers = (
  id: string,
  role: Role,
  unit: string,
  packName: string,
  packSize: number,
  rows: Record<Level, [name: string, price: number, tile?: Material['tile']]>,
): DemoMaterial[] =>
  (Object.entries(rows) as [Level, [string, number, Material['tile']?]][]).map(([level, [name, price, t]]) => ({
    id: `${id}-${level}`,
    role,
    name,
    unit,
    packName,
    packSize,
    price,
    level,
    tile: t ?? null,
  }));

export const DEMO_MATERIALS: DemoMaterial[] = [
  ...tiers('devor-plitka', 'wall_tile', 'm²', 'quti (1,44 m²)', 1.44, {
    tejamkor: ['Devor plitkasi 20×30, oddiy', 95_000, tile(300, 200, 7)],
    ortacha: ['Devor plitkasi 30×60, mat', 165_000, tile(600, 300, 8)],
    premium: ['Devor keramograniti 60×120', 390_000, tile(1200, 600, 9)],
  }),
  ...tiers('pol-plitka', 'floor_tile', 'm²', 'quti (1,44 m²)', 1.44, {
    tejamkor: ['Pol plitkasi 30×30, sirpanmaydigan', 105_000, tile(300, 300, 8)],
    ortacha: ['Pol keramograniti 60×60, sirpanmaydigan', 190_000, tile(600, 600, 9)],
    premium: ['Pol keramograniti 60×120, sirpanmaydigan', 420_000, tile(1200, 600, 9)],
  }),
  ...tiers('unitaz', 'toilet', 'dona', 'dona', 1, {
    tejamkor: ['Unitaz, polga o‘rnatiladigan', 850_000],
    ortacha: ['Unitaz, sekin yopiladigan qopqoqli', 1_700_000],
    premium: ['Osma unitaz, installyatsiya bilan', 4_800_000],
  }),
  ...tiers('rakovina', 'basin', 'dona', 'dona', 1, {
    tejamkor: ['Rakovina 50 sm, oyoqli', 380_000],
    ortacha: ['Rakovina 60 sm, tumba bilan', 1_350_000],
    premium: ['Rakovina 80 sm, osma tumba va oyna bilan', 3_900_000],
  }),
  ...tiers('rakovina-kran', 'basin_mixer', 'dona', 'dona', 1, {
    tejamkor: ['Rakovina aralashtirgichi, oddiy', 180_000],
    ortacha: ['Rakovina aralashtirgichi, latun', 420_000],
    premium: ['Rakovina aralashtirgichi, dizaynerlik', 1_150_000],
  }),
  ...tiers('dush-kran', 'shower_mixer', 'dona', 'dona', 1, {
    tejamkor: ['Dush va vanna aralashtirgichi, oddiy', 290_000],
    ortacha: ['Aralashtirgich, dush ustuni bilan', 950_000],
    premium: ['Termostatli yashirin dush tizimi', 3_600_000],
  }),
  ...tiers('dush-oyna', 'shower_enclosure', 'dona', 'dona', 1, {
    tejamkor: ['Dush pardasi va shtangasi 90×90', 160_000],
    ortacha: ['Dush oynasi 90×90, 6 mm', 2_300_000],
    premium: ['Dush oynasi 90×90, 8 mm, ramkasiz', 4_700_000],
  }),
  ...tiers('vanna', 'bathtub', 'dona', 'dona', 1, {
    tejamkor: ['Po‘lat vanna 170×70', 1_400_000],
    ortacha: ['Akril vanna 170×70, ekrani bilan', 2_600_000],
    premium: ['Quyma akril vanna 170×70', 6_200_000],
  }),
  single('yelim', 'glue', 'Plitka yelimi, nam xona uchun', 'kg', 'qop (25 kg)', 25, 62_000),
  single('zatirka', 'grout', 'Chok to‘ldirgich, suvga chidamli', 'kg', 'paket (2 kg)', 2, 48_000),
  single('gidro', 'waterproofing', 'Gidroizolyatsiya mastikasi', 'kg', 'chelak (5 kg)', 5, 210_000),
  single('gidro-lenta', 'waterproof_tape', 'Gidroizolyatsiya lentasi', 'm', 'o‘ram (10 m)', 10, 95_000),
  single('grunt', 'primer', 'Chuqur singuvchi grunt', 'litr', 'kanistr (5 l)', 5, 70_000),
  single('silikon', 'silicone', 'Sanitar silikon, 280 ml', 'dona', 'dona', 1, 42_000),
  single('krestik', 'tile_spacers', 'Plitka tekislash tizimi', 'm²', 'to‘plam (10 m²)', 10, 55_000),
  single('shift-panel', 'ceiling_panel', 'Shift paneli PVX', 'm²', 'panel (0,75 m²)', 0.75, 38_000),
  single('shift-profil', 'ceiling_profile', 'Shift profili', 'm', 'dona (3 m)', 3, 24_000),
  single('chiroq', 'lamp', 'LED chiroq, namlikdan himoyalangan', 'dona', 'dona', 1, 45_000),
  single('ventilyator', 'fan', 'Tortuvchi ventilyator 100 mm', 'dona', 'dona', 1, 190_000),
  single('eshik', 'door', 'Eshik, namga chidamli, quti bilan', 'dona', 'to‘plam', 1, 1_450_000),
  single('kanalizatsiya', 'sewer_set', 'Kanalizatsiya quvurlari to‘plami', 'to‘plam', 'to‘plam', 1, 260_000),
  single('suv-quvur', 'water_set', 'Suv quvurlari va ulagichlar to‘plami', 'to‘plam', 'to‘plam', 1, 480_000),
  single('trap', 'floor_drain', 'Pol oqavasi (trap)', 'dona', 'dona', 1, 180_000),
  single('sifon', 'siphon', 'Rakovina sifoni', 'dona', 'dona', 1, 55_000),
];

export const DEMO_LABOUR: Omit<LabourRate, 'isDemo' | 'updatedAt'>[] = [
  { id: 'demolition', name: 'Eski plitkani ko‘chirish', unit: 'm²', min: 20_000, max: 35_000 },
  { id: 'waterproofing', name: 'Gidroizolyatsiya', unit: 'm²', min: 25_000, max: 45_000 },
  { id: 'tiling', name: 'Plitka terish', unit: 'm²', min: 80_000, max: 140_000 },
  { id: 'ceiling', name: 'Shift o‘rnatish', unit: 'm²', min: 50_000, max: 90_000 },
  { id: 'plumbing', name: 'Santexnika nuqtasi', unit: 'nuqta', min: 150_000, max: 280_000 },
  { id: 'electric', name: 'Elektr nuqtasi', unit: 'nuqta', min: 50_000, max: 90_000 },
];
