/** What a customer may put into the yard. Outer sizes in millimetres; a starting size, not a norm. */
export interface YardThing {
  name: string;
  about: string;
  w: number;
  d: number;
  h: number;
  /** Smallest and largest side that can be asked for; the same: the size is fixed. */
  range: { w: [number, number]; d: [number, number] };
  /** Stands in the yard without being asked for, when there is place. */
  auto: boolean;
  /** Can be moved over the plot. */
  moves: boolean;
  /** Free ground that is kept between it and the house. */
  away: number;
}
const thing = (name: string, about: string, [w, d, h]: [number, number, number], range: [number, number, number, number] | null, more: Partial<YardThing> = {}): YardThing => ({
  name, about, w, d, h, range: range ? { w: [range[0], range[1]], d: [range[2], range[3]] } : { w: [w, w], d: [d, d] }, auto: false, moves: true, away: 1500, ...more,
});
/** Smaller things: bought ready and put on the ground, any of them can be turned. */
export const YARD_EXTRAS = ['stol', 'mangal', 'skameyka', 'belanchak', 'gamak', 'shezlong', 'maydoncha', 'basketbol', 'velosiped', 'favvora', 'issiqxona', 'suvbak', 'kir', 'itxona', 'chiqindi'] as const;
export type YardExtra = (typeof YARD_EXTRAS)[number];
export const isExtra = (kind: string): kind is YardExtra => (YARD_EXTRAS as readonly string[]).includes(kind);
export const THING_KINDS = ['avto', 'avtojoy', 'garaj', 'ishkom', 'oshxona', 'tandir', 'hovuz', 'qozonxona', 'molxona', 'tovuqxona', 'ekin', 'bog', 'gul', ...YARD_EXTRAS] as const;
export type ThingKind = (typeof THING_KINDS)[number];
export const THINGS: Record<ThingKind, YardThing> = {
  avto: thing('Avto soyaboni', 'Ochiq, 1 mashina', [3500, 5600, 2700], null, { auto: true, away: 0 }),
  avtojoy: thing('Ochiq mashina joyi', 'Avto yo‘l yonida, tosh yotqizilgan', [2800, 5800, 0], null, { moves: false, away: 0 }),
  garaj: thing('Garaj', 'Yopiq, darvozasi ko‘chaga', [4500, 7000, 2700], [4000, 6500, 6000, 8000], { away: 0 }),
  ishkom: thing('Ishkom va so‘ri', 'Tok ostida o‘tirish joyi', [3400, 4200, 2600], null, { auto: true }),
  oshxona: thing('Yozgi oshxona', 'Plita, stol, rakovina', [5000, 4000, 2700], [3000, 8000, 3000, 6000]),
  tandir: thing('Tandir', 'Soyabon ostida', [2400, 2000, 2400], null, { away: 3000 }),
  hovuz: thing('Hovuz', 'Chuqurligi 1,5 m', [3000, 6000, 1500], [2500, 6000, 4000, 12_000], { away: 3000 }),
  qozonxona: thing('Qozonxona', 'Isitish qozoni uchun', [3400, 2700, 2700], null, { auto: true, away: 2000 }),
  molxona: thing('Molxona', 'Mollar uchun yopiq joy', [4500, 6000, 2700], [3500, 12_000, 5000, 9000]),
  tovuqxona: thing('Tovuqxona', 'Yengil bino, uyasi bilan', [3000, 2500, 2100], [2500, 6000, 2000, 4000]),
  ekin: thing('Sabzavot egati', '3 ta egat, orasi 0,5 m', [4200, 4600, 0], null, { auto: true }),
  bog: thing('Mevali bog‘', 'Daraxtlar me’yor masofasida', [0, 0, 0], null, { auto: true, moves: false }),
  gul: thing('Gulzor', 'Atirgul va gullar', [0, 0, 0], null, { auto: true, moves: false }),
  stol: thing('Stol va stullar', '4 kishilik, soyaboni bilan', [2600, 2600, 2500], null, { away: 800 }),
  mangal: thing('Mangal', 'Ko‘mirda, yog‘och tokchasi bilan', [1600, 700, 950], null, { away: 3000 }),
  skameyka: thing('Skameyka', 'Suyanchiqli', [1600, 620, 870], null, { away: 300 }),
  belanchak: thing('Belanchak', '3 kishilik, soyaboni bilan', [2200, 1500, 2000], null, { away: 500 }),
  gamak: thing('Gamak', 'O‘z taglikda turadi', [3200, 1200, 1300], null, { away: 500 }),
  shezlong: thing('Shezlong', '2 ta, orasida stolcha', [2100, 2000, 1000], null, { away: 500 }),
  maydoncha: thing('Bolalar maydonchasi', 'Sirpanchiq, arg‘imchoq, qum', [4800, 4000, 2700], null, { away: 1500 }),
  basketbol: thing('Basketbol savati', 'Halqasi 3,05 m balandda', [1800, 1900, 3800], null, { away: 2000 }),
  velosiped: thing('Velosiped joyi', '2 ta velosiped uchun', [1900, 1400, 1100], null, { away: 300 }),
  favvora: thing('Favvora', 'Uch qavatli, tosh', [2400, 2400, 1600], null),
  issiqxona: thing('Issiqxona', 'Shaffof qoplama, ichida egatlar', [3000, 6000, 2400], [2500, 4000, 4000, 10_000]),
  suvbak: thing('Suv baki', '1 m³, temir minorada', [1500, 1500, 3600], null, { away: 1000 }),
  kir: thing('Kir arqoni', '3 qator arqon', [3000, 1000, 1900], null, { away: 500 }),
  itxona: thing('It uyi', 'Yog‘och, tomi bilan', [1200, 1400, 1100], null, { away: 1000 }),
  chiqindi: thing('Chiqindi qutilari', '2 ta, g‘ildirakli', [1400, 800, 1100], null, { away: 1000 }),
};
/** Things that are built and can be ordered alone, each with a drawing and a list of its own. */
export const BUILDINGS = ['garaj', 'oshxona', 'molxona', 'tovuqxona', 'tandir', 'hovuz'] as const satisfies readonly ThingKind[];
export type Building = (typeof BUILDINGS)[number];
export const isBuilding = (kind: string): kind is Building => (BUILDINGS as readonly string[]).includes(kind);
export const SIZE_STEP = 500;
export const sized = (kind: ThingKind, wish?: { w?: number | undefined; d?: number | undefined }): { w: number; d: number } => {
  const t = THINGS[kind];
  const side = (key: 'w' | 'd') => Math.max(t.range[key][0], Math.min(t.range[key][1], wish?.[key] ?? t[key]));
  return { w: side('w'), d: side('d') };
};

/** Blind area around the house on ground that settles when it gets wet: a guide to SNiP 2.02.01-83, clause 3.182. */
export const APRON = { width: 1500, wide: 2000, slope: 0.03, base: 150, edge: 50 } as const;
