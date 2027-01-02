/**
 * How the house is built, stage by stage: ground, foundation, masonry, belts and slabs, roof. Lengths, areas and volumes
 * are counted from the house itself. Sizes of the structure are of two kinds and the catalog always says which:
 * "meyor" is the least allowed by ShNQ 2.01.03-26 (building in seismic areas), "odatiy" is a usual size to start from.
 * Nothing here checks strength: an engineer sets the final sizes after the soil is examined.
 */
import { columns, metres } from './drawing.js';
import { formatNumber } from './format.js';
import { PLINTH, SLAB, WALL, type House, type HouseFloor, type HouseGap } from './house-maker.js';
import { bodies, cutOf, faces, footprint, lostWidth, outerWalls, outline, perimeter, roofed, spansOf, wings } from './house-shape.js';
import { COVER_NORM, ROOFS, ROOF_ADDS, coverOf } from './outside-look.js';
import { areaOf, roofShape, slopesOf, type RoofLine, type RoofShape } from './roof-shape.js';

export const NORM = 'ShNQ 2.01.03-26';
export const NORM_URL = 'https://lex.uz/docs/8540314';
/** Qo'qon by annex 1 of the norm. Everything below is for this number. */
export const BALL = 8;

/** Millimetres. Usual sizes to start from. */
export const BASE = {
  topsoil: 200,
  /** Bottom of the trench below the yard. */
  depth: 1100,
  bedding: 100,
  padHeight: 300,
  stemOuter: 400,
  stemMiddle: 300,
  /** Room for work on each side of the pad. */
  margin: 150,
  floorConcrete: 100,
  floorGravel: 100,
  floorFinish: 60,
} as const;
/** The pad under the walls: wider for two storeys. */
export const padWidth = (house: House): number => (house.floors.length > 1 ? 1000 : 600);
export const trenchWidth = (house: House): number => padWidth(house) + 2 * BASE.margin;

export const ROW = 75;
export const BELT = { height: SLAB, bar: 12, ring: 6, ringStep: 200 } as const;
export const PLATE = { thickness: 160, bar: 10, step: 200 } as const;
export const LINTEL = { height: 225, bar: 12, ring: 6, ringStep: 150 } as const;
/** Steel in the corners of the masonry: 2 bars of 8 mm give the 1 cm² of the norm, every 9 rows are 675 mm. */
export const MESH = { length: 1500, bar: 8, rows: 9 } as const;
export const CORE = { width: 250, bar: 12, ring: 6, ringStep: 200 } as const;
export const TIMBER = {
  rafter: [50, 200],
  step: 600,
  plate: [150, 150],
  purlin: [150, 150],
  post: [150, 150],
  postStep: 3000,
  counter: [50, 50],
  batten: [32, 100],
  battenStep: 350,
} as const;
export const FLAT = { screed: 30, slope: 0.02, insulation: 150, parapetWidth: 250 } as const;
const LAP = 1.1;

const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
/** Kilograms of one metre of a bar. */
export const barWeight = (diameter: number): number => Math.PI * (diameter / 2000) ** 2 * 7850;
const m = (mm: number) => mm / 1000;

export interface Amount {
  name: string;
  value: number;
  unit: string;
  digits: number;
  /** How the number came out, in short. */
  how: string;
  /** The same in full, to check with a pencil: house-check.ts works it out again. COUNTED when it is a count of a drawing. */
  calc: string;
  /** The answer goes up to a whole number of these. */
  step: number;
}
export const COUNTED = 'chizmadan sanalgan';
const amount = (name: string, value: number, unit: string, how: string, calc: string, digits = 1, step = 0): Amount => ({ name, value, unit, digits, how, calc, step });
/** A number inside a formula: millimetres and grams are kept. */
const q = (x: number, digits = 3) => formatNumber(x, digits);
const plus = (parts: string[]) => parts.filter(Boolean).join(' + ');
const n = (x: number, digits = 1) => formatNumber(x, digits);

/** Middle lines of the walls that carry: the outer ring and the walls of the corridor through the whole house. */
export function carriers(house: House) {
  const [Lx, Ly] = [house.w + WALL.outer, house.d + WALL.outer];
  const free = house.spans;
  const cut = cutOf(house).x;
  const lines = (free ? [...new Set(free.filter((s) => s.way === 'y' && s.from < cut && s.to > cut).map((s) => s.at))] : [...new Set((house.floors[0] as HouseFloor).walls.filter((x) => x.thickness === WALL.middle).map((x) => x.y1))]).sort(
    (a, b) => a - b,
  );
  const around = outerWalls(house);
  const ring = sum(around.map((x) => Math.abs(x.x2 - x.x1) + Math.abs(x.y2 - x.y1)));
  /** Every piece of those inner walls, from the middle of one outer wall to the middle of the other. */
  const spans = free ? free.filter((s) => s.way === 'y').map((s) => ({ y: s.at, x1: s.from, x2: s.to })) : lines.flatMap((y, i): { y: number; x1: number; x2: number }[] =>
    i ? [{ y, x1: -WALL.outer / 2, x2: house.w + WALL.outer / 2 }] : wings(house).map(([a, b]) => ({ y, x1: a + WALL.outer / 2, x2: b - WALL.outer / 2 })),
  );
  /** Those that go from the yard to the street, in a house of a free outline. */
  const uprights = (free ?? []).filter((s) => s.way === 'x').map((s) => ({ x: s.at, y1: s.from, y2: s.to }));
  const lengths = [...spans.map((x) => x.x2 - x.x1), ...uprights.map((x) => x.y2 - x.y1)];
  const middles = sum(lengths);
  const plain = !house.notches.length && !free;
  /** Area of a strip along all these lines, corners and crossings once. Square metres. */
  const strip = (outer: number, middle = outer) => m(ring) * m(outer) + sum(lengths.map((x) => m(x - outer))) * m(middle);
  const stripCalc = (outer: number, middle = outer) =>
    plus([`${q(m(ring))} × ${q(m(outer))}`, !plain && lengths.length ? `(${plus(lengths.map((x) => q(m(x - outer))))}) × ${q(m(middle))}` : lines.length ? `${lines.length} × ${q(m(Lx - outer))} × ${q(m(middle))}` : '']);
  /** Corners of the outer walls: outer and inner ones. */
  const corners = [...new Map(around.flatMap((x): [number, number][] => [[x.x1, x.y1], [x.x2, x.y2]]).map((p) => [p.join(), p])).values()];
  return { Lx, Ly, lines, ring, spans, uprights, lengths, middles, corners, total: ring + middles, strip, stripCalc, diagonal: Math.round(Math.hypot(Lx, Ly)) };
}

/** Height of a storey by the thickness of its bearing walls, points up to 9: plain brick (clause 218), brick with concrete cores (219). */
const SLENDER = { plain: 12, cored: 15 } as const;
const slender = (house: House) => (house.tall.ceiling + SLAB) / WALL.middle;
/** Plain brick is allowed only to 12 m between cross walls, under a usual ceiling and, of the usual quality, to one storey: else cores are needed. */
export const needsCores = (house: House): boolean => house.floors.length > 1 || carriers(house).Lx > 12_000 || slender(house) > SLENDER.plain;
/** Where reinforced concrete posts stand in the brick walls, by their middle on the plan. */
export function cores(house: House): { x: number; y: number; w: number; d: number }[] {
  if (!needsCores(house)) return [];
  const { lines, spans, uprights, corners } = carriers(house);
  const o = WALL.outer;
  const list: { x: number; y: number; w: number; d: number }[] = [];
  const put = (x: number, y: number, w: number, d: number) => list.push({ x: Math.round(x), y: Math.round(y), w, d });
  for (const [x, y] of corners) put(x, y, o, o);
  // At an inner corner of the house the corner has its post already.
  for (const { x1, x2, y } of spans) for (const x of [x1, x2]) if (!corners.some((c) => c[0] === x && Math.abs(c[1] - y) < o)) put(x, y, o, CORE.width);
  for (const { x, y1, y2 } of uprights) for (const y of [y1, y2]) if (![...corners, ...list.map((c) => [c.x, c.y] as const)].some((c) => Math.abs(c[0] - x) < o && Math.abs(c[1] - y) < o)) put(x, y, CORE.width, o);
  const gapsAt = (y: number) => house.floors.flatMap((f) => f.gaps.filter((g) => !g.vertical && Math.abs(g.y - y) < 1));
  // The wall of the corridor is not there where the stairs open to it.
  const stairs = house.floors.flatMap((f) => f.rooms.filter((r) => r.use === 'stairs'));
  const free = (x: number, y: number, left: number, right: number) =>
    (y !== lines[0] || stairs.every((r) => x < r.x - CORE.width / 2 || x > r.x + r.w + CORE.width / 2)) &&
    gapsAt(y).every((g) => Math.abs(g.x - x) >= g.width / 2 + CORE.width / 2) && x > left + o / 2 + CORE.width && x < right - o / 2 - CORE.width;
  const across = outerWalls(house).filter((x) => x.y1 === x.y2);
  for (const [left, right, y, thick] of [...across.map((x) => [x.x1, x.x2, x.y1, o]), ...spans.map((x) => [x.x1, x.x2, x.y, WALL.middle])] as [number, number, number, number][]) {
    // As far as allowed from the last one: the norm wants not more than 5 m between them.
    let last = left;
    while (right - last > 5000) {
      let x = last + 5000;
      while (x > last + 600 && !free(x, y, left, right)) x -= 10;
      if (x <= last + 600) break;
      put(x, y, CORE.width, thick);
      last = x;
    }
  }
  return list;
}

export interface Lintel {
  id: string;
  mark: string;
  opening: number;
  length: number;
  thickness: number;
  count: number;
  embed: number;
}
const wallOf = (floor: HouseFloor, g: HouseGap) => floor.walls.find((x) => x.id === g.wall)?.thickness ?? WALL.outer;
/** The norm: 350 mm into the wall on each side, 250 mm when the opening is not wider than 1.5 m. */
export function lintels(house: House): Lintel[] {
  const types = new Map<string, Lintel>();
  for (const floor of house.floors)
    for (const g of floor.gaps) {
      const thickness = wallOf(floor, g);
      const id = `${thickness}-${g.width}`;
      const same = types.get(id);
      const embed = g.width > 1500 ? 350 : 250;
      if (same) same.count++;
      else types.set(id, { id, mark: '', opening: g.width, length: g.width + 2 * embed, thickness, count: 1, embed });
    }
  const list = [...types.values()].sort((a, b) => b.thickness - a.thickness || b.opening - a.opening);
  list.forEach((x, i) => (x.mark = `P-${i + 1}`));
  return list;
}

/** Two bars on each side tied by rings: belts, lintels, cores. Kilograms. */
function cage(length: number, w: number, h: number, bar: number, ring: number, step: number, lap = LAP) {
  const rings = Math.ceil(length / step) + 1;
  return {
    bars: 4 * m(length) * lap * barWeight(bar),
    rings: rings * ringLength(w, h) * barWeight(ring),
  };
}

const ringLength = (w: number, h: number) => m(2 * (w - 60 + h - 60) + 150);
const cageCalc = (length: number, w: number, h: number, bar: number, ring: number, step: number, lap: number) =>
  `4 × ${q(m(length))} × ${q(lap)} × ${q(barWeight(bar))} + ${Math.ceil(length / step) + 1} × ${q(ringLength(w, h))} × ${q(barWeight(ring))}`;

export interface GroundStage {
  topsoilArea: number;
  topsoil: number;
  trench: number;
  bedding: number;
  backfill: number;
  floorFill: number;
  floorGravel: number;
  floorConcrete: number;
  away: number;
}
export interface FoundationStage {
  length: number;
  pad: number;
  stem: number;
  porch: number;
  concrete: number;
  padBars: number;
  padLong: number;
  padCross: number;
  stemBars: number;
  stemRings: number;
  steel: number;
  waterproof: number;
  form: number;
}
/** How many bars lie along the pad. */
export const padBarCount = (house: House): number => (house.floors.length > 1 ? 6 : 4);

export function foundation(house: House): GroundStage & FoundationStage {
  const { strip, total, ring, middles } = carriers(house);
  const porchPads = columns(house).length;
  const area = m(house.outerW + 2000) * m(house.outerD + house.porch + 2000);
  const topsoil = area * m(BASE.topsoil);
  const tw = trenchWidth(house);
  const pw = padWidth(house);
  const trenchArea = strip(tw);
  // Pads of the veranda columns: 600 × 600 on the same bedding.
  const porchHoles = porchPads * 0.9 * 0.9;
  const trench = (trenchArea + porchHoles) * m(BASE.depth - BASE.topsoil);
  const bedding = (trenchArea + porchHoles) * m(BASE.bedding);
  const pad = strip(pw) * m(BASE.padHeight);
  const stemArea = strip(BASE.stemOuter, BASE.stemMiddle);
  const stemHeight = PLINTH + BASE.depth - BASE.bedding - BASE.padHeight;
  const stem = stemArea * m(stemHeight);
  const porch = porchPads * (0.36 * m(BASE.padHeight) + 0.09 * m(stemHeight)) + m(house.outerW) * m(house.porch) * 0.12;
  const underground =
    bedding + pad + porchPads * 0.36 * m(BASE.padHeight) + (stemArea + porchPads * 0.09) * m(stemHeight - PLINTH - BASE.topsoil);
  const inside = clearArea(house, BASE.stemMiddle);
  const layers = BASE.floorConcrete + BASE.floorGravel + BASE.floorFinish;
  const backfill = trench - underground;
  const floorFill = inside * m(BASE.topsoil + PLINTH - layers);
  const padBars = padBarCount(house);
  const padLong = padBars * m(total) * LAP * barWeight(12);
  const padCross = Math.ceil(total / 200) * m(pw - 80) * barWeight(10);
  const stemBars = 4 * m(total) * LAP * barWeight(12);
  const stemRings =
    (Math.ceil(ring / 300) * m(2 * (BASE.stemOuter - 80 + stemHeight - 80) + 150) +
      Math.ceil(middles / 300) * m(2 * (BASE.stemMiddle - 80 + stemHeight - 80) + 150)) *
    barWeight(8);
  return {
    topsoilArea: area,
    topsoil,
    trench,
    bedding,
    backfill,
    floorFill,
    floorGravel: inside * m(BASE.floorGravel),
    floorConcrete: inside * m(BASE.floorConcrete),
    away: Math.max(0, trench - backfill - floorFill),
    length: m(total),
    pad,
    stem,
    porch,
    concrete: pad + stem + porch,
    padBars,
    padLong,
    padCross,
    stemBars,
    stemRings,
    steel: padLong + padCross + stemBars + stemRings,
    waterproof: stemArea,
    form: 2 * m(total) * m(BASE.padHeight + stemHeight),
  };
}

/** Square metres between the walls that carry when those inside are this thick. */
const clearArea = (house: House, thickness: number): number => {
  const { lines, lengths } = carriers(house);
  if (house.ring) return footprint(house, -WALL.outer) / 1e6 - sum(lengths.map((x) => m(x - WALL.outer))) * m(thickness);
  return m(house.w) * (m(house.d) - lines.length * m(thickness)) - lostArea(house, thickness);
};
const clearCalc = (house: House, thickness: number): string => {
  const { lines, lengths } = carriers(house);
  if (!house.ring) return `(${q(m(house.w))} × (${q(m(house.d))} − ${lines.length} × ${q(m(thickness))})${lostCalc(house, thickness)})`;
  const parts = bodies(house, -WALL.outer).map((r) => `${q(m(r.w))} × ${q(m(r.d))}`);
  return `(${plus(parts)}${lengths.length ? ` − (${plus(lengths.map((x) => q(m(x - WALL.outer))))}) × ${q(m(thickness))}` : ''})`;
};
/** Floor that the notches take from the row towards the yard, between walls of this thickness. Square metres. */
const lostArea = (house: House, thickness: number) => m(lostWidth(house)) * m((carriers(house).lines[0] ?? 0) - thickness / 2);
const lostCalc = (house: House, thickness: number) => (house.notches.length ? ` − ${q(m(lostWidth(house)))} × ${q(m((carriers(house).lines[0] ?? 0) - thickness / 2))}` : '');

export interface MasonryFloor {
  /** Square metres of wall without openings, lintels and cores: outer, middle, part. */
  outer: number;
  middle: number;
  part: number;
  rows: number;
  joints: number;
}
/** Walls of one thickness on one storey: their length and what is not brick in them, square metres. */
function wallParts(house: House, floor: HouseFloor, thickness: number) {
  const { ceiling } = house.tall;
  const posts = cores(house);

  const walls = floor.walls.filter((x) => x.thickness === thickness);
  const ids = new Set(walls.map((x) => x.id));
  const gaps = floor.gaps.filter((g) => ids.has(g.wall));
  return {
    length: m(sum(walls.map((x) => Math.abs(x.x2 - x.x1) + Math.abs(x.y2 - x.y1)))),
    gaps: sum(gaps.map((g) => m(g.width) * m(g.height))),
    beams: sum(gaps.map((g) => m(g.width + 2 * (g.width > 1500 ? 350 : 250)) * m(LINTEL.height))),
    // A core takes its place out of the wall it stands in.
    cores: sum(
      posts
        .filter((c) => (thickness === WALL.outer) === (Math.max(c.w, c.d) === WALL.outer) && thickness !== WALL.part)
        .map((c) => m(Math.min(c.w, c.d)) * m(ceiling)),
    ),
  };
}
/** Brick wall of one thickness in the whole house, in full. */
function wallCalc(house: House, thickness: number): string {
  const { ceiling } = house.tall;
  const parts = house.floors.map((f) => wallParts(house, f, thickness));
  const all = (key: 'length' | 'gaps' | 'beams' | 'cores') => sum(parts.map((p) => p[key]));
  const less = [all('gaps'), all('beams'), all('cores')].filter((x) => x > 0).map((x) => ` − ${q(x, 2)}`);
  return `${q(all('length'))} × ${q(m(ceiling))}${less.join('')}`;
}
export function masonry(house: House): MasonryFloor[] {
  const { ceiling } = house.tall;
  return house.floors.map((floor) => {
    const net = (thickness: number) => {
      const p = wallParts(house, floor, thickness);
      return p.length * m(ceiling) - p.gaps - p.beams - p.cores;
    };
    const { lengths, corners } = carriers(house);
    return {
      outer: net(WALL.outer),
      middle: net(WALL.middle),
      part: net(WALL.part),
      rows: ceiling / ROW,
      joints: corners.length + 2 * lengths.length + 2 * floor.walls.filter((x) => x.thickness === WALL.part).length,
    };
  });
}
/** Meshes in one joint of walls: not in the first and the last row. */
const meshRowsOf = (ceiling: number) => Math.ceil(ceiling / ROW / MESH.rows) - 1;

export interface FrameStage {
  belt: number;
  beltSteel: number;
  plate: number;
  plateArea: number;
  plateSteel: number;
  lintel: number;
  lintelSteel: number;
  core: number;
  coreSteel: number;
  mesh: number;
}
/** Concrete and steel over the walls of one storey. The slab over the first of two storeys is open at the stairs. */
export function frame(house: House, index: number): FrameStage {
  const { ceiling } = house.tall;
  const { strip, ring, lengths, middles } = carriers(house);
  const floor = house.floors[index] as HouseFloor;
  const belt = strip(WALL.outer, WALL.middle) * m(BELT.height);
  const outer = cage(ring, WALL.outer, BELT.height, BELT.bar, BELT.ring, BELT.ringStep);
  const middle = cage(middles, WALL.middle, BELT.height, BELT.bar, BELT.ring, BELT.ringStep);
  const hole = index + 1 < house.floors.length ? sum(floor.rooms.filter((r) => r.use === 'stairs').map((r) => m(r.w) * m(r.d))) : 0;
  const plateArea = clearArea(house, WALL.middle) - hole;
  // Below in both directions, above over the middle walls 1.2 m to each side.
  const plateBars = (plateArea / m(PLATE.step)) * 2 * LAP + sum(lengths.map((x) => Math.ceil(x / PLATE.step))) * 2.4;
  const own = floor.gaps.map((g) => {
    const thickness = wallOf(floor, g);
    const length = g.width + 2 * (g.width > 1500 ? 350 : 250);
    const steel = cage(length, thickness, LINTEL.height, LINTEL.bar, LINTEL.ring, LINTEL.ringStep, 1);
    return { volume: m(length) * m(thickness) * m(LINTEL.height), steel: steel.bars + steel.rings };
  });
  const posts = cores(house).map((c) => {
    const steel = cage(ceiling + SLAB, c.w, c.d, CORE.bar, CORE.ring, CORE.ringStep);
    return { volume: m(c.w) * m(c.d) * m(ceiling), steel: steel.bars + steel.rings };
  });
  const joints = masonry(house)[index]?.joints ?? 0;
  return {
    belt,
    beltSteel: outer.bars + outer.rings + middle.bars + middle.rings,
    plate: plateArea * m(PLATE.thickness),
    plateArea,
    plateSteel: plateBars * barWeight(PLATE.bar),
    lintel: sum(own.map((x) => x.volume)),
    lintelSteel: sum(own.map((x) => x.steel)),
    core: sum(posts.map((x) => x.volume)),
    coreSteel: sum(posts.map((x) => x.steel)),
    // Two bars, and a short 6 mm one across every 300 mm.
    mesh: joints * meshRowsOf(ceiling) * (2 * m(MESH.length) * barWeight(MESH.bar) + 6 * 0.3 * barWeight(6)),
  };
}

export type { RoofLine };
export interface Rafter {
  /** From its low end to its high end. */
  a: [number, number, number];
  b: [number, number, number];
  run: number;
  length: number;
  full: boolean;
  way: 'x' | 'y';
}
/** The pitched roof on the plan: (0, 0) is the inner corner of the outer walls, like on the plans. */
export interface PitchedRoof {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  /** The edge all around. */
  outline: [number, number][];
  /** Ridges, hips and valleys. */
  lines: RoofLine[];
  /** The longest ridge: a mark on the drawings points to it. */
  ridgeAt: [number, number];
  /** From the edge to the highest ridge on the plan. */
  run: number;
  height: number;
  slope: number;
  degrees: number;
  percent: number;
  area: number;
  areaCalc: string;
  /** Millimetres of every kind of line, all of them together. */
  ridge: number;
  hip: number;
  valley: number;
  edge: number;
  edgeCalc: string;
  rafters: Rafter[];
  fullCount: number;
  fullLength: number;
  shortCount: number;
  shortTotal: number;
  posts: { x: number; y: number; high: number }[];
  /** Square metres of the walls under its open ends, how many there are and how they were counted. */
  gable: number;
  gableCount: number;
  gableCalc: string;
  /** Put together by the customer: its exact pieces. */
  free?: RoofShape;
  /** Height of the underside over a point of the plan, above the top of the walls. */
  rise: (x: number, y: number) => number;
  /** Is this part of the roof the one that is seen from above here? */
  shows: (part: number, x: number, y: number) => boolean;
  /** Rectangles that the roof is put together of, for a drawing in space. */
  parts: { x0: number; x1: number; y0: number; y1: number; height: number; lean: number; run: number; upright: boolean }[];
}
const known = new WeakMap<House, PitchedRoof | null>();
export function pitchedRoof(house: House): PitchedRoof | null {
  const was = known.get(house);
  if (was !== undefined) return was;
  const made = house.roof.kind === 'flat' ? null : house.roof.free ? shaped(house) : pitched(house);
  known.set(house, made);
  return made;
}
/** One hipped or gabled roof over a rectangle; over a house with a notch several of one slope go through each other. */
function pitched(house: House): PitchedRoof {
  const { roof, w, d } = house;
  const o = WALL.outer;
  const e = roof.eaves;
  const simple = !house.notches.length;
  const [x0, x1, y0, y1] = [-o - e, w + o + e, -o - e, d + o + e];
  const slope = simple ? roof.height / ((y1 - y0) / 2) : roof.slope;
  const parts: PitchedRoof['parts'] = spansOf(house, e).map((r) => {
    // The ridge of a narrow wing goes into the yard, over a plain house it always follows the street.
    const upright = !simple && r.w < r.d;
    const run = (upright ? r.w : r.d) / 2;
    const lean = roof.kind === 'gable' ? 0 : simple ? Math.min(r.w / 2, run) : run;
    return { x0: r.x, x1: r.x + r.w, y0: r.y, y1: r.y + r.d, height: run * slope, lean, run, upright };
  });
  type Part = (typeof parts)[number];
  const over = (p: Part, x: number, y: number) => {
    if (x < p.x0 - 1 || x > p.x1 + 1 || y < p.y0 - 1 || y > p.y1 + 1) return -1;
    const side = Math.min(y - p.y0, p.y1 - y) * slope;
    const end = p.lean ? Math.min(x - p.x0, p.x1 - x) * (p.height / p.lean) : Infinity;
    return Math.max(0, Math.min(side, end));
  };
  const rise = (x: number, y: number) => Math.max(0, ...parts.map((p) => over(p, x, y)));
  /** Is this part on top here? Where two are level the first one has it. */
  const shows = (i: number, x: number, y: number) => {
    const own = over(parts[i]!, x, y);
    return parts.every((p, k) => k === i || (k < i ? own > over(p, x, y) + 0.5 : own >= over(p, x, y) - 0.5));
  };
  /** The piece of a line that is not under another part of the roof. */
  const seen = (i: number, a: [number, number], b: [number, number]): [[number, number], [number, number]] | null => {
    if (simple) return [a, b];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(1, Math.round(long / 20));
    const at = (k: number): [number, number] => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n];
    let [first, last] = [-1, -1];
    for (let k = 0; k <= n; k++) if (shows(i, ...at(k))) [first, last] = [first < 0 ? k : first, k];
    return first < 0 || last === first ? null : [at(first), at(last)];
  };
  const point = ([x, y]: [number, number]): [number, number, number] => [Math.round(x), Math.round(y), rise(x, y)];
  const line = (kind: RoofLine['kind'], i: number, from: [number, number], to: [number, number]): RoofLine[] => {
    const part = kind === 'yondova' ? ([from, to] as const) : seen(i, from, to);
    if (!part) return [];
    const [a, b] = [point(part[0]), point(part[1])];
    const length = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
    return length < 50 ? [] : [{ kind, a, b, length }];
  };
  const lines = parts.flatMap((p, i): RoofLine[] => {
    const [mx, my] = [(p.x0 + p.x1) / 2, (p.y0 + p.y1) / 2];
    const ends: [[number, number], [number, number]] = p.upright ? [[mx, p.y0 + p.lean], [mx, p.y1 - p.lean]] : [[p.x0 + p.lean, my], [p.x1 - p.lean, my]];
    const corners: [[number, number], number][] = p.upright ? [[[p.x0, p.y0], 0], [[p.x1, p.y0], 0], [[p.x0, p.y1], 1], [[p.x1, p.y1], 1]] : [[[p.x0, p.y0], 0], [[p.x0, p.y1], 0], [[p.x1, p.y0], 1], [[p.x1, p.y1], 1]];
    return [...line('tizma', i, ...ends), ...(p.lean ? corners.flatMap(([c, end]) => line('qirra', i, c, ends[end]!)) : [])];
  });
  // A valley runs from every inner corner of the house up to the lower of the two ridges.
  const main = parts[0]!;
  for (const n of house.notches)
    for (const [x, way] of [[n.x1, -1], [n.x2, 1]] as const) {
      const wing = parts.slice(1).find((p) => (way < 0 ? Math.abs(p.x1 - e - x) < 1 : Math.abs(p.x0 + e - x) < 1));
      if (!wing) continue;
      const [cx, cy, t] = [x - way * e, n.y2 - e, Math.min(main.run, wing.run)];
      lines.push(...line('yondova', 0, [cx, cy], [cx + way * t, cy + t]));
    }
  const k = Math.hypot(1, slope);
  const run = Math.max(...parts.map((p) => p.run));
  const rafters: Rafter[] = [];
  const along = (from: number, to: number) => {
    const count = Math.ceil((to - from) / TIMBER.step);
    return Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count);
  };
  parts.forEach((p, i) => {
    const put = (a: [number, number], b: [number, number], way: Rafter['way']) => {
      const piece = seen(i, a, b);
      if (!piece) return;
      const [low, high] = [point(piece[0]), point(piece[1])];
      const own = Math.hypot(high[0] - low[0], high[1] - low[1]);
      if (own < 300) return;
      rafters.push({ a: low, b: high, run: own, length: Math.round(Math.hypot(own, high[2] - low[2])), full: own >= run - 25, way });
    };
    const long = p.upright ? [p.y0, p.y1] : [p.x0, p.x1];
    const wide = p.upright ? [p.x0, p.x1] : [p.y0, p.y1];
    const [l0, l1, w0, w1] = [long[0]!, long[1]!, wide[0]!, wide[1]!];
    const at = (l: number, c: number): [number, number] => (p.upright ? [c, l] : [l, c]);
    for (const l of along(l0, l1)) {
      const near = Math.min(l - l0, l1 - l);
      const own = !p.lean || near >= p.lean - 1 ? p.run : (near / p.lean) * p.run;
      put(at(l, w0), at(l, w0 + own), p.upright ? 'x' : 'y');
      put(at(l, w1), at(l, w1 - own), p.upright ? 'x' : 'y');
    }
    if (p.lean)
      for (const c of along(w0, w1)) {
        const own = (Math.min(c - w0, w1 - c) / p.run) * p.lean;
        put(at(l0, c), at(l0 + own, c), p.upright ? 'y' : 'x');
        put(at(l1, c), at(l1 - own, c), p.upright ? 'y' : 'x');
      }
  });
  const full = rafters.filter((r) => r.full);
  const short = rafters.filter((r) => !r.full);
  // Under the purlins, on the walls of the corridor; at the ends the roof is lower there.
  const least = simple ? 0 : run * slope * 0.3;
  const posts = carriers(house).spans.flatMap(({ x1: from, x2: to, y }) => {
    const [a, b] = [from + o / 2, to - o / 2];
    const count = Math.max(1, Math.ceil((b - a) / TIMBER.postStep));
    return Array.from({ length: count + 1 }, (_, i) => Math.round(a + ((b - a) * i) / count))
      .filter((x) => (simple ? !main.lean || Math.min(x - x0, x1 - x) >= main.lean * 0.6 : rise(x, y) >= least))
      .map((x) => ({ x, y, high: simple ? Math.min(y - y0, y1 - y) * slope : rise(x, y) }));
  });
  const total = (kind: RoofLine['kind']) => sum(lines.filter((x) => x.kind === kind).map((x) => x.length));
  const hipK = main.lean ? Math.hypot(1, main.height / main.lean) : 1;
  const top = x1 - x0 - 2 * main.lean;
  const flat = footprint(house, e) / 1e6;
  const area = simple ? 2 * ((m(x1 - x0 + top) / 2) * m(main.run * k) + (main.lean ? (m(y1 - y0) / 2) * m(main.lean * hipK) : 0)) : flat * k;
  const up = e * slope;
  const widest = lines.filter((x) => x.kind === 'tizma').sort((p, r) => r.length - p.length)[0];
  const edge = simple ? 2 * (x1 - x0 + (main.lean ? y1 - y0 : 0)) : perimeter(house) + 8 * e;
  return {
    x0,
    x1,
    y0,
    y1,
    outline: outline(house, e),
    lines,
    ridgeAt: widest ? [(widest.a[0] + widest.b[0]) / 2, (widest.a[1] + widest.b[1]) / 2] : [(x0 + x1) / 2, (y0 + y1) / 2],
    run,
    height: roof.height,
    slope,
    degrees: (Math.atan(slope) * 180) / Math.PI,
    percent: slope * 100,
    area,
    areaCalc: simple
      ? `2 × (${q(m(x1 - x0))} + ${q(m(top))}) ÷ 2 × ${q(m(main.run * k))}${main.lean ? ` + 2 × ${q(m(y1 - y0))} ÷ 2 × ${q(m(main.lean * hipK))}` : ''}`
      : `(${plus(spansOf(house, e).map((r, i) => `${q(m(r.w))} × ${q(m(i ? r.d - main.y1 + main.y0 : r.d))}`))}) × ${q(k, 4)}`,
    ridge: total('tizma'),
    hip: total('qirra'),
    valley: total('yondova'),
    edge,
    edgeCalc: simple ? (main.lean ? `2 × (${q(m(x1 - x0))} + ${q(m(y1 - y0))})` : `2 × ${q(m(x1 - x0))}`) : `${q(m(perimeter(house)))} + 8 × ${q(m(e))}`,
    rafters,
    fullCount: full.length,
    fullLength: Math.round(run * k),
    shortCount: short.length,
    shortTotal: sum(short.map((r) => m(r.length))),
    posts,
    gable: roof.kind === 'gable' ? 2 * m(house.outerD) * (m(up) + (m(roof.height) - m(up)) / 2) : 0,
    gableCount: roof.kind === 'gable' ? 2 : 0,
    gableCalc: `2 × ${q(m(house.outerD))} × (${q(m(up))} + (${q(m(roof.height))} − ${q(m(up))}) ÷ 2)`,
    rise,
    shows,
    parts,
  };
}
/** A roof the customer has put together: counted from its exact pieces. */
function shaped(house: House): PitchedRoof {
  const made = roofShape(house)!;
  const e = house.roof.eaves;
  const o = WALL.outer;
  const list = slopesOf(made);
  const numbers = made.pieces.map((p) => p.slope);
  const rafters: Rafter[] = [];
  for (const number of new Set(numbers)) {
    const own = list.filter((_, i) => numbers[i] === number);
    const { low, along, up, slope, base } = own[0]!;
    const places = own.flatMap((f) => f.seen.map((q) => q.at));
    const [first, last] = [Math.min(...places), Math.max(...places)];
    const count = Math.max(1, Math.ceil((last - first) / TIMBER.step));
    for (let i = 0; i <= count; i++) {
      // The outer ones lie inside the edge.
      const u = Math.min(last - 1, Math.max(first + 1, first + ((last - first) * i) / count));
      const cuts = own.flatMap((f) => {
        const k = f.seen.findIndex((q, n) => n > 0 && u <= q.at && u >= f.seen[n - 1]!.at);
        if (k < 1) return [];
        const [a, b] = [f.seen[k - 1]!, f.seen[k]!];
        const t = (u - a.at) / (b.at - a.at || 1);
        return [[a.from + (b.from - a.from) * t, a.to + (b.to - a.to) * t] as [number, number]];
      }).sort((a, b) => a[0] - b[0]);
      const joined: [number, number][] = [];
      for (const c of cuts) {
        const before = joined.at(-1);
        if (before && c[0] - before[1] < 20) before[1] = Math.max(before[1], c[1]);
        else joined.push([...c]);
      }
      for (const [from, to] of joined) {
        if (to - from < 300) continue;
        const at = (s: number): [number, number, number] => [Math.round(low[0] + along[0] * u + up[0] * s), Math.round(low[1] + along[1] * u + up[1] * s), base + slope * s];
        rafters.push({ a: at(from), b: at(to), run: to - from, length: Math.round((to - from) * Math.hypot(1, slope)), full: false, way: Math.abs(up[1]) > 0.5 ? 'y' : 'x' });
      }
    }
  }
  const longest = Math.max(...rafters.map((r) => r.length));
  for (const r of rafters) r.full = r.length >= longest - 8;
  const full = rafters.filter((r) => r.full);
  const short = rafters.filter((r) => !r.full);
  const total = (kind: RoofLine['kind']) => sum(made.lines.filter((x) => x.kind === kind).map((x) => x.length));
  const least = made.height * 0.25;
  const { spans, uprights } = carriers(house);
  const posts = [...spans.map((s) => ({ from: s.x1, to: s.x2, at: (k: number) => [k, s.y] as const })), ...uprights.map((s) => ({ from: s.y1, to: s.y2, at: (k: number) => [s.x, k] as const }))].flatMap(({ from, to, at }) => {
    const [a, b] = [from + o / 2, to - o / 2];
    const count = Math.max(1, Math.ceil((b - a) / TIMBER.postStep));
    return Array.from({ length: count + 1 }, (_, i) => at(Math.round(a + ((b - a) * i) / count))).map(([x, y]) => ({ x, y, high: made.rise(x, y) })).filter((p) => p.high >= least);
  });
  // Plan areas of one steepness together, each made longer by its slope.
  const groups = new Map<string, number>();
  [...made.pieces, ...made.under].forEach((p) => {
    const k = Math.hypot(1, p.plane[0], p.plane[1]).toFixed(4);
    groups.set(k, (groups.get(k) ?? 0) + plane(p.points));
  });
  const area = sum([...groups].map(([k, a]) => a * Number(k)));
  const xs = made.bodies.filter((b) => b.of === 'uy').map((b) => b.rect);
  const [x0, x1, y0, y1] = [-o - e, house.w + o + e, -o - e, house.d + o + e];
  const ridge = made.lines.filter((l) => l.kind === 'tizma').sort((p, r) => r.length - p.length)[0];
  const edge = sum(made.gutters.map(([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1])));
  const ends = made.walls;
  return {
    x0, x1, y0, y1,
    outline: outline(roofed(house).size, e),
    lines: made.lines,
    ridgeAt: ridge ? [(ridge.a[0] + ridge.b[0]) / 2, (ridge.a[1] + ridge.b[1]) / 2] : [(x0 + x1) / 2, (y0 + y1) / 2],
    run: Math.max(...list.flatMap((f) => f.seen.map((q) => q.to))),
    height: house.roof.height,
    slope: made.slope,
    degrees: (Math.atan(made.slope) * 180) / Math.PI,
    percent: made.slope * 100,
    area,
    areaCalc: plus([...groups].map(([k, a]) => `${q(a)} × ${q(Number(k), 4)}`)),
    ridge: total('tizma'),
    hip: total('qirra') + total('siniq'),
    valley: total('yondova'),
    edge,
    edgeCalc: plus(made.gutters.map(([a, b]) => q(m(Math.hypot(b[0] - a[0], b[1] - a[1]))))) || '0',
    rafters,
    fullCount: full.length,
    fullLength: longest,
    shortCount: short.length,
    shortTotal: sum(short.map((r) => m(r.length))),
    posts,
    gable: sum(ends.map((w) => w.area)) / 1e6,
    gableCount: ends.length,
    gableCalc: plus(ends.map((w) => q(w.area / 1e6))),
    rise: made.rise,
    shows: () => true,
    parts: xs.map((r) => ({ x0: r.x, x1: r.x + r.w, y0: r.y, y1: r.y + r.d, height: made.height, lean: 0, run: Math.min(r.w, r.d) / 2, upright: r.w < r.d })),
    free: made,
  };
}
const plane = (points: [number, number][]): number => areaOf(points) / 1e6;
/** The gentlest slope of the roof in degrees: a covering has to suit this one. */
export function gentlest(house: House): number {
  if (house.roof.kind === 'flat') return 0;
  const made = roofShape(house)!;
  return (Math.atan(Math.min(...made.pieces.map((p) => Math.hypot(p.plane[0], p.plane[1])))) * 180) / Math.PI;
}
/** Usual distance of the boards under the covering. */
export const battenOf = (house: House): number => coverOf(house).batten || 110;
export const battenWords = (house: House): string => (coverOf(house).batten ? `Obreshetka, har ${coverOf(house).batten} mm` : 'Yaxlit taxta to‘shama');
const kindCount = (roof: PitchedRoof, kind: RoofLine['kind']) => roof.lines.filter((x) => x.kind === kind).length;
/** One slope of the roof: from `low` along the eave, `up` is the way uphill on the plan, both of length one. */
export interface RoofFace {
  low: [number, number];
  along: [number, number];
  up: [number, number];
  slope: number;
  /** Height at `low`. */
  base: number;
  /** Places along the eave and how far uphill the slope is seen there, straight between them. */
  seen: { at: number; from: number; to: number }[];
}
const faceLists = new WeakMap<PitchedRoof, RoofFace[]>();
/** The slopes of a roof with valleys, cut where another part comes over them. */
export function roofFaces(roof: PitchedRoof): RoofFace[] {
  const known = faceLists.get(roof);
  if (known) return known;
  const list = roof.free ? slopesOf(roof.free) : roof.parts.flatMap((p, i): RoofFace[] => {
    const [w, d] = [p.x1 - p.x0, p.y1 - p.y0];
    const sides: [[number, number], [number, number], [number, number], number, number][] = [
      [[p.x0, p.y1], [1, 0], [0, -1], w, d / 2],
      [[p.x1, p.y0], [-1, 0], [0, 1], w, d / 2],
      [[p.x1, p.y1], [0, -1], [-1, 0], d, w / 2],
      [[p.x0, p.y0], [0, 1], [1, 0], d, w / 2],
    ];
    return sides.map(([low, along, up, long, deep]) => {
      const visible = (u: number, s: number) => roof.shows(i, low[0] + along[0] * u + up[0] * s, low[1] + along[1] * u + up[1] * s);
      const cut = (u: number, a: number, b: number) => {
        // `a` is seen and `b` is not.
        for (let k = 0; k < 14; k++) {
          const mid = (a + b) / 2;
          if (visible(u, mid)) a = mid;
          else b = mid;
        }
        return a;
      };
      const column = (u: number) => {
        const top = Math.min(deep, u, long - u);
        const n = Math.max(1, Math.ceil(top / 60));
        const own = Array.from({ length: n + 1 }, (_, k) => (top * k) / n);
        const first = own.findIndex((s) => visible(u, s));
        const last = own.findLastIndex((s) => visible(u, s));
        if (first < 0 || last === first) return { at: u, from: top, to: top };
        return { at: u, from: first ? cut(u, own[first]!, own[first - 1]!) : 0, to: last < n ? cut(u, own[last]!, own[last + 1]!) : top };
      };
      const count = Math.ceil(long / 50);
      const all = Array.from({ length: count + 1 }, (_, k) => column((long * k) / count));
      const straight = (a: typeof all[number], q: typeof all[number], b: typeof all[number]) => {
        const t = (q.at - a.at) / (b.at - a.at);
        return Math.abs(a.from + (b.from - a.from) * t - q.from) < 2 && Math.abs(a.to + (b.to - a.to) * t - q.to) < 2;
      };
      const seen = all.filter((q, k) => k === 0 || k === all.length - 1 || !straight(all[k - 1]!, q, all[k + 1]!));
      return { low, along, up, slope: roof.slope, base: 0, seen };
    });
  }).filter((f) => f.seen.some((q) => q.to - q.from > 1));
  faceLists.set(roof, list);
  return list;
}

/** The part of the roof that goes through the whole depth, for the section. */
export const roofRise = (part: { y0: number; y1: number }, slope: number, y: number): number => Math.min(y - part.y0, part.y1 - y) * slope;

export function flatRoof(house: House) {
  const p = FLAT.parapetWidth;
  const inner = [house.outerW - 2 * p, house.outerD - 2 * p] as const;
  const area = footprint(house, -p) / 1e6;
  const long = perimeter(house);
  const around = long - 8 * p;
  const fall = Math.round((inner[1] / 2) * FLAT.slope);
  const parapet = m(long - 4 * p);
  return {
    inner,
    area,
    areaCalc: house.ring ? `(${plus(bodies(house, -p).map((r) => `${q(m(r.w))} × ${q(m(r.d))}`))})` : `(${q(m(inner[0]))} × ${q(m(inner[1]))}${house.notches.map((n) => {
      const [a, b] = [n.x1 > -WALL.outer ? n.x1 - p : -WALL.outer + p, n.x2 < house.w + WALL.outer ? n.x2 + p : house.w + WALL.outer - p];
      return ` − ${q(m(b - a))} × ${q(m(n.y2 + WALL.outer))}`;
    }).join('')})`,
    around,
    fall,
    screed: area * m(FLAT.screed + fall / 2),
    insulation: area,
    cover: (area + m(around) * 0.3) * 1.15,
    parapet,
    parapetBrick: parapet * m(house.roof.height - 60),
    cap: parapet * 1.05,
    drains: Math.max(2, Math.ceil(area / 100)),
  };
}

export type Basis = 'aniq' | 'meyor' | 'odatiy';
export interface Size {
  name: string;
  value: string;
  basis: Basis;
}
export interface Stage {
  id: 'yer' | 'qazish' | 'poydevor' | 'devor' | 'yopma' | 'tom';
  name: string;
  /** Sizes of the parts and where each comes from. */
  sizes: Size[];
  amounts: Amount[];
  /** The order of work, with what to check. */
  steps: string[];
}
const size = (name: string, value: string, basis: Basis): Size => ({ name, value, basis });

export const BASIS_NAMES: Record<Basis, string> = {
  aniq: 'Uy modelidan aniq',
  meyor: 'Qurilish me’yori bo‘yicha eng kami',
  odatiy: 'Odatiy boshlang‘ich qiymat, muhandis tasdiqlaydi',
};

const BRICK_PER_M2 = { [WALL.outer]: 3, [WALL.middle]: 2, [WALL.part]: 1 } as Record<number, number>;
/** Bricks 250 × 120 × 65 with 10 mm joints and 5% spare. */
export const bricks = (area: number, thickness: number): number =>
  Math.ceil((area * (BRICK_PER_M2[thickness] ?? 1) * 1.05) / (0.26 * 0.075));
/** Mortar in the same wall, m³. */
export function mortar(area: number, thickness: number): number {
  const halves = BRICK_PER_M2[thickness] ?? 1;
  return area * (halves * 0.12 + (halves - 1) * 0.01 - (halves / (0.26 * 0.075)) * 0.25 * 0.12 * 0.065);
}

export function stages(house: House): Stage[] {
  const { ceiling } = house.tall;
  const f = foundation(house);
  const c = carriers(house);
  const walls = masonry(house);
  const frames = house.floors.map((_, i) => frame(house, i));
  const two = house.floors.length > 1;
  const posts = cores(house);
  const pitched = pitchedRoof(house);
  const pw = padWidth(house);
  const tw = trenchWidth(house);
  const stemHeight = PLINTH + BASE.depth - BASE.bedding - BASE.padHeight;
  const all = (key: 'outer' | 'middle' | 'part') => sum(walls.map((x) => x[key]));
  const of = (key: keyof FrameStage) => sum(frames.map((x) => x[key]));
  const P = columns(house).length;
  const total = q(m(c.total));
  const inside = clearCalc(house, BASE.stemMiddle);
  const dig = q(m(BASE.depth - BASE.topsoil));
  const holes = P ? ` + ${P} × 0,9 × 0,9` : '';
  const fill = BASE.topsoil + PLINTH - BASE.floorConcrete - BASE.floorGravel - BASE.floorFinish;
  const under = m(stemHeight - PLINTH - BASE.topsoil);
  const area = { outer: q(all('outer'), 2), middle: q(all('middle'), 2), part: q(all('part'), 2) };
  const brick = (thickness: number) => `(${wallCalc(house, thickness)}) × ${BRICK_PER_M2[thickness]} × 1,05 ÷ (0,26 × 0,075)`;
  const beams = lintels(house);
  /** Lintels of each wall thickness: how many metres of them, how many rings. */
  const beamKinds = [...new Set(beams.map((b) => b.thickness))].map((t) => {
    const own = beams.filter((b) => b.thickness === t);
    return { t, length: m(sum(own.map((b) => b.length * b.count))), rings: sum(own.map((b) => (Math.ceil(b.length / LINTEL.ringStep) + 1) * b.count)) };
  });
  /** Cores of one section. */
  const postKinds = [...new Set(posts.map((p) => `${Math.max(p.w, p.d)}x${Math.min(p.w, p.d)}`))].map((key) => {
    const [a, b] = key.split('x').map(Number) as [number, number];
    return { a, b, count: posts.filter((p) => Math.max(p.w, p.d) === a && Math.min(p.w, p.d) === b).length };
  });
  const storeys = house.floors.length;
  const plateHole = sum((house.floors[0] as HouseFloor).rooms.filter((r) => r.use === 'stairs').map((r) => m(r.w) * m(r.d)));
  const list: Stage[] = [
    {
      id: 'yer',
      name: 'Yerning holati va belgilash',
      sizes: [
        size('O‘qlar orasi', `${metres(c.Lx)} × ${metres(c.Ly)} m`, 'aniq'),
        size('Tekshirish diagonali', `${metres(c.diagonal, 3)} m`, 'aniq'),
        size('Unumdor qatlam', `${BASE.topsoil} mm`, 'odatiy'),
        size('Pol sathi hovlidan', `+${PLINTH} mm`, 'odatiy'),
      ],
      amounts: [
        amount('Tozalanadigan joy', f.topsoilArea, 'm²', house.notches.length ? 'uy, ochiq burchagi va har tomondan 1 m' : 'uy va har tomondan 1 m', `(${q(m(house.outerW))} + 2) × (${q(m(house.outerD + house.porch))} + 2)`),
        amount('Olinadigan unumdor tuproq', f.topsoil, 'm³', `${n(f.topsoilArea)} m² × 0,2 m`, `${q(f.topsoilArea, 2)} × ${q(m(BASE.topsoil))}`),
      ],
      steps: [
        'Tuproqni tekshirtiring: geolog uy ostidan kamida 2 joydan namuna oladi. Cho‘kadigan tuproq va yer osti suvi poydevorni o‘zgartiradi.',
        'Yerni tozalab, ustki unumdor qatlamni oling. Uni hovli uchun saqlab qo‘ying.',
        'O‘qlarni qoziq va ip bilan belgilang. Ikkala diagonal bir xil chiqsa, burchaklar to‘g‘ri.',
      ],
    },
    {
      id: 'qazish',
      name: 'Xandaq qazish',
      sizes: [
        size('Xandaq eni', `${tw} mm`, 'odatiy'),
        size('Chuqurligi, hovli sathidan', `${BASE.depth} mm`, 'odatiy'),
        size('Qum-shag‘al yostiq', `${BASE.bedding} mm`, 'odatiy'),
        size('Devorlar uzunligi', `${n(f.length)} m`, 'aniq'),
      ],
      amounts: [
        amount('Qaziladigan tuproq', f.trench, 'm³', P ? `(devor osti ${n(c.strip(tw))} m² + ${P} ustun osti ${n(P * 0.81)} m²) × ${dig} m` : `devor osti ${n(c.strip(tw))} m² × ${dig} m`, `(${c.stripCalc(tw)}${holes}) × ${dig}`),
        amount('Qum-shag‘al yostiq', f.bedding, 'm³', `xandaq tagiga ${BASE.bedding} mm`, `(${c.stripCalc(tw)}${holes}) × ${q(m(BASE.bedding))}`),
        amount('Xandaqqa qaytadigan tuproq', f.backfill, 'm³', 'qazilgani, minus yostiq va beton o‘rni', `${q(f.trench, 2)} − ${q(f.bedding, 2)} − ${q(f.pad, 2)}${P ? ` − ${P} × 0,36 × ${q(m(BASE.padHeight))}` : ''} − (${c.stripCalc(BASE.stemOuter, BASE.stemMiddle)}${P ? ` + ${P} × 0,09` : ''}) × ${q(under)}`),
        amount('Pol ostiga to‘ldirish', f.floorFill, 'm³', `${fill} mm qatlam`, `${inside} × ${q(m(fill))}`),
        amount(f.away ? 'Olib ketiladigan tuproq' : 'Olib kelinadigan tuproq', f.away || f.floorFill + f.backfill - f.trench, 'm³', 'zich holatda, yumshagani 20–25% ko‘p', f.away ? `${q(f.trench, 2)} − ${q(f.backfill, 2)} − ${q(f.floorFill, 2)}` : `${q(f.floorFill, 2)} + ${q(f.backfill, 2)} − ${q(f.trench, 2)}`),
      ],
      steps: [
        'Xandaq tagini tekislang, yumshoq joy qolsa shibbalang. Tagini muhandisga ko‘rsating.',
        'Qum-shag‘al yostiqni yoyib, suv sepib shibbalang.',
        'Yomg‘irda ochiq qoldirmang: ivigan tuproq qayta olinadi.',
      ],
    },
    {
      id: 'poydevor',
      name: 'Beton poydevor',
      sizes: [
        size('Tovon (eni × balandligi)', `${pw} × ${BASE.padHeight} mm`, 'odatiy'),
        size('Tasma, tashqi devor ostida', `${BASE.stemOuter} × ${stemHeight} mm`, 'odatiy'),
        size('Tasma, ichki devor ostida', `${BASE.stemMiddle} × ${stemHeight} mm`, 'odatiy'),
        size('Beton sinfi', 'B20', 'odatiy'),
        size('Tovon armaturasi', `${f.padBars}Ø12 bo‘ylama, Ø10 har 200 mm`, 'odatiy'),
        size('Tasma armaturasi', '4Ø12 bo‘ylama, Ø8 har 300 mm', 'odatiy'),
        size('Sement gidroizolyatsiya', '30 mm (111-band)', 'meyor'),
      ],
      amounts: [
        amount('Tovon betoni', f.pad, 'm³', 'uzunligi × eni × balandligi, burchak bir marta', `(${c.stripCalc(pw)}) × ${q(m(BASE.padHeight))}`),
        amount('Tasma betoni', f.stem, 'm³', `balandligi ${metres(stemHeight)} m, burchak bir marta`, `(${c.stripCalc(BASE.stemOuter, BASE.stemMiddle)}) × ${q(m(stemHeight))}`),
        ...(house.porch ? [amount('Ayvon betoni', f.porch, 'm³', `${columns(house).length} ta ustun osti va 120 mm pol`, `${P} × (0,36 × ${q(m(BASE.padHeight))} + 0,09 × ${q(m(stemHeight))}) + ${q(m(house.outerW))} × ${q(m(house.porch))} × 0,12`)] : []),
        amount('Pol osti betoni', f.floorConcrete, 'm³', `${BASE.floorConcrete} mm qatlam`, `${inside} × ${q(m(BASE.floorConcrete))}`),
        amount('Pol osti shag‘ali', f.floorGravel, 'm³', `${BASE.floorGravel} mm qatlam`, `${inside} × ${q(m(BASE.floorGravel))}`),
        amount('Armatura Ø12', f.padLong + f.stemBars, 'kg', `${f.padBars + 4} ta × ${n(f.length)} m, 10% ulash`, `${f.padBars + 4} × ${total} × 1,1 × ${q(barWeight(12))}`, 0),
        amount('Armatura Ø10', f.padCross, 'kg', `har 200 mm, ${metres(pw - 80)} m dan`, `${Math.ceil(c.total / 200)} × ${q(m(pw - 80))} × ${q(barWeight(10))}`, 0),
        amount('Armatura Ø8', f.stemRings, 'kg', 'tasma xomuti, har 300 mm', `(${plus([[c.ring, BASE.stemOuter], [c.middles, BASE.stemMiddle]].map(([length = 0, wide = 0]) => (length ? `${Math.ceil(length / 300)} × ${q(m(2 * (wide - 80 + stemHeight - 80) + 150))}` : '')))}) × ${q(barWeight(8))}`, 0),
        amount('Qolip', f.form, 'm²', 'tovon va tasmaning ikki yoni', `2 × ${total} × (${q(m(BASE.padHeight))} + ${q(m(stemHeight))})`),
        amount('Gidroizolyatsiya', f.waterproof, 'm²', 'tasma usti', c.stripCalc(BASE.stemOuter, BASE.stemMiddle)),
      ],
      steps: [
        'Armatura karkasini yostiqdan 40 mm ko‘taring, burchaklarda egib ulang.',
        'Suv, kanalizatsiya va elektr kirish teshiklarini betondan oldin qoldiring.',
        'Betonni uzilishsiz quying va vibrator bilan zichlang. Kamida 7 kun nam saqlang.',
        'Ustini suv sathi bilan tekshiring: farqi 10 mm dan oshmasin.',
      ],
    },
    {
      id: 'devor',
      name: 'G‘isht devorlar',
      sizes: [
        size('Tashqi devor', `${WALL.outer} mm, 1,5 g‘isht`, 'odatiy'),
        size('Ichki yuk ko‘taruvchi devor', `${WALL.middle} mm, 1 g‘isht`, 'odatiy'),
        size('Pardevor', `${WALL.part} mm, yarim g‘isht`, 'odatiy'),
        size('Qavat balandligi', `${ceiling / ROW} qator × ${ROW} mm = ${ceiling} mm`, 'aniq'),
        size('Burchak to‘ri', `2Ø${MESH.bar}, ${metres(MESH.length)} m, har ${MESH.rows} qatorda (229-band)`, 'meyor'),
        size('Peremichka devorga kirishi', '250 mm, 1,5 m dan keng joyda 350 mm (237-band)', 'meyor'),
        ...(posts.length ? [size('Temir-beton o‘zak', `${posts.length} ta, 4Ø12, orasi 5 m gacha (233-band)`, 'meyor')] : []),
      ],
      amounts: [
        amount('G‘isht, tashqi devor', bricks(all('outer'), WALL.outer), 'dona', `${n(all('outer'))} m², 5% zaxira`, brick(WALL.outer), 0, 1),
        amount('G‘isht, ichki devor', bricks(all('middle'), WALL.middle), 'dona', `${n(all('middle'))} m², 5% zaxira`, brick(WALL.middle), 0, 1),
        amount('G‘isht, pardevor', bricks(all('part'), WALL.part), 'dona', `${n(all('part'))} m², 5% zaxira`, brick(WALL.part), 0, 1),
        amount(
          'Terish qorishmasi',
          mortar(all('outer'), WALL.outer) + mortar(all('middle'), WALL.middle) + mortar(all('part'), WALL.part),
          'm³',
          'choki 10 mm, devor yuzi × 1 m² ga ketadigani',
          `${area.outer} × ${q(mortar(1, WALL.outer), 4)} + ${area.middle} × ${q(mortar(1, WALL.middle), 4)} + ${area.part} × ${q(mortar(1, WALL.part), 4)}`,
        ),
        amount('Burchak to‘ri', of('mesh'), 'kg', `${sum(walls.map((x) => x.joints))} tutashuv × ${meshRowsOf(ceiling)} qator`, `${sum(walls.map((x) => x.joints))} × ${meshRowsOf(ceiling)} × (2 × ${q(m(MESH.length))} × ${q(barWeight(MESH.bar))} + 6 × 0,3 × ${q(barWeight(6))})`, 0),
        amount('Peremichka betoni', of('lintel'), 'm³', `${sum(beams.map((x) => x.count))} dona`, `(${plus(beamKinds.map((b) => `${q(b.length)} × ${q(m(b.t))}`))}) × ${q(m(LINTEL.height))}`, 2),
        amount('Peremichka armaturasi', of('lintelSteel'), 'kg', '4Ø12, Ø6 har 150 mm', `4 × ${q(sum(beamKinds.map((b) => b.length)))} × ${q(barWeight(LINTEL.bar))} + (${plus(beamKinds.map((b) => `${b.rings} × ${q(ringLength(b.t, LINTEL.height))}`))}) × ${q(barWeight(LINTEL.ring))}`, 0),
        ...(posts.length
          ? [
              amount('O‘zak betoni', of('core'), 'm³', `${posts.length} ta × ${storeys} qavat`, `(${plus(postKinds.map((p) => `${p.count} × ${q(m(p.a))} × ${q(m(p.b))}`))}) × ${q(m(ceiling))} × ${storeys}`),
              amount('O‘zak armaturasi', of('coreSteel'), 'kg', '4Ø12, Ø6 har 200 mm', `(${plus(postKinds.map((p) => `${p.count} × (${cageCalc(ceiling + SLAB, p.a, p.b, CORE.bar, CORE.ring, CORE.ringStep, LAP)})`))}) × ${storeys}`, 0),
            ]
          : []),
      ],
      steps: [
        'Birinchi qatorni qorishmasiz terib, eshik va deraza joyini chizmaga solishtiring.',
        'Har qatorda choklarni bog‘lab tering, har 5 qatorda tik va gorizontalni tekshiring.',
        `Har ${MESH.rows} qatorda (${MESH.rows * ROW} mm) burchak va tutashuvlarga to‘r qo‘ying, ustini yopishdan oldin suratga oling.`,
        'Me’yor g‘isht va qorishma yopishishini sinovdan o‘tkazishni talab qiladi (212-band): sinovsiz qurish mumkin emas.',
      ],
    },
    {
      id: 'yopma',
      name: 'Zilzila belbog‘i va yopma',
      sizes: [
        size('Belbog‘', `devor enida, ${BELT.height} mm (kami 150 mm, 227-band)`, 'odatiy'),
        size('Belbog‘ armaturasi', '4Ø12 (8 ballda kami 4Ø10, 228-band)', 'odatiy'),
        size('Belbog‘ betoni', 'B20 (kami B12,5)', 'odatiy'),
        size('Yaxlit plita', `${PLATE.thickness} mm`, 'odatiy'),
        size('Plita armaturasi', `Ø${PLATE.bar}, ikki yo‘nalishda har ${PLATE.step} mm`, 'odatiy'),
        size('Eng katta oraliq', `${metres(Math.max(...(house.floors[0] as HouseFloor).rooms.map((r) => Math.min(r.w, r.d))))} m`, 'aniq'),
      ],
      amounts: [
        amount('Belbog‘ betoni', of('belt'), 'm³', `uzunligi × eni × ${metres(BELT.height)} m${two ? ' × 2 qavat' : ''}`, `(${c.stripCalc(WALL.outer, WALL.middle)}) × ${q(m(BELT.height))} × ${storeys}`),
        amount('Belbog‘ armaturasi', of('beltSteel'), 'kg', '4Ø12, Ø6 har 200 mm', `(${plus([cageCalc(c.ring, WALL.outer, BELT.height, BELT.bar, BELT.ring, BELT.ringStep, LAP), c.middles ? cageCalc(c.middles, WALL.middle, BELT.height, BELT.bar, BELT.ring, BELT.ringStep, LAP) : ''])}) × ${storeys}`, 0),
        amount('Plita maydoni', of('plateArea'), 'm²', two ? 'zina o‘rni ayirilgan' : 'devorlar orasi', `${clearCalc(house, WALL.middle)} × ${storeys}${two ? ` − ${q(plateHole, 2)}` : ''}`),
        amount('Plita betoni', of('plate'), 'm³', `${PLATE.thickness} mm`, `${q(of('plateArea'), 2)} × ${q(m(PLATE.thickness))}`),
        amount('Plita armaturasi', of('plateSteel'), 'kg', 'pastki to‘r va tayanch usti', `(${q(of('plateArea'), 2)} ÷ ${q(m(PLATE.step))} × 2 × 1,1 + (${plus(c.lengths.map((x) => String(Math.ceil(x / PLATE.step))))}) × 2,4 × ${storeys}) × ${q(barWeight(PLATE.bar))}`, 0),
      ],
      steps: [
        'Belbog‘ hamma tashqi va ichki devor ustidan uzilmasdan o‘tadi, plita bilan birga quyiladi.',
        'Armaturani quyishdan oldin muhandis ko‘rib, dalolatnoma yozadi.',
        'Tayanch ustunlarini 28 kundan oldin olmang.',
        'Elektr quvurlari va qandil ilgaklarini to‘r ustidan qo‘yib chiqing.',
      ],
    },
  ];
  if (pitched) {
    const rafterLength = pitched.fullCount * m(pitched.fullLength) + pitched.shortTotal;
    const hips = m(pitched.hip + pitched.valley) * 2;
    const purlins = sum(c.lengths.map((x) => m(x - WALL.outer)));
    const postLength = sum(pitched.posts.map((p) => m(p.high)));
    const beams = (m(perimeter(house)) + purlins + postLength) * 0.0225;
    const counter = rafterLength;
    const cover = coverOf(house);
    const step = cover.batten;
    const batten = (pitched.area / m(step || 1)) * 1.1;
    const gentle = gentlest(house);
    const things = (pitched.free ?? roofShape(house)!).things.filter((t) => !t.left);
    const bends = kindCount(pitched, 'siniq');
    const cap = m(pitched.ridge) + m(pitched.hip);
    const rafters = `${pitched.fullCount} × ${q(m(pitched.fullLength))}${pitched.shortCount ? ` + ${q(pitched.shortTotal)}` : ''}`;
    const roof = q(pitched.area, 2);
    const count = (kind: RoofLine['kind']) => pitched.lines.filter((x) => x.kind === kind).length;
    list.push({
      id: 'tom',
      name: 'Tom',
      sizes: [
        size('Turi', pitched.free ? `${ROOFS[house.roof.kind].name}${things.some((t) => t.kind === 'fronton') ? ', qo‘shimcha fronton bilan' : ''}` : house.notches.length ? 'Ko‘p nishabli, yondovali' : pitched.hip ? 'To‘rt nishabli' : 'Ikki nishabli', 'aniq'),
        size('Nishabi', `${n(pitched.degrees)}° (${n(pitched.percent, 0)}%)`, 'aniq'),
        size('Tizma balandligi, yopmadan', `${metres(pitched.height)} m`, 'aniq'),
        size('Stropil', `${TIMBER.rafter.join(' × ')} mm, qadami ${TIMBER.step} mm gacha`, 'odatiy'),
        size('Mauerlat, progon, ustun', '150 × 150 mm', 'odatiy'),
        step ? size('Obreshetka', `${TIMBER.batten.join(' × ')} mm, har ${step} mm`, 'odatiy') : size('Yaxlit taxta to‘shama', 'OSB-3 yoki faner, 12 mm', 'odatiy'),
        size('Qoplama', `${cover.name}, me’yorda kamida ${cover.least}°${gentle < cover.least - 0.05 ? `, bu tomning eng yotiq joyi ${n(gentle)}°` : ''}`, 'meyor'),
        size('Bostirma', `${house.roof.eaves} mm`, 'aniq'),
      ],
      amounts: [
        amount('Tom yuzasi', pitched.area, 'm²', 'nishabi bo‘ylab', pitched.areaCalc),
        amount('To‘liq stropil', pitched.fullCount, 'dona', `har biri ${metres(pitched.fullLength)} m`, COUNTED, 0),
        ...(pitched.shortCount ? [amount('Kalta stropil', pitched.shortCount, 'dona', `jami ${n(pitched.shortTotal)} m`, COUNTED, 0)] : []),
        ...(['qirra', 'yondova'] as const).flatMap((kind) =>
          count(kind) + (kind === 'qirra' ? bends : 0) ? [amount(`${kind === 'yondova' ? 'Yondova' : bends ? 'Qirra va siniq' : 'Qirra'} stropili, qo‘sh`, count(kind) + (kind === 'qirra' ? bends : 0), 'dona', `jami ${n(m(kind === 'qirra' ? pitched.hip : pitched.valley))} m, 2 × 50 × 200`, COUNTED, 0)] : [],
        ),
        amount('Stropil yog‘ochi', (rafterLength + hips) * 0.01 * LAP, 'm³', '50 × 200 mm, 10% zaxira', `(${rafters}${hips ? ` + 2 × ${q(m(pitched.hip + pitched.valley))}` : ''}) × 0,05 × 0,2 × 1,1`),
        amount('Mauerlat, progon, ustun', beams * LAP, 'm³', `150 × 150 mm, ${pitched.posts.length} ustun`, `(${q(m(perimeter(house)))} + ${q(purlins)} + ${q(postLength)}) × 0,15 × 0,15 × 1,1`),
        amount('Kontrobreshetka 50 × 50', counter * LAP, 'm', 'har stropil ustidan', `(${rafters}) × 1,1`, 0),
        step
          ? amount('Obreshetka 32 × 100', batten, 'm', `har ${step} mm, 10% zaxira`, `${roof} ÷ ${q(m(step))} × 1,1`, 0)
          : amount('OSB-3 yoki faner, 12 mm', pitched.area * 1.1, 'm²', 'yaxlit to‘shama, 10% zaxira', `${roof} × 1,1`),
        amount(cover.name, pitched.area * 1.15, 'm²', 'ustma-ust va kesish 15%', `${roof} × 1,15`),
        amount('Nam to‘suvchi plyonka', pitched.area * 1.15, 'm²', '150 mm ustma-ust', `${roof} × 1,15`),
        amount('Tizma va qirra qoplamasi', cap * 1.1, 'm', `${n(cap)} m, 100 mm ustma-ust`, `(${q(m(pitched.ridge))}${pitched.hip ? ` + ${q(m(pitched.hip))}` : ''}) × 1,1`),
        ...(pitched.valley ? [amount('Yondova tunukasi', m(pitched.valley) * 1.1, 'm', 'ichki burchaklarda, 10% ustma-ust', `${q(m(pitched.valley))} × 1,1`)] : []),
        amount('Suv tarnovi', m(pitched.edge), 'm', 'tom cheti bo‘ylab', pitched.edgeCalc),
        ...(cover.screws ? [amount('Samorez', Math.ceil((pitched.area * cover.screws) / 50) * 50, 'dona', `1 m² ga ${cover.screws} dona, 50 talab yaxlitlangan`, `${roof} × ${cover.screws}`, 0, 50)] : []),
        ...(pitched.gable ? [amount('Uchburchak devor (fronton)', pitched.gable, 'm²', `${pitched.gableCount} ta, stropilgacha`, pitched.gableCalc)] : []),
        ...(['dormer', 'oyna', 'mori'] as const).flatMap((kind) => {
          const own = things.filter((t) => t.kind === kind);
          return own.length ? [amount(ROOF_ADDS[kind].name, own.length, 'dona', own.map((t) => `eni ${t.w} mm`).join(', '), COUNTED, 0)] : [];
        }),
      ],
      steps: [
        'Mauerlatni belbog‘dan chiqqan ankerlarga torting: me’yor tom to‘sinlarini belbog‘ga ankerlashni talab qiladi (116-band).',
        'Yog‘ochni olovdan va chirishdan himoya qiluvchi suyuqlik bilan ishlang, namligi 20% dan oshmasin.',
        `Plyonkani pastdan yuqoriga yoping, kontrobreshetka va obreshetkani qoqing. ${step ? `Obreshetka orasi ${cover.id === 'cherepitsa' ? 'birinchisidan keyin 300 mm, qolgani ' : ''}${step} mm` : 'Ustidan yaxlit taxta to‘shama va yumshoq qatlam yoziladi'}.`,
        ...(gentle < cover.least - 0.05 ? [`${cover.name} uchun bu nishab yotiq: me’yorda kamida ${cover.least}° (${COVER_NORM}). Nishabni oshiring yoki boshqa qoplama tanlang.`] : []),
        'Me’yor stropil ustidan diagonal taxta qoqishni talab qiladi: zilzilada tomni bikir tutadi.',
        ...(pitched.gable ? ['Fronton devori 400 mm dan baland, shuning uchun u belbog‘ga ulangan temir-beton o‘zaklar bilan kuchaytiriladi (231-band).'] : []),
      ],
    });
  } else {
    const r = flatRoof(house);
    const flat = r.areaCalc;
    const cover = `(${flat} + ${q(m(r.around))} × 0,3) × 1,15`;
    list.push({
      id: 'tom',
      name: 'Tom',
      sizes: [
        size('Turi', 'Tekis tom, atrofi parapet', 'aniq'),
        size('Parapet', `${house.roof.height} × ${FLAT.parapetWidth} mm`, 'aniq'),
        size('Suv oqish nishabi', `${FLAT.slope * 100}%, ${r.fall} mm farq`, 'odatiy'),
        size('Issiqlik qatlami', `${FLAT.insulation} mm`, 'odatiy'),
        size('Nishab styajkasi', `${FLAT.screed}–${FLAT.screed + r.fall} mm`, 'odatiy'),
        size('Suv tushirgich', `${r.drains} ta, Ø110`, 'odatiy'),
      ],
      amounts: [
        amount('Tom yuzasi', r.area, 'm²', house.notches.length ? 'parapet ichi, ochiq burchak ayirilgan' : `${metres(r.inner[0])} × ${metres(r.inner[1])} m`, flat),
        amount('Bug‘ to‘suvchi plyonka', r.area * 1.15, 'm²', '150 mm ustma-ust', `${flat} × 1,15`),
        amount('Issiqlik qatlami', r.insulation * 1.03, 'm²', `${FLAT.insulation} mm, 3% kesish`, `${flat} × 1,03`),
        amount('Nishab styajkasi', r.screed, 'm³', 'o‘rtacha qalinligi bilan', `${flat} × (${q(m(FLAT.screed))} + ${q(m(r.fall))} ÷ 2)`),
        amount('Gidroizolyatsiya, 1 qavat', r.cover, 'm²', 'parapetga 300 mm chiqadi, 15% ustma-ust', cover),
        amount('Gidroizolyatsiya, 2 qavat jami', r.cover * 2, 'm²', 'ikki qavat', `${cover} × 2`),
        amount('Parapet g‘ishti', bricks(r.parapetBrick, 250), 'dona', `${n(r.parapetBrick)} m², 250 mm`, `${q(r.parapet)} × ${q(m(house.roof.height - 60))} × 2 × 1,05 ÷ (0,26 × 0,075)`, 0, 1),
        amount('Parapet qoplamasi', r.cap, 'm', 'tunuka, 5% ustma-ust', `${q(r.parapet)} × 1,05`),
      ],
      steps: [
        'Plita qurigach bug‘ to‘suvchi plyonkani yoping, choklarini yelimlang.',
        `Issiqlik qatlami ustidan nishab styajkasini quying: suv tushirgich tomonga 1 metrda ${FLAT.slope * 1000} mm pasayadi.`,
        'Gidroizolyatsiyani ikki qavat yopishtiring, parapetga 300 mm ko‘taring.',
        'Suv quyib sinang: 24 soatda pastki shiftda dog‘ chiqmasin.',
        'Parapet 400 mm dan baland, shuning uchun u belbog‘ga ulangan temir-beton o‘zaklar bilan kuchaytiriladi (231-band).',
      ],
    });
  }
  return list;
}

export interface Rule {
  rule: string;
  norm: string;
  here: string;
  fits: boolean;
}
/** Sizes of this house beside the limits of the norm for 8 points. A match is not a proof of strength. */
export function rules(house: House): Rule[] {
  const { ceiling } = house.tall;
  const c = carriers(house);
  const strong = needsCores(house);
  const storey = ceiling + SLAB;
  const widest = Math.max(...house.floors.flatMap((f) => f.gaps.map((g) => g.width)));
  let pier = Infinity;
  let ratio = Infinity;
  for (const floor of house.floors)
    for (const { id: wall } of faces(house).filter((x) => house.ring || !x.vertical)) {
      const at = (g: HouseGap) => (g.vertical ? g.y : g.x);
      const gaps = floor.gaps.filter((g) => g.wall === wall).sort((a, b) => at(a) - at(b));
      gaps.slice(1).forEach((g, i) => {
        const before = gaps[i] as HouseGap;
        const own = at(g) - g.width / 2 - at(before) - before.width / 2;
        pier = Math.min(pier, own);
        ratio = Math.min(ratio, own / Math.max(g.width, before.width));
      });
    }
  const built = footprint(house) / 1e6;
  const upright = faces(house).filter((x) => x.vertical);
  const holes = (walls: string[]) =>
    sum((house.floors[0] as HouseFloor).gaps.filter((g) => walls.includes(g.wall)).map((g) => m(g.width) * 0.38));
  const cross = (m(sum(upright.map((x) => x.to - x.from))) * 0.38 - holes(upright.map((x) => x.id))) / built;
  return [
    { rule: `Qavat balandligi (${strong ? 219 : 218}-band)`, norm: strong ? '5 m gacha (o‘zakli terim)' : '4 m gacha', here: `${metres(storey)} m`, fits: storey <= (strong ? 5000 : 4000) },
    {
      rule: `Balandlikning devor qalinligiga nisbati (${strong ? 219 : 218}-band)`,
      norm: strong ? `${SLENDER.cored} gacha (o‘zakli terim)` : `${SLENDER.plain} gacha`,
      here: `tashqi ${n(storey / WALL.outer)}, ichki ${n(storey / WALL.middle)}`,
      fits: slender(house) <= (strong ? SLENDER.cored : SLENDER.plain),
    },
    { rule: 'Eshik va deraza eni (17-jadval)', norm: '3,0 m gacha', here: `${metres(widest)} m gacha`, fits: widest <= 3000 },
    {
      rule: 'Ikki deraza orasidagi devor, I toifa terim (17-jadval)',
      norm: 'kamida 0,90 m',
      here: `eng kichigi ${metres(pier)} m`,
      fits: pier >= 900,
    },
    {
      rule: 'Shu devorning deraza eniga nisbati (17-jadval)',
      norm: 'kamida 0,35',
      here: `eng kichigi ${n(ratio, 2)}`,
      fits: ratio >= 0.35,
    },
    {
      rule: 'Uy eni bo‘ylab devorlar kesimi, qavat yuzasidan (18-jadval)',
      norm: strong ? 'kamida 3% (o‘zakli terim)' : 'kamida 4,5%',
      here: `${n(cross * 100)}%`,
      fits: cross * 100 >= (strong ? 3 : 4.5),
    },
    {
      rule: 'Ko‘ndalang yuk ko‘taruvchi devorlar orasi (15-jadval)',
      norm: strong ? 'hisob bilan aniqlanadi' : '12 m gacha, I toifa terim',
      here: `${metres(c.Lx)} m`,
      fits: !strong && m(c.Lx) <= 12,
    },
    {
      rule: 'Qavatlar soni (15-jadval)',
      norm: 'oddiy II toifa terimda 1 qavat, o‘zakli terimda 5 qavat',
      here: `${house.floors.length} qavat, ${strong ? 'o‘zakli' : 'oddiy'} terim`,
      fits: true,
    },
    {
      rule: 'Ichki bo‘ylama yuk ko‘taruvchi devor (220-band)',
      norm: 'kamida 1 ta',
      here: `${c.lengths.length} ta`,
      fits: c.lengths.length >= 1,
    },
  ];
}
