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
}
export interface Rect {
  x: number;
  y: number;
  w: number;
  d: number;
}
const o = WALL.outer;
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
type Size = Pick<House, 'w' | 'd' | 'notches'>;

/** Pieces of the row towards the yard, by the outer faces. */
export function wings({ w, notches }: Size): [number, number][] {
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
  wall === 'janub' ? 'old' : wall === 'sharq' || wall.endsWith('-chap') ? 'ong' : wall === 'garb' || wall.endsWith('-ong') ? 'chap' : 'orqa';
export function faces(house: Size): Face[] {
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
    if (f.vertical) return { id: f.id, vertical: true, x: across, y: f.from + o, w: o, d: f.to - f.from - o - (plain ? o : 0) };
    const [left, right] = f.id.startsWith('kertik') ? [f.from > -o ? o : 0, f.to < house.w + o ? o : 0] : [0, 0];
    return { id: f.id, vertical: false, x: f.from - left, y: across, w: f.to - f.from + left + right, d: o };
  });
/** A parapet on the walls: its outer face `more` outside them. */
export const parapet = (house: Size, thick: number, more: number): Rect[] =>
  faces(house).map((f) => {
    const across = f.out > 0 ? f.at + more - thick : f.at - more;
    const plain = f.id === 'garb' || f.id === 'sharq';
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
  const { w, d, notches } = house;
  const top = notches[0]?.y2 ?? -o;
  const main = { x: -o - grow, y: top - grow, w: w + 2 * o + 2 * grow, d: d + o - top + 2 * grow };
  return notches.length ? [main, ...wings(house).map(([a, b]) => ({ x: a - grow, y: -o - grow, w: b - a + 2 * grow, d: top + o }))] : [main];
}
export const footprint = (house: Size, grow = 0): number => sum(bodies(house, grow).map((r) => r.w * r.d));
/** Rectangles as large as they can be: they cover each other. A hipped roof is put together of these. */
export function spansOf(house: Size, grow = 0): Rect[] {
  const { d, notches } = house;
  const [main, ...rest] = bodies(house, grow) as [Rect, ...Rect[]];
  return notches.length ? [main, ...rest.map((r) => ({ ...r, d: d + 2 * o + 2 * grow }))] : [main];
}
/** Corners of the house one after another, `grow` outside the walls. */
export function outline(house: Size, grow = 0): [number, number][] {
  const { w, d, notches } = house;
  const parts = [...wings(house).map(([a, b]) => ({ a: a - grow, b: b + grow, y: -o - grow })), ...notches.map((n) => ({ a: n.x1 > -o ? n.x1 + grow : -o - grow, b: n.x2 < w + o ? n.x2 - grow : w + o + grow, y: n.y2 - grow }))].sort((p, q) => p.a - q.a);
  return [[-o - grow, d + o + grow], ...parts.flatMap((p): [number, number][] => [[p.a, p.y], [p.b, p.y]]), [w + o + grow, d + o + grow]];
}

/** Clear width of the row towards the yard, and how much of the full width the notches and their walls take. */
export const wingsWidth = (house: Size): number => (house.notches.length ? sum(wings(house).map(([a, b]) => b - a - 2 * o)) : house.w);
export const lostWidth = (house: Size): number => house.w - wingsWidth(house);
