/** Quantity calculators. Pure functions; every norm that depends on the brand is a field the customer can change. */
import { groutKgPerM2, RULES } from './estimate.js';

export interface CalcField {
  key: string;
  label: string;
  unit: string;
  value: number;
  min: number;
  max: number;
  /** Shown only after "more": usual values that most people leave alone. */
  more?: boolean;
}
export interface CalcLine {
  label: string;
  value: number;
  unit: string;
  digits?: number;
  /** Raw material this amount is bought as; the app then shows packs and shop prices. */
  materialId?: string;
}
export interface Calculator {
  id: string;
  name: string;
  about: string;
  fields: CalcField[];
  /** What the customer has to know about this result. */
  note: string;
  run: (v: Record<string, number>) => CalcLine[];
}
const f = (key: string, label: string, unit: string, value: number, min: number, max: number, more = false): CalcField => ({
  key,
  label,
  unit,
  value,
  min,
  max,
  ...(more ? { more } : {}),
});
/** Every calculator reads only its own fields, so a missing key is a mistake in this file. */
const read = (v: Record<string, number>, key: string): number => {
  const value = v[key];
  if (value === undefined) throw new Error(`Calculator field is missing: ${key}`);
  return value;
};
const calc = (c: Omit<Calculator, 'run'> & { run: (get: (key: string) => number) => CalcLine[] }): Calculator => ({
  ...c,
  run: (v) => c.run((key) => read(v, key)),
});
const whole = (x: number) => Math.ceil(Math.round(x * 1e6) / 1e6);

const JOINT = 0.01;
const BRICK = { length: 0.25, width: 0.12, height: 0.065 };
/** Concrete of about M200, per 1 m³. */
const CONCRETE = { cement: 330, sand: 0.5, gravel: 0.8 };

export const CALCULATORS: Calculator[] = [
  calc({
    id: 'plitka',
    name: 'Plitka',
    about: 'Necha dona va necha quti',
    fields: [
      f('area', 'Maydon', 'm²', 20, 0.1, 5000),
      f('length', 'Plitka uzunligi', 'sm', 60, 1, 300),
      f('width', 'Plitka eni', 'sm', 30, 1, 300),
      f('pack', 'Bir qutida', 'm²', 1.44, 0.1, 10, true),
      f('reserve', 'Zaxira', '%', 10, 0, 50, true),
    ],
    note: 'Diagonal terilsa yoki xonada burchak ko‘p bo‘lsa, zaxirani 15% qiling.',
    run: (v) => {
      const area = v('area') * (1 + v('reserve') / 100);
      return [
        { label: 'Quti', value: whole(area / v('pack')), unit: 'ta' },
        { label: 'Plitka', value: whole(area / ((v('length') * v('width')) / 10_000)), unit: 'dona' },
        { label: 'Zaxira bilan maydon', value: area, unit: 'm²', digits: 1 },
      ];
    },
  }),
  calc({
    id: 'yelim',
    name: 'Yelim va chok',
    about: 'Plitka yelimi va zatirka',
    fields: [
      f('area', 'Maydon', 'm²', 20, 0.1, 5000),
      f('length', 'Plitka uzunligi', 'sm', 60, 1, 300),
      f('width', 'Plitka eni', 'sm', 30, 1, 300),
      f('layer', 'Yelim qalinligi', 'mm', RULES.glueLayerMm, 1, 20, true),
      f('joint', 'Chok eni', 'mm', RULES.jointMm, 1, 20, true),
      f('thick', 'Plitka qalinligi', 'mm', 8, 3, 30, true),
    ],
    note: 'Devor notekis bo‘lsa, yelim ko‘proq ketadi. Yirik plitkaga yelim qalinligini 5–6 mm qiling.',
    run: (v) => {
      const tile = { lengthMm: v('length') * 10, widthMm: v('width') * 10, thicknessMm: v('thick') };
      return [
        { label: 'Yelim', value: v('area') * RULES.glueKgPerM2PerMm * v('layer'), unit: 'kg', digits: 1, materialId: 'yelim' },
        {
          label: 'Chok to‘ldirgich',
          value: (v('area') * groutKgPerM2(tile) * v('joint')) / RULES.jointMm,
          unit: 'kg',
          digits: 1,
          materialId: 'zatirka',
        },
      ];
    },
  }),
  calc({
    id: 'boyoq',
    name: 'Bo‘yoq',
    about: 'Devor va shift uchun',
    fields: [
      f('area', 'Maydon', 'm²', 40, 0.1, 5000),
      f('coats', 'Necha qavat', 'marta', 2, 1, 6),
      f('cover', '1 litr yetadi', 'm²', 9, 1, 30, true),
    ],
    note: '1 litr necha m² ga yetishi qadoqda yozilgan, shu raqamni kiriting. Grunt surtilmagan devor ko‘proq so‘radi.',
    run: (v) => [
      { label: 'Bo‘yoq', value: (v('area') * v('coats')) / v('cover'), unit: 'litr', digits: 1, materialId: 'boyoq' },
      { label: 'Grunt', value: v('area') * RULES.primerLitrePerM2, unit: 'litr', digits: 1, materialId: 'grunt' },
    ],
  }),
  calc({
    id: 'oboy',
    name: 'Oboy',
    about: 'Necha rulon kerak',
    fields: [
      f('length', 'Xona uzunligi', 'm', 5, 0.5, 50),
      f('width', 'Xona eni', 'm', 4, 0.5, 50),
      f('height', 'Balandlik', 'm', 2.7, 1, 6),
      f('openings', 'Eshik va deraza eni', 'm', 0, 0, 30, true),
      f('rollWidth', 'Rulon eni', 'm', 1.06, 0.4, 2, true),
      f('rollLength', 'Rulon uzunligi', 'm', 10, 3, 50, true),
      f('repeat', 'Naqsh takrori', 'sm', 0, 0, 150, true),
    ],
    note: 'Naqshli oboyda takror o‘lchami yorliqda yozilgan. Eshik ustiga ham bo‘lak kerakligini unutmang.',
    run: (v) => {
      const strips = whole(Math.max(0, 2 * (v('length') + v('width')) - v('openings')) / v('rollWidth'));
      const repeat = v('repeat') / 100;
      const strip = repeat > 0 ? whole((v('height') + 0.1) / repeat) * repeat : v('height') + 0.1;
      const perRoll = Math.floor(v('rollLength') / strip + 1e-6);
      if (perRoll < 1) throw new CalcError('Bu rulondan bitta bo‘lak ham chiqmaydi, uzunligini tekshiring');
      return [
        { label: 'Oboy', value: whole(strips / perRoll), unit: 'rulon', materialId: 'oboy' },
        { label: 'Bo‘laklar', value: strips, unit: 'ta' },
        { label: 'Bir rulondan', value: perRoll, unit: 'bo‘lak' },
      ];
    },
  }),
  calc({
    id: 'laminat',
    name: 'Laminat',
    about: 'Quti va osti to‘shama',
    fields: [
      f('length', 'Xona uzunligi', 'm', 5, 0.5, 50),
      f('width', 'Xona eni', 'm', 4, 0.5, 50),
      f('reserve', 'Zaxira', '%', 7, 0, 30, true),
    ],
    note: 'Bir qutidagi maydon har xil bo‘ladi, qadoqdan tekshiring. Diagonal yotqizilsa, zaxirani 15% qiling.',
    run: (v) => {
      const area = v('length') * v('width');
      return [
        { label: 'Laminat', value: area * (1 + v('reserve') / 100), unit: 'm²', digits: 1, materialId: 'laminat' },
        { label: 'Osti to‘shama', value: area * 1.05, unit: 'm²', digits: 1, materialId: 'laminat-osti' },
        { label: 'Plintus', value: 2 * (v('length') + v('width')), unit: 'm', digits: 1 },
      ];
    },
  }),
  calc({
    id: 'suvoq',
    name: 'Suvoq',
    about: 'Devor tekislash uchun',
    fields: [
      f('area', 'Maydon', 'm²', 30, 0.1, 5000),
      f('layer', 'Qalinligi', 'mm', 15, 1, 100),
      f('gips', 'Gipsli suvoq sarfi, 10 mm ga', 'kg/m²', 8.5, 1, 30, true),
      f('cement', 'Sementli suvoq sarfi, 10 mm ga', 'kg/m²', 17, 1, 30, true),
    ],
    note: 'Ikkisidan birini tanlang: quruq xonaga gipsli, hammom va ko‘chaga sementli. Aniq sarf qadoqda yozilgan.',
    run: (v) => [
      { label: 'Gipsli bo‘lsa', value: (v('area') * v('layer') * v('gips')) / 10, unit: 'kg', materialId: 'gips-suvoq' },
      { label: 'Sementli bo‘lsa', value: (v('area') * v('layer') * v('cement')) / 10, unit: 'kg', materialId: 'sement-suvoq' },
    ],
  }),
  calc({
    id: 'styajka',
    name: 'Pol styajkasi',
    about: 'Tayyor qorishma miqdori',
    fields: [
      f('area', 'Pol maydoni', 'm²', 20, 0.1, 5000),
      f('layer', 'Qalinligi', 'mm', 40, 3, 200),
      f('use', 'Sarfi, 10 mm ga', 'kg/m²', 20, 5, 30, true),
    ],
    note: 'Yupqa qatlam yorilishi mumkin: eng kam qalinlik qadoqda yozilgan.',
    run: (v) => [
      { label: 'Qorishma', value: (v('area') * v('layer') * v('use')) / 10, unit: 'kg', materialId: 'styajka' },
      { label: 'Hajmi', value: (v('area') * v('layer')) / 1000, unit: 'm³', digits: 2 },
    ],
  }),
  calc({
    id: 'beton',
    name: 'Beton',
    about: 'Sement, qum va shag‘al',
    fields: [
      f('length', 'Uzunligi', 'm', 5, 0.1, 200),
      f('width', 'Eni', 'm', 4, 0.05, 200),
      f('depth', 'Qalinligi', 'sm', 10, 1, 500),
      f('reserve', 'Zaxira', '%', 5, 0, 30, true),
    ],
    note: 'M200 atrofidagi oddiy beton uchun taxmin: hovli, yo‘lak, pol osti. Poydevor va ustunni quruvchi muhandis hisoblasin.',
    run: (v) => {
      const volume = ((v('length') * v('width') * v('depth')) / 100) * (1 + v('reserve') / 100);
      return [
        { label: 'Beton', value: volume, unit: 'm³', digits: 2 },
        { label: 'Sement', value: volume * CONCRETE.cement, unit: 'kg', materialId: 'sement' },
        { label: 'Qum', value: volume * CONCRETE.sand, unit: 'm³', digits: 2, materialId: 'qum' },
        { label: 'Shag‘al', value: volume * CONCRETE.gravel, unit: 'm³', digits: 2, materialId: 'shagal' },
      ];
    },
  }),
  calc({
    id: 'gisht',
    name: 'G‘isht',
    about: 'Devor uchun necha dona',
    fields: [
      f('length', 'Devor uzunligi', 'm', 5, 0.1, 500),
      f('height', 'Balandligi', 'm', 3, 0.1, 30),
      f('openings', 'Eshik va deraza maydoni', 'm²', 0, 0, 500),
      f('rows', 'Qalinligi, yarim g‘ishtlarda', 'ta', 2, 1, 5),
      f('reserve', 'Zaxira', '%', 5, 0, 30, true),
    ],
    note: '250×120×65 mm g‘isht, 10 mm chok. Qalinlik: 1 = 12 sm pardevor, 2 = 25 sm devor, 3 = 38 sm devor.',
    run: (v) => {
      const area = Math.max(0, v('length') * v('height') - v('openings'));
      const perM2 = v('rows') / ((BRICK.length + JOINT) * (BRICK.height + JOINT));
      // Thickness of the wall includes the joints between its halves.
      const wall = area * (v('rows') * BRICK.width + (v('rows') - 1) * JOINT);
      const mortar = Math.max(0, wall - area * perM2 * BRICK.length * BRICK.width * BRICK.height);
      return [
        { label: 'G‘isht', value: whole(area * perM2 * (1 + v('reserve') / 100)), unit: 'dona', materialId: 'gisht' },
        { label: 'Qorishma', value: mortar, unit: 'm³', digits: 2 },
        { label: 'Devor maydoni', value: area, unit: 'm²', digits: 1 },
      ];
    },
  }),
  calc({
    id: 'gipsokarton',
    name: 'Gipsokarton',
    about: 'Devor qoplash uchun list',
    fields: [
      f('area', 'Maydon', 'm²', 15, 0.1, 5000),
      f('sides', 'Necha tomondan', 'tomon', 1, 1, 2),
      f('reserve', 'Zaxira', '%', 10, 0, 30, true),
    ],
    note: 'Pardevor bo‘lsa, 2 tomon deb kiriting. Hammom va oshxonaga namga chidamli (yashil) list kerak.',
    run: (v) => [
      {
        label: 'Gipsokarton',
        value: v('area') * v('sides') * (1 + v('reserve') / 100),
        unit: 'm²',
        digits: 1,
        materialId: 'gipsokarton',
      },
      // Uprights every 0.6 m plus the frame: about 2.5 m per m² of wall.
      { label: 'Profil', value: v('area') * 2.5, unit: 'm', materialId: 'karkas-profil' },
    ],
  }),
  calc({
    id: 'armatura',
    name: 'Armatura',
    about: 'Metrni kilogrammga o‘girish',
    fields: [f('diameter', 'Diametri', 'mm', 12, 4, 40), f('length', 'Umumiy uzunligi', 'm', 100, 0.1, 100_000)],
    note: 'Po‘lat zichligi 7850 kg/m³ bo‘yicha. Karkas sxemasini muhandis beradi.',
    run: (v) => {
      const perMetre = Math.PI * (v('diameter') / 2000) ** 2 * 7850;
      return [
        { label: 'Og‘irligi', value: perMetre * v('length'), unit: 'kg', digits: 1, materialId: 'armatura' },
        { label: '1 metri', value: perMetre, unit: 'kg', digits: 3 },
      ];
    },
  }),
  calc({
    id: 'xona',
    name: 'Xona maydoni',
    about: 'Pol, devor va hajm',
    fields: [
      f('length', 'Uzunligi', 'm', 5, 0.5, 100),
      f('width', 'Eni', 'm', 4, 0.5, 100),
      f('height', 'Balandligi', 'm', 2.7, 1, 10),
      f('openings', 'Eshik va deraza maydoni', 'm²', 0, 0, 200),
    ],
    note: 'Bu raqamlarni boshqa kalkulyatorlarga yozsa bo‘ladi.',
    run: (v) => [
      { label: 'Devor', value: Math.max(0, 2 * (v('length') + v('width')) * v('height') - v('openings')), unit: 'm²', digits: 1 },
      { label: 'Pol yoki shift', value: v('length') * v('width'), unit: 'm²', digits: 1 },
      { label: 'Aylanasi', value: 2 * (v('length') + v('width')), unit: 'm', digits: 1 },
      { label: 'Hajmi', value: v('length') * v('width') * v('height'), unit: 'm³', digits: 1 },
    ],
  }),
];

/** A result that makes no sense, explained to the customer. */
export class CalcError extends Error {}

/** First field with a bad value, or the result. */
export function calculateWith(
  c: Calculator,
  values: Record<string, number>,
): { lines: CalcLine[] } | { key: string | null; error: string } {
  for (const { key, label, min, max } of c.fields) {
    const value = values[key];
    if (value === undefined || !Number.isFinite(value)) return { key, error: `${label}: raqam yozing` };
    if (value < min || value > max) return { key, error: `${label}: ${min} dan ${max} gacha bo‘lsin` };
  }
  try {
    return { lines: c.run(values) };
  } catch (error) {
    if (error instanceof CalcError) return { key: null, error: error.message };
    throw error;
  }
}
