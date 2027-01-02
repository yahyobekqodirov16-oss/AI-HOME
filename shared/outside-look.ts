/**
 * What the customer changes on the outside of the house: the roof, its covering and what stands on it, the finish and
 * the colour of every wall, the veranda. A ready style is only where they start: what is not said here stays as the style has it.
 */
import { z } from 'zod';

export const ROOF_KINDS = ['flat', 'shed', 'gable', 'hip', 'halfhip', 'gambrel', 'mansard', 'dutch', 'barrel'] as const;
export type RoofKind = (typeof ROOF_KINDS)[number];
/** Degrees: the usual pitch and how far it may be changed. A barrel is measured at its edge, a broken roof at its lower part. */
export const ROOFS: Record<RoofKind, { name: string; about: string; pitch: number; range: [number, number] }> = {
  flat: { name: 'Tekis', about: 'Atrofi parapet, suv ichki quvurdan tushadi', pitch: 0, range: [0, 0] },
  shed: { name: 'Bir nishabli', about: 'Bir tomonga qiya, eng sodda karkas', pitch: 12, range: [6, 30] },
  gable: { name: 'Ikki nishabli', about: 'Yonlarida uchburchak devor', pitch: 22, range: [8, 55] },
  hip: { name: 'To‘rt nishabli', about: 'Hamma tomonga qiya, valma', pitch: 22, range: [8, 50] },
  halfhip: { name: 'Yarim valma', about: 'Ikki nishabli, yonining uchi kesilgan', pitch: 38, range: [20, 55] },
  gambrel: { name: 'Siniq', about: 'Pasti tik, tepasi yotiq, ikki tomonga', pitch: 60, range: [45, 70] },
  mansard: { name: 'Mansarda', about: 'Siniq nishab to‘rt tomonda', pitch: 60, range: [45, 70] },
  dutch: { name: 'Frontonli valma', about: 'Valma ustida kichik fronton', pitch: 30, range: [20, 50] },
  barrel: { name: 'Yoysimon', about: 'Yarim doira shaklida', pitch: 55, range: [20, 80] },
};
/** `batten`: usual distance between the boards under it, 0: it is laid on a whole deck. `least`: least pitch of a covering, degrees: SP 17.13330.2017, table 4.1, https://meganorm.ru/Data2/1/4293744/4293744728.htm */
export const COVER_NORM = 'SP 17.13330.2017';
export const COVERS = [
  { id: 'cherepitsa', name: 'Metall cherepitsa', short: 'Metall cherepitsa', least: 12, screws: 8, batten: 350 },
  { id: 'profnastil', name: 'Profnastil', short: 'Profnastil', least: 12, screws: 7, batten: 500 },
  { id: 'falts', name: 'Faltsli tunuka', short: 'Falts', least: 6, screws: 0, batten: 200 },
  { id: 'sopol', name: 'Sopol cherepitsa', short: 'Sopol', least: 22, screws: 0, batten: 320 },
  { id: 'bitum', name: 'Yumshoq bitum cherepitsa', short: 'Yumshoq', least: 12, screws: 0, batten: 0 },
  { id: 'shifer', name: 'To‘lqinli shifer', short: 'Shifer', least: 12, screws: 4, batten: 530 },
] as const;
export type CoverId = (typeof COVERS)[number]['id'];
export const ROOF_ADDS = {
  fronton: { name: 'Fronton', about: 'Tom chetidan chiqqan uchburchak', w: 3600, range: [2400, 8000] },
  dormer: { name: 'Tom derazasi, tik', about: 'Cherdakka yorug‘lik beradi', w: 1800, range: [1400, 3000] },
  oyna: { name: 'Tom oynasi, yotiq', about: 'Nishabning o‘zida turadi', w: 900, range: [600, 1500] },
  mori: { name: 'Mo‘ri', about: 'Pech, kamin yoki qozon uchun', w: 600, range: [400, 1200] },
} as const satisfies Record<string, { name: string; about: string; w: number; range: [number, number] }>;
export type RoofAddKind = keyof typeof ROOF_ADDS;
export const MOST_ADDS = 8;
export const ROOF_SIDES = ['old', 'orqa', 'ong', 'chap'] as const;
export type RoofSide = (typeof ROOF_SIDES)[number];
export const SIDES_BY_NAME: Record<RoofSide, string> = { old: 'Old', orqa: 'Orqa', ong: 'O‘ng yon', chap: 'Chap yon' };

export const FINISHES = [
  { id: 'boyoq', name: 'Bo‘yoq', color: '#e9e7e2', words: 'Fasad bo‘yog‘i' },
  { id: 'gisht', name: 'G‘isht', color: '#b4694a', words: 'Pardoz g‘isht' },
  { id: 'tosh', name: 'Tosh', color: '#dccbb0', words: 'Travertin plita' },
  { id: 'yogoch', name: 'Yog‘och', color: '#a9794f', words: 'Yog‘och taxta (planken)' },
] as const;
export type FinishId = (typeof FINISHES)[number]['id'];
export const FRAME_STYLES = [
  { id: 'yoq', name: 'Ramkasiz' },
  { id: 'oddiy', name: 'Oddiy ramka' },
  { id: 'boy', name: 'Bezakli' },
] as const;
/** Ready colours; any other one can be mixed too. */
export const WALL_COLOURS = ['#f4f3f0', '#f1e4c9', '#ead9ba', '#dccbb0', '#e9e7e2', '#a7abad', '#6f7578', '#b4694a', '#8f4a38', '#a9794f', '#9fb0a0', '#8fa9b8', '#dba98a', '#3b4145'] as const;
export const ROOF_COLOURS = ['#8a4a35', '#b4593a', '#6a4a3c', '#7a2f2a', '#4a4d50', '#2e3336', '#2f5d50', '#35526e', '#8d8f90', '#d9d6cf'] as const;

/** Colours as they are called in talk. */
export const COLOUR_WORDS = {
  oq: '#f4f3f0', krem: '#f1e4c9', bej: '#dccbb0', sariq: '#e5c06a', terrakota: '#b4593a', qizil: '#8f3a30', jigarrang: '#6a4a3c', yogoch: '#a9794f', yashil: '#2f5d50', 'och yashil': '#9fb0a0', 'ko‘k': '#35526e', havorang: '#8fa9b8', kulrang: '#8d8f90', 'to‘q kulrang': '#4a4d50', qora: '#2e3336',
} as const;
export type ColourWord = keyof typeof COLOUR_WORDS;
export const COLOUR_NAMES = Object.keys(COLOUR_WORDS) as [ColourWord, ...ColourWord[]];

const colour = z.string().regex(/^#[0-9a-f]{6}$/);
const mm = (least: number, most: number) => z.number().int().min(least).max(most);
export const EAVES_RANGE = [0, 1200] as const;
export const PARAPET_RANGE = [300, 1500] as const;
export const PORCH_RANGE = [1200, 3500] as const;
const roofAdd = z.object({
  kind: z.enum(Object.keys(ROOF_ADDS) as [RoofAddKind, ...RoofAddKind[]]),
  /** The side its slope looks to. */
  side: z.enum(ROOF_SIDES),
  /** Its middle along that side, on the plan of the house, and how far up from the edge of the roof it stands. */
  at: mm(-2000, 60_000),
  up: mm(0, 20_000).optional(),
  w: mm(400, 8000).optional(),
});
export type RoofAdd = z.infer<typeof roofAdd>;
const wallPart = z.object({ finish: z.enum(FINISHES.map((f) => f.id)), colour }).partial();
export const outsideInput = z.object({
  roof: z
    .object({
      kind: z.enum(ROOF_KINDS),
      /** Degrees. */
      pitch: mm(5, 80),
      eaves: mm(...EAVES_RANGE),
      /** Quarter turns: where the ridge runs, or the side a single slope falls to. */
      turn: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
      parapet: mm(...PARAPET_RANGE),
      cover: z.enum(COVERS.map((c) => c.id)),
      colour,
      adds: z.array(roofAdd).max(MOST_ADDS),
    })
    .partial()
    .optional(),
  /** `hamma`: the whole house; `0`: a storey; `0-old`: one side of a storey. The nearest word wins. */
  walls: z.partialRecord(z.string().regex(/^(hamma|[01](-(old|orqa|ong|chap))?)$/), wallPart).optional(),
  trim: colour.optional(),
  plinth: colour.optional(),
  door: colour.optional(),
  /** Frames and sashes of the windows. */
  frame: colour.optional(),
  frames: z.enum(FRAME_STYLES.map((f) => f.id)).optional(),
  /** False: no veranda, also where the style has one. */
  porch: z.union([z.literal(false), z.object({ depth: mm(...PORCH_RANGE) })]).optional(),
  canopy: z.boolean().optional(),
});
export type OutsideWish = z.infer<typeof outsideInput>;
export type RoofWish = NonNullable<OutsideWish['roof']>;

export const tangent = (degrees: number): number => Math.tan((degrees * Math.PI) / 180);
export const clampTo = (v: number, [a, b]: readonly [number, number]): number => Math.max(a, Math.min(b, v));
/** Rise over run. The usual roof of a style keeps its even 40%. */
export function slopeOf(kind: RoofKind, wish: RoofWish | undefined): number {
  if (wish?.pitch === undefined && (kind === 'hip' || kind === 'gable')) return 0.4;
  return tangent(clampTo(wish?.pitch ?? ROOFS[kind].pitch, ROOFS[kind].range));
}
export const coverOf = (house: { input: { outside?: OutsideWish | undefined } }): (typeof COVERS)[number] => COVERS.find((c) => c.id === house.input.outside?.roof?.cover) ?? COVERS[0];
/** The word about a wall that counts: the side, else the storey, else the whole house. */
export function wallWish(outside: OutsideWish | undefined, storey: number, side: RoofSide): { finish?: FinishId | undefined; colour?: string | undefined } {
  const own = outside?.walls;
  return { ...own?.hamma, ...own?.[`${storey}`], ...own?.[`${storey}-${side}`] };
}
/** Puts a word about the outside in its place; `undefined` takes it away again. */
export function withOutside(outside: OutsideWish | undefined, part: Partial<OutsideWish>): OutsideWish {
  return Object.fromEntries(Object.entries({ ...outside, ...part }).filter(([, v]) => v !== undefined)) as OutsideWish;
}
export const withRoof = (outside: OutsideWish | undefined, part: Partial<RoofWish>): OutsideWish =>
  withOutside(outside, { roof: Object.fromEntries(Object.entries({ ...outside?.roof, ...part }).filter(([, v]) => v !== undefined)) as RoofWish });
/** A finish or a colour for the whole house, one storey or one side of it. What was said about its parts gives way. */
export function withWall(outside: OutsideWish | undefined, key: string, part: { finish?: FinishId; colour?: string }): OutsideWish {
  const kept = Object.entries(outside?.walls ?? {}).filter(([k]) => key !== 'hamma' && !(k.startsWith(`${key}-`)));
  const was = key === 'hamma' ? outside?.walls?.hamma : outside?.walls?.[key];
  // Another finish comes with a colour of its own.
  const next = { ...was, ...part, ...(part.finish && !part.colour && part.finish !== was?.finish && { colour: FINISHES.find((f) => f.id === part.finish)!.color }) };
  return withOutside(outside, { walls: { ...Object.fromEntries(kept), [key]: next } });
}
