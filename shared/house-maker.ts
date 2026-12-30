/**
 * Makes a first house plan from a few answers: plot size, storeys, bedrooms. Everything is in millimetres, y grows
 * towards the street, (0, 0) is the inner corner of the outer walls. The same numbers go to the 2D drawing, the
 * front view and the 3D editor, so they cannot differ. It is a layout for a talk with an architect: wall thickness is
 * the usual one for brick, not a structural calculation.
 */
import { THING_KINDS } from './yard-things.js';
import { z } from 'zod';
import { FIXED, PIECES, lookInput, lookOf, modelOf, type ModelId } from './house-look.js';
import { readyOf } from './ready-models.js';

export const WALL = { outer: 380, middle: 250, part: 120 } as const;
/** Clear height of a room where nothing else was chosen: the least that the norm for homes allows (SHNQ 2.08.01-24, clause 38). */
export const CEILING = 2700;
/** The rows of brick are 75 mm, so a height is chosen in steps of two rows. Above 2.7 m the inner bearing walls need
 * concrete cores, above 3.3 m the seismic norm wants them thicker too (ShNQ 2.01.03-26, clauses 218 and 219). */
export const CEILINGS = { least: CEILING, most: 3300, step: 150 } as const;
export const SLAB = 300;
/** Free between the house and the edge of the plot: ShNQ 2.07.01-23, clause 100. */
export const SETBACK = 3000;
/** On a narrow plot the house stands closer, and the catalog says that this must be agreed. */
export const LEAST_SETBACK = 1000;
/** The ground floor above the yard: three steps. */
export const PLINTH = 450;
/** A veranda along the front of the "milliy" house. */
const PORCH = 1800;
const EAVES = 500;
/** Two flights with a landing by the outer wall: every step is the same, as the norm asks (SHNQ 2.08.01-24, 178). */
export const STAIR = { going: 260, width: 1000, gap: 100, landing: 1000, slab: 150, rail: 1200 } as const;
/** All that follows from the height of a storey. The last rise of a flight is the landing or the floor. */
export interface Tall {
  ceiling: number;
  /** Rises from floor to floor, in one flight, and the height of one. */
  steps: number;
  perFlight: number;
  riser: number;
}
export function tallOf(ceiling: number): Tall {
  // A rise of up to 173 mm with a going of 260: near the usual step of a person, 600 mm.
  const perFlight = Math.ceil((ceiling + SLAB) / 2 / 173);
  return { ceiling, steps: 2 * perFlight, perFlight, riser: (ceiling + SLAB) / (2 * perFlight) };
}
/** The entrance steps from the yard. */
export const ENTRY_STEPS = { count: 3, rise: PLINTH / 3, going: 300, landing: 700, side: 250 } as const;
/** How many parts a window has. The outer ones open, the middle one of three does not. */
export const leavesOf = (width: number): number => (width <= 1000 ? 1 : width <= 1800 ? 2 : 3);

export const FRONTS = [
  { id: 'zamonaviy', name: 'Zamonaviy' },
  { id: 'milliy', name: 'Milliy, ayvonli' },
  { id: 'klassik', name: 'Klassik' },
  { id: 'gishtli', name: 'G‘ishtli' },
] as const;
export const STREET_SIDES = [
  { id: 'janub', name: 'Janub' },
  { id: 'shimol', name: 'Shimol' },
  { id: 'sharq', name: 'Sharq' },
  { id: 'garb', name: 'G‘arb' },
] as const;
export type StreetSide = (typeof STREET_SIDES)[number]['id'];
export type FrontId = (typeof FRONTS)[number]['id'];

/** Ways to lay out the same number of rooms; each can be turned over, left to right. */
export const PLANS = [
  { id: 'kocha', name: 'Mehmonxona ko‘cha tomonda', short: 'Ko‘chaga' },
  { id: 'kocha-teskari', name: 'Shu reja, chapi o‘ngga', short: 'Ko‘chaga, teskari' },
  { id: 'hovli', name: 'Mehmonxona hovli tomonda', short: 'Hovliga' },
  { id: 'hovli-teskari', name: 'Shu reja, chapi o‘ngga', short: 'Hovliga, teskari' },
] as const;
const plotSide = z.number().min(8, 'Yer tomoni 8 metrdan kichik bo‘lmasin').max(100, 'Yer tomoni 100 metrdan katta bo‘lmasin');
const onPlot = z.number().int().min(0).max(100_000);
export const yardInput = z.object({
  home: z.object({ x: onPlot, y: onPlot }).optional(),
  gate: z.enum(['chap', 'ong']).optional(),
  /** False: not wanted. Without a place the program finds one. */
  things: z.partialRecord(z.enum(THING_KINDS), z.union([z.literal(false), z.object({ x: onPlot, y: onPlot, w: onPlot, d: onPlot }).partial()])).optional(),
});
export type YardWish = z.infer<typeof yardInput>;
/** A room by itself: the furniture needs the least, a smaller room is refused and not drawn wrongly. Millimetres. */
export const ROOM_SIZE = { w: [3300, 8000], d: [3700, 8000] } as const;
export const ROOM_USES = ['living', 'bedroom', 'kitchen', 'office'] as const;
export const roomInput = z.object({
  use: z.enum(ROOM_USES),
  /** Along the wall with the window, and from the door to the window. */
  w: z.number().int().min(ROOM_SIZE.w[0]).max(ROOM_SIZE.w[1]),
  d: z.number().int().min(ROOM_SIZE.d[0]).max(ROOM_SIZE.d[1]),
});
export const houseInput = z.object({
  /** Metres, from the street to the far end. */
  plotLength: plotSide,
  /** Metres, along the street. */
  plotWidth: plotSide,
  storeys: z.union([z.literal(1), z.literal(2)]),
  bedrooms: z.union([z.literal(2), z.literal(3), z.literal(4)]),
  front: z.enum(FRONTS.map((f) => f.id)),
  /** The side of the world where the street is, seen from the plot. Not known: south is taken, and the catalog says so. */
  street: z.enum(STREET_SIDES.map((x) => x.id)).optional(),
  /** Which rooms are where. Not said: the first one. */
  plan: z.enum(PLANS.map((p) => p.id)).optional(),
  /** Millimetres: widths of rooms the customer has set. What cannot be is brought to the nearest that can. */
  wide: z.record(z.string().max(20), z.number().int().min(1000).max(12_000)).refine((r) => Object.keys(r).length <= 40).optional(),
  /** Millimetres from the floor to the ceiling, the same in every storey. */
  ceiling: z.number().int().min(CEILINGS.least).max(CEILINGS.most).refine((mm) => (mm - CEILINGS.least) % CEILINGS.step === 0).optional(),
  /** Millimetres over the outer walls: along the street and into the plot. What cannot be is brought to the nearest that can. */
  size: z.object({ w: z.number().int().min(5000).max(60_000), d: z.number().int().min(5000).max(60_000) }).optional(),
  /** Doors and windows the customer has moved, by their id: the middle from the left wall of the room, the width. `off`: none. */
  gaps: z
    .record(z.string().max(30), z.object({ at: z.number().int().min(0).max(30_000), width: z.number().int().min(500).max(3000), off: z.boolean() }).partial())
    .refine((r) => Object.keys(r).length <= 60)
    .optional(),
  /** A wall across a room, by the room: the width that is left to it and what the other part becomes. False: no such wall. */
  split: z
    .record(z.string().max(20), z.union([z.literal(false), z.object({ at: z.number().int().min(1000).max(12_000), use: z.enum(['bedroom', 'living', 'office', 'storage']) })]))
    .refine((r) => Object.keys(r).length <= 20)
    .optional(),
  look: lookInput.optional(),
  /** The yard: where the house stands, the side of the car gate, what is in it and where. Millimetres on the plot. */
  yard: yardInput.optional(),
  /** Only this room is wanted: there is no house around it, and what is said about the plot means nothing. */
  room: roomInput.optional(),
});
export type HouseInput = z.infer<typeof houseInput>;

export type RoomUse = 'bedroom' | 'living' | 'kitchen' | 'bathroom' | 'hallway' | 'stairs' | 'office' | 'storage';
export interface HouseSpace {
  id: string;
  name: string;
  use: RoomUse;
  x: number;
  y: number;
  /** Clear size between the walls. */
  w: number;
  d: number;
}
export interface HouseWall {
  id: string;
  /** Middle line. */
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thickness: number;
  outer: boolean;
}
export interface HouseGap {
  id: string;
  kind: 'entry' | 'door' | 'window';
  wall: string;
  /** Middle of the opening. */
  x: number;
  y: number;
  width: number;
  /** Bottom edge above the floor. */
  sill: number;
  height: number;
  vertical: boolean;
  /** The way a door opens: into the room, seen on the drawing. */
  into?: 'up' | 'down';
}
export interface HouseItem {
  id: string;
  type: string;
  x: number;
  y: number;
  w: number;
  d: number;
  /** 0: its back is up on the drawing, 90: right, 180: down, 270: left. */
  turn: 0 | 90 | 180 | 270;
  /** Its shape, and its own cloth or wood when it differs from the room's. */
  model?: ModelId;
  /** A finished model with its own size and colours, see ready-models.ts. */
  ready?: string;
  soft?: string;
  wood?: string;
}
export interface HouseFloor {
  rooms: HouseSpace[];
  walls: HouseWall[];
  gaps: HouseGap[];
  items: HouseItem[];
}
export interface House {
  input: HouseInput;
  /** Clear size inside the outer walls. */
  w: number;
  d: number;
  tall: Tall;
  /** Size over the outer walls. */
  outerW: number;
  outerD: number;
  /** [smallest, largest] size over the outer walls that these rooms and this plot allow. */
  limits: { w: [number, number]; d: [number, number] };
  /** Really kept free at the edge of the plot: SETBACK, or less on a narrow plot. */
  setback: number;
  /** The house stands sideways: its long side goes into the plot. */
  sideways: boolean;
  /** Depth of the veranda along the front, 0 when there is none. */
  porch: number;
  roof: { kind: 'flat' | 'hip' | 'gable'; height: number; eaves: number };
  floors: HouseFloor[];
}

/** [comfortable, smallest] clear width. Only rooms where people live get wider when there is place. */
const WIDTHS: Record<RoomUse, [number, number, boolean]> = {
  bedroom: [3500, 3300, true],
  living: [5000, 3700, true],
  kitchen: [3700, 3000, true],
  office: [3500, 2800, true],
  bathroom: [2200, 2200, false],
  hallway: [2200, 1800, false],
  stairs: [2200, 2200, false],
  storage: [2200, 1500, false],
};
/** On a very small plot these may be less than the norm for homes asks; the catalog then says so. */
const TIGHT_BATHROOM = 1900;
const LEAST_LIVING = 16_000_000;
const DEPTH: [number, number] = [4000, 3700];
const CORRIDOR: [number, number] = [1500, 1200];
/** Daylight from one side does not reach further. */
const DEEPEST = 5200;

type Plan = [string, string, RoomUse];
const bed = (n: number): Plan => [`yotoq${n}`, `Yotoqxona ${n}`, 'bedroom'];
const LIVING: Plan = ['mehmon', 'Mehmonxona', 'living'];
const KITCHEN: Plan = ['oshxona', 'Oshxona', 'kitchen'];
const HALL: Plan = ['kirish', 'Kirish', 'hallway'];
const STAIRS: Plan = ['zina', 'Zina', 'stairs'];

/** Two rows of rooms with a corridor between them, for every storey: [towards the yard, towards the street]. */
function program(input: HouseInput): [Plan[], Plan[]][] {
  const plan = input.plan ?? 'kocha';
  const rows = plan.startsWith('hovli') ? yardProgram(input) : streetProgram(input);
  return plan.endsWith('teskari') ? rows.map(([a, b]) => [[...a].reverse(), [...b].reverse()]) : rows;
}
const bath = (n?: number): Plan => [`hammom${n ?? ''}`, n ? `Hammom ${n}` : 'Hammom', 'bathroom'];
const STAIRS2: Plan = ['zina2', 'Zina', 'stairs'];
const REST: Plan = ['dam', 'Dam olish xonasi', 'living'];
const upperRooms = (bedrooms: number): Plan[] => (bedrooms === 4 ? [bed(3), bed(4)] : bedrooms === 3 ? [bed(3), REST] : [REST, ['ish', 'Ish xonasi', 'office']]);
function streetProgram({ storeys, bedrooms }: HouseInput): [Plan[], Plan[]][] {
  if (storeys === 1) {
    const beds = Array.from({ length: bedrooms }, (_, i) => bed(i + 1));
    return bedrooms === 4 ? [[beds, [LIVING, HALL, KITCHEN, bath()]]] : [[[...beds, bath()], [LIVING, HALL, KITCHEN]]];
  }
  // Bathrooms and stairs stand above each other.
  return [
    [[bed(1), bath(1), STAIRS], [LIVING, HALL, KITCHEN]],
    [[bed(2), bath(2), STAIRS2], upperRooms(bedrooms)],
  ];
}
/** The living room and the kitchen open to the garden, bedrooms are by the entrance. */
function yardProgram({ storeys, bedrooms }: HouseInput): [Plan[], Plan[]][] {
  if (storeys === 1) {
    if (bedrooms === 4) return [[[LIVING, KITCHEN, bed(4)], [bed(1), bed(2), HALL, bath(), bed(3)]]];
    return bedrooms === 3 ? [[[LIVING, KITCHEN, bed(3)], [bed(1), HALL, bath(), bed(2)]]] : [[[LIVING, KITCHEN, bath()], [bed(1), HALL, bed(2)]]];
  }
  return [
    [[LIVING, bath(1), STAIRS], [KITCHEN, HALL, bed(1)]],
    [[bed(2), bath(2), STAIRS2], upperRooms(bedrooms)],
  ];
}

const mix = ([big, small]: readonly [number, number, ...unknown[]], k: number) => small + (big - small) * k;
const round = (x: number) => Math.round(x / 10) * 10;
const clamp = (x: number, [a, b]: readonly [number, number]) => Math.max(a, Math.min(b, x));
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);

function frame(input: HouseInput) {
  const rows = program(input);
  const need = (k: number, tight: boolean) => {
    const own = (use: RoomUse) => (tight && use === 'bathroom' ? TIGHT_BATHROOM : mix(WIDTHS[use], k));
    const w = Math.max(...rows.flat().map((row) => round(sum(row.map(([, , use]) => own(use))) + WALL.part * (row.length - 1))));
    const depth = round(mix(DEPTH, k));
    const corridor = round(mix(CORRIDOR, k));
    return { w, depth, corridor, d: 2 * depth + corridor + 2 * WALL.middle };
  };
  const porch = input.front === 'milliy' ? PORCH : 0;
  for (const [setback, tight] of [
    [SETBACK, false],
    [LEAST_SETBACK, false],
    [LEAST_SETBACK, true],
  ] as const) {
    const [plotW, plotD] = [input.plotWidth * 1000 - 2 * setback, input.plotLength * 1000 - 2 * setback];
    for (let k = 1; k >= -0.001; k -= 0.1) {
      const size = need(Math.max(0, k), tight);
      const [w, d] = [size.w + 2 * WALL.outer, size.d + 2 * WALL.outer + porch];
      const sideways = !(w <= plotW && d <= plotD);
      if (sideways && !(d <= plotW && w <= plotD)) continue;
      const least = need(0, tight);
      const [freeW, freeD] = sideways ? [plotD, plotW] : [plotW, plotD];
      const walls = 2 * WALL.outer;
      const limits: House['limits'] = {
        w: [least.w + walls, Math.max(w, Math.floor(Math.min(freeW, need(1, tight).w * 1.5 + walls) / 100) * 100)],
        d: [2 * DEPTH[1] + size.corridor + 2 * WALL.middle + walls, Math.max(d - porch, Math.floor(Math.min(freeD - porch, 2 * DEEPEST + size.corridor + 2 * WALL.middle + walls) / 100) * 100)],
      };
      if (input.size) {
        const [own, deep] = [clamp(input.size.w, limits.w), clamp(input.size.d, limits.d)];
        size.w = round(own - walls);
        size.depth = round((deep - walls - size.corridor - 2 * WALL.middle) / 2);
        size.d = 2 * size.depth + size.corridor + 2 * WALL.middle;
      }
      return { rows, size, porch, setback, sideways, tight, limits };
    }
  }
  return null;
}

/** Clear widths of one row that fill the house exactly. */
function widths(row: Plan[], total: number, depth: number, tight: boolean, wide?: HouseInput['wide']): number[] {
  const least = (use: RoomUse) => (tight && use === 'bathroom' ? TIGHT_BATHROOM : WIDTHS[use][1]);
  const free = total - WALL.part * (row.length - 1);
  // Every wall of the row was set by hand: nothing is left to share.
  const set = row.map(([id]) => wide?.[id] ?? 0);
  if (sum(set) === free && row.every(([, , use], i) => (set[i] ?? 0) >= least(use))) return set;
  // Bathrooms, halls and stairs keep their size; the rest share what is left by their usual proportions.
  const fixed = sum(row.map(([, , use]) => (WIDTHS[use][2] ? 0 : WIDTHS[use][0])));
  const share = sum(row.map(([, , use]) => (WIDTHS[use][2] ? WIDTHS[use][0] : 0)));
  const shrink = Math.min(1, free / sum(row.map(([, , use]) => WIDTHS[use][0])));
  const list = row.map(([, , use]) => {
    const [usual, , grows] = WIDTHS[use];
    return round(
      grows
        ? ((free - (shrink < 1 ? sum(row.map(([, , u]) => (WIDTHS[u][2] ? 0 : least(u)))) : fixed)) * usual) / share
        : shrink < 1
          ? least(use)
          : usual,
    );
  });
  const last = row.findLastIndex(([, , use]) => WIDTHS[use][2]);
  list[last] = (list[last] ?? 0) + free - sum(list);
  // A small living room takes what it lacks from the rooms beside it that have the most to spare.
  row.forEach(([, , use], i) => {
    if (use !== 'living') return;
    const lacks = () => Math.ceil(LEAST_LIVING / depth / 10) * 10 - (list[i] ?? 0);
    const spare = (k: number) => Math.max(0, (list[k] ?? 0) - least(row[k]?.[2] ?? 'living'));
    const others = row.flatMap(([, , u], k) => (WIDTHS[u][2] && u !== 'living' ? [k] : []));
    for (const k of others.sort((a, c) => spare(c) - spare(a))) {
      const part = Math.min(Math.max(0, lacks()), spare(k));
      list[k] = (list[k] ?? 0) - part;
      list[i] = (list[i] ?? 0) + part;
    }
  });
  // The width a customer asked for is taken from, or given to, the other rooms of the row that may change.
  row.forEach(([id, , use], i) => {
    const asked = wide?.[id];
    if (!asked || !WIDTHS[use][2]) return;
    const others = row.flatMap(([other, , u], k) => (k !== i && WIDTHS[u][2] && !wide?.[other] ? [k] : []));
    const rest = others.length ? others : row.flatMap(([, , u], k) => (k !== i && WIDTHS[u][2] ? [k] : []));
    const spare = sum(rest.map((k) => Math.max(0, (list[k] ?? 0) - least(row[k]?.[2] ?? 'living'))));
    if (!rest.length) return;
    let more = Math.min(spare, round(Math.max(least(use), asked)) - (list[i] ?? 0));
    list[i] = (list[i] ?? 0) + more;
    for (const [n, k] of rest.entries()) {
      const own = Math.max(0, (list[k] ?? 0) - least(row[k]?.[2] ?? 'living'));
      const part = n === rest.length - 1 ? more : more > 0 ? Math.min(own, more, round((more * own) / Math.max(1, spare))) : round(more / (rest.length - n));
      list[k] = (list[k] ?? 0) - part;
      more -= part;
    }
  });
  return list;
}

const SPLIT_NAMES = { bedroom: 'Yotoqxona', living: 'Dam olish xonasi', office: 'Ish xonasi', storage: 'Omborxona' } as const;
const DRESSING = 'Kiyinish xonasi';
/** The id of the room that a wall across `id` makes. */
export const partOf = (id: string) => `${id}q`;
export const leastWidth = (use: RoomUse): number => WIDTHS[use][1];
/** Walls the customer has put across rooms; without any, a bedroom much wider than needed gives a part to a store room. */
function withParts(plans: Plan[], list: number[], level: number, split: HouseInput['split']): [Plan, number][] {
  return plans.flatMap((plan, i): [Plan, number][] => {
    const width = list[i] ?? 0;
    const [id, , use] = plan;
    const own = split?.[id];
    if (own) {
      const most = width - WALL.part - WIDTHS[own.use][1];
      if (use === 'stairs' || use === 'bathroom' || most < WIDTHS[use][1]) return [[plan, width]];
      const at = round(clamp(own.at, [WIDTHS[use][1], most]));
      return [
        [plan, at],
        [[partOf(id), own.use === 'storage' && level ? DRESSING : SPLIT_NAMES[own.use], own.use], width - WALL.part - at],
      ];
    }
    if (use !== 'bedroom' || width < 5800 || own === false) return [[plan, width]];
    const storage = Math.min(2400, round((width - WALL.part) * 0.36));
    return [
      [plan, width - WALL.part - storage],
      [[partOf(id), level ? DRESSING : SPLIT_NAMES.storage, 'storage'], storage],
    ];
  });
}

/** Places things in a room by its corridor side: `along` from the left wall, `deep` from the corridor wall. */
function furnish(room: HouseSpace, upper: boolean, input: HouseInput, place: number, mirrored: boolean): HouseItem[] {
  const { id, use, x, y, w, d } = room;
  const rug = lookOf(input, room).rug !== 'yoq';
  const items: HouseItem[] = [];
  const put = (type: string, along: number, deep: number, iw: number, id_: number, turn: HouseItem['turn']) => {
    items.push({
      id: `${id}-${type}-${items.length}`,
      type,
      x: Math.round(mirrored ? x + w - along : x + along),
      y: Math.round(upper ? y + d - deep : y + deep),
      w: iw,
      d: id_,
      turn: mirrored && turn % 180 ? ((360 - turn) as HouseItem['turn']) : turn,
    });
  };
  /** Back to the outer wall. */
  const far: HouseItem['turn'] = upper ? 0 : 180;
  const near: HouseItem['turn'] = upper ? 180 : 0;
  // Along the corridor wall the door takes 150…1050 mm and as much of the depth: nothing stands there.
  if (use === 'bedroom') {
    const middle = place === 1 ? Math.max(2200, d * 0.6) : place === 2 ? 1500 : d * 0.55;
    const side = place === 1 ? 0 : w;
    const [away, turn] = place === 1 ? [1, 270 as const] : [-1, 90 as const];
    if (rug) put('rug', side + away * 1500, middle, 2400, 1700, turn);
    put('bed', side + away * 1000, middle, 1600, 2000, turn);
    put('nightstand', side + away * 225, middle - 1050, 450, 450, turn);
    put('nightstand', side + away * 225, middle + 1050, 450, 450, turn);
    if (place === 0) put('wardrobe', 300, d - 1000, 1800, 600, 270);
    if (place === 1) {
      put('wardrobe', w - 300, 1000, 1800, 600, 90);
      put('tvstand', w - 200, d - 1050, 1200, 400, 90);
      put('tv', w - 200, d - 1050, 1000, 80, 90);
    }
    if (place === 2) {
      put('wardrobe', 300, 1900, 1800, 600, 270);
      put('desk', w - 1100, d - 300, 1200, 600, far);
      put('officechair', w - 1100, d - 850, 600, 600, near);
    }
  }
  if (use === 'living' && place < 2) {
    const middle = d * 0.6;
    const [side, away] = place ? [0, 1] : [w, -1];
    const [turn, across] = place ? ([270, 90] as const) : ([90, 270] as const);
    if (rug) put('rug', w / 2 - away * 200, middle, 2400, 1700, 90);
    put('sofa', side + away * 450, middle, 2200, 880, turn);
    put('coffeetable', side + away * 1550, middle, 1100, 600, 90);
    put('tvstand', w - side - away * 200, middle, 1600, 400, across);
    put('tv', w - side - away * 200, middle, 1230, 80, across);
  }
  if (use === 'living' && place === 2) {
    // The way guests are received at home: soft mats along three walls and a low table in the middle.
    if (rug) put('rug', w / 2, d * 0.5, Math.min(w - 700, 4200), 2600, 0);
    put('korpacha', w / 2, d - 350, w - 160, 700, far);
    put('korpacha', w - 350, (d - 550) / 2, d - 950, 700, 90);
    put('korpacha', 350, (d + 250) / 2, d - 1750, 700, 270);
    put('xontaxta', w / 2, d * 0.5, Math.min(2000, w - 2400), 900, 0);
    put('tv', (w + 400) / 2, 40, 1230, 80, near);
  }
  if (use === 'kitchen') {
    const seats = (cx: number, cy: number, turned: boolean) => {
      put('table', cx, cy, 1200, 800, turned ? 90 : 0);
      for (const side of [-300, 300])
        for (const [away, turn] of turned ? ([[-600, 270], [600, 90]] as const) : ([[-600, near], [600, far]] as const))
          put('chair', cx + (turned ? away : side), cy + (turned ? side : away), 450, 450, turn);
    };
    if (place === 1) {
      const counter = d - 800;
      put('counter', w - 300, d - counter / 2, counter, 600, 90);
      put('fridge', w - 350, 400, 700, 700, 90);
      seats(900, d * 0.62, true);
    } else {
      const counter = w - 750;
      put('counter', place ? w - counter / 2 : counter / 2, d - 300, counter, 600, far);
      put('fridge', place ? 360 : w - 360, d - 350, 700, 700, far);
      if (place) {
        const cy = d * 0.4;
        put('table', w - 420, cy, 1200, 800, 90);
        for (const side of [-300, 300]) put('chair', w - 1020, cy + side, 450, 450, 270);
        put('chair', w - 420, cy - 840, 450, 450, near);
        put('chair', w - 420, cy + 840, 450, 450, far);
      } else seats(w - 1150, d * 0.4, false);
    }
  }
  if (use === 'office') {
    if (place === 2) {
      put('desk', w - 300, d * 0.55, 1400, 600, 90);
      put('officechair', w - 950, d * 0.55, 650, 650, 270);
      put('bookshelf', 170, d - 1000, 1200, 300, 270);
    } else {
      const shift = place ? -300 : 300;
      put('desk', w / 2 + shift, d - 350, 1400, 600, far);
      put('officechair', w / 2 + shift, d - 1000, 650, 650, near);
      put('bookshelf', place ? 170 : w - 170, place ? d - 1700 : d * 0.4, 1200, 300, place ? 270 : 90);
    }
  }
  if (use === 'bathroom') {
    if (place === 1) {
      put('bathtub', w / 2, d - 375, 1700, 750, far);
      put('toilet', w - 350, d - 1350, 400, 700, 90);
      put('vanity', w - 225, d - 2250, 600, 450, 90);
      put('washer', 300, d - 1200, 600, 600, 270);
    } else {
      const [side, away, turn] = place ? ([0, 1, 270] as const) : ([w, -1, 90] as const);
      put('shower', side + away * 450, d - 450, 900, 900, far);
      put('toilet', side + away * 350, d - 1500, 400, 700, turn);
      put('vanity', side + away * 225, d - 2400, 600, 450, turn);
      put('washer', w - side - away * 300, d - 300, 600, 600, far);
    }
  }
  if (use === 'storage') {
    if (room.name === DRESSING) put('wardrobe', w - 300, d * 0.55, 1800, 600, 90);
    else put('bookshelf', w - 170, d * 0.55, 1200, 300, 90);
  }
  if (id === 'kirish') put('shoecab', w - 180, d * 0.45, 1000, 350, 90);
  if (id === 'zina') {
    const deep = STAIR.landing + (tallOf(input.ceiling ?? CEILING).perFlight - 1) * STAIR.going;
    put('stair-u', w / 2, d - deep / 2, 2 * STAIR.width + STAIR.gap, deep, far);
  }
  return items;
}

/** Whole steps of 300 mm: fewer kinds of windows to order. A deep room needs more: an eighth of its floor. */
const windowOf = (w: number, d: number) => {
  const usual = Math.min(2100, Math.max(1200, Math.round((w * 0.42) / 300) * 300));
  return Math.max(usual, Math.min(3000, Math.floor((w - 600) / 300) * 300, Math.ceil((w * d) / 8 / 1500 / 300) * 300));
};

const spanOf = (t: Pick<HouseItem, 'w' | 'd' | 'turn'>) => (t.turn % 180 ? [t.d, t.w] : [t.w, t.d]) as [number, number];
type Spot = Pick<HouseItem, 'type' | 'x' | 'y' | 'w' | 'd' | 'turn'>;
export const overlap = (a: Spot, b: Spot, slack = 60): boolean => {
  const [[aw, ad], [bw, bd]] = [spanOf(a), spanOf(b)];
  return Math.abs(a.x - b.x) < (aw + bw) / 2 - slack && Math.abs(a.y - b.y) < (ad + bd) / 2 - slack;
};
/** Where a door swings, on the inside of the room: nothing may stand there. */
function inDoorway(room: HouseSpace, gaps: HouseGap[], t: Spot): boolean {
  if (t.type === 'rug') return false;
  const [w, d] = spanOf(t);
  return gaps.some((g) => {
    if (g.kind === 'window') return false;
    const top = g.y < room.y + room.d / 2;
    return Math.abs(t.x - g.x) < (w + g.width) / 2 && (top ? t.y - d / 2 < room.y + g.width : t.y + d / 2 > room.y + room.d - g.width);
  });
}
/** Inside the room and out of the way of its doors. */
export function mayStand(room: HouseSpace, gaps: HouseGap[], t: Spot): boolean {
  const [w, d] = spanOf(t);
  return t.x - w / 2 >= room.x - 1 && t.x + w / 2 <= room.x + room.w + 1 && t.y - d / 2 >= room.y - 1 && t.y + d / 2 <= room.y + room.d + 1 && !inDoorway(room, gaps, t);
}
/** These go together with the bigger thing they belong to. */
const WITH: Record<string, string> = { table: 'chair', bed: 'nightstand', tvstand: 'tv', desk: 'officechair' };

/** A plant and an armchair where a corner is free: a room with bare corners looks unfinished. */
function corners(room: HouseSpace, gaps: HouseGap[], items: HouseItem[], input: HouseInput): HouseItem[] {
  const wanted = room.use === 'living' ? (['armchair', 'plant'] as const) : room.use === 'bedroom' ? (['plant'] as const) : [];
  const found: HouseItem[] = [];
  const guests = items.some((t) => t.type === 'korpacha');
  for (const type of wanted) {
    if (type === 'armchair' && guests) continue;
    const { w, d } = PIECES[type];
    const [a, b] = [w / 2 + 80, d / 2 + 80];
    const model = modelOf(input, type);
    for (const [x, y, turn] of [
      [room.x + a, room.y + room.d - b, 270],
      [room.x + room.w - a, room.y + room.d - b, 90],
      [room.x + a, room.y + b, 270],
      [room.x + room.w - a, room.y + b, 90],
    ] as const) {
      const spot: HouseItem = { id: `${room.id}-${type}-b`, type, x: Math.round(x), y: Math.round(y), w, d, turn, ...(model && { model }) };
      // One must still be able to walk past it.
      const wide = { ...spot, w: w + 200, d: d + 200 };
      if (!mayStand(room, gaps, spot) || [...items, ...found].some((t) => t.type !== 'rug' && overlap(t, wide, 0))) continue;
      found.push(spot);
      break;
    }
  }
  return found;
}

/** The furniture of a room: an arrangement that leaves the doors free, then what the customer has moved, changed or added. */
function arranged(room: HouseSpace, upper: boolean, gaps: HouseGap[], input: HouseInput): HouseItem[] {
  const { place = 0, pieces = {} } = input.look?.rooms?.[room.id] ?? {};
  const door = gaps.find((g) => g.kind === 'door');
  const mirrored = !!door && door.x > room.x + room.w / 2;
  const tries = [place, ...[0, 1, 2].filter((p) => p !== place)].flatMap((p) => [furnish(room, upper, input, p, mirrored), ...(p === place ? [furnish(room, upper, input, p, !mirrored)] : [])]);
  const free = tries.find((list) => !list.some((t) => inDoorway(room, gaps, t))) ?? tries[0]!.filter((t) => !inDoorway(room, gaps, t));
  const items = free.map((t): HouseItem => {
    const model = modelOf(input, t.type);
    return { ...t, ...(model && { model }) };
  });
  items.push(...corners(room, gaps, items, input));
  const own = (key: string) => items.findIndex((t) => t.id === `${room.id}-${key}`);
  for (const [key, choice] of Object.entries(pieces)) {
    const { type, x, y, turn, off, soft, wood, model } = choice;
    const ready = readyOf(choice.ready);
    const paint = { ...(soft && { soft }), ...(wood && { wood }), ...(model && { model }) };
    const at = own(key);
    const was = items[at];
    if (was) {
      if (off && !FIXED.has(was.type)) {
        items.splice(at, 1);
        // A television does not hang over an empty place.
        const lost = WITH[was.type];
        if (lost && lost !== 'officechair') for (const t of items.filter((t) => t.type === lost && !pieces[t.id.slice(room.id.length + 1)] && Math.hypot(t.x - was.x, t.y - was.y) < 1500)) items.splice(items.indexOf(t), 1);
        continue;
      }
      let next: HouseItem = { ...was, ...paint };
      if (!FIXED.has(was.type) && (x !== undefined || y !== undefined || turn !== undefined)) {
        const size = ready?.type === was.type ? { ready: ready.id, w: ready.w, d: ready.d } : {};
        const moved: HouseItem = { ...next, ...size, x: x === undefined ? was.x : room.x + x, y: y === undefined ? was.y : room.y + y, turn: turn ?? was.turn };
        if (mayStand(room, gaps, moved)) {
          next = moved;
          const round = ((moved.turn - was.turn) * Math.PI) / 180;
          items.forEach((t, i) => {
            if (t.type !== WITH[was.type] || pieces[t.id.slice(room.id.length + 1)]?.x !== undefined || Math.hypot(t.x - was.x, t.y - was.y) > 1500) return;
            const [dx, dy] = [t.x - was.x, t.y - was.y];
            const same = {
              ...t,
              x: Math.round(moved.x + dx * Math.cos(round) - dy * Math.sin(round)),
              y: Math.round(moved.y + dx * Math.sin(round) + dy * Math.cos(round)),
              turn: ((t.turn + moved.turn - was.turn + 360) % 360) as HouseItem['turn'],
            };
            if (mayStand(room, gaps, same)) items[i] = same;
          });
        }
      }
      items[at] = next;
    } else if (type && !off && !FIXED.has(type) && x !== undefined && y !== undefined && key.startsWith('y')) {
      const { w, d } = ready?.type === type ? ready : PIECES[type];
      const shape = model ?? modelOf(input, type);
      const added: HouseItem = { id: `${room.id}-${key}`, type, x: room.x + x, y: room.y + y, w, d, turn: turn ?? 0, ...paint, ...(shape && { model: shape }), ...(ready?.type === type && { ready: ready.id }) };
      if (mayStand(room, gaps, added)) items.push(added);
    }
  }
  return items;
}
/** A door or a window where the customer wants it, inside its room; the second window only when it was asked for. */
function placed(gap: HouseGap, room: HouseSpace, input: HouseInput): HouseGap | null {
  const own = input.gaps?.[gap.id];
  if (!own) return gap;
  if (own.off && gap.kind === 'window') return null;
  const width = clamp(own.width ?? gap.width, widthRange(gap, room));
  const [a, b] = [room.x + 100 + width / 2, room.x + room.w - 100 - width / 2];
  return { ...gap, width, x: round(clamp(own.at === undefined ? gap.x : room.x + own.at, [a, b])) };
}
export const widthRange = (gap: Pick<HouseGap, 'kind'>, room: HouseSpace): [number, number] =>
  gap.kind === 'window' ? [600, Math.min(3000, Math.floor((room.w - 400) / 100) * 100)] : gap.kind === 'entry' ? [900, 1200] : [room.use === 'bathroom' || room.use === 'storage' ? 700 : 800, 1000];

/** Null: a house like this does not fit the plot, even with the smallest rooms. */
export function makeHouse(input: HouseInput): House | null {
  if (input.room) return roomAlone(input, input.room);
  const found = frame(input);
  if (!found) return null;
  const { rows, size, porch, setback, sideways, tight, limits } = found;
  const { w, d, depth, corridor } = size;
  const half = WALL.outer / 2;
  const lower = depth + corridor + 2 * WALL.middle;

  const floors = rows.map(([top, bottom], level): HouseFloor => {
    const rooms: HouseSpace[] = [];
    const items: HouseItem[] = [];
    const gaps: HouseGap[] = [];
    const cut = (room: HouseSpace, gap: HouseGap) => {
      const next = placed(gap, room, input);
      if (next) gaps.push(next);
    };
    const walls: HouseWall[] = [
      { id: 'shimol', x1: -half, y1: -half, x2: w + half, y2: -half, thickness: WALL.outer, outer: true },
      { id: 'sharq', x1: w + half, y1: -half, x2: w + half, y2: d + half, thickness: WALL.outer, outer: true },
      { id: 'janub', x1: -half, y1: d + half, x2: w + half, y2: d + half, thickness: WALL.outer, outer: true },
      { id: 'garb', x1: -half, y1: -half, x2: -half, y2: d + half, thickness: WALL.outer, outer: true },
    ];
    for (const [row, plans, y] of [
      ['yuqori', top, 0],
      ['quyi', bottom, lower],
    ] as const) {
      const upper = row === 'yuqori';
      const middle = upper ? depth + WALL.middle / 2 : lower - WALL.middle / 2;
      let x = 0;
      /** The corridor wall is one piece, but stairs stay open to the corridor. */
      let from = 0;
      const corridorWall = (to: number) => {
        if (to > from)
          walls.push({ id: `${row}-${from}`, x1: from, y1: middle, x2: to, y2: middle, thickness: WALL.middle, outer: false });
      };
      const spaces = withParts(plans, widths(plans, w, depth, tight, input.wide), level, input.split);
      spaces.forEach(([[id, name, use], width], i) => {
        const room: HouseSpace = { id, name, use, x, y, w: width, d: depth };
        rooms.push(room);
        const end = x + room.w;
        if (use === 'stairs') {
          corridorWall(x - (i ? WALL.part : 0));
          from = end + WALL.part;
        } else {
          const width = use === 'bathroom' ? 700 : use === 'storage' ? 800 : use === 'hallway' ? 1000 : 900;
          cut(room, {
            id: `${id}-eshik`,
            kind: 'door',
            wall: `${row}-${from}`,
            x: x + 150 + width / 2,
            y: middle,
            width,
            sill: 0,
            height: 2100,
            vertical: false,
            into: upper ? 'up' : 'down',
          });
        }
        if (id === 'kirish')
          cut(room, {
            id: 'kirish-tashqi',
            kind: 'entry',
            wall: 'janub',
            x: x + room.w / 2,
            y: d + half,
            width: 1000,
            sill: 0,
            height: 2100,
            vertical: false,
            into: 'up',
          });
        else {
          const small = use === 'bathroom' || use === 'storage';
          const width = small
            ? 600
            : use === 'stairs'
              ? 900
              : windowOf(room.w, room.d);
          // The landing of the stairs is half a storey up, so the window there stands above it.
          const landing = id === 'zina';
          cut(room, {
            id: `${id}-deraza`,
            kind: 'window',
            wall: upper ? 'shimol' : 'janub',
            x: round(x + room.w / 2),
            y: upper ? -half : d + half,
            width,
            sill: landing ? 1800 : small ? 1500 : 900,
            height: small || landing ? 600 : 1500,
            vertical: false,
          });
        }
        // One more window beside the first, only when the customer has put it.
        const more = input.gaps?.[`${id}-deraza2`];
        const first = gaps.find((g) => g.id === `${id}-deraza`);
        if (more && !more.off && first) {
          const second = placed({ ...first, id: `${id}-deraza2`, width: 900 }, room, input);
          if (second && Math.abs(second.x - first.x) >= (second.width + first.width) / 2 + 120) gaps.push(second);
        }
        items.push(...arranged(room, upper, gaps.filter((g) => g.id.startsWith(`${id}-`)), input));
        if (i < spaces.length - 1)
          walls.push({
            id: `${id}-devor`,
            x1: end + WALL.part / 2,
            y1: y,
            x2: end + WALL.part / 2,
            y2: y + depth,
            thickness: WALL.part,
            outer: false,
          });
        x = end + WALL.part;
      });
      corridorWall(w);
    }
    const middle = depth + WALL.middle + corridor / 2;
    const passage: HouseSpace = { id: level ? 'yolak2' : 'yolak', name: 'Yo‘lak', use: 'hallway', x: 0, y: depth + WALL.middle, w, d: corridor };
    rooms.push(passage);
    if (lookOf(input, passage).rug !== 'yoq')
      items.push({ id: `${passage.id}-rug-0`, type: 'rug', x: Math.round(w / 2), y: Math.round(middle), w: w - 1800, d: 800, turn: 0 });
    for (const [wall, x] of [
      ['garb', -half],
      ['sharq', w + half],
    ] as const)
      gaps.push({ id: `yolak-${wall}`, kind: 'window', wall, x, y: middle, width: 900, sill: 900, height: 1500, vertical: true });
    return { rooms, walls, gaps, items };
  });
  const outerD = d + 2 * WALL.outer;
  const { front } = input;
  const roof: House['roof'] =
    front === 'zamonaviy'
      ? { kind: 'flat', height: 600, eaves: 0 }
      : // About 22 degrees: the ridge is over the middle of the depth.
        { kind: front === 'gishtli' ? 'gable' : 'hip', height: round((outerD / 2 + EAVES) * 0.4), eaves: EAVES };
  return { input, tall: tallOf(input.ceiling ?? CEILING), w, d, outerW: w + 2 * WALL.outer, outerD, limits, setback, sideways, porch, roof, floors };
}

/** The answers for one room by itself. */
export const roomAnswers = (room: z.infer<typeof roomInput>, more: Pick<HouseInput, 'look' | 'ceiling' | 'gaps'> = {}): HouseInput => ({
  plotLength: 20,
  plotWidth: 20,
  storeys: 1,
  bedrooms: 2,
  front: 'zamonaviy',
  ...(more.look && { look: more.look }),
  ...(more.ceiling && { ceiling: more.ceiling }),
  ...(more.gaps && { gaps: more.gaps }),
  room,
});
/** One room by itself, for a customer who needs only that: a door on the corridor side, a window across from it. */
function roomAlone(input: HouseInput, { use, w, d }: z.infer<typeof roomInput>): House {
  const plan = { living: LIVING, bedroom: ['yotoq1', 'Yotoqxona', 'bedroom'] as Plan, kitchen: KITCHEN, office: ['ish', 'Ish xonasi', 'office'] as Plan }[use];
  const room: HouseSpace = { id: plan[0], name: plan[1], use, x: 0, y: 0, w, d };
  const half = WALL.outer / 2;
  const line = (id: string, x1: number, y1: number, x2: number, y2: number): HouseWall => ({ id, x1, y1, x2, y2, thickness: WALL.outer, outer: true });
  const gap = { x: 0, vertical: false, sill: 0 };
  const usual: HouseGap[] = [
    { ...gap, id: `${room.id}-eshik`, kind: 'door', wall: 'janub', x: 600, y: d + half, width: 900, height: 2100, into: 'up' },
    { ...gap, id: `${room.id}-deraza`, kind: 'window', wall: 'shimol', x: round(w / 2), y: -half, width: windowOf(w, d), sill: 900, height: 1500 },
  ];
  // A room where people live keeps its window.
  const gaps = usual.map((g) => placed(g, room, input) ?? g);
  return {
    input,
    tall: tallOf(input.ceiling ?? CEILING),
    w,
    d,
    outerW: w + 2 * WALL.outer,
    outerD: d + 2 * WALL.outer,
    limits: { w: [w + 2 * WALL.outer, w + 2 * WALL.outer], d: [d + 2 * WALL.outer, d + 2 * WALL.outer] },
    setback: SETBACK,
    sideways: false,
    porch: 0,
    roof: { kind: 'flat', height: 600, eaves: 0 },
    floors: [
      {
        rooms: [room],
        walls: [line('shimol', -half, -half, w + half, -half), line('sharq', w + half, -half, w + half, d + half), line('janub', -half, d + half, w + half, d + half), line('garb', -half, -half, -half, d + half)],
        gaps,
        items: arranged(room, true, gaps, input),
      },
    ],
  };
}

/** Square metres of all rooms, corridors included. */
export const livingArea = (house: House): number => sum(house.floors.flatMap((f) => f.rooms.map((r) => (r.w * r.d) / 1e6)));
export const plotSotix = ({ plotLength, plotWidth }: Pick<HouseInput, 'plotLength' | 'plotWidth'>) =>
  (plotLength * plotWidth) / 100;
