/**
 * A house of any outline with rooms anywhere in it. Every room is a rectangle on the lines of the walls; the outline is all
 * of them together, and the walls follow from who stands beside whom. Millimetres, y grows towards the street.
 */
import { z } from 'zod';
import type { HouseWall, RoomUse } from './house-maker.js';
import { WALL } from './wall.js';

export const FREE_USES = ['bedroom', 'living', 'kitchen', 'bathroom', 'office', 'storage', 'hallway', 'stairs'] as const;
const line = z.number().int().min(-60_000).max(120_000);
const freeRoom = z.object({
  id: z.string().regex(/^[a-z]{1,10}\d{0,2}q?$/),
  use: z.enum(FREE_USES),
  name: z.string().trim().min(1).max(24),
  level: z.union([z.literal(0), z.literal(1)]),
  x: line,
  y: line,
  w: z.number().int().min(500).max(40_000),
  d: z.number().int().min(500).max(40_000),
});
export const MOST_FREE_ROOMS = 40;
export const freeInput = z.object({ rooms: z.array(freeRoom).min(1).max(MOST_FREE_ROOMS) });
export type FreeRoom = z.infer<typeof freeRoom>;

export type FreeSide = 'orqa' | 'ong' | 'old' | 'chap';
export const FREE_SIDES = ['orqa', 'ong', 'old', 'chap'] as const;
/** A piece of a side of a room: along x for `orqa` and `old`, along y for the others. Clear numbers. */
export interface Contact {
  side: FreeSide;
  from: number;
  to: number;
  /** The room behind it; null: outside. */
  beside: string | null;
  /** The middle line of the wall there, and the wall. */
  at: number;
  wall: string;
}
export interface FreeSpace {
  id: string;
  name: string;
  use: RoomUse;
  x: number;
  y: number;
  w: number;
  d: number;
  contacts: Contact[];
}
export interface FreeFloor {
  rooms: FreeSpace[];
  walls: HouseWall[];
}
/** An inner wall that carries, from the middle of one outer wall to the middle of the other, or as far into a wall it meets. */
export interface Span {
  way: 'x' | 'y';
  at: number;
  from: number;
  to: number;
}
export interface FreeShape {
  /** Corners of the outer faces one after another, clockwise as seen on the plan. */
  ring: [number, number][];
  w: number;
  d: number;
  floors: FreeFloor[];
  spans: Span[];
}

const o = WALL.outer;
/** A slab of this house goes no further without a wall under it, and daylight from one side does not either. */
export const FREE_REACH = 5200;
/** [least width, least length] of a room, clear. */
export const FREE_LEAST: Record<RoomUse, [number, number]> = {
  bedroom: [2400, 3000],
  living: [3000, 3600],
  kitchen: [2000, 2800],
  office: [2400, 2800],
  bathroom: [1900, 1900],
  storage: [1000, 1000],
  hallway: [1200, 1200],
  stairs: [2100, 3400],
};
/** Outer walls that stand closer than this make no corner a builder can lay. */
const LEAST_STEP = 600;
/** Between two parts of the house: light, and room for the eaves of both. */
export const LEAST_COURT = 1800;

export class NoPlan extends Error {}
const no = (why: string): never => {
  throw new NoPlan(why);
};
export const isPassage = (r: Pick<FreeRoom, 'id'>): boolean => r.id.startsWith('yolak');
/** The rooms with their far left corner in (0, 0). */
export function normal(rooms: FreeRoom[]): FreeRoom[] {
  const [x, y] = [Math.min(...rooms.map((r) => r.x)), Math.min(...rooms.map((r) => r.y))];
  return x || y ? rooms.map((r) => ({ ...r, x: r.x - x, y: r.y - y })) : rooms;
}

interface Group {
  way: 'x' | 'y';
  at: number;
  /** Millimetres of inner wall in it. */
  inner: number;
  half: number;
}
/** Everything about the outline and the walls. Throws NoPlan with words for the customer. */
export function freeShape(given: FreeRoom[]): FreeShape {
  const rooms = normal(given);
  const levels = Math.max(...rooms.map((r) => r.level)) + 1;
  const sorted = (list: number[]) => [...new Set(list)].sort((a, b) => a - b);
  const xs = sorted(rooms.flatMap((r) => [r.x, r.x + r.w]));
  const ys = sorted(rooms.flatMap((r) => [r.y, r.y + r.d]));
  const [nx, ny] = [xs.length - 1, ys.length - 1];
  // Who has every cell of the net of all lines, on every storey.
  const owner = Array.from({ length: levels }, () => new Int16Array(nx * ny).fill(-1));
  rooms.forEach((r, k) => {
    const cells = owner[r.level]!;
    for (let i = xs.indexOf(r.x); xs[i]! < r.x + r.w; i++)
      for (let j = ys.indexOf(r.y); ys[j]! < r.y + r.d; j++) {
        if (cells[j * nx + i]! >= 0) no(`${r.name} va ${rooms[cells[j * nx + i]!]!.name} ustma-ust tushib qoldi`);
        cells[j * nx + i] = k;
      }
  });
  const has = (i: number, j: number, level = 0) => (i < 0 || j < 0 || i >= nx || j >= ny ? -1 : owner[level]![j * nx + i]!);
  for (let level = 1; level < levels; level++)
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (has(i, j) >= 0 !== has(i, j, level) >= 0) no('Ikki qavatning tashqi devorlari bir-birining ustida turishi kerak');

  // Walls in pieces as long as a cell, and those that go on in one line together.
  const both = (way: 'x' | 'y', line: number, k: number, level: number): [number, number] => (way === 'x' ? [has(line - 1, k, level), has(line, k, level)] : [has(k, line - 1, level), has(k, line, level)]);
  const groups = new Map<string, Group>();
  const inner = (way: 'x' | 'y', line: number, k: number, level: number) => {
    const [a, b] = both(way, line, k, level);
    return a >= 0 && b >= 0 && a !== b;
  };
  /** Two passages that meet with the whole side of one of them are one space with a turn: no wall stands between. */
  const merged = (way: 'x' | 'y', line: number, k: number, level: number): boolean => {
    const [a, b] = both(way, line, k, level);
    if (a < 0 || b < 0 || a === b || !isPassage(rooms[a]!) || !isPassage(rooms[b]!)) return false;
    const range = (n: number) => (way === 'x' ? [rooms[n]!.y, rooms[n]!.y + rooms[n]!.d] : [rooms[n]!.x, rooms[n]!.x + rooms[n]!.w]) as [number, number];
    const [p, q] = [range(a), range(b)];
    return (p[0] >= q[0] && p[1] <= q[1]) || (q[0] >= p[0] && q[1] <= p[1]);
  };
  const each = Array.from({ length: levels }, (_, i) => i);
  const all: { group: Group; way: 'x' | 'y'; line: number; cells: number[] }[] = [];
  for (const way of ['x', 'y'] as const) {
    const [lines, along] = way === 'x' ? [xs, ys] : [ys, xs];
    for (let line = 0; line < lines.length; line++) {
      let now: (typeof all)[number] | null = null;
      for (let k = 0; k < along.length - 1; k++) {
        const [a, b] = both(way, line, k, 0);
        const edge = a >= 0 !== b >= 0;
        const wall = each.some((level) => inner(way, line, k, level));
        if (!edge && !wall) {
          now = null;
          continue;
        }
        if (!now) all.push((now = { group: { way, at: lines[line]!, inner: 0, half: 0 }, way, line, cells: [] }));
        now.cells.push(k);
        if (wall) now.group.inner += along[k + 1]! - along[k]!;
        groups.set(`${way}${line},${k}`, now.group);
      }
    }
  }
  // First every inner wall carries; the shorter ones need not where the slab reaches over them.
  const region = rooms.map((_, k) => k);
  const box = (ids: number[]) => {
    const list = ids.map((k) => rooms[k]!);
    return Math.min(Math.max(...list.map((r) => r.x + r.w)) - Math.min(...list.map((r) => r.x)), Math.max(...list.map((r) => r.y + r.d)) - Math.min(...list.map((r) => r.y)));
  };
  const passage = (k: number) => isPassage(rooms[k]!) || rooms[k]!.use === 'stairs';
  for (const { group, way, line, cells } of all.filter((g) => g.group.inner > 0).sort((a, b) => a.group.inner - b.group.inner)) {
    const pairs = each.flatMap((level) => cells.filter((k) => inner(way, line, k, level)).map((k) => both(way, line, k, level)));
    const next = [...region];
    for (const [a, b] of pairs) {
      const [p, q] = [next[a]!, next[b]!];
      if (p !== q) next.forEach((r, i) => r === q && (next[i] = p));
    }
    const light = pairs.every(([a, b]) => (!passage(a) || rooms[a]!.use === 'stairs') && (!passage(b) || rooms[b]!.use === 'stairs') && !(way === 'y' && (rooms[a]!.use === 'stairs' || rooms[b]!.use === 'stairs'))) && [...new Set(pairs.map(([a]) => next[a]!))].every((r) => box(next.flatMap((q, i) => (q === r ? [i] : []))) <= FREE_REACH + 300);
    group.half = (light ? WALL.part : WALL.middle) / 2;
    if (light) next.forEach((r, i) => (region[i] = r));
  }
  const half = (way: 'x' | 'y', line: number, k: number) => groups.get(`${way}${line},${k}`)?.half ?? groups.get(`${way}${line},${k - 1}`)?.half ?? 0;

  // Around the house, one piece after another, the house on the right.
  const steps = new Map<string, { to: string; side: FreeSide; line: number; k: number }>();
  const put = (from: [number, number], to: [number, number], side: FreeSide, line: number, k: number) => {
    if (steps.has(from.join())) no('Uyning ikki bo‘lagi faqat burchagi bilan tegib turibdi');
    steps.set(from.join(), { to: to.join(), side, line, k });
  };
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      if (has(i, j) < 0) continue;
      if (has(i, j - 1) < 0) put([i, j], [i + 1, j], 'orqa', j, i);
      if (has(i + 1, j) < 0) put([i + 1, j], [i + 1, j + 1], 'ong', i + 1, j);
      if (has(i, j + 1) < 0) put([i + 1, j + 1], [i, j + 1], 'old', j + 1, i);
      if (has(i - 1, j) < 0) put([i, j + 1], [i, j], 'chap', i, j);
    }
  const first = steps.keys().next().value!;
  const turns: { side: FreeSide; line: number; at: number }[] = [];
  let at = first;
  let count = 0;
  do {
    const s = steps.get(at)!;
    const upright = s.side === 'ong' || s.side === 'chap';
    const out = s.side === 'ong' || s.side === 'old' ? 1 : -1;
    if (turns.at(-1)?.side !== s.side) turns.push({ side: s.side, line: s.line, at: (upright ? xs : ys)[s.line]! + out * (o - (groups.get(`${upright ? 'x' : 'y'}${s.line},${s.k}`)?.half ?? 0)) });
    at = s.to;
    count++;
  } while (at !== first);
  if (count !== steps.size) no('Uy bitta butun bo‘lishi kerak: bir bo‘lagi ajralib yoki o‘rtasi ochiq qolgan');
  if (turns.length > 1 && turns[0]!.side === turns.at(-1)!.side) turns.pop();
  const ring = turns.map((t, i): [number, number] => {
    const next = turns[(i + 1) % turns.length]!;
    return t.side === 'ong' || t.side === 'chap' ? [t.at, next.at] : [next.at, t.at];
  });
  // Begins at the left corner by the street.
  const begin = ring.reduce((best, p, i) => (p[1] > ring[best]![1] + 1 || (Math.abs(p[1] - ring[best]![1]) < 1 && p[0] < ring[best]![0]) ? i : best), 0);
  ring.push(...ring.splice(0, begin));
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length]!;
    if (Math.hypot(q[0] - p[0], q[1] - p[1]) < LEAST_STEP) no('Tashqi devor bo‘lagi juda kalta: chiqiq yoki kirik kamida 0,6 m bo‘lsin');
  });
  narrow(ring);

  const [w, d] = [xs.at(-1)!, ys.at(-1)!];
  const floors = each.map((level): FreeFloor => {
    const walls: HouseWall[] = [];
    const name = new Map<string, string>();
    for (const way of ['y', 'x'] as const) {
      const [lines, along] = way === 'x' ? [xs, ys] : [ys, xs];
      const other = way === 'x' ? 'y' : 'x';
      /** Does a wall of the other way go through here? */
      const through = (line: number, k: number) => inner(other, k, line - 1, level) && inner(other, k, line, level);
      for (let line = 1; line < lines.length - 1; line++) {
        /** The open side of the stairs has no wall, nor the turn of a passage. */
        const open = (k: number) => {
          const [a, b] = both(way, line, k, level);
          return (way === 'y' && a >= 0 && b >= 0 && rooms[a]!.use === 'stairs' && rooms[b]!.use === 'hallway') || merged(way, line, k, level);
        };
        const here = (k: number) => k >= 0 && k < along.length - 1 && inner(way, line, k, level) && !open(k);
        const flight = (k: number) => k >= 0 && k < along.length - 1 && inner(way, line, k, level) && open(k);
        for (let k = 0; k < along.length - 1; k++) {
          if (!here(k)) continue;
          let end = k;
          while (here(end + 1) && !(way === 'x' && through(line, end + 1))) end++;
          // Beside the stairs the end of the wall closes the wall that comes to it.
          const h = half(way, line, k);
          const a = along[k]! + (flight(k - 1) ? -1 : 1) * half(other, k, line);
          const b = along[end + 1]! - (flight(end + 1) ? -1 : 1) * half(other, end + 1, line);
          const id = `${way === 'x' ? 'tik' : 'yotiq'}-${lines[line]}-${along[k]}`;
          const at = lines[line]!;
          walls.push(way === 'x' ? { id, x1: at, y1: a, x2: at, y2: b, thickness: 2 * h, outer: false } : { id, x1: a, y1: at, x2: b, y2: at, thickness: 2 * h, outer: false });
          for (let c = k; c <= end; c++) name.set(`${way}${line},${c}`, id);
          k = end;
        }
      }
    }
    const spaces = rooms.flatMap((r): FreeSpace[] => {
      if (r.level !== level) return [];
      const [i0, i1, j0, j1] = [xs.indexOf(r.x), xs.indexOf(r.x + r.w), ys.indexOf(r.y), ys.indexOf(r.y + r.d)];
      // At a turn the smaller passage goes on through the thickness of the wall that is not there.
      const edge = (way: 'x' | 'y', line: number, k: number) => {
        const [a, b] = both(way, line, k, level);
        if (!merged(way, line, k, level)) return half(way, line, k);
        const [own, other] = rooms[a] === r ? [a, b] : [b, a];
        const long = (n: number) => (way === 'x' ? rooms[n]!.d : rooms[n]!.w);
        return long(own) < long(other) || (long(own) === long(other) && own < other) ? -half(way, line, k) : half(way, line, k);
      };
      const [x0, x1] = [r.x + edge('x', i0, j0), r.x + r.w - edge('x', i1, j0)];
      const [y0, y1] = [r.y + edge('y', j0, i0), r.y + r.d - edge('y', j1, i0)];
      const space: FreeSpace = { id: r.id, name: r.name, use: r.use, x: x0, y: y0, w: x1 - x0, d: y1 - y0, contacts: [] };
      const look = (side: FreeSide, way: 'x' | 'y', line: number, from: number, to: number, step: -1 | 0) => {
        const along = way === 'x' ? ys : xs;
        const [low, high] = way === 'x' ? [y0, y1] : [x0, x1];
        type Own = Contact & { who: number };
        let now: Own | null = null;
        for (let c = from; c < to; c++) {
          const who = way === 'x' ? has(line + step, c, level) : has(c, line + step, level);
          const wall = name.get(`${way}${line},${c}`) ?? '';
          const [a, b] = [Math.max(low, along[c]!), Math.min(high, along[c + 1]!)];
          if (now && now.who === who && (who < 0 || now.wall === wall)) now.to = b;
          else {
            const before: Own | null = now;
            // Where another wall comes to this one, its thickness belongs to nobody.
            const h = half(way === 'x' ? 'y' : 'x', c, line + step);
            if (before) before.to -= before.who < 0 ? o - h : h;
            const next: Own = { side, from: before ? a + (who < 0 ? o - h : h) : a, to: b, beside: who < 0 ? null : rooms[who]!.id, at: (way === 'x' ? xs : ys)[line]!, wall, who };
            space.contacts.push((now = next));
          }
        }
      };
      look('orqa', 'y', j0, i0, i1, -1);
      look('old', 'y', j1, i0, i1, 0);
      look('chap', 'x', i0, j0, j1, -1);
      look('ong', 'x', i1, j0, j1, 0);
      return [space];
    });
    return { rooms: spaces, walls };
  });

  // Walls of the ground floor that carry; over an open stairwell the beam goes on.
  const spans: Span[] = [];
  for (const { way, line, cells } of all.filter((g) => g.group.half * 2 === WALL.middle)) {
    const along = way === 'x' ? ys : xs;
    const other = way === 'x' ? 'y' : 'x';
    let from: number | null = null;
    for (const [n, k] of cells.entries()) {
      if (!inner(way, line, k, 0)) continue;
      if (from === null) from = k;
      const next = cells[n + 1];
      const cut = way === 'x' && next !== undefined && inner('y', next, line - 1, 0) && inner('y', next, line, 0) && half('y', next, line) * 2 === WALL.middle;
      if (next !== undefined && inner(way, line, next, 0) && !cut) continue;
      spans.push({ way, at: (way === 'x' ? xs : ys)[line]!, from: along[from]! + half(other, from, line) - o / 2, to: along[k + 1]! - half(other, k + 1, line) + o / 2 });
      from = null;
    }
  }
  return { ring, w, d, floors, spans };
}

/** Two parts of the house that stand too close to each other, with the yard between them. */
function narrow(ring: [number, number][]): void {
  const edges = ring.map((p, i) => [p, ring[(i + 1) % ring.length]!] as const);
  const inside = (x: number, y: number) => edges.reduce((all, [a, b]) => (a[0] === b[0] && a[1] > y !== b[1] > y && x < a[0] ? !all : all), false);
  for (const axis of [0, 1] as const) {
    const list = edges.filter(([a, b]) => a[axis] === b[axis]);
    for (const [i, [a, b]] of list.entries())
      for (const [p, q] of list.slice(i + 1)) {
        const far = Math.abs(a[axis] - p[axis]);
        if (far >= LEAST_COURT || far < 1) continue;
        const cross = axis ? 0 : 1;
        const [lo, hi] = [Math.max(Math.min(a[cross], b[cross]), Math.min(p[cross], q[cross])), Math.min(Math.max(a[cross], b[cross]), Math.max(p[cross], q[cross]))];
        if (hi - lo < 1) continue;
        const [m, n] = [(a[axis] + p[axis]) / 2, (lo + hi) / 2];
        if (!(axis ? inside(n, m) : inside(m, n))) no('Uyning ikki bo‘lagi orasi juda tor: kamida 1,8 m ochiq joy qolsin');
      }
  }
}
