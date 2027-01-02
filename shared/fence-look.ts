/** What closes the yard: the fence of every side and the gates. Heights and widths are usual ones, the customer changes them. */
import { z } from 'zod';
import { PLOT_SIDES, type PlotSide } from './plot-shape.js';

export const FENCES = [
  { id: 'suvoq', name: 'Suvoqli g‘isht devor', color: '#e4d9c3', thick: 250, solid: true },
  { id: 'gisht', name: 'Pardoz g‘isht devor', color: '#b4694a', thick: 250, solid: true },
  { id: 'tosh', name: 'Tosh devor', color: '#b59a72', thick: 300, solid: true },
  { id: 'beton', name: 'Beton panel', color: '#b9b6ae', thick: 120, solid: true },
  { id: 'profnastil', name: 'Profnastil', color: '#6a4a3c', thick: 60, solid: true },
  { id: 'panjara', name: 'Temir panjara', color: '#2e3336', thick: 50, solid: false },
  { id: 'shtaket', name: 'Shtaket', color: '#a9794f', thick: 60, solid: false },
  { id: 'yashil', name: 'Yashil devor (buta)', color: '#5d7d3f', thick: 600, solid: true },
  { id: 'yoq', name: 'Devorsiz', color: '#000000', thick: 0, solid: false },
] as const;
export type FenceId = (typeof FENCES)[number]['id'];
export const fenceOf = (id: FenceId): (typeof FENCES)[number] => FENCES.find((f) => f.id === id)!;
/** Built of stone or brick: it has a foundation under its whole length. The others stand on posts. */
export const isMasonry = (id: FenceId): boolean => id === 'suvoq' || id === 'gisht' || id === 'tosh';
export const FENCE_RANGE = [600, 3000] as const;
export const FENCE_HEIGHT = { old: 2200, rest: 2000 } as const;
/** Usual distance between posts. */
export const POST_STEP = 2500;

export const GATES = [
  { id: 'temir', name: 'Temir, yaxlit', color: '#3a2a20' },
  { id: 'naqsh', name: 'Naqshli yog‘och', color: '#744a2e' },
  { id: 'panjara', name: 'Temir panjara', color: '#2e3336' },
  { id: 'shtaket', name: 'Shtaket', color: '#8a5a34' },
  { id: 'surma', name: 'Yon suriladigan', color: '#4a4d50' },
] as const;
export type GateId = (typeof GATES)[number]['id'];
export const GATE_RANGE = { w: [2400, 6000], h: [1800, 3000], wicket: [900, 1500] } as const;
export const GATE_USUAL = { w: 3600, h: 2200, wicket: 1000 } as const;
export const FENCE_COLOURS = ['#f4f3f0', '#e4d9c3', '#dccbb0', '#b59a72', '#b4694a', '#8f4a38', '#6a4a3c', '#a9794f', '#b9b6ae', '#6f7578', '#2e3336', '#2f5d50'] as const;
export const GATE_COLOURS = ['#3a2a20', '#744a2e', '#8a5a34', '#2e3336', '#4a4d50', '#2f5d50', '#35526e', '#7a2f2a', '#f4f3f0'] as const;

const colour = z.string().regex(/^#[0-9a-f]{6}$/);
const mm = ([least, most]: readonly [number, number]) => z.number().int().min(least).max(most);
const along = z.number().int().min(0).max(100_000);
export const fenceInput = z.partialRecord(z.enum(['hamma', ...PLOT_SIDES]), z.object({ kind: z.enum(FENCES.map((f) => f.id)), height: mm(FENCE_RANGE), colour }).partial());
export type FenceWish = z.infer<typeof fenceInput>;
export const entranceInput = z
  .object({
    /** Middle of the gate along the street. */
    at: along,
    w: mm(GATE_RANGE.w),
    h: mm(GATE_RANGE.h),
    style: z.enum(GATES.map((g) => g.id)),
    colour,
    /** A small tiled roof over it, lamps on its pillars. */
    roof: z.boolean(),
    lamps: z.boolean(),
    /** The small gate for people. */
    wicketAt: along,
    wicketW: mm(GATE_RANGE.wicket),
  })
  .partial();
export type EntranceWish = z.infer<typeof entranceInput>;

/** What was said of the side counts, else of the whole fence, else the usual. */
export function fenceWish(wish: FenceWish | undefined, side: PlotSide): { kind: FenceId; height: number; colour: string } {
  const own = { ...wish?.hamma, ...wish?.[side] };
  const kind = own.kind ?? 'suvoq';
  return { kind, height: own.height ?? (side === 'old' ? FENCE_HEIGHT.old : FENCE_HEIGHT.rest), colour: own.colour ?? fenceOf(kind).color };
}
/** A word about the whole fence takes the place of the words about its sides. */
export function withFence(wish: FenceWish | undefined, side: PlotSide | 'hamma', part: { kind?: FenceId; height?: number; colour?: string }): FenceWish {
  const was = wish?.[side];
  const next = { ...was, ...part, ...(part.kind && !part.colour && part.kind !== was?.kind && { colour: fenceOf(part.kind).color }) };
  if (side !== 'hamma') return { ...wish, [side]: next };
  const keys = Object.keys(part);
  const rest = Object.fromEntries(
    PLOT_SIDES.flatMap((s) => {
      const left = Object.entries(wish?.[s] ?? {}).filter(([k]) => !keys.includes(k) && !(part.kind && k === 'colour'));
      return left.length ? [[s, Object.fromEntries(left)]] : [];
    }),
  );
  return { ...rest, hamma: next };
}
export const gateWish = (wish: EntranceWish | undefined) => {
  const style = wish?.style ?? 'temir';
  return { style, w: wish?.w ?? GATE_USUAL.w, h: wish?.h ?? GATE_USUAL.h, colour: wish?.colour ?? GATES.find((g) => g.id === style)!.color, roof: wish?.roof ?? true, lamps: wish?.lamps ?? true, wicketW: wish?.wicketW ?? GATE_USUAL.wicket };
};
