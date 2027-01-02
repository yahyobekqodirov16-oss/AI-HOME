/**
 * The roof as planes. Every part of the house has a body over its rectangle: as high as the lowest of its planes. The roof
 * is the highest of the bodies. So any roof with its gables and dormers is cut exactly, and the drawings, the 3D and the
 * amounts all take the same pieces. Millimetres on the plan of the house; heights from the top of the walls.
 */
import type { House } from './house-maker.js';
import { ROOF_ADDS, clampTo, slopeOf, type RoofAdd, type RoofKind, type RoofSide } from './outside-look.js';
import { bodies, roofed, spansOf, type Rect } from './house-shape.js';
import { WALL } from './wall.js';

type Point = [number, number];
type Vec3 = [number, number, number];
/** Height a·x + b·y + c. */
type Plane = readonly [a: number, b: number, c: number];
export interface RoofBody {
  rect: Rect;
  planes: Plane[];
  /** How far its end walls stand behind the edge of the roof. */
  inset: number;
  of: 'uy' | 'fronton' | 'dormer';
  /** The number of the thing that made it. */
  add?: number;
  ridge: number;
}
export interface RoofPiece {
  points: Point[];
  plane: Plane;
  body: number;
  /** Number of the plane in the whole roof: pieces of one plane are one slope. */
  slope: number;
}
export interface RoofLine {
  kind: 'tizma' | 'qirra' | 'yondova' | 'siniq';
  a: Vec3;
  b: Vec3;
  length: number;
}
export interface RoofWall {
  /** Corners one after another; they stand in one upright plane. */
  points: Vec3[];
  side: RoofSide;
  area: number;
  of: RoofBody['of'];
}
export interface RoofThing extends Required<RoofAdd> {
  index: number;
  /** It has no place there and is not built. */
  left: boolean;
  /** Where it stands on the plan and the height of the roof there; for a dormer the foot of its window wall. */
  x: number;
  y: number;
  z: number;
  /** Uphill on the plan, of length one. */
  up_: Point;
  rise: number;
  /** Corners of a window that lies in the slope or stands in the dormer. */
  glass?: Vec3[];
}
export interface RoofShape {
  kind: RoofKind;
  slope: number;
  height: number;
  eaves: number;
  /** Small steps of the outline that lie under the eaves. */
  covered: Rect[];
  bodies: RoofBody[];
  pieces: RoofPiece[];
  /** What of a lower roof goes on under the end of a higher one, as far as the wall there. */
  under: RoofPiece[];
  lines: RoofLine[];
  walls: RoofWall[];
  things: RoofThing[];
  /** Edges where the water runs off. */
  gutters: [Vec3, Vec3][];
  /** Height at a point of the plan; below the roof's edge 0. */
  rise: (x: number, y: number) => number;
}
/** No roof higher than this: a steep one over a deep house is made flatter. */
export const MOST_ROOF = 7000;

const at = ([a, b, c]: Plane, x: number, y: number): number => a * x + b * y + c;
const heightOf = (b: RoofBody, x: number, y: number): number => Math.min(...b.planes.map((p) => at(p, x, y)));
const within = ({ rect: r }: RoofBody, x: number, y: number, more = 0.5) => x >= r.x - more && x <= r.x + r.w + more && y >= r.y - more && y <= r.y + r.d + more;

/** The part of a polygon where a·x + b·y + c is not below zero. */
function clip(points: Point[], [a, b, c]: Plane): Point[] {
  const out: Point[] = [];
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length]!;
    const [u, v] = [a * p[0] + b * p[1] + c, a * q[0] + b * q[1] + c];
    if (u >= 0) out.push(p);
    if (u > 0 !== v > 0 && u !== v && u !== 0 && v !== 0) {
      const t = u / (u - v);
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
  });
  return out;
}
export const areaOf = (points: readonly (readonly number[])[]): number =>
  Math.abs(points.reduce((all, p, i) => all + p[0]! * points[(i + 1) % points.length]![1]! - points[(i + 1) % points.length]![0]! * p[1]!, 0)) / 2;
const SMALL = 200;
const inRect = ({ x, y, w, d }: Rect): Plane[] => [[1, 0, -x], [-1, 0, x + w], [0, 1, -y], [0, -1, y + d]];
const less = (p: Plane, q: Plane): Plane => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];

/** Planes that rise from two opposite edges of a rectangle, over the run from the edge to the ridge. */
type Profile = { slope: number; from: number; up: number }[];
/** Straight slopes, broken ones and an arch: each piece starts `from` the edge at the height `up`. */
function profile(kind: RoofKind, slope: number, run: number): Profile {
  if (kind === 'gambrel' || kind === 'mansard') {
    const [turn, flat] = [run * 0.34, Math.min(0.5, slope * 0.28)];
    return [{ slope, from: 0, up: 0 }, { slope: flat, from: turn, up: turn * slope }];
  }
  if (kind === 'barrel') {
    const angle = Math.atan(slope);
    const r = run / Math.sin(angle);
    const n = 6;
    const point = (i: number): Point => {
      const a = angle * (1 - i / n);
      return [run - r * Math.sin(a), r * (Math.cos(a) - Math.cos(angle))];
    };
    return Array.from({ length: n }, (_, i) => {
      const [p, q] = [point(i), point(i + 1)];
      return { slope: (q[1] - p[1]) / (q[0] - p[0]), from: p[0], up: p[1] };
    });
  }
  return [{ slope, from: 0, up: 0 }];
}
const top = (steps: Profile, run: number): number => Math.min(...steps.map((s) => s.up + (run - s.from) * s.slope));
/** One such step as a plane that rises from a side of the rectangle. */
function rising(r: Rect, side: RoofSide, { slope: s, from, up }: Profile[number], base = 0): Plane {
  const c = base + up - from * s;
  if (side === 'orqa') return [0, s, c - s * r.y];
  if (side === 'old') return [0, -s, c + s * (r.y + r.d)];
  if (side === 'chap') return [s, 0, c - s * r.x];
  return [-s, 0, c + s * (r.x + r.w)];
}

function over(kind: RoofKind, rect: Rect, slope: number, upright: boolean, inset: number, turn: number): RoofBody[] {
  const body = (r: Rect, planes: Plane[], ridge: number, back = inset): RoofBody => ({ rect: r, planes, inset: back, of: 'uy', ridge });
  if (kind === 'shed') {
    const side = (['old', 'chap', 'orqa', 'ong'] as const)[turn]!;
    const long = turn % 2 ? rect.w : rect.d;
    return [body(rect, [rising(rect, side, { slope, from: 0, up: 0 })], long * slope)];
  }
  const [run, half] = upright ? [rect.w / 2, rect.d / 2] : [rect.d / 2, rect.w / 2];
  const [sides, ends] = upright ? ([['chap', 'ong'], ['orqa', 'old']] as const) : ([['orqa', 'old'], ['chap', 'ong']] as const);
  const steps = profile(kind, slope, run);
  const ridge = top(steps, run);
  const main = sides.flatMap((s) => steps.map((p) => rising(rect, s, p)));
  const lean = Math.min(half, run);
  if (kind === 'hip' || kind === 'mansard') return [body(rect, [...main, ...ends.flatMap((s) => profile(kind, slope, run).map((p) => rising(rect, s, { slope: (p.slope * run) / lean, from: (p.from * lean) / run, up: p.up })))], ridge)];
  if (kind === 'halfhip') return [body(rect, [...main, ...ends.map((s) => rising(rect, s, { slope: (ridge * 0.45) / (lean * 0.5), from: 0, up: ridge * 0.55 }))], ridge)];
  if (kind === 'dutch') {
    const back = lean * 0.62;
    const small = upright ? { ...rect, y: rect.y + back, d: rect.d - 2 * back } : { ...rect, x: rect.x + back, w: rect.w - 2 * back };
    return [body(rect, [...main, ...ends.map((s) => rising(rect, s, { slope: ridge / lean, from: 0, up: 0 }))], ridge), body(small, main, ridge, 0)];
  }
  return [body(rect, main, ridge)];
}

/** Uphill on the plan from each side. */
const UP: Record<RoofSide, Point> = { old: [0, -1], orqa: [0, 1], ong: [-1, 0], chap: [1, 0] };
/** Window of a dormer, and the wall under and over it. */
const DORMER = { under: 250, window: 900, over: 180 } as const;

const known = new WeakMap<House, RoofShape | null>();
/** Null: a flat roof. */
export function roofShape(house: House): RoofShape | null {
  const was = known.get(house);
  if (was !== undefined) return was;
  const made = house.roof.kind === 'flat' ? null : shape(house);
  known.set(house, made);
  return made;
}
/** A roof that is not the usual one of two or four slopes along the house. */
export const isFreeRoof = (input: House['input'], kind: RoofKind, notched: boolean): boolean => {
  const own = input.outside?.roof;
  if (kind === 'flat') return false;
  return (kind !== 'hip' && (kind !== 'gable' || notched)) || Boolean(!notched && own?.turn) || Boolean(own?.adds?.some((a) => a.kind === 'fronton' || a.kind === 'dormer'));
};

function shape(house: House): RoofShape {
  const wish = house.input.outside?.roof;
  const { kind, eaves: e } = house.roof;
  // Small steps of the walls lie under straight eaves.
  const { size, over: covered } = roofed(house);
  const notched = size.notches.length > 0;
  const turn = wish?.turn ?? 0;
  const list: RoofBody[] = [];
  let slope = slopeOf(kind, wish);
  const build = () => {
    list.length = 0;
    if (kind === 'shed') {
      // One plane over the whole house, also over its wings.
      const all = { x: -WALL.outer - e, y: -WALL.outer - e, w: house.outerW + 2 * e, d: house.outerD + 2 * e };
      const [one] = over(kind, all, slope, false, e, turn) as [RoofBody];
      for (const rect of bodies(size, e)) list.push({ ...one, rect });
    } else for (const rect of spansOf(size, e)) list.push(...over(kind, rect, slope, notched ? rect.w < rect.d : turn % 2 === 1, e, 0));
    return Math.max(...list.map((b) => b.ridge));
  };
  const first = build();
  if (first > MOST_ROOF) {
    // The height follows the slope evenly for straight planes; for an arch this comes near enough from below.
    slope *= MOST_ROOF / first;
    build();
  }
  const rise = (x: number, y: number) => Math.max(0, ...list.filter((b) => within(b, x, y)).map((b) => heightOf(b, x, y)));
  const house_ = [...list];
  const height = Math.max(...house_.map((b) => b.ridge));
  const whole = { x0: -WALL.outer - e, y0: -WALL.outer - e, x1: house.w + WALL.outer + e, y1: house.d + WALL.outer + e };
  const things = (wish?.adds ?? []).map((a, index): RoofThing => {
    const upright = a.side === 'ong' || a.side === 'chap';
    const w = clampTo(a.w ?? ROOF_ADDS[a.kind].w, ROOF_ADDS[a.kind].range);
    const [ux, uy] = UP[a.side];
    const [from, to] = upright ? [-WALL.outer, house.d + WALL.outer] : [-WALL.outer, house.w + WALL.outer];
    const along = Math.round(clampTo(a.at, [from + w / 2, Math.max(from + w / 2, to - w / 2)]));
    /** The edge of the roof there: beside a notch it is further in. */
    const edge = (() => {
      const find = house_.filter((b) => b.inset === e || kind === 'dutch').map((b) => b.rect).filter((r) => (upright ? along >= r.y && along <= r.y + r.d : along >= r.x && along <= r.x + r.w));
      const ends = find.map((r) => (a.side === 'old' ? r.y + r.d : a.side === 'orqa' ? r.y : a.side === 'ong' ? r.x + r.w : r.x));
      return !ends.length ? (a.side === 'old' ? whole.y1 : a.side === 'ong' ? whole.x1 : a.side === 'orqa' ? whole.y0 : whole.x0) : a.side === 'old' || a.side === 'ong' ? Math.max(...ends) : Math.min(...ends);
    })();
    const put = (up: number): Point => (upright ? [edge + ux * up, along] : [along, edge + uy * up]);
    /** Rise of the roof in this direction there; zero or less: the slope does not look to this side. */
    const climb = (up: number) => (rise(...put(up + 60)) - rise(...put(up))) / 60;
    const own = a.up ?? (a.kind === 'mori' ? e + 2200 : a.kind === 'oyna' ? e + 1500 : a.kind === 'dormer' ? e + 900 : 0);
    const base = { kind: a.kind, side: a.side, at: along, w, index, up_: [ux, uy] as Point };
    const none = (up: number): RoofThing => ({ ...base, up, left: true, x: put(up)[0], y: put(up)[1], z: rise(...put(up)), rise: 0 });
    const turned = (x0: number, up: number, wide: number, deep: number): Rect => {
      // A rectangle by its middle along the side, its lower edge, its width and how far it goes uphill.
      const [p, q] = [put(up), put(up + deep)];
      return upright ? { x: Math.min(p[0], q[0]), y: x0 - wide / 2, w: deep, d: wide } : { x: x0 - wide / 2, y: Math.min(p[1], q[1]), w: wide, d: deep };
    };
    const cheeks = upright ? (['orqa', 'old'] as const) : (['chap', 'ong'] as const);
    if (a.kind === 'fronton') {
      const s = climb(Math.min(200, e + 100));
      if (s < 0.05 || rise(...put(0)) > 5) return none(0);
      const over_ = Math.min(e, 300);
      const wide = w + 2 * over_;
      // Steep enough to be seen, never over the ridge.
      const steep = Math.min(Math.max(s, 0.55), (height * 0.97) / (wide / 2));
      const deep = Math.min((upright ? house.outerW : house.outerD) + e, ((wide / 2) * steep) / s + 400);
      const rect = turned(along, 0, wide, deep);
      list.push({ rect, planes: cheeks.map((c) => rising(rect, c, { slope: steep, from: 0, up: 0 })), inset: e, of: 'fronton', add: index, ridge: (wide / 2) * steep });
      const [x, y] = put(0);
      return { ...base, up: 0, left: false, x, y, z: 0, rise: s };
    }
    if (a.kind === 'dormer') {
      const s = climb(own);
      const tall = DORMER.under + DORMER.window + DORMER.over;
      const roofSlope = 0.6;
      const peak = tall + (w / 2) * roofSlope;
      if (s < 0.15) return none(own);
      // Its ridge stays under the ridge of the roof.
      const most = Math.floor((height - peak) / s);
      const up = Math.round(clampTo(own, [Math.min(e + 200, most), most]));
      if (most < e || climb(up) < 0.15 || rise(...put(up)) + peak > height + 5) return none(own);
      const z = rise(...put(up));
      const rect = turned(along, up, w, Math.min(peak / s + 300, 9000));
      list.push({ rect, planes: cheeks.map((c) => rising(rect, c, { slope: roofSlope, from: 0, up: 0 }, z + tall)), inset: 0, of: 'dormer', add: index, ridge: z + peak });
      const [x, y] = put(up);
      const half = w / 2 - 260;
      const glass = ([[-half, 0], [half, 0], [half, 1], [-half, 1]] as const).map(([m, k]): Vec3 => [upright ? x : x + m, upright ? y + m : y, z + DORMER.under + k * DORMER.window]);
      return { ...base, up, left: false, x, y, z, rise: s, glass };
    }
    const s = climb(own);
    const [x, y] = put(own);
    const z = rise(x, y);
    if (a.kind === 'mori') return { ...base, up: own, left: z < 1, x, y, z, rise: s };
    const long = 1180 / Math.hypot(1, s);
    const corner = (m: number, k: number): Vec3 => {
      const [cx, cy] = put(own + k * long);
      const [px, py]: Point = upright ? [cx, cy + m] : [cx + m, cy];
      return [px, py, z + s * k * long];
    };
    const glass = [corner(-w / 2, 0), corner(w / 2, 0), corner(w / 2, 1), corner(-w / 2, 1)];
    // It lies flat only where the whole of it is on one slope.
    const fits = s > 0.05 && glass.every(([gx, gy, gz]) => Math.abs(rise(gx, gy) - gz) < 8);
    return { ...base, up: own, left: !fits, x, y, z, rise: s, glass };
  });
  const pieces = cut(list);
  return { kind, slope, height, covered, eaves: e, bodies: list, pieces, under: underOf(list), lines: linesOf(pieces), walls: wallsOf(list), things, gutters: guttersOf(list, pieces), rise };
}

/** Where every plane is seen from above. */
function cut(list: RoofBody[]): RoofPiece[] {
  let number = 0;
  return list.flatMap((b, i) =>
    b.planes.flatMap((plane, j) => {
      const slope = number++;
      let region: Point[] = [[b.rect.x, b.rect.y], [b.rect.x + b.rect.w, b.rect.y], [b.rect.x + b.rect.w, b.rect.y + b.rect.d], [b.rect.x, b.rect.y + b.rect.d]];
      b.planes.forEach((other, k) => {
        if (k !== j) region = clip(region, less(other, plane));
      });
      let parts = [region];
      list.forEach((o, k) => {
        if (k === i) return;
        // Where the other one is higher. On one level the later one has it: a small gable over the same slope.
        const limits = [...inRect(o.rect), ...o.planes.map((p): Plane => {
          const [da, db, dc] = less(p, plane);
          return Math.abs(da) < 1e-9 && Math.abs(db) < 1e-9 && Math.abs(dc) < 0.5 ? [0, 0, k > i ? 1 : -1] : [da, db, dc];
        })];
        parts = parts.flatMap((rest) => {
          const out: Point[][] = [];
          let inner = rest;
          for (const l of limits) {
            const outer = clip(inner, [-l[0], -l[1], -l[2]]);
            if (outer.length > 2 && areaOf(outer) > SMALL) out.push(outer);
            inner = clip(inner, l);
            // The other one is nowhere higher here.
            if (inner.length < 3 || areaOf(inner) <= SMALL) return [rest];
          }
          return out;
        });
      });
      return parts.filter((p) => p.length > 2 && areaOf(p) > SMALL).map((points): RoofPiece => ({ points, plane, body: i, slope }));
    }),
  );
}

function underOf(list: RoofBody[]): RoofPiece[] {
  let number = 0;
  const planes = list.flatMap((b, i) => b.planes.map((plane, j) => ({ b, i, j, plane, slope: number++ })));
  return list.flatMap((b, i) => {
    if (!b.inset || b.of === 'dormer') return [];
    const { x, y, w, d } = b.rect;
    const k = b.inset;
    const ends: [RoofSide, Rect][] = [['ong', { x: x + w - k, y, w: k, d }], ['chap', { x, y, w: k, d }], ['old', { x, y: y + d - k, w, d: k }], ['orqa', { x, y, w, d: k }]];
    return ends.flatMap(([side, r]) =>
      planes.flatMap((p): RoofPiece[] => {
        const o = p.b.rect;
        const past = side === 'ong' ? o.x + o.w - x - w : side === 'chap' ? x - o.x : side === 'old' ? o.y + o.d - y - d : y - o.y;
        if (p.i === i || p.b.of === 'dormer' || past < 5) return [];
        let points: Point[] = [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.d], [r.x, r.y + r.d]];
        for (const limit of [...inRect(o), ...p.b.planes.filter((_, j) => j !== p.j).map((q) => less(q, p.plane)), ...b.planes.map((q) => less(q, p.plane))]) points = clip(points, limit);
        return points.length > 2 && areaOf(points) > SMALL ? [{ points, plane: p.plane, body: p.i, slope: p.slope }] : [];
      }),
    );
  });
}

/** Ridges, hips, valleys and breaks: where two slopes meet at one height. */
function linesOf(pieces: RoofPiece[]): RoofLine[] {
  const found: { kind: RoofLine['kind']; a: Point; b: Point; plane: Plane }[] = [];
  const seen = (x: number, y: number, not: number) => pieces.find((q) => q.slope !== not && inside(q.points, x, y));
  for (const piece of pieces) {
    piece.points.forEach((p, i) => {
      const q = piece.points[(i + 1) % piece.points.length]!;
      const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (long < 30) return;
      const [tx, ty] = [(q[0] - p[0]) / long, (q[1] - p[1]) / long];
      // Other pieces may end in the middle of this edge.
      const stops = [0, long, ...pieces.filter((o) => o !== piece).flatMap((o) => o.points.filter((v) => Math.abs((v[0] - p[0]) * ty - (v[1] - p[1]) * tx) < 2).map((v) => (v[0] - p[0]) * tx + (v[1] - p[1]) * ty))].filter((t) => t >= 0 && t <= long).sort((a, b) => a - b);
      const turn = piece.points.reduce((all, v, k) => all + v[0] * piece.points[(k + 1) % piece.points.length]![1] - piece.points[(k + 1) % piece.points.length]![0] * v[1], 0) > 0 ? 1 : -1;
      const out: Point = [ty * turn, -tx * turn];
      for (let k = 1; k < stops.length; k++) {
        const [t0, t1] = [stops[k - 1]!, stops[k]!];
        if (t1 - t0 < 20) continue;
        const mid: Point = [p[0] + tx * ((t0 + t1) / 2), p[1] + ty * ((t0 + t1) / 2)];
        const other = seen(mid[0] + out[0] * 3, mid[1] + out[1] * 3, piece.slope);
        if (!other || Math.abs(at(other.plane, ...mid) - at(piece.plane, ...mid)) > 6) continue;
        // Uphill towards the line from both sides: a ridge; away from it on both: a valley.
        const [own, next] = [piece.plane[0] * out[0] + piece.plane[1] * out[1], other.plane[0] * out[0] + other.plane[1] * out[1]];
        if (Math.abs(own - next) < 1e-4) continue;
        const level = Math.abs(piece.plane[0] * tx + piece.plane[1] * ty) < 1e-3;
        const kind: RoofLine['kind'] = own < next ? 'yondova' : !level ? 'qirra' : own > 1e-6 && next < -1e-6 ? 'tizma' : 'siniq';
        const [a, b]: [Point, Point] = [[p[0] + tx * t0, p[1] + ty * t0], [p[0] + tx * t1, p[1] + ty * t1]];
        // The same line is met from its other side too.
        const near = (v: Point, w: Point) => Math.hypot(v[0] - w[0], v[1] - w[1]) < 12;
        if (!found.some((l) => (near(l.a, a) && near(l.b, b)) || (near(l.a, b) && near(l.b, a)))) found.push({ kind, a, b, plane: piece.plane });
      }
    });
  }
  // Pieces of one line become one line.
  const done: typeof found = [];
  for (const l of found) {
    let now = l;
    for (let again = true; again; ) {
      again = false;
      for (let i = 0; i < done.length; i++) {
        const o = done[i]!;
        if (o.kind !== now.kind) continue;
        const ends: [Point, Point, Point, Point][] = [[now.a, now.b, o.a, o.b], [now.a, now.b, o.b, o.a], [now.b, now.a, o.a, o.b], [now.b, now.a, o.b, o.a]];
        const join = ends.find(([, b, c]) => Math.hypot(b[0] - c[0], b[1] - c[1]) < 12);
        if (!join) continue;
        const [a, b, , d] = join;
        const wide = Math.abs((b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0])) / (Math.hypot(d[0] - a[0], d[1] - a[1]) || 1);
        const on = (b[0] - a[0]) * (d[0] - b[0]) + (b[1] - a[1]) * (d[1] - b[1]) > 0;
        if (wide > 6 || !on || Math.abs(at(now.plane, ...d) - at(o.plane, ...d)) > 12) continue;
        now = { ...now, a, b: d };
        done.splice(i, 1);
        again = true;
        break;
      }
    }
    done.push(now);
  }
  return done.map(({ kind, a, b, plane }): RoofLine => {
    const [p, q] = [a, b].map(([x, y]): Vec3 => [Math.round(x), Math.round(y), at(plane, x, y)]) as [Vec3, Vec3];
    return { kind, a: p, b: q, length: Math.round(Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2])) };
  }).filter((l) => l.length > 60);
}
/** In a piece; its points go one way around. */
function inside(points: Point[], x: number, y: number): boolean {
  let [plus, minus] = [false, false];
  for (let i = 0; i < points.length; i++) {
    const [p, q] = [points[i]!, points[(i + 1) % points.length]!];
    const side = (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]);
    if (side > 1) plus = true;
    if (side < -1) minus = true;
  }
  return !(plus && minus);
}

const edgesOf = (r: Rect, inset: number): [RoofSide, Point, Point][] => [
  ['old', [r.x, r.y + r.d - inset], [r.x + r.w, r.y + r.d - inset]],
  ['orqa', [r.x, r.y + inset], [r.x + r.w, r.y + inset]],
  ['ong', [r.x + r.w - inset, r.y], [r.x + r.w - inset, r.y + r.d]],
  ['chap', [r.x + inset, r.y], [r.x + inset, r.y + r.d]],
];
const OUT: Record<RoofSide, Point> = { old: [0, 1], orqa: [0, -1], ong: [1, 0], chap: [-1, 0] };
/** Upright walls under the open ends of the roof: gables, the cheeks of a dormer, a step between two heights. */
function wallsOf(list: RoofBody[]): RoofWall[] {
  return list.flatMap((b, i) =>
    edgesOf(b.rect, 0).flatMap(([side, p, q], k): RoofWall[] => {
      // Along an eave the roof comes down to the walls: nothing stands open there.
      const open = [0.1, 0.3, 0.5, 0.7, 0.9].some((t) => heightOf(b, p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t) > 6);
      if (!open) return [];
      const [, a, z] = edgesOf(b.rect, b.inset)[k]!;
      const long = Math.hypot(z[0] - a[0], z[1] - a[1]);
      const put = (t: number): Point => [a[0] + ((z[0] - a[0]) * t) / long, a[1] + ((z[1] - a[1]) * t) / long];
      // Every height along this line is straight between the places where two of them cross.
      const lines = list.flatMap((o) => o.planes.flatMap((pl) => [[a, z], [p, q]].map(([f, t]): [number, number] => [at(pl, ...f!), (at(pl, ...t!) - at(pl, ...f!)) / long])));
      const stops = new Set([0, long]);
      for (const o of list) for (const v of k < 2 ? [o.rect.x - a[0], o.rect.x + o.rect.w - a[0]] : [o.rect.y - a[1], o.rect.y + o.rect.d - a[1]]) if (v > 0 && v < long) stops.add(v);
      lines.push([0, 0]);
      lines.forEach(([c, s], n) => lines.slice(n + 1).forEach(([c2, s2]) => {
        const t = (c2 - c) / (s - s2);
        if (t > 0 && t < long) stops.add(t);
      }));
      const places = [...stops].sort((x, y) => x - y);
      const others = (x: number, y: number) => Math.max(0, ...list.filter((o, n) => n !== i && within(o, x, y, 0.01)).map((o) => heightOf(o, x, y)));
      const out: RoofWall[] = [];
      let low: Vec3[] = [];
      let high: Vec3[] = [];
      let area = 0;
      const close = () => {
        if (area > 20_000) out.push({ points: [...low, ...high.reverse()], side, area, of: b.of });
        [low, high, area] = [[], [], 0];
      };
      for (let n = 1; n < places.length; n++) {
        const [t0, t1] = [places[n - 1]!, places[n]!];
        if (t1 - t0 < 0.01) continue;
        const mid = put((t0 + t1) / 2);
        // Where nothing goes on past the edge of this roof, a lower one that ends here too is hidden under it, and all that
        // is seen of this one at the edge has its wall: it stands on the walls of the house.
        const [ox, oy] = [OUT[side][0] * b.inset, OUT[side][1] * b.inset];
        const last = b.inset > 0 && !list.some((o, n) => n !== i && within(o, mid[0] + ox * 1.01, mid[1] + oy * 1.01, 0.01));
        const rim: Point = last ? [mid[0] + ox * 0.999, mid[1] + oy * 0.999] : mid;
        if (heightOf(b, ...mid) - others(...rim) < 2) {
          close();
          continue;
        }
        // Just inside the stretch, so that a part which begins here is not counted before its place.
        const near = (t: number, way: number): [Point, number, number] => {
          const [x, y] = put(t + way * Math.min(0.02, (t1 - t0) / 4));
          return [put(t), others(x, y), heightOf(b, x, y)];
        };
        const [l, r] = [near(t0, 1), near(t1, -1)];
        if (last) l[1] = r[1] = 0;
        low.push([...l[0], l[1]], [...r[0], r[1]]);
        high.push([...l[0], l[2]], [...r[0], r[2]]);
        area += ((l[2] - l[1] + r[2] - r[1]) / 2) * (t1 - t0);
      }
      close();
      return out;
    }),
  ).map((w) => ({ ...w, points: w.points.filter((p, i, all) => { const q = all[(i + 1) % all.length]!; return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > 0.5; }) }));
}
function guttersOf(list: RoofBody[], pieces: RoofPiece[]): [Vec3, Vec3][] {
  return pieces.flatMap((piece) => {
    if (list[piece.body]!.of === 'dormer') return [];
    return piece.points.flatMap((p, i): [Vec3, Vec3][] => {
      const q = piece.points[(i + 1) % piece.points.length]!;
      const low = Math.max(Math.abs(at(piece.plane, ...p)), Math.abs(at(piece.plane, ...q))) < 3;
      return low && Math.hypot(q[0] - p[0], q[1] - p[1]) > 50 ? [[[...p, 0], [...q, 0]]] : [];
    });
  });
}

/** A slope for laying a covering: `low` is its lower corner, `along` goes with the eave and `up` uphill, both of length one on the plan. */
export interface Slope {
  low: Point;
  along: Point;
  up: Point;
  slope: number;
  /** Height at `low`. */
  base: number;
  body: number;
  seen: { at: number; from: number; to: number }[];
}
const slopes = new WeakMap<RoofShape, Slope[]>();
export function slopesOf(roof: RoofShape): Slope[] {
  const was = slopes.get(roof);
  if (was) return was;
  const list = roof.pieces.map((piece): Slope => {
    const [a, b] = piece.plane;
    const slope = Math.hypot(a, b) || 1e-9;
    const up: Point = [a / slope, b / slope];
    const along: Point = [-up[1], up[0]];
    const same = roof.pieces.filter((o) => o.slope === piece.slope).flatMap((o) => o.points);
    const u = (p: Point) => p[0] * along[0] + p[1] * along[1];
    const s = (p: Point) => p[0] * up[0] + p[1] * up[1];
    const [u0, s0] = [Math.min(...same.map(u)), Math.min(...same.map(s))];
    const low: Point = [along[0] * u0 + up[0] * s0, along[1] * u0 + up[1] * s0];
    const own = piece.points.map((p): Point => [u(p) - u0, s(p) - s0]);
    const places = [...new Set(own.map((p) => Math.round(p[0] * 10) / 10))].sort((p, q) => p - q);
    const seen = places.map((v, i) => {
      // At the ends the edge may stand upright: measured a hair inside.
      const t = i === 0 ? v + 0.05 : i === places.length - 1 ? v - 0.05 : v;
      const hits = own.flatMap((p, k) => {
        const q = own[(k + 1) % own.length]!;
        return p[0] > t !== q[0] > t ? [p[1] + ((q[1] - p[1]) * (t - p[0])) / (q[0] - p[0])] : [];
      });
      return { at: v, from: Math.min(...hits), to: Math.max(...hits) };
    }).filter((q) => Number.isFinite(q.from));
    return { low, along, up, slope, base: at(piece.plane, ...low), body: piece.body, seen };
  });
  slopes.set(roof, list);
  return list;
}
export const heightAt = (piece: Pick<RoofPiece, 'plane'>, [x, y]: Point): number => at(piece.plane, x, y);
/** Edges of a piece of the roof where nothing goes on at the same height. */
export function roofEdges(roof: RoofShape, p: RoofShape['pieces'][number]): [Vec3, Vec3][] {
  const mid = p.points.reduce((a, q) => [a[0] + q[0] / p.points.length, a[1] + q[1] / p.points.length] as Point, [0, 0] as Point);
  return p.points.flatMap((a, i) => {
    const b = p.points[(i + 1) % p.points.length]!;
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (long < 60) return [];
    let [nx, ny] = [(b[1] - a[1]) / long, -(b[0] - a[0]) / long];
    if ((mid[0] - a[0]) * nx + (mid[1] - a[1]) * ny > 0) [nx, ny] = [-nx, -ny];
    const [x, y] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const own = heightAt(p, [x, y]);
    const beside = roof.rise(x + nx * 8, y + ny * 8);
    const free = own - beside > 30 || !roof.bodies.some((q) => x + nx * 8 > q.rect.x && x + nx * 8 < q.rect.x + q.rect.w && y + ny * 8 > q.rect.y && y + ny * 8 < q.rect.y + q.rect.d);
    return free ? [[[a[0], a[1], heightAt(p, a)], [b[0], b[1], heightAt(p, b)]]] : [];
  });
}
/** The edges of a piece at the height of the eaves. */
export const lowEdges = (p: RoofPiece): [Vec3, Vec3][] =>
  p.points.flatMap((a, i): [Vec3, Vec3][] => {
    const b = p.points[(i + 1) % p.points.length]!;
    return Math.hypot(b[0] - a[0], b[1] - a[1]) > 60 && Math.max(Math.abs(heightAt(p, a)), Math.abs(heightAt(p, b))) < 3 ? [[[a[0], a[1], 0], [b[0], b[1], 0]]] : [];
  });
/** Boards under the overhang: along the edges where the water runs off. An end wall goes up to the roof and has none. */
export function eavesBoards(roof: RoofShape): Rect[] {
  const deep = roof.eaves - 12;
  return [...roof.covered, ...(roof.eaves <= 20 ? [] : roof.gutters).flatMap(([a, b]): Rect[] => {
    const [x0, x1, y0, y1] = [Math.min(a[0], b[0]), Math.max(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[1], b[1])];
    if (Math.max(Math.abs(a[2]), Math.abs(b[2])) > 60) return [];
    const [x, y] = [(x0 + x1) / 2, (y0 + y1) / 2];
    if (x1 - x0 > y1 - y0) return [{ x: x0 + 12, y: roof.rise(x, y + 60) > roof.rise(x, y - 60) ? y0 + 12 : y0 - deep - 12, w: x1 - x0 - 24, d: deep }];
    return [{ x: roof.rise(x + 60, y) > roof.rise(x - 60, y) ? x0 + 12 : x0 - deep - 12, y: y0 + 12, w: deep, d: y1 - y0 - 24 }];
  })];
}
