/**
 * The fence and the gates as blocks: the phone and the catalog pictures build them from this one list. Along each side of
 * the plot: `x` along it, `t` across it (0 is the edge of the plot, below 0 inside), `up` from the ground. Millimetres.
 */
import { POST_STEP, isMasonry, type FenceId } from './fence-look.js';
import type { Corner } from './plot-shape.js';
import type { FenceRun, Yard, YardGate } from './yard.js';

export type FencePaint = 'suvoq' | 'gisht' | 'tosh' | 'beton' | 'metall' | 'yogoch' | 'buta' | 'chiroq' | 'tom';
export interface FenceBlock {
  x: number;
  t: number;
  up: number;
  w: number;
  d: number;
  h: number;
  paint: FencePaint;
  colour: string;
  /** Degrees around its own long axis, for the slopes of the small roof. */
  tilt?: number;
  ball?: boolean;
  /** What a finger has tapped. */
  part: `to‘siq:${string}` | 'darvoza' | 'eshikcha';
}
export interface FenceSide {
  /** Where x = 0 and t = 0 are on the plot, and the turn of x from the x axis of the plot, degrees. */
  at: Corner;
  turn: number;
  blocks: FenceBlock[];
}
/** x runs so that the outside is on its left hand side as on the street edge: from left to right. */
function frame(r: FenceRun): { at: Corner; along: Corner; turn: number } {
  const along: Corner = [-r.into[1], r.into[0]];
  const forward = (r.b[0] - r.a[0]) * along[0] + (r.b[1] - r.a[1]) * along[1] > 0;
  return { at: forward ? r.a : r.b, along, turn: (Math.atan2(along[1], along[0]) * 180) / Math.PI };
}
/** Pillars of the gates; two gates side by side share one. */
function pillarsOf(yard: Yard): number[] {
  const p = yard.fence.pillar;
  const list = yard.gates.flatMap((g) => [g.x - g.w / 2 - p, g.x + g.w / 2]).sort((a, b) => a - b);
  return list.filter((x, i) => i === 0 || x - list[i - 1]! > p / 2);
}
/** The free parts of a side: the whole of it, on the street without the gates. */
function parts(yard: Yard, r: FenceRun): [number, number][] {
  if (!r.street) return [[0, r.long]];
  const p = yard.fence.pillar;
  const x0 = frame(r).at[0];
  const list: [number, number][] = [];
  let at = 0;
  for (const g of [...yard.gates].sort((a, b) => a.x - b.x)) {
    const [from, to] = [g.x - g.w / 2 - p - x0, g.x + g.w / 2 + p - x0];
    if (from - at > 50) list.push([at, from]);
    at = Math.max(at, to);
  }
  if (r.long - at > 50) list.push([at, r.long]);
  return list;
}
/** The fence on the drawing of the plot. */
export function fenceStrips(yard: Yard): { kind: FenceId; points: Corner[] }[] {
  const strip = (r: FenceRun, from: number, to: number, thick: number): Corner[] => {
    const { at, along } = frame(r);
    const p = (x: number, t: number): Corner => [Math.round(at[0] + along[0] * x + r.into[0] * t), Math.round(at[1] + along[1] * x + r.into[1] * t)];
    return [p(from, 0), p(to, 0), p(to, thick), p(from, thick)];
  };
  return yard.fence.runs.flatMap((r) => {
    const list = r.kind === 'yoq' ? [] : parts(yard, r).map(([a, b]) => ({ kind: r.kind, points: strip(r, a, b, Math.max(120, r.thick)) }));
    const p = yard.fence.pillar;
    const x0 = frame(r).at[0];
    return [...list, ...(r.street ? pillarsOf(yard).map((x) => ({ kind: 'suvoq' as const, points: strip(r, x - x0, x - x0 + p, p) })) : [])];
  });
}

const STONE = '#ab9270';
const DARK = '#2a2c2e';
const CAP = '#62402a';
const DARK_STEEL = { paint: 'metall', colour: DARK } as const;
type Put = (b: Omit<FenceBlock, 'part'>) => void;
function wall(r: FenceRun, from: number, to: number, put: Put): void {
  const { kind, height: h, colour, thick } = r;
  const long = to - from;
  if (isMasonry(kind)) {
    const paint = kind as 'suvoq' | 'gisht' | 'tosh';
    const n = Math.max(1, Math.round(long / 3200));
    const step = long / n;
    const foot = Math.min(450, h / 3);
    const base = kind === 'suvoq' ? { paint: 'tosh' as const, colour: STONE } : { paint, colour };
    put({ x: from, t: -thick - 15, up: -200, w: long, d: thick + 30, h: foot + 200, ...base });
    put({ x: from, t: -thick, up: foot, w: long, d: thick, h: h - foot, paint, colour });
    put({ x: from, t: -thick - 25, up: h, w: long, d: thick + 50, h: 55, paint: kind === 'suvoq' ? 'yogoch' : 'beton', colour: kind === 'suvoq' ? CAP : '#b9b6ae' });
    // Beside a gate there is room for one pillar only.
    const posts = long < 700 ? [] : Array.from({ length: n + 1 }, (_, i) => from + Math.min(i * step, long - 300));
    for (const x of posts) {
      put({ x, t: -thick - 40, up: -200, w: 300, d: thick + 80, h: h + 300, ...base });
      put({ x: x - 30, t: -thick - 70, up: h + 100, w: 360, d: thick + 140, h: 60, paint: kind === 'suvoq' ? 'yogoch' : 'beton', colour: kind === 'suvoq' ? CAP : '#b9b6ae' });
    }
    if (kind === 'suvoq' && h > 1200)
      for (let i = 0; i < n; i++) {
        // A drawn frame in every field, on the side of the street and of the neighbours.
        const [x, w] = [from + i * step + 340, step - 420];
        if (w < 500) continue;
        for (const up of [foot + 250, h - 330]) put({ x, t: -4, up, w, d: 30, h: 40, paint: 'yogoch', colour: CAP });
        for (const k of [x, x + w - 40]) put({ x: k, t: -4, up: foot + 250, w: 40, d: 30, h: h - foot - 540, paint: 'yogoch', colour: CAP });
      }
    return;
  }
  if (kind === 'yashil') {
    const n = Math.max(1, Math.round(long / 700));
    for (let i = 0; i < n; i++) {
      const more = [0, 40, -30, 20, -45][i % 5]!;
      put({ x: from + (long * i) / n - 20, t: -thick - more / 2, up: 0, w: long / n + 40, d: thick - 60 + more, h: h + more, paint: 'buta', colour });
    }
    return;
  }
  const n = Math.max(1, Math.ceil(long / POST_STEP));
  const step = long / n;
  const post = kind === 'beton' ? 140 : 70;
  const steel = { paint: kind === 'beton' ? ('beton' as const) : ('metall' as const), colour: kind === 'beton' ? colour : DARK };
  for (let i = 0; i <= n; i++) put({ x: from + Math.min(i * step, long - post), t: -thick - 20, up: -100, w: post, d: post, h: h + 140, ...steel });
  if (kind === 'beton') {
    const rows = Math.max(2, Math.round(h / 500));
    for (let k = 0; k < rows; k++) put({ x: from, t: -thick + 20, up: (h * k) / rows, w: long, d: 60, h: h / rows - 14, paint: 'beton', colour });
  } else if (kind === 'profnastil') {
    put({ x: from, t: -30, up: 60, w: long, d: 14, h: h - 60, paint: 'metall', colour });
    for (let x = from + 40; x < to - 60; x += 200) put({ x, t: -18, up: 60, w: 90, d: 22, h: h - 60, paint: 'metall', colour });
    for (const up of [350, h - 350]) put({ x: from, t: -74, up, w: long, d: 40, h: 60, paint: 'metall', colour: DARK });
    put({ x: from, t: -55, up: h, w: long, d: 70, h: 24, paint: 'metall', colour });
  } else {
    const picket = kind === 'shtaket';
    for (const up of [Math.min(300, h / 4), h - 300]) put({ x: from, t: -60, up, w: long, d: 30, h: picket ? 70 : 40, paint: picket ? 'yogoch' : 'metall', colour: picket ? DARK : colour });
    const [w, every] = picket ? [100, 145] : [18, 130];
    for (let x = from + 30; x < to - w; x += every) put({ x, t: picket ? -30 : -54, up: 80, w, d: picket ? 20 : 18, h: h - 80 + (picket ? 0 : 60), paint: picket ? 'yogoch' : 'metall', colour });
  }
}
function leaf(g: YardGate, x: number, w: number, put: Put): void {
  const t = -170;
  const h = g.h - 60;
  const frameOf = (paint: FencePaint, size: number) => {
    for (const up of [60, 60 + h - size]) put({ x, t, up, w, d: 50, h: size, paint, colour: g.colour });
    for (const k of [x, x + w - size]) put({ x: k, t, up: 60, w: size, d: 50, h, paint, colour: g.colour });
  };
  if (g.style === 'panjara' || g.style === 'shtaket') {
    const picket = g.style === 'shtaket';
    frameOf('metall', 60);
    put({ x, t, up: 60 + h * 0.42, w, d: 46, h: 60, paint: 'metall', colour: picket ? DARK : g.colour });
    const [bar, every] = picket ? [100, 135] : [20, 115];
    for (let k = x + 90; k < x + w - 60 - bar; k += every) put({ x: k, t: picket ? t + 50 : t + 14, up: picket ? 90 : 60, w: bar, d: 20, h: h - (picket ? 60 : 0), paint: picket ? 'yogoch' : 'metall', colour: g.colour });
    if (!picket) put({ x, t, up: 60, w, d: 30, h: h * 0.28, paint: 'metall', colour: g.colour });
  } else if (g.style === 'surma') {
    frameOf('metall', 70);
    const rows = Math.round(h / 190);
    for (let k = 0; k < rows; k++) put({ x: x + 60, t: t + 12, up: 110 + ((h - 100) * k) / rows, w: w - 120, d: 26, h: (h - 100) / rows - 22, paint: 'metall', colour: g.colour });
    put({ x, t: t - 30, up: 0, w, d: 110, h: 24, paint: 'metall', colour: DARK });
  } else {
    // A closed leaf with raised fields: brass studs on a steel one, carved squares on a wooden one.
    const paint = g.style === 'naqsh' ? 'yogoch' : 'metall';
    put({ x, t, up: 60, w, d: 50, h, paint, colour: g.colour });
    const fields: [number, number][] = g.style === 'naqsh' ? [[0.05, 0.3], [0.38, 0.3], [0.71, 0.24]] : [[0.06, 0.42], [0.53, 0.26]];
    for (const [up, high] of fields) {
      put({ x: x + 110, t: t + 50, up: 60 + h * up, w: w - 220, d: 16, h: h * high, paint, colour: g.colour });
      put({ x: x + 170, t: t + 66, up: 60 + h * up + 60, w: w - 340, d: 12, h: h * high - 120, paint, colour: g.colour });
      if (g.style === 'naqsh' && w > 900) {
        const s = Math.min(h * high - 190, w - 480);
        put({ x: x + w / 2 - s / 2, t: t + 78, up: 60 + h * (up + high / 2) - s / 2, w: s, d: 12, h: s, paint, colour: '#c39a55' });
        put({ x: x + w / 2 - s / 2 + 36, t: t + 88, up: 60 + h * (up + high / 2) - s / 2 + 36, w: s - 72, d: 10, h: s - 72, paint, colour: g.colour });
      }
    }
    if (g.style === 'temir') for (let k = x + 140; k < x + w - 140; k += 110) put({ x: k, t: t + 50, up: 60 + h * 0.84, w: 26, d: 20, h: h * 0.12, paint: 'metall', colour: '#c39a55' });
  }
}

export function fenceSides(yard: Yard): FenceSide[] {
  return yard.fence.runs.map((r): FenceSide => {
    const { at, turn } = frame(r);
    const blocks: FenceBlock[] = [];
    const side = `to‘siq:${r.side}` as const;
    if (r.kind !== 'yoq') for (const [from, to] of parts(yard, r)) wall(r, from, to, (b) => b.w > 0 && b.h > 0 && blocks.push({ ...b, part: side }));
    if (r.street) {
      const p = yard.fence.pillar;
      const x0 = at[0];
      const masonry = isMasonry(r.kind);
      for (const x of pillarsOf(yard)) {
        const g = [...yard.gates].sort((a, b) => Math.abs(a.x - x - p / 2) - Math.abs(b.x - x - p / 2))[0]!;
        const high = Math.max(r.kind === 'yoq' ? 0 : r.height, g.h) + (masonry ? 350 : 150);
        const part = g.kind;
        const own = masonry ? { paint: r.kind === 'suvoq' ? ('tosh' as const) : (r.kind as 'gisht' | 'tosh'), colour: r.kind === 'suvoq' ? STONE : r.colour } : r.kind === 'beton' ? { paint: 'beton' as const, colour: r.colour } : { paint: 'metall' as const, colour: DARK };
        blocks.push({ x: x - x0, t: -p + 85, up: -200, w: p, d: p, h: high + 200, ...own, part });
        const cap = masonry ? { paint: 'yogoch' as const, colour: CAP } : { paint: 'metall' as const, colour: DARK };
        blocks.push({ x: x - x0 - 40, t: -p + 45, up: high, w: p + 80, d: p + 80, h: 70, ...cap, part });
        if (g.lamps && g.roof) {
          // Under the small roof the lamp hangs on the front of the pillar.
          blocks.push({ x: x - x0 + p / 2 - 40, t: 85, up: high - 520, w: 80, d: 50, h: 240, ...DARK_STEEL, part });
          blocks.push({ x: x - x0 + p / 2 - 75, t: 110, up: high - 490, w: 150, d: 150, h: 180, paint: 'chiroq', colour: '#f1e6d2', ball: true, part });
        } else if (g.lamps) {
          blocks.push({ x: x - x0 + p / 2 - 50, t: -p / 2 + 35, up: high + 70, w: 100, d: 100, h: 90, ...cap, part });
          blocks.push({ x: x - x0 + p / 2 - 105, t: -p / 2 - 20, up: high + 150, w: 210, d: 210, h: 210, paint: 'chiroq', colour: '#f1e6d2', ball: true, part });
        }
      }
      for (const g of yard.gates) {
        const put: Put = (b) => b.w > 0 && b.h > 0 && blocks.push({ ...b, part: g.kind });
        const x = g.x - g.w / 2 - x0;
        const n = g.kind === 'eshikcha' || g.style === 'surma' ? 1 : 2;
        for (let i = 0; i < n; i++) leaf(g, x + (i * g.w) / n + 10, g.w / n - 20, put);
        const grip = n === 2 ? g.w / 2 : g.w - 110;
        for (const k of n === 2 ? [grip - 90, grip + 60] : [grip]) put({ x: x + k, t: -86, up: 980, w: 30, d: 50, h: 330, paint: 'metall', colour: '#c39a55' });
        if (g.roof) {
          // A beam between the pillars and a small tiled roof of two slopes.
          const top = Math.max(r.kind === 'yoq' ? 0 : r.height, g.h) + (masonry ? 420 : 220);
          const [from, long] = [x - p - 60, g.w + 2 * p + 120];
          put({ x: from, t: -p / 2 - 20, up: top, w: long, d: 130, h: 150, paint: 'yogoch', colour: CAP });
          const mid = -p / 2 + 45;
          for (const s of [-1, 1]) put({ x: from - 120, t: mid + s * 270 - 330, up: top + 250, w: long + 240, d: 660, h: 50, tilt: s * 28, paint: 'tom', colour: '#7d4534' });
          put({ x: from - 120, t: mid - 50, up: top + 410, w: long + 240, d: 100, h: 60, paint: 'tom', colour: '#7d4534' });
          for (const k of [from, from + long - 60]) put({ x: k, t: mid - 40, up: top + 150, w: 60, d: 80, h: 240, paint: 'yogoch', colour: CAP });
        }
      }
    }
    return { at, turn, blocks };
  });
}
