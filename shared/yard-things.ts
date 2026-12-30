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
export const THING_KINDS = ['avto', 'garaj', 'ishkom', 'oshxona', 'tandir', 'hovuz', 'qozonxona', 'molxona', 'tovuqxona', 'ekin', 'bog', 'gul'] as const;
export type ThingKind = (typeof THING_KINDS)[number];
export const THINGS: Record<ThingKind, YardThing> = {
  avto: thing('Avto soyaboni', 'Ochiq, 1 mashina', [3500, 5600, 2700], null, { auto: true, away: 0 }),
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
