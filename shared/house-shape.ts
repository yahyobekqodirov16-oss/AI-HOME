/**
 * The outline of a house that is not a plain rectangle. The row of rooms towards the yard is shorter than the one
 * towards the street, so a notch stays free beside it (L), in its middle (U) or on both its sides (T). Everything that
 * draws, counts or builds the house takes its outside from here. Millimetres, (0, 0) is the inner corner of the outer walls.
 */
import type { House, HouseFloor, HouseGap, HouseWall } from './house-maker.js';
import { WALL } from './wall.js';

/** A free place inside the bounding rectangle, by the outer faces of the walls around it: from the back edge to `y2`. */
export interface Notch {
  x1: number;
  x2: number;
  y2: number;
  /** Where it begins; not said: at the back edge. */
  y1?: number;
}
export interface Rect {
  x: number;
  y: number;
  w: number;
  d: number;
}
const o = WALL.outer;
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
type Size = Pick<House, 'w' | 'd' | 'notches'> & { ring?: [number, number][] };

/** One outer face of a house of a free outline, with the corners at its ends: true where the house turns outwards. */
interface Edge {
  side: FaceSide;
  from: [number, number];
  to: [number, number];
  turn: [boolean, boolean];
}
function edgesOf(ring: [number, number][]): Edge[] {
  const way = (i: number): [number, number] => {
    const [p, q] = [ring[i % ring.length]!, ring[(i + 1) % ring.length]!];
    return [Math.sign(q[0] - p[0]), Math.sign(q[1] - p[1])];
  };
  return ring.map((p, i) => {
    const [before, [dx, dy], after] = [way(i + ring.length - 1), way(i), way(i + 1)];
    return {
      side: dx > 0 ? 'orqa' : dx < 0 ? 'old' : dy > 0 ? 'ong' : 'chap',
      from: p,
      to: ring[(i + 1) % ring.length]!,
      turn: [before[0] * dy - before[1] * dx > 0, dx * after[1] - dy * after[0] > 0],
    };
  });
}
/** Its walls by name: the longest of the front is `old1`, the one furthest to the right `ong1`. */
function named(ring: [number, number][]): (Edge & { id: string })[] {
  const list = edgesOf(ring);
  const far = (e: Edge) => (e.side === 'old' ? e.from[1] : e.side === 'orqa' ? -e.from[1] : e.side === 'ong' ? e.from[0] : -e.from[0]);
  const long = (e: Edge) => Math.abs(e.to[0] - e.from[0]) + Math.abs(e.to[1] - e.from[1]);
  return (['orqa', 'ong', 'old', 'chap'] as const).flatMap((side) =>
    list.filter((e) => e.side === side).sort((a, b) => far(b) - far(a) || long(b) - long(a)).map((e, i) => ({ ...e, id: `${side}${i + 1}` })),
  );
}
/** The cells of the net of its corners that are in the house, `grow` larger. */
function net(ring: [number, number][], grow: number) {
  const points = moved(ring, grow);
  const sorted = (k: 0 | 1) => [...new Set(points.map((p) => p[k]))].sort((a, b) => a - b);
  const [xs, ys] = [sorted(0), sorted(1)];
  const inside = (x: number, y: number) =>
    points.reduce((all, a, i) => {
      const b = points[(i + 1) % points.length]!;
      return a[0] === b[0] && a[1] > y !== b[1] > y && x < a[0] ? !all : all;
    }, false);
  const full = ys.slice(1).map((y, j) => xs.slice(1).map((x, i) => inside((x + xs[i]!) / 2, (y + ys[j]!) / 2)));
  return { xs, ys, full };
}
function moved(ring: [number, number][], grow: number): [number, number][] {
  if (!grow) return ring;
  const out = { orqa: [0, -1], ong: [1, 0], old: [0, 1], chap: [-1, 0] } as const;
  const list = edgesOf(ring);
  return ring.map(([x, y], i) => {
    const [a, b] = [out[list[(i + ring.length - 1) % ring.length]!.side], out[list[i]!.side]];
    return [x + (a[0] + b[0]) * grow, y + (a[1] + b[1]) * grow];
  });
}
/** Rectangles that lie beside each other and fill the cells for which `want` is true; those by the street first. */
function filled(ring: [number, number][], grow: number, want = true): Rect[] {
  const { xs, ys, full } = net(ring, grow);
  const done: Rect[] = [];
  let open: Rect[] = [];
  full.forEach((row, j) => {
    const now: Rect[] = [];
    for (let i = 0; i < row.length; i++) {
      if (row[i] !== want) continue;
      const a = i;
      while (row[i + 1] === want) i++;
      now.push({ x: xs[a]!, y: ys[j]!, w: xs[i + 1]! - xs[a]!, d: ys[j + 1]! - ys[j]! });
    }
    const next = now.map((r) => {
      const over = open.find((q) => q.x === r.x && q.w === r.w);
      if (!over) return r;
      open = open.filter((q) => q !== over);
      return { ...over, d: over.d + r.d };
    });
    done.push(...open);
    open = next;
  });
  return [...done, ...open].sort((a, b) => b.y + b.d - a.y - a.d || b.w - a.w);
}
/** What is free in the rectangle around the house. */
export const freeNotches = (ring: [number, number][]): Notch[] => filled(ring, 0, false).map((r) => ({ x1: r.x, x2: r.x + r.w, y1: r.y, y2: r.y + r.d }));
/** Rectangles in the house that cannot be made larger: together they are the house. */
function largest(ring: [number, number][], grow: number): Rect[] {
  const { xs, ys, full } = net(ring, grow);
  const list: Rect[] = [];
  const all = (a: number, b: number, c: number, e: number) => a >= 0 && c >= 0 && b <= xs.length - 1 && e <= ys.length - 1 && full.slice(c, e).every((row) => row.slice(a, b).every(Boolean));
  for (let a = 0; a < xs.length - 1; a++)
    for (let c = 0; c < ys.length - 1; c++)
      for (let b = a + 1; b < xs.length && all(a, b, c, c + 1); b++)
        for (let e = c + 1; e < ys.length && all(a, b, c, e); e++)
          if (!all(a - 1, b, c, e) && !all(a, b + 1, c, e) && !all(a, b, c - 1, e) && !all(a, b, c, e + 1)) list.push({ x: xs[a]!, y: ys[c]!, w: xs[b]! - xs[a]!, d: ys[e]! - ys[c]! });
  return list.sort((p, q) => q.w * q.d - p.w * p.d);
}

/** Corners around these cells one after another, the house on the right; null when they are not one piece. */
function traced(xs: number[], ys: number[], full: boolean[][]): [number, number][] | null {
  const has = (i: number, j: number) => full[j]?.[i] === true;
  const steps = new Map<string, [number, number]>();
  const put = (a: [number, number], b: [number, number]) => void steps.set(a.join(), b);
  full.forEach((row, j) =>
    row.forEach((own, i) => {
      if (!own) return;
      if (!has(i, j - 1)) put([i, j], [i + 1, j]);
      if (!has(i + 1, j)) put([i + 1, j], [i + 1, j + 1]);
      if (!has(i, j + 1)) put([i + 1, j + 1], [i, j + 1]);
      if (!has(i - 1, j)) put([i, j + 1], [i, j]);
    }),
  );
  const first = [...steps.keys()][0]!.split(',').map(Number) as [number, number];
  const list: [number, number][] = [];
  let at = first;
  do {
    list.push(at);
    at = steps.get(at.join())!;
  } while (at.join() !== first.join() && list.length <= steps.size);
  if (list.length !== steps.size) return null;
  const points = list.filter((p, i) => {
    const [a, b] = [list.at(i - 1)!, list[(i + 1) % list.length]!];
    return !((a[0] === p[0] && p[0] === b[0]) || (a[1] === p[1] && p[1] === b[1]));
  }).map(([i, j]): [number, number] => [xs[i]!, ys[j]!]);
  const begin = points.reduce((best, p, i) => (p[1] > points[best]![1] || (p[1] === points[best]![1] && p[0] < points[best]![0]) ? i : best), 0);
  return [...points.slice(begin), ...points.slice(0, begin)];
}
/** A step of the walls no deeper than this needs no roof of its own: the eaves go straight over it. */
const SMALL_STEP = 1250;
/** The house as its roof sees it: a small step in the outline lies under a straight eave. `over`: the places outside the walls that are covered so. */
export function roofed(house: Size): { size: Size; over: Rect[] } {
  if (!house.ring) return { size: house, over: [] };
  const over = house.notches
    .map((n): Rect => ({ x: n.x1, y: n.y1 ?? -o, w: n.x2 - n.x1, d: n.y2 - (n.y1 ?? -o) }))
    .filter((r) => Math.min(r.w, r.d) <= SMALL_STEP && (r.w > r.d ? r.w <= (house.w + 2 * o) / 2 : r.d <= (house.d + 2 * o) / 2));
  if (!over.length) return { size: house, over };
  const { xs, ys, full } = net(house.ring, 0);
  const cells = full.map((row, j) => row.map((own, i) => own || over.some((r) => xs[i]! >= r.x && xs[i + 1]! <= r.x + r.w && ys[j]! >= r.y && ys[j + 1]! <= r.y + r.d)));
  const ring = traced(xs, ys, cells);
  return ring ? { size: { w: house.w, d: house.d, ring, notches: freeNotches(ring) }, over } : { size: house, over: [] };
}

/** Pieces of the row towards the yard, by the outer faces. */
export function wings({ w, notches, ring }: Size): [number, number][] {
  if (ring) return named(ring).filter((e) => e.side === 'orqa' && e.from[1] === -o).map((e): [number, number] => [e.from[0], e.to[0]]).sort((a, b) => a[0] - b[0]);
  const list: [number, number][] = [];
  let at = -o;
  for (const n of notches) {
    if (n.x1 > at) list.push([at, n.x1]);
    at = n.x2;
  }
  if (at < w + o) list.push([at, w + o]);
  return list;
}

/** Middle lines of the outer walls. Those of a plain house keep their four names. */
export function outerWalls(size: Size): HouseWall[] {
  const { w, d, notches } = size;
  const h = o / 2;
  if (size.ring) {
    const corner = new Map(size.ring.map((p, i, all) => [p.join(), moved(all, -h)[i]!]));
    return named(size.ring).map((e) => {
      const [a, b] = [corner.get(e.from.join())!, corner.get(e.to.join())!];
      return { id: e.id, x1: Math.min(a[0], b[0]), y1: Math.min(a[1], b[1]), x2: Math.max(a[0], b[0]), y2: Math.max(a[1], b[1]), thickness: o, outer: true };
    });
  }
  const line = (id: string, x1: number, y1: number, x2: number, y2: number): HouseWall => ({ id, x1, y1, x2, y2, thickness: o, outer: true });
  const back = (x: number) => (notches.find((n) => (x < 0 ? n.x1 === -o : n.x2 === w + o))?.y2 ?? -o) + h;
  const row = wings(size);
  return [
    ...row.map(([a, b], i) => line(i ? `shimol${i + 1}` : 'shimol', a + h, -h, b - h, -h)),
    line('sharq', w + h, back(w), w + h, d + h),
    line('janub', -h, d + h, w + h, d + h),
    line('garb', -h, back(-1), -h, d + h),
    ...notches.flatMap((n, i) => {
      const k = i ? String(i + 1) : '';
      const [left, right] = [n.x1 > -o, n.x2 < w + o];
      return [
        line(`kertik${k}`, left ? n.x1 - h : -h, n.y2 + h, right ? n.x2 + h : w + h, n.y2 + h),
        ...(left ? [line(`kertik${k}-chap`, n.x1 - h, -h, n.x1 - h, n.y2 + h)] : []),
        ...(right ? [line(`kertik${k}-ong`, n.x2 + h, -h, n.x2 + h, n.y2 + h)] : []),
      ];
    }),
  ];
}

export type FaceSide = 'old' | 'orqa' | 'ong' | 'chap';
/** An outer wall as it is seen from outside. */
export interface Face {
  id: string;
  side: FaceSide;
  vertical: boolean;
  /** The outer face, and the way to the outside from it. */
  at: number;
  out: 1 | -1;
  /** Ends by the outer corners of the house. */
  from: number;
  to: number;
}
/** Where a wall looks. The wall left of a notch looks right, into the notch. */
export const sideOf = (wall: string): FaceSide =>
  /^(old|orqa|ong|chap)\d/.test(wall) ? (wall.replace(/\d+$/, '') as FaceSide) : wall === 'janub' ? 'old' : wall === 'sharq' || wall.endsWith('-chap') ? 'ong' : wall === 'garb' || wall.endsWith('-ong') ? 'chap' : 'orqa';
export function faces(house: Size): Face[] {
  if (house.ring)
    return named(house.ring).map((e): Face => {
      const vertical = e.side === 'ong' || e.side === 'chap';
      const k = vertical ? 1 : 0;
      return { id: e.id, side: e.side, vertical, at: e.from[vertical ? 0 : 1], out: e.side === 'old' || e.side === 'ong' ? 1 : -1, from: Math.min(e.from[k], e.to[k]), to: Math.max(e.from[k], e.to[k]) };
    });
  return outerWalls(house).map((wall) => {
    const side = sideOf(wall.id);
    const vertical = side === 'ong' || side === 'chap';
    const out = side === 'old' || side === 'ong' ? 1 : -1;
    const h = o / 2;
    const [a, b] = vertical ? [wall.y1, wall.y2] : [wall.x1, wall.x2];
    // At an inner corner the face ends where the other wall begins.
    const inner = (x: number, y: number) => house.notches.some((n) => y === n.y2 + h && ((x === n.x1 - h && n.x1 > -o) || (x === n.x2 + h && n.x2 < house.w + o)));
    const [first, last] = [inner(wall.x1, wall.y1), inner(wall.x2, wall.y2)];
    return { id: wall.id, side, vertical, at: (vertical ? wall.x1 : wall.y1) + out * h, out, from: a + (first ? h : -h), to: b + (last ? -h : h) };
  });
}
/** The outer face that a window or an entrance is in. */
export const faceOf = (house: Size, wall: string): Face => faces(house).find((f) => f.id === wall) ?? (faces(house)[0] as Face);
/** How a face of a free outline ends: [at its lower, at its higher number], `corner` where the house turns outwards, `inner` where inwards. */
function ends(house: Size, f: Face, corner: number, inner: number): [number, number] {
  const e = named(house.ring!).find((x) => x.id === f.id)!;
  const [a, b] = e.side === 'orqa' || e.side === 'ong' ? e.turn : [e.turn[1], e.turn[0]];
  return [a ? corner : inner, b ? corner : inner];
}
/** A band around the house: boxes `more` thick outside its walls, by their corner and size. */
export const ring = (house: Size, more: number): Rect[] =>
  faces(house).map((f) => {
    const across = f.out > 0 ? f.at : f.at - more;
    return f.vertical ? { x: across, y: f.from, w: more, d: f.to - f.from } : { x: f.from - more, y: across, w: f.to - f.from + 2 * more, d: more };
  });
/** The outer walls themselves as boxes; at an inner corner a wall goes on until it closes with the other one. */
export const solids = (house: Size): (Rect & { id: string; vertical: boolean })[] =>
  faces(house).map((f) => {
    const across = f.out > 0 ? f.at - o : f.at;
    const plain = f.id === 'garb' || f.id === 'sharq';
    if (house.ring) {
      const [a, b] = f.vertical ? ends(house, f, -o, 0) : ends(house, f, 0, o);
      return f.vertical ? { id: f.id, vertical: true, x: across, y: f.from - a, w: o, d: f.to - f.from + a + b } : { id: f.id, vertical: false, x: f.from - a, y: across, w: f.to - f.from + a + b, d: o };
    }
    if (f.vertical) return { id: f.id, vertical: true, x: across, y: f.from + o, w: o, d: f.to - f.from - o - (plain ? o : 0) };
    const [left, right] = f.id.startsWith('kertik') ? [f.from > -o ? o : 0, f.to < house.w + o ? o : 0] : [0, 0];
    return { id: f.id, vertical: false, x: f.from - left, y: across, w: f.to - f.from + left + right, d: o };
  });
/** A parapet on the walls: its outer face `more` outside them. */
export const parapet = (house: Size, thick: number, more: number): Rect[] =>
  faces(house).map((f) => {
    const across = f.out > 0 ? f.at + more - thick : f.at - more;
    const plain = f.id === 'garb' || f.id === 'sharq';
    if (house.ring) {
      const [a, b] = f.vertical ? ends(house, f, more - thick, -more) : ends(house, f, more, thick - more);
      return f.vertical ? { x: across, y: f.from - a, w: thick, d: f.to - f.from + a + b } : { x: f.from - a, y: across, w: f.to - f.from + a + b, d: thick };
    }
    if (f.vertical) return { x: across, y: f.from - more + thick, w: thick, d: f.to - f.from + more - thick + (plain ? more - thick : -more) };
    const [left, right] = f.id.startsWith('kertik') ? [f.from > -o, f.to < house.w + o] : [false, false];
    const [a, b] = [left ? f.from - thick + more : f.from - more, right ? f.to + thick - more : f.to + more];
    return { x: a, y: across, w: b - a, d: thick };
  });
export const isOuter = (floor: HouseFloor, g: HouseGap): boolean => floor.walls.some((w) => w.outer && w.id === g.wall);
/** Length around the house. */
export const perimeter = (house: Size): number => sum(faces(house).map((f) => f.to - f.from));

/** The house as rectangles that do not cover each other, `grow` larger on every side. The first lies along the street. */
export function bodies(house: Size, grow = 0): Rect[] {
  if (house.ring) return filled(house.ring, grow);
  const { w, d, notches } = house;
  const top = notches[0]?.y2 ?? -o;
  const main = { x: -o - grow, y: top - grow, w: w + 2 * o + 2 * grow, d: d + o - top + 2 * grow };
  return notches.length ? [main, ...wings(house).map(([a, b]) => ({ x: a - grow, y: -o - grow, w: b - a + 2 * grow, d: top + o }))] : [main];
}
export const footprint = (house: Size, grow = 0): number => sum(bodies(house, grow).map((r) => r.w * r.d));
/** Rectangles as large as they can be: they cover each other. A hipped roof is put together of these. */
export function spansOf(house: Size, grow = 0): Rect[] {
  if (house.ring) return largest(house.ring, grow);
  const { d, notches } = house;
  const [main, ...rest] = bodies(house, grow) as [Rect, ...Rect[]];
  return notches.length ? [main, ...rest.map((r) => ({ ...r, d: d + 2 * o + 2 * grow }))] : [main];
}
/** Corners of the house one after another, `grow` outside the walls. */
export function outline(house: Size, grow = 0): [number, number][] {
  if (house.ring) return moved(house.ring, grow);
  const { w, d, notches } = house;
  const parts = [...wings(house).map(([a, b]) => ({ a: a - grow, b: b + grow, y: -o - grow })), ...notches.map((n) => ({ a: n.x1 > -o ? n.x1 + grow : -o - grow, b: n.x2 < w + o ? n.x2 - grow : w + o + grow, y: n.y2 - grow }))].sort((p, q) => p.a - q.a);
  return [[-o - grow, d + o + grow], ...parts.flatMap((p): [number, number][] => [[p.a, p.y], [p.b, p.y]]), [w + o + grow, d + o + grow]];
}

/** Where the house is cut for a section: a line across it, and how far it goes inside the walls. A free outline is cut where it is deepest. */
export function cutOf(house: Size): { x: number; y0: number; y1: number } {
  if (!house.ring) return { x: house.notches.length ? (wings(house)[0]![0] + wings(house)[0]![1]) / 2 : house.w / 2, y0: 0, y1: house.d };
  const deep = spansOf(house).sort((a, b) => b.d - a.d || b.w - a.w)[0] as Rect;
  return { x: deep.x + deep.w / 2, y0: deep.y + o, y1: deep.y + deep.d - o };
}
/** The outer face of the wall with the way in: in a free outline it may stand back from the street. */
export const entryFace = (house: House): number => {
  const entry = house.floors[0]?.gaps.find((g) => g.kind === 'entry');
  return entry && house.ring ? entry.y + o / 2 : house.d + o;
};
/** Clear width of the row towards the yard, and how much of the full width the notches and their walls take. */
export const wingsWidth = (house: Size): number => (house.notches.length ? sum(wings(house).map(([a, b]) => b - a - 2 * o)) : house.w);
export const lostWidth = (house: Size): number => house.w - wingsWidth(house);
