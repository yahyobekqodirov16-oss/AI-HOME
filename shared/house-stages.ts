/**
 * How the house is built, stage by stage: ground, foundation, masonry, belts and slabs, roof. Lengths, areas and volumes
 * are counted from the house itself. Sizes of the structure are of two kinds and the catalog always says which:
 * "meyor" is the least allowed by ShNQ 2.01.03-26 (building in seismic areas), "odatiy" is a usual size to start from.
 * Nothing here checks strength: an engineer sets the final sizes after the soil is examined.
 */
import { columns, metres } from './drawing.js';
import { formatNumber } from './format.js';
import { PLINTH, SLAB, WALL, type House, type HouseFloor, type HouseGap } from './house-maker.js';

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
  const lines = [...new Set((house.floors[0] as HouseFloor).walls.filter((x) => x.thickness === WALL.middle).map((x) => x.y1))].sort(
    (a, b) => a - b,
  );
  const ring = 2 * (Lx + Ly);
  /** Area of a strip along all these lines, corners and crossings once. Square metres. */
  const strip = (outer: number, middle = outer) => m(ring) * m(outer) + lines.length * m(Lx - outer) * m(middle);
  const stripCalc = (outer: number, middle = outer) =>
    plus([`${q(m(ring))} × ${q(m(outer))}`, lines.length ? `${lines.length} × ${q(m(Lx - outer))} × ${q(m(middle))}` : '']);
  return { Lx, Ly, lines, ring, total: ring + lines.length * Lx, strip, stripCalc, diagonal: Math.round(Math.hypot(Lx, Ly)) };
}

/** Height of a storey by the thickness of its bearing walls, points up to 9: plain brick (clause 218), brick with concrete cores (219). */
const SLENDER = { plain: 12, cored: 15 } as const;
const slender = (house: House) => (house.tall.ceiling + SLAB) / WALL.middle;
/** Plain brick is allowed only to 12 m between cross walls, under a usual ceiling and, of the usual quality, to one storey: else cores are needed. */
export const needsCores = (house: House): boolean => house.floors.length > 1 || carriers(house).Lx > 12_000 || slender(house) > SLENDER.plain;
/** Where reinforced concrete posts stand in the brick walls, by their middle on the plan. */
export function cores(house: House): { x: number; y: number; w: number; d: number }[] {
  if (!needsCores(house)) return [];
  const { lines } = carriers(house);
  const o = WALL.outer;
  const [left, right, top, bottom] = [-o / 2, house.w + o / 2, -o / 2, house.d + o / 2];
  const list: { x: number; y: number; w: number; d: number }[] = [];
  const put = (x: number, y: number, w: number, d: number) => list.push({ x: Math.round(x), y: Math.round(y), w, d });
  for (const x of [left, right]) {
    put(x, top, o, o);
    put(x, bottom, o, o);
    for (const y of lines) put(x, y, o, CORE.width);
  }
  const gapsAt = (y: number) => house.floors.flatMap((f) => f.gaps.filter((g) => !g.vertical && Math.abs(g.y - y) < 1));
  // The wall of the corridor is not there where the stairs open to it.
  const stairs = house.floors.flatMap((f) => f.rooms.filter((r) => r.use === 'stairs'));
  const free = (x: number, y: number) =>
    (y !== lines[0] || stairs.every((r) => x < r.x - CORE.width / 2 || x > r.x + r.w + CORE.width / 2)) &&
    gapsAt(y).every((g) => Math.abs(g.x - x) >= g.width / 2 + CORE.width / 2) && x > CORE.width && x < house.w - CORE.width;
  for (const [y, thick] of [[top, o], ...lines.map((y) => [y, WALL.middle] as const), [bottom, o]] as [number, number][]) {
    // As far as allowed from the last one: the norm wants not more than 5 m between them.
    let last = left;
    while (right - last > 5000) {
      let x = last + 5000;
      while (x > last + 600 && !free(x, y)) x -= 10;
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
  const { strip, total, ring, lines, Lx } = carriers(house);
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
  const inside = m(house.w) * (m(house.d) - lines.length * m(BASE.stemMiddle));
  const layers = BASE.floorConcrete + BASE.floorGravel + BASE.floorFinish;
  const backfill = trench - underground;
  const floorFill = inside * m(BASE.topsoil + PLINTH - layers);
  const padBars = padBarCount(house);
  const padLong = padBars * m(total) * LAP * barWeight(12);
  const padCross = Math.ceil(total / 200) * m(pw - 80) * barWeight(10);
  const stemBars = 4 * m(total) * LAP * barWeight(12);
  const stemRings =
    (Math.ceil(ring / 300) * m(2 * (BASE.stemOuter - 80 + stemHeight - 80) + 150) +
      Math.ceil((lines.length * Lx) / 300) * m(2 * (BASE.stemMiddle - 80 + stemHeight - 80) + 150)) *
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
    const { lines } = carriers(house);
    return {
      outer: net(WALL.outer),
      middle: net(WALL.middle),
      part: net(WALL.part),
      rows: ceiling / ROW,
      joints: 4 + 2 * lines.length + 2 * floor.walls.filter((x) => x.thickness === WALL.part).length,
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
  const { strip, ring, lines, Lx } = carriers(house);
  const floor = house.floors[index] as HouseFloor;
  const belt = strip(WALL.outer, WALL.middle) * m(BELT.height);
  const outer = cage(ring, WALL.outer, BELT.height, BELT.bar, BELT.ring, BELT.ringStep);
  const middle = cage(lines.length * Lx, WALL.middle, BELT.height, BELT.bar, BELT.ring, BELT.ringStep);
  const hole = index + 1 < house.floors.length ? sum(floor.rooms.filter((r) => r.use === 'stairs').map((r) => m(r.w) * m(r.d))) : 0;
  const plateArea = m(house.w) * (m(house.d) - lines.length * m(WALL.middle)) - hole;
  // Below in both directions, above over the middle walls 1.2 m to each side.
  const plateBars = (plateArea / m(PLATE.step)) * 2 * LAP + Math.ceil(Lx / PLATE.step) * 2.4 * lines.length;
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

/** The pitched roof by its corners on the plan: (0, 0) is the inner corner of the outer walls, like on the plans. */
export interface PitchedRoof {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  /** Ends of the ridge. */
  left: number;
  right: number;
  middle: number;
  /** From the edge to the ridge on the plan. */
  run: number;
  lean: number;
  height: number;
  slope: number;
  degrees: number;
  percent: number;
  area: number;
  longSide: number;
  hipSide: number;
  ridge: number;
  hip: number;
  hips: number;
  edge: number;
  rafters: { y: number; x: number; run: number; length: number; full: boolean; way: 'x' | 'y' }[];
  fullCount: number;
  fullLength: number;
  shortCount: number;
  shortTotal: number;
  posts: { x: number; y: number }[];
  gable: number;
}
export function pitchedRoof(house: House): PitchedRoof | null {
  const { roof } = house;
  if (roof.kind === 'flat') return null;
  const o = WALL.outer;
  const e = roof.eaves;
  const [x0, x1, y0, y1] = [-o - e, house.w + o + e, -o - e, house.d + o + e];
  const run = (y1 - y0) / 2;
  const lean = roof.kind === 'hip' ? Math.min((x1 - x0) / 2, run) : 0;
  const slope = roof.height / run;
  const k = Math.hypot(1, slope);
  const hipK = lean ? Math.hypot(1, roof.height / lean) : 1;
  const ridge = x1 - x0 - 2 * lean;
  const longSide = (m(x1 - x0 + ridge) / 2) * m(run * k);
  const hipSide = lean ? (m(y1 - y0) / 2) * m(lean * hipK) : 0;
  const rafters: PitchedRoof['rafters'] = [];
  const along = (from: number, to: number) => {
    const count = Math.ceil((to - from) / TIMBER.step);
    return Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count);
  };
  for (const x of along(x0, x1)) {
    const near = Math.min(x - x0, x1 - x);
    const full = !lean || near >= lean - 1;
    const own = full ? run : (near / lean) * run;
    if (own < 300) continue;
    for (const y of [y0, y1]) rafters.push({ x, y, run: own, length: Math.round(own * k), full, way: 'y' });
  }
  if (lean)
    for (const y of along(y0, y1)) {
      const own = (Math.min(y - y0, y1 - y) / run) * lean;
      if (own < 300) continue;
      for (const x of [x0, x1]) rafters.push({ x, y, run: own, length: Math.round(own * hipK), full: false, way: 'x' });
    }
  const full = rafters.filter((r) => r.full);
  const short = rafters.filter((r) => !r.full);
  const { lines } = carriers(house);
  const postCount = Math.max(1, Math.ceil(house.w / TIMBER.postStep));
  // Under the purlins, on the walls of the corridor; at the ends the roof is lower there.
  const posts = lines.flatMap((y) =>
    Array.from({ length: postCount + 1 }, (_, i) => ({ x: Math.round((house.w * i) / postCount), y })).filter(
      (p) => !lean || Math.min(p.x - x0, x1 - p.x) >= lean * 0.6,
    ),
  );
  const rise = e * slope;
  return {
    x0,
    x1,
    y0,
    y1,
    left: x0 + lean,
    right: x1 - lean,
    middle: (y0 + y1) / 2,
    run,
    lean,
    height: roof.height,
    slope,
    degrees: (Math.atan(slope) * 180) / Math.PI,
    percent: slope * 100,
    area: 2 * (longSide + hipSide),
    longSide,
    hipSide,
    ridge,
    hip: lean ? Math.round(Math.hypot(lean, run, roof.height)) : 0,
    hips: lean ? 4 : 0,
    edge: 2 * (x1 - x0 + (lean ? y1 - y0 : 0)),
    rafters,
    fullCount: full.length,
    fullLength: Math.round(run * k),
    shortCount: short.length,
    shortTotal: sum(short.map((r) => m(r.length))),
    posts,
    gable: roof.kind === 'gable' ? 2 * m(house.outerD) * (m(rise) + (m(roof.height) - m(rise)) / 2) : 0,
  };
}
/** Height of the underside of the roof over a line parallel to the ridge, above the top of the walls. */
export const roofRise = (roof: PitchedRoof, y: number): number => Math.min(y - roof.y0, roof.y1 - y) * roof.slope;

export function flatRoof(house: House) {
  const inner = [house.outerW - 2 * FLAT.parapetWidth, house.outerD - 2 * FLAT.parapetWidth] as const;
  const area = m(inner[0]) * m(inner[1]);
  const around = 2 * (inner[0] + inner[1]);
  const fall = Math.round((inner[1] / 2) * FLAT.slope);
  const parapet = 2 * (m(house.outerW) + m(inner[1]));
  return {
    inner,
    area,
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
  const k = c.lines.length;
  const [w, d] = [m(house.w), m(house.d)];
  const total = q(m(c.total));
  const inside = `${q(w)} × (${q(d)} − ${k} × ${q(m(BASE.stemMiddle))})`;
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
        amount('Tozalanadigan joy', f.topsoilArea, 'm²', 'uy va har tomondan 1 m', `(${q(m(house.outerW))} + 2) × (${q(m(house.outerD + house.porch))} + 2)`),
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
        amount('Armatura Ø8', f.stemRings, 'kg', 'tasma xomuti, har 300 mm', `(${plus([[c.ring, BASE.stemOuter], [k * c.Lx, BASE.stemMiddle]].map(([length = 0, wide = 0]) => (length ? `${Math.ceil(length / 300)} × ${q(m(2 * (wide - 80 + stemHeight - 80) + 150))}` : '')))}) × ${q(barWeight(8))}`, 0),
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
        amount('Belbog‘ armaturasi', of('beltSteel'), 'kg', '4Ø12, Ø6 har 200 mm', `(${plus([cageCalc(c.ring, WALL.outer, BELT.height, BELT.bar, BELT.ring, BELT.ringStep, LAP), k ? cageCalc(k * c.Lx, WALL.middle, BELT.height, BELT.bar, BELT.ring, BELT.ringStep, LAP) : ''])}) × ${storeys}`, 0),
        amount('Plita maydoni', of('plateArea'), 'm²', two ? 'zina o‘rni ayirilgan' : 'devorlar orasi', `${q(w)} × (${q(d)} − ${k} × ${q(m(WALL.middle))}) × ${storeys}${two ? ` − ${q(plateHole, 2)}` : ''}`),
        amount('Plita betoni', of('plate'), 'm³', `${PLATE.thickness} mm`, `${q(of('plateArea'), 2)} × ${q(m(PLATE.thickness))}`),
        amount('Plita armaturasi', of('plateSteel'), 'kg', 'pastki to‘r va tayanch usti', `(${q(of('plateArea'), 2)} ÷ ${q(m(PLATE.step))} × 2 × 1,1 + ${Math.ceil(c.Lx / PLATE.step)} × 2,4 × ${k} × ${storeys}) × ${q(barWeight(PLATE.bar))}`, 0),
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
    const hips = pitched.hips * m(pitched.hip) * 2;
    const beams =
      m(2 * (house.outerW + house.outerD)) * 0.0225 +
      c.lines.length * m(house.w) * 0.0225 +
      sum(pitched.posts.map((p) => m(roofRise(pitched, p.y)))) * 0.0225;
    const counter = rafterLength;
    const batten = (pitched.area / m(TIMBER.battenStep)) * 1.1;
    const cap = m(pitched.ridge) + pitched.hips * m(pitched.hip);
    const rafters = `${pitched.fullCount} × ${q(m(pitched.fullLength))}${pitched.shortCount ? ` + ${q(pitched.shortTotal)}` : ''}`;
    const roof = q(pitched.area, 2);
    const slant = Math.hypot(1, pitched.slope);
    const hipSlant = pitched.lean ? Math.hypot(1, pitched.height / pitched.lean) : 0;
    const wide = m(pitched.x1 - pitched.x0);
    const postLength = sum(pitched.posts.map((p) => m(roofRise(pitched, p.y))));
    list.push({
      id: 'tom',
      name: 'Tom',
      sizes: [
        size('Turi', pitched.hips ? 'To‘rt nishabli' : 'Ikki nishabli', 'aniq'),
        size('Nishabi', `${n(pitched.degrees)}° (${n(pitched.percent, 0)}%)`, 'aniq'),
        size('Tizma balandligi, yopmadan', `${metres(pitched.height)} m`, 'aniq'),
        size('Stropil', `${TIMBER.rafter.join(' × ')} mm, qadami ${TIMBER.step} mm gacha`, 'odatiy'),
        size('Mauerlat, progon, ustun', '150 × 150 mm', 'odatiy'),
        size('Obreshetka', `${TIMBER.batten.join(' × ')} mm, har ${TIMBER.battenStep} mm`, 'odatiy'),
        size('Bostirma', `${house.roof.eaves} mm`, 'aniq'),
      ],
      amounts: [
        amount('Tom yuzasi', pitched.area, 'm²', 'nishabi bo‘ylab', `2 × (${q(wide)} + ${q(m(pitched.ridge))}) ÷ 2 × ${q(m(pitched.run) * slant)}${pitched.lean ? ` + 2 × ${q(m(pitched.y1 - pitched.y0))} ÷ 2 × ${q(m(pitched.lean) * hipSlant)}` : ''}`),
        amount('To‘liq stropil', pitched.fullCount, 'dona', `har biri ${metres(pitched.fullLength)} m`, COUNTED, 0),
        ...(pitched.shortCount ? [amount('Kalta stropil', pitched.shortCount, 'dona', `jami ${n(pitched.shortTotal)} m`, COUNTED, 0)] : []),
        ...(pitched.hips ? [amount('Qirra stropili, qo‘sh', pitched.hips, 'dona', `har biri ${metres(pitched.hip)} m, 2 × 50 × 200`, COUNTED, 0)] : []),
        amount('Stropil yog‘ochi', (rafterLength + hips) * 0.01 * LAP, 'm³', '50 × 200 mm, 10% zaxira', `(${rafters}${pitched.hips ? ` + ${pitched.hips} × 2 × ${q(m(pitched.hip))}` : ''}) × 0,05 × 0,2 × 1,1`),
        amount('Mauerlat, progon, ustun', beams * LAP, 'm³', `150 × 150 mm, ${pitched.posts.length} ustun`, `(${q(m(2 * (house.outerW + house.outerD)))} + ${k} × ${q(w)} + ${q(postLength)}) × 0,15 × 0,15 × 1,1`),
        amount('Kontrobreshetka 50 × 50', counter * LAP, 'm', 'har stropil ustidan', `(${rafters}) × 1,1`, 0),
        amount('Obreshetka 32 × 100', batten, 'm', `har ${TIMBER.battenStep} mm, 10% zaxira`, `${roof} ÷ ${q(m(TIMBER.battenStep))} × 1,1`, 0),
        amount('Metall cherepitsa', pitched.area * 1.15, 'm²', 'ustma-ust va kesish 15%', `${roof} × 1,15`),
        amount('Nam to‘suvchi plyonka', pitched.area * 1.15, 'm²', '150 mm ustma-ust', `${roof} × 1,15`),
        amount('Tizma va qirra qoplamasi', cap * 1.1, 'm', `${n(cap)} m, 100 mm ustma-ust`, `(${q(m(pitched.ridge))}${pitched.hips ? ` + ${pitched.hips} × ${q(m(pitched.hip))}` : ''}) × 1,1`),
        amount('Suv tarnovi', m(pitched.edge), 'm', 'tom cheti bo‘ylab', pitched.lean ? `2 × (${q(wide)} + ${q(m(pitched.y1 - pitched.y0))})` : `2 × ${q(wide)}`),
        amount('Samorez', Math.ceil((pitched.area * 8) / 50) * 50, 'dona', '1 m² ga 8 dona, 50 talab yaxlitlangan', `${roof} × 8`, 0, 50),
        ...(pitched.gable ? [amount('Uchburchak devor (fronton)', pitched.gable, 'm²', '2 ta, stropilgacha', `2 × ${q(m(house.outerD))} × (${q(m(house.roof.eaves * pitched.slope))} + (${q(m(pitched.height))} − ${q(m(house.roof.eaves * pitched.slope))}) ÷ 2)`)] : []),
      ],
      steps: [
        'Mauerlatni belbog‘dan chiqqan ankerlarga torting: me’yor tom to‘sinlarini belbog‘ga ankerlashni talab qiladi (116-band).',
        'Yog‘ochni olovdan va chirishdan himoya qiluvchi suyuqlik bilan ishlang, namligi 20% dan oshmasin.',
        `Plyonkani pastdan yuqoriga yoping, kontrobreshetka va obreshetkani qoqing. Birinchi obreshetkadan keyingi oraliq 300 mm, qolgani ${TIMBER.battenStep} mm.`,
        'Me’yor stropil ustidan diagonal taxta qoqishni talab qiladi: zilzilada tomni bikir tutadi.',
        ...(pitched.gable ? ['Fronton devori 400 mm dan baland, shuning uchun u belbog‘ga ulangan temir-beton o‘zaklar bilan kuchaytiriladi (231-band).'] : []),
      ],
    });
  } else {
    const r = flatRoof(house);
    const [iw, id] = [q(m(r.inner[0])), q(m(r.inner[1]))];
    const cover = `(${iw} × ${id} + 2 × (${iw} + ${id}) × 0,3) × 1,15`;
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
        amount('Tom yuzasi', r.area, 'm²', `${metres(r.inner[0])} × ${metres(r.inner[1])} m`, `${iw} × ${id}`),
        amount('Bug‘ to‘suvchi plyonka', r.area * 1.15, 'm²', '150 mm ustma-ust', `${iw} × ${id} × 1,15`),
        amount('Issiqlik qatlami', r.insulation * 1.03, 'm²', `${FLAT.insulation} mm, 3% kesish`, `${iw} × ${id} × 1,03`),
        amount('Nishab styajkasi', r.screed, 'm³', 'o‘rtacha qalinligi bilan', `${iw} × ${id} × (${q(m(FLAT.screed))} + ${q(m(r.fall))} ÷ 2)`),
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
    for (const wall of ['shimol', 'janub'] as const) {
      const gaps = floor.gaps.filter((g) => g.wall === wall).sort((a, b) => a.x - b.x);
      gaps.slice(1).forEach((g, i) => {
        const before = gaps[i] as HouseGap;
        const own = g.x - g.width / 2 - before.x - before.width / 2;
        pier = Math.min(pier, own);
        ratio = Math.min(ratio, own / Math.max(g.width, before.width));
      });
    }
  const built = m(house.outerW) * m(house.outerD);
  const holes = (walls: string[]) =>
    sum((house.floors[0] as HouseFloor).gaps.filter((g) => walls.includes(g.wall)).map((g) => m(g.width) * 0.38));
  const cross = (2 * m(house.outerD) * 0.38 - holes(['garb', 'sharq'])) / built;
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
      here: `${c.lines.length} ta`,
      fits: c.lines.length >= 1,
    },
  ];
}
