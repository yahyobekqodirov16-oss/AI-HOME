/**
 * Makes a first house plan from a few answers: plot size, storeys, bedrooms. Everything is in millimetres, y grows
 * towards the street, (0, 0) is the inner corner of the outer walls. The same numbers go to the 2D drawing, the
 * front view and the 3D editor, so they cannot differ. It is a layout for a talk with an architect: wall thickness is
 * the usual one for brick, not a structural calculation.
 */
import { WALL } from './wall.js';
import { CAR_BODIES, CAR_COLOURS } from './car-shape.js';
import { THING_KINDS } from './yard-things.js';
import { z } from 'zod';
import { FIXED, PIECES, lookInput, lookOf, modelOf, type ModelId } from './house-look.js';
import { readyOf } from './ready-models.js';
import { freeNotches, outerWalls, roofed, type Notch } from './house-shape.js';
import { FREE_LEAST, FREE_REACH, FREE_SIDES, NoPlan, freeInput, freeShape, normal, type Contact, type FreeSpace, type Span } from './free-plan.js';
import { outsideInput, slopeOf, type OutsideWish, type RoofKind } from './outside-look.js';
import { SETBACK, cornersInput, cornersOf, cornersProblem, groundOf, isOwnShape, placeOf } from './plot-shape.js';
import { entranceInput, fenceInput } from './fence-look.js';
import { MOST_ROOF, isFreeRoof, roofShape } from './roof-shape.js';

export { WALL };
/** Clear height of a room where nothing else was chosen: the least that the norm for homes allows (SHNQ 2.08.01-24, clause 38). */
export const CEILING = 2700;
/** The rows of brick are 75 mm, so a height is chosen in steps of two rows. Above 2.7 m the inner bearing walls need
 * concrete cores, above 3.3 m the seismic norm wants them thicker too (ShNQ 2.01.03-26, clauses 218 and 219). */
export const CEILINGS = { least: CEILING, most: 3300, step: 150 } as const;
export const SLAB = 300;
/** Free between the house and the edge of the plot: ShNQ 2.07.01-23, clause 100. */
export { SETBACK };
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

/** What a front is made of: its roof, a veranda, the finish of the walls, frames around the openings. */
export interface FrontStyle {
  id: string;
  name: string;
  roof: RoofKind;
  porch: boolean;
  facade: 'boyoq' | 'gisht' | 'tosh' | 'yogoch';
  frames: 'yoq' | 'oddiy' | 'boy';
}
export const FRONTS = [
  { id: 'zamonaviy', name: 'Zamonaviy', roof: 'flat', porch: false, facade: 'boyoq', frames: 'yoq' },
  { id: 'milliy', name: 'Milliy, ayvonli', roof: 'hip', porch: true, facade: 'boyoq', frames: 'yoq' },
  { id: 'klassik', name: 'Klassik', roof: 'hip', porch: false, facade: 'boyoq', frames: 'boy' },
  { id: 'gishtli', name: 'G‘ishtli', roof: 'gable', porch: false, facade: 'gisht', frames: 'oddiy' },
  { id: 'minimal', name: 'Minimalizm', roof: 'flat', porch: false, facade: 'boyoq', frames: 'yoq' },
  { id: 'hitek', name: 'Hay-tek', roof: 'flat', porch: false, facade: 'boyoq', frames: 'yoq' },
  { id: 'loft', name: 'Loft', roof: 'flat', porch: false, facade: 'gisht', frames: 'yoq' },
  { id: 'travertin', name: 'Travertin tosh', roof: 'flat', porch: false, facade: 'tosh', frames: 'oddiy' },
  { id: 'sharqona', name: 'Sharqona, ayvonli', roof: 'hip', porch: true, facade: 'boyoq', frames: 'oddiy' },
  { id: 'ortayer', name: 'O‘rta yer dengizi', roof: 'hip', porch: false, facade: 'boyoq', frames: 'oddiy' },
  { id: 'skandinav', name: 'Skandinav', roof: 'gable', porch: false, facade: 'boyoq', frames: 'yoq' },
  { id: 'barn', name: 'Barnhaus, yog‘och', roof: 'gable', porch: false, facade: 'yogoch', frames: 'yoq' },
] as const satisfies readonly FrontStyle[];
/** The style with what the customer has changed in it. */
export function frontOf(house: { input: { front: FrontId; outside?: OutsideWish | undefined } }): FrontStyle {
  const style: FrontStyle = FRONTS.find((f) => f.id === house.input.front) ?? FRONTS[0];
  const own = house.input.outside;
  if (!own) return style;
  return { ...style, roof: own.roof?.kind ?? style.roof, porch: own.porch === undefined ? style.porch : own.porch !== false, facade: own.walls?.hamma?.finish ?? style.facade, frames: own.frames ?? style.frames };
}

/** The outline of the house. The notch is always on the yard side, `ong` and `chap` as seen on the plan. */
export const SHAPES = [
  { id: 'togri', name: 'To‘rtburchak' },
  { id: 'l-ong', name: 'L, o‘ngi ochiq' },
  { id: 'l-chap', name: 'L, chapi ochiq' },
  { id: 'u', name: 'U shakl' },
  { id: 't', name: 'T shakl' },
] as const;
export type ShapeId = (typeof SHAPES)[number]['id'];
/** Least width of a notch, outside: a table and a way beside it, or a flower bed on each side of a T. */
const NOTCH = { togri: 0, 'l-ong': 2400, 'l-chap': 2400, u: 2700, t: 1800 } as const satisfies Record<ShapeId, number>;
export const STREET_SIDES = [
  { id: 'janub', name: 'Janub' },
  { id: 'shimol', name: 'Shimol' },
  { id: 'sharq', name: 'Sharq' },
  { id: 'garb', name: 'G‘arb' },
] as const;
export type StreetSide = (typeof STREET_SIDES)[number]['id'];
export type FrontId = (typeof FRONTS)[number]['id'];

/** Rooms the customer has put together: the template is only where they started. */
const ROOM_ID = /^(?!yolak)[a-z]{1,10}\d{0,2}(?<!q)$/;
export const PLANNED_USES = ['bedroom', 'living', 'kitchen', 'bathroom', 'office', 'storage', 'hallway', 'stairs'] as const;
const plannedRoom = z.object({ id: z.string().regex(ROOM_ID), use: z.enum(PLANNED_USES), name: z.string().trim().min(1).max(24) });
export type PlannedRoom = z.infer<typeof plannedRoom>;
export const MOST_ROOMS = 6;
const plannedRow = z.array(plannedRoom).min(1).max(MOST_ROOMS);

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
  /** The plot in a shape of its own: its corners one after another. */
  corners: cornersInput.optional(),
  /** The fence: every side of the plot by itself, or the whole. */
  fence: fenceInput.optional(),
  entrance: entranceInput.optional(),
  /** False: not wanted. Without a place the program finds one. */
  things: z.partialRecord(z.enum(THING_KINDS), z.union([z.literal(false), z.object({ x: onPlot, y: onPlot, w: onPlot, d: onPlot, turn: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]) }).partial()])).optional(),
  /** The cars of the family; without a word one white sedan stands there. */
  cars: z.array(z.object({ body: z.enum(CAR_BODIES), colour: z.enum(CAR_COLOURS) })).max(3).optional(),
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
  /** The outline of the house. Not said: a rectangle. */
  shape: z.enum(SHAPES.map((x) => x.id)).optional(),
  /** Millimetres: width of the notch of that outline, outside. What cannot be is brought to the nearest that can. */
  notch: z.number().int().min(1000).max(20_000).optional(),
  /** The customer has turned the house a quarter: its long side goes into the plot. */
  turned: z.boolean().optional(),
  /** Millimetres: in a U and a T, clear width of the part or of the notch on the left, so that it can stand anywhere. */
  notchAt: z.number().int().min(1000).max(40_000).optional(),
  /** Millimetres: clear depth of the rooms towards the yard; those towards the street get the rest. */
  back: z.number().int().min(3000).max(6000).optional(),
  /** Rooms of every storey from left to right, towards the yard and towards the street. Not said: those of `plan`. */
  rooms: z.array(z.object({ top: plannedRow, bottom: plannedRow })).min(1).max(2).optional(),
  /** Which rooms are where. Not said: the first one. */
  plan: z.enum(PLANS.map((p) => p.id)).optional(),
  /** Millimetres: widths of rooms the customer has set. What cannot be is brought to the nearest that can. */
  wide: z.record(z.string().max(20), z.number().int().min(1000).max(30_000)).refine((r) => Object.keys(r).length <= 40).optional(),
  /** Millimetres from the floor to the ceiling, the same in every storey. */
  ceiling: z.number().int().min(CEILINGS.least).max(CEILINGS.most).refine((mm) => (mm - CEILINGS.least) % CEILINGS.step === 0).optional(),
  /** Millimetres over the outer walls: along the street and into the plot. What cannot be is brought to the nearest that can. */
  size: z.object({ w: z.number().int().min(5000).max(60_000), d: z.number().int().min(5000).max(60_000) }).optional(),
  /** Doors and windows the customer has moved, by their id: the middle from the left wall of the room, the width. `off`: none. */
  gaps: z
    .record(z.string().max(30), z.object({ at: z.number().int().min(0).max(30_000), width: z.number().int().min(500).max(3000), off: z.boolean(), side: z.enum(FREE_SIDES), sill: z.number().int().min(0).max(2100), height: z.number().int().min(450).max(2550), form: z.enum(['togri', 'ark']) }).partial())
    .refine((r) => Object.keys(r).length <= 60)
    .optional(),
  /** A wall across a room, by the room: the width that is left to it and what the other part becomes. False: no such wall. */
  split: z
    .record(z.string().max(20), z.union([z.literal(false), z.object({ at: z.number().int().min(1000).max(12_000), use: z.enum(['bedroom', 'living', 'office', 'storage']) })]))
    .refine((r) => Object.keys(r).length <= 20)
    .optional(),
  /** Every room by itself, in a place and of a size of its own: then the outline and the walls come from them, and all that is said about rows is not asked. */
  free: freeInput.optional(),
  look: lookInput.optional(),
  /** What is changed in the style of the outside: roof, walls, colours, veranda. */
  outside: outsideInput.optional(),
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
  /** The top of the window is an arch inside the same opening. */
  arch?: boolean;
  /** The way a door opens: into the room, seen on the drawing. */
  into?: 'up' | 'down' | 'left' | 'right';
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
  /** [smallest, largest] clear depth of the rooms towards the yard. */
  backLimits?: [number, number];
  /** Free places inside that rectangle, for a house that is not one: see house-shape.ts. */
  notches: Notch[];
  /** [smallest, largest] width of a notch, when there is one. */
  notchLimits?: [number, number];
  /** Corners of a house whose rooms the customer has put where they wanted, by its outer faces; the other ones are made of two rows. */
  ring?: [number, number][];
  /** Its inner walls that carry. */
  spans?: Span[];
  /** Really kept free at the edge of the plot: SETBACK, or less on a narrow plot. */
  setback: number;
  /** The house stands sideways: its long side goes into the plot. */
  sideways: boolean;
  /** Depth of the veranda along the front, 0 when there is none. */
  porch: number;
  /** `free`: shaped by the customer, so it is put together by shared/roof-shape.ts. */
  roof: { kind: RoofKind; height: number; eaves: number; slope: number; free?: boolean };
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
  if (input.rooms && roomsFit(input.rooms, input.storeys)) return input.rooms.map((f) => [f.top, f.bottom].map((row) => row.map((x): Plan => [x.id, x.name, x.use])) as [Plan[], Plan[]]);
  const plan = input.plan ?? 'kocha';
  const rows = plan.startsWith('hovli') ? yardProgram(input) : streetProgram(input);
  return plan.endsWith('teskari') ? rows.map(([a, b]) => [[...a].reverse(), [...b].reverse()]) : rows;
}
export type RoomPlan = NonNullable<HouseInput['rooms']>;
/** One entrance towards the street, and stairs that stand over each other at the same end of the house. */
export function roomsFit(rooms: RoomPlan, storeys: number): boolean {
  const all = rooms.flatMap((f) => [...f.top, ...f.bottom]);
  const ends = rooms.map((f) => (f.top.at(0)?.use === 'stairs' ? 'first' : f.top.at(-1)?.use === 'stairs' ? 'last' : ''));
  const flights = all.filter((x) => x.use === 'stairs');
  return (
    rooms.length === storeys &&
    new Set(all.map((x) => x.id)).size === all.length &&
    all.filter((x) => x.id === 'kirish').length === 1 &&
    rooms[0]!.bottom.some((x) => x.id === 'kirish' && x.use === 'hallway') &&
    flights.length === (storeys === 2 ? 2 : 0) &&
    (storeys === 1 || (ends[0] === ends[1] && ends[0] !== '' && rooms[0]!.top.some((x) => x.id === 'zina') && rooms[1]!.top.some((x) => x.id === 'zina2') && rooms.every((f) => f.top.length > 1)))
  );
}
/** The rooms as they are now, to change them. */
export const roomPlan = (input: HouseInput): RoomPlan =>
  program(input).map(([top, bottom]) => {
    const row = (list: Plan[]) => list.map(([id, name, use]): PlannedRoom => ({ id, name, use }));
    return { top: row(top), bottom: row(bottom) };
  });
export const bedroomCount = (input: HouseInput): number => input.free ? input.free.rooms.filter((r) => r.use === 'bedroom').length : program(input).flat(2).filter(([, , use]) => use === 'bedroom').length;
const bath = (n?: number): Plan => [`hammom${n ?? ''}`, n ? `Hammom ${n}` : 'Hammom', 'bathroom'];
const STAIRS2: Plan = ['zina2', 'Zina', 'stairs'];
const REST: Plan = ['dam', 'Dam olish xonasi', 'living'];
const upperRooms = (bedrooms: number): Plan[] => (bedrooms === 4 ? [bed(3), bed(4)] : bedrooms === 3 ? [bed(3), REST] : [REST, ['ish', 'Ish xonasi', 'office']]);
const isPlain = (input: HouseInput) => (input.shape ?? 'togri') === 'togri';
function streetProgram(input: HouseInput): [Plan[], Plan[]][] {
  const { storeys, bedrooms } = input;
  if (storeys === 1 && !isPlain(input)) {
    // The row towards the yard is the shorter one, so the bathroom and the fourth bedroom go to the other side.
    const beds = Array.from({ length: Math.min(3, bedrooms) }, (_, i) => bed(i + 1));
    return [[beds, [LIVING, HALL, KITCHEN, bath(), ...(bedrooms === 4 ? [bed(4)] : [])]]];
  }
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
function yardProgram(input: HouseInput): [Plan[], Plan[]][] {
  const { storeys, bedrooms } = input;
  if (storeys === 1 && !isPlain(input) && bedrooms < 4) return [[[LIVING, KITCHEN], [bed(1), HALL, bath(), bed(2), ...(bedrooms === 3 ? [bed(3)] : [])]]];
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

function frame(input: HouseInput): Frame | null {
  const rows = program(input);
  // A U needs a room on each side of its notch.
  const shape = input.shape === 'u' && rows.some(([top]) => top.length < 2) ? 'togri' : (input.shape ?? 'togri');
  const rowWidth = (row: Plan[], k: number, tight: boolean) =>
    round(sum(row.map(([, , use]) => (tight && use === 'bathroom' ? TIGHT_BATHROOM : mix(WIDTHS[use], k)))) + WALL.part * (row.length - 1));
  /** What the row towards the yard gives to notches of this width. In a U two outer walls take the place of a partition. */
  const lost = (notch: number) => (shape === 'togri' ? 0 : shape === 't' ? 2 * notch : shape === 'u' ? notch + 2 * WALL.outer - WALL.part : notch);
  const need = (k: number, tight: boolean) => {
    const w = Math.max(...rows.map(([top, bottom]) => Math.max(rowWidth(top, k, tight) + lost(NOTCH[shape]), rowWidth(bottom, k, tight))));
    const depth = round(mix(DEPTH, k));
    const corridor = round(mix(CORRIDOR, k));
    return { w, depth, deep: depth, corridor, d: 2 * depth + corridor + 2 * WALL.middle };
  };
  const porch = frontOf({ input }).porch ? (input.outside?.porch ? input.outside.porch.depth : PORCH) : 0;
  for (const [setback, tight] of [
    [SETBACK, false],
    [LEAST_SETBACK, false],
    [LEAST_SETBACK, true],
  ] as const) {
    const [plotW, plotD] = [input.plotWidth * 1000 - 2 * setback, input.plotLength * 1000 - 2 * setback];
    for (let k = 1; k >= -0.001; k -= 0.1) {
      const size = need(Math.max(0, k), tight);
      const [w, d] = [size.w + 2 * WALL.outer, size.d + 2 * WALL.outer + porch];
      const [along, across] = [w <= plotW && d <= plotD, d <= plotW && w <= plotD];
      if (!along && !across) continue;
      const sideways = across && (!along || input.turned === true);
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
        size.deep = size.depth;
        size.d = 2 * size.depth + size.corridor + 2 * WALL.middle;
      }
      const both = 2 * size.depth;
      const backLimits: [number, number] = [Math.max(DEPTH[1], both - DEEPEST), Math.min(DEEPEST, both - DEPTH[1])];
      if (input.back) {
        size.depth = round(clamp(input.back, backLimits));
        size.deep = both - size.depth;
      }
      const top = (k: number) => Math.max(...rows.map(([row]) => rowWidth(row, k, tight)));
      const count = shape === 't' ? 2 : 1;
      const spare = (k: number) => Math.floor((size.w - top(k) - lost(0)) / count / 10) * 10;
      const notchLimits: [number, number] = [NOTCH[shape], Math.max(NOTCH[shape], spare(0))];
      const notch = shape === 'togri' ? 0 : round(clamp(input.notch ?? Math.min(spare(1), size.w * (shape === 't' ? 0.22 : 0.45)), notchLimits));
      const [comfort, small] = [(row: Plan[]) => rowWidth(row, 1, false), (row: Plan[]) => rowWidth(row, 0, tight)];
      const halves = shape === 'u' ? halvesOf(rows.map(([row]) => row), size.w - notch - 2 * WALL.outer, comfort, small, input.notchAt) : null;
      // The rooms of the storeys cannot stand on both sides of one notch.
      if (shape === 'u' && !halves) return frame({ ...input, shape: 'togri' });
      return { rows, size, porch, setback, sideways, tight, limits, backLimits, notchAt: input.notchAt, shape, notch, notchLimits, halves };
    }
  }
  return null;
}

interface Frame {
  rows: [Plan[], Plan[]][];
  size: { w: number; depth: number; deep: number; corridor: number; d: number };
  porch: number;
  setback: number;
  sideways: boolean;
  tight: boolean;
  limits: House['limits'];
  backLimits: [number, number];
  notchAt?: number;
  shape: NonNullable<HouseInput['shape']>;
  notch: number;
  notchLimits: [number, number];
  halves: { first: number; cuts: Map<Plan[], number> } | null;
}
/** The row towards the yard in pieces between the notches: its rooms, where a piece begins, its clear width. */
function pieces({ shape, notch, notchAt, size, halves }: Frame, row: Plan[]): { plans: Plan[]; x: number; w: number }[] {
  const o = WALL.outer;
  const left = shape === 't' ? round(clamp(notchAt ?? notch, [NOTCH.t, 2 * notch - NOTCH.t])) : shape === 'l-chap' ? notch : 0;
  if (shape !== 'u' || !halves) return [{ plans: row, x: left, w: size.w - (shape === 'togri' ? 0 : shape === 't' ? 2 * notch : notch) }];
  const { first, cuts } = halves;
  const cut = cuts.get(row) ?? 1;
  return [
    { plans: row.slice(0, cut), x: 0, w: first },
    { plans: row.slice(cut), x: first + 2 * o + notch, w: size.w - notch - 2 * o - first },
  ];
}
/** Where the notch of a U cuts the row of every storey: its walls stand over each other, so one width has to suit them all. */
function halvesOf(tops: Plan[][], total: number, comfort: (row: Plan[]) => number, least: (row: Plan[]) => number, at?: number): { first: number; cuts: Map<Plan[], number> } | null {
  const grows = (p: Plan[]) => p.some(([, , use]) => WIDTHS[use][2]);
  const ways = tops.map((row) =>
    row.slice(1).flatMap((_, i) => {
      const parts = [row.slice(0, i + 1), row.slice(i + 1)] as const;
      const [a, b] = [least(parts[0]), total - least(parts[1])];
      // Stairs alone fill no wing.
      if (a > b || parts.some((p) => p.every(([, , use]) => use === 'stairs'))) return [];
      const easy = total >= comfort(parts[0]) + comfort(parts[1]);
      const own = parts.map((p) => (easy ? comfort(p) : least(p))) as [number, number];
      const more = total - own[0] - own[1];
      const [one, two] = [grows(parts[0]), grows(parts[1])];
      // A part with only a bathroom and stairs does not grow.
      const usual = round(own[0] + (one ? (two ? (more * own[0]) / (own[0] + own[1]) : more) : two ? 0 : more / 2));
      return [{ cut: i + 1, a, b, usual: clamp(usual, [a, b]), off: Math.abs(comfort(parts[0]) - comfort(parts[1])) }];
    }),
  );
  const tries = ways.flat().flatMap((x) => [x.usual, x.a, x.b, ...(at === undefined ? [] : [clamp(at, [x.a, x.b])])]);
  let best: { cost: number; first: number; cuts: number[] } | null = null;
  for (const first of new Set(tries.map((x) => round(x)))) {
    const picked = ways.map((list) => list.filter((x) => first >= x.a && first <= x.b).sort((x, y) => x.off + Math.abs(x.usual - first) - y.off - Math.abs(y.usual - first))[0]);
    if (picked.some((x) => !x)) continue;
    const cost = at === undefined ? sum(picked.map((x) => x!.off + Math.abs(x!.usual - first))) : Math.abs(first - at);
    if (!best || cost < best.cost) best = { cost, first, cuts: picked.map((x) => x!.cut) };
  }
  return best && { first: best.first, cuts: new Map(tops.map((row, i) => [row, best!.cuts[i]!])) };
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
  // A row where nothing grows: what is over goes to a room that may be larger.
  if (last < 0) list[row.findLastIndex(([, , use]) => use !== 'stairs')]! += free - sum(list);
  if (last >= 0) list[last] = (list[last] ?? 0) + free - sum(list);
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
    if (g.vertical) return Math.abs(t.y - g.y) < (d + g.width) / 2 && (g.x < room.x + room.w / 2 ? t.x - w / 2 < room.x + g.width : t.x + w / 2 > room.x + room.w - g.width);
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

/** The same in a room with its door in the left or the right wall: everything is turned a quarter with it. */
function furnishAside(room: HouseSpace, left: boolean, input: HouseInput, place: number, mirrored: boolean): HouseItem[] {
  const list = furnish({ ...room, x: 0, y: 0, w: room.d, d: room.w }, true, input, place, mirrored);
  return list.map((t) => ({
    ...t,
    x: left ? room.x + room.w - t.y : room.x + t.y,
    y: left ? room.y + t.x : room.y + room.d - t.x,
    turn: ((t.turn + (left ? 90 : 270)) % 360) as HouseItem['turn'],
  }));
}
const HIGH: ReadonlySet<string> = new Set(['wardrobe', 'bookshelf', 'fridge']);
/** In a room of any size and with windows in any wall: the arrangement of which the most can stay. */
function bestOf(room: HouseSpace, gaps: HouseGap[], tries: HouseItem[][]): HouseItem[] {
  const dark = (t: HouseItem) => {
    const [w, d] = spanOf(t);
    return HIGH.has(t.type) && gaps.some((g) => g.kind === 'window' && (g.vertical ? Math.abs(g.x - t.x) < w / 2 + 500 && Math.abs(g.y - t.y) < (g.width + d) / 2 : Math.abs(g.y - t.y) < d / 2 + 500 && Math.abs(g.x - t.x) < (g.width + w) / 2));
  };
  const kept = tries.map((list) => {
    const stay: HouseItem[] = [];
    for (const t of list) {
      const small = t.type === 'chair' || t.type === 'tv' || t.type === 'officechair';
      const alone = ['rug', 'tv'].includes(t.type) || !stay.some((k) => k.type !== 'rug' && k.type !== 'tv' && overlap(k, t, small ? 160 : 40));
      if (FIXED.has(t.type) || (mayStand(room, gaps, t) && !dark(t) && alone)) stay.push(t);
    }
    // No chairs without their table, no night tables without the bed.
    return stay.filter((t) => Object.entries(WITH).every(([main, own]) => own !== t.type || stay.some((k) => k.type === main)));
  });
  return kept.reduce((best, list) => (list.length > best.length ? list : best));
}
/** The furniture of a room: an arrangement that leaves the doors free, then what the customer has moved, changed or added. */
function arranged(room: HouseSpace, upper: boolean, gaps: HouseGap[], input: HouseInput): HouseItem[] {
  const { place = 0, pieces = {} } = input.look?.rooms?.[room.id] ?? {};
  const door = gaps.find((g) => g.kind === 'door');
  const aside = door?.vertical === true;
  const mirrored = !!door && (aside ? door.y > room.y + room.d / 2 : door.x > room.x + room.w / 2);
  const make = (p: number, over: boolean) => (aside ? furnishAside(room, door!.x < room.x + room.w / 2, input, p, over) : furnish(room, upper, input, p, over));
  const tries = [place, ...[0, 1, 2].filter((p) => p !== place)].flatMap((p) => [make(p, mirrored), ...(p === place || input.free ? [make(p, !mirrored)] : [])]);
  const free = input.free ? bestOf(room, gaps, tries) : (tries.find((list) => !list.some((t) => inDoorway(room, gaps, t))) ?? tries[0]!.filter((t) => !inDoorway(room, gaps, t)));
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
  const next: HouseGap = { ...gap, width, x: round(clamp(own.at === undefined ? gap.x : room.x + own.at, [a, b])) };
  if (gap.kind !== 'window') return next;
  const highest = windowTop(input);
  const height = clamp(own.height ?? gap.height, [450, highest]);
  // The place under the window gives way to its height.
  const sill = clamp(own.sill ?? Math.min(gap.sill, highest - height), [0, highest - height]);
  return { ...next, height, sill, ...(own.form === 'ark' && { arch: true }) };
}
/** A window cannot go higher: over it lies the lintel, right under the ceiling belt. */
export const windowTop = (input: Pick<HouseInput, 'ceiling'>): number => (input.ceiling ?? CEILING) - 150;
/** How far the arch of a window comes down at its sides. */
export const archRise = (g: Pick<HouseGap, 'width' | 'height'>): number => Math.round(Math.min(g.width / 2, g.height * 0.45));
/** The arch as points from the left spring to the right one: along from the middle, up from its springs. */
export function archPoints(g: Pick<HouseGap, 'width' | 'height'>, n = 16): [number, number][] {
  const [half, rise] = [g.width / 2, archRise(g)];
  const r = (half * half + rise * rise) / (2 * rise);
  const turn = Math.asin(Math.min(1, half / r));
  const flat = rise >= half - 1 ? Math.PI / 2 : turn;
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = -flat + (2 * flat * i) / n;
    return [r * Math.sin(a), r * Math.cos(a) - (r - rise)];
  });
}
export const MOST_WINDOWS = 4;
export const widthRange = (gap: Pick<HouseGap, 'kind'>, room: HouseSpace): [number, number] =>
  gap.kind === 'window' ? [600, Math.min(3000, Math.floor((room.w - 400) / 100) * 100)] : gap.kind === 'entry' ? [900, 1200] : [room.use === 'bathroom' || room.use === 'storage' ? 700 : 800, 1000];

/** What is said of a house that cannot be built so, in words for the customer. */
export function freeProblem(input: HouseInput): string | null {
  try {
    return input.free && !freeBuilt(input) ? 'Uy bu yerga sig‘maydi' : null;
  } catch (e) {
    if (e instanceof NoPlan) return e.message;
    throw e;
  }
}
const SIDE_WALL = { orqa: false, old: false, chap: true, ong: true } as const;
const SMALL_DOOR = { bathroom: 700, storage: 800, hallway: 1000 } as Partial<Record<RoomUse, number>>;
/** Through which room one may come into another: the lower the better. */
const THROUGH: Partial<Record<RoomUse, number>> = { hallway: 0, living: 4, kitchen: 5, office: 7, bedroom: 9 };
/** A house whose rooms stand where the customer has put them. */
function freeBuilt(input: HouseInput): House | null {
  const list = normal(input.free!.rooms);
  const flights = list.filter((r) => r.use === 'stairs');
  const no = (why: string): never => {
    throw new NoPlan(why);
  };
  if (new Set(list.map((r) => r.id)).size !== list.length) no('Ikki xona bir xil nomlangan');
  if (list.some((r) => r.level >= input.storeys) || new Set(list.map((r) => r.level)).size !== input.storeys) no('Har qavatda xona bo‘lsin');
  if (!list.some((r) => r.id === 'kirish' && r.use === 'hallway' && r.level === 0)) no('Uyga kirish xonasi kerak');
  if (input.storeys === 2) {
    const [a, b] = [flights.find((r) => r.id === 'zina'), flights.find((r) => r.id === 'zina2')];
    if (flights.length !== 2 || !a || !b || a.x !== b.x || a.y !== b.y || a.w !== b.w || a.d !== b.d) no('Zina ikki qavatda bitta joyda turadi');
  } else if (flights.length) no('Bir qavatli uyga zina kerak emas');
  const shape = freeShape(list);
  const tall = tallOf(input.ceiling ?? CEILING);
  for (const room of shape.floors.flatMap((f) => f.rooms)) {
    const [thin, long] = [Math.min(room.w, room.d), Math.max(room.w, room.d)];
    const least = FREE_LEAST[room.use];
    if (thin < least[0] - 1 || long < least[1] - 1) no(`${room.name} juda kichik: kamida ${(least[0] / 1000).toString().replace('.', ',')} × ${(least[1] / 1000).toString().replace('.', ',')} m kerak`);
    if (thin > FREE_REACH) no(`${room.name} juda keng: tomni ko‘tarish uchun 5,2 m dan keng xonaga ichki devor kerak`);
    if (room.use === 'stairs') {
      const below = room.contacts.filter((c) => c.side === 'old');
      const beside = shape.floors.flatMap((f) => f.rooms).find((r) => r.id === below[0]?.beside);
      if (below.length !== 1 || beside?.use !== 'hallway') no('Zina yo‘lakka ochilishi kerak: uning ko‘cha tomonida yo‘lak tursin');
      if (room.w < 2 * STAIR.width + STAIR.gap || room.d < STAIR.landing + (tall.perFlight - 1) * STAIR.going + 1) no('Zina uchun joy yetmaydi');
    }
  }
  const { ring, w, d, spans } = shape;
  const [outerW, outerD] = [w + 2 * WALL.outer, d + 2 * WALL.outer];
  const notches = freeNotches(ring);
  // A veranda goes along a straight front.
  const straight = !notches.some((n) => n.y2 > d);
  const porch = straight && frontOf({ input }).porch ? (input.outside?.porch ? input.outside.porch.depth : PORCH) : 0;
  const [W, D] = [input.plotWidth * 1000, input.plotLength * 1000];
  const spot = [SETBACK, LEAST_SETBACK].flatMap((setback) => {
    const [along, across] = [outerW <= W - 2 * setback && outerD + porch <= D - 2 * setback, outerD + porch <= W - 2 * setback && outerW <= D - 2 * setback];
    return along || across ? [{ setback, sideways: across && (!along || input.turned === true) }] : [];
  })[0];
  if (!spot) return null;
  const { setback, sideways } = spot;
  const [freeW, freeD] = (sideways ? [D, W] : [W, D]).map((x) => Math.floor((x - 2 * setback) / 100) * 100) as [number, number];
  const limits: House['limits'] = { w: [Math.min(outerW, 5000), Math.max(outerW, freeW)], d: [Math.min(outerD, 5000), Math.max(outerD, freeD - porch)] };
  const outer = outerWalls({ w, d, notches, ring });
  /** The outer wall on this side of a room. */
  const outside = (room: FreeSpace, c: Contact): string => {
    const upright = SIDE_WALL[c.side];
    const middle = (c.from + c.to) / 2;
    return outer.find((x) => x.id.startsWith(c.side) && (upright ? x.y1 < middle && x.y2 > middle && Math.abs(x.x1 - (c.side === 'ong' ? room.x + room.w + WALL.outer / 2 : room.x - WALL.outer / 2)) < 2 : x.x1 < middle && x.x2 > middle && Math.abs(x.y1 - (c.side === 'old' ? room.y + room.d + WALL.outer / 2 : room.y - WALL.outer / 2)) < 2))!.id;
  };
  const floors = shape.floors.map((f, level): HouseFloor => {
    const rooms = f.rooms.map(({ contacts: _, ...r }): HouseSpace => r);
    const gaps: HouseGap[] = [];
    const walls: HouseWall[] = [...outer, ...f.walls];
    /** An opening in this piece of the wall of a room, where the customer wants it, else `at`. */
    const put = (room: FreeSpace, c: Contact, id: string, kind: HouseGap['kind'], width: number, sill: number, height: number, at: number, edge = 100): HouseGap | null => {
      const upright = SIDE_WALL[c.side];
      const [own, start] = [input.gaps?.[id], upright ? room.y : room.x];
      if (own?.off && kind === 'window') return null;
      const most = Math.floor((c.to - c.from - 2 * edge) / 10) * 10;
      const range: [number, number] = kind === 'window' ? [Math.min(600, most), Math.min(3000, most)] : kind === 'entry' ? [900, 1200] : [room.use === 'bathroom' || room.use === 'storage' ? 700 : 800, 1000];
      const wide = clamp(own?.width ?? width, [range[0], Math.min(range[1], most)]);
      if (wide < (kind === 'window' ? 450 : range[0])) return null;
      const mine = !own?.side || own.side === c.side;
      const middle = round(clamp(own?.at === undefined || !mine ? at : start + own.at, [c.from + edge + wide / 2, c.to - edge - wide / 2]));
      const wall = c.beside === null ? outside(room, c) : c.wall;
      const across = c.beside !== null ? c.at : c.side === 'old' ? room.y + room.d + WALL.outer / 2 : c.side === 'orqa' ? room.y - WALL.outer / 2 : c.side === 'ong' ? room.x + room.w + WALL.outer / 2 : room.x - WALL.outer / 2;
      const gap: HouseGap = { id, kind, wall, x: upright ? across : middle, y: upright ? middle : across, width: wide, sill, height, vertical: upright, ...(kind !== 'window' && { into: ({ old: 'up', orqa: 'down', chap: 'right', ong: 'left' } as const)[c.side] }) };
      if (kind !== 'window') return gap;
      const top = windowTop(input);
      const high = clamp(own?.height ?? height, [450, top]);
      return { ...gap, height: high, sill: clamp(own?.sill ?? Math.min(sill, top - high), [0, top - high]), ...(own?.form === 'ark' && { arch: true }) };
    };
    const long = (c: Contact) => c.to - c.from;
    // The way in: every room gets a door from one that can be reached already.
    const reached = new Set([level ? 'zina2' : 'kirish']);
    const doorWide = (r: FreeSpace) => SMALL_DOOR[r.use] ?? 900;
    while (reached.size < f.rooms.length) {
      let best: { cost: number; room: FreeSpace; c: Contact } | null = null;
      for (const room of f.rooms) {
        if (reached.has(room.id)) continue;
        const own = input.gaps?.[`${room.id}-eshik`];
        for (const c of room.contacts) {
          if (!c.beside || !reached.has(c.beside)) continue;
          const from = f.rooms.find((r) => r.id === c.beside)!;
          const flight = from.use === 'stairs' || room.use === 'stairs';
          const turn = !flight && !c.wall;
          // One goes from the stairs, and to them, only over their open side.
          if (flight && (from.use === 'stairs' ? c.side !== 'orqa' || room.use !== 'hallway' : c.side !== 'old')) continue;
          const through = flight ? 0 : THROUGH[from.use];
          if (through === undefined || (!flight && !turn && long(c) < (room.use === 'bathroom' || room.use === 'storage' ? 700 : 800) + 200)) continue;
          const start = SIDE_WALL[c.side] ? room.y : room.x;
          const asked = own?.side === c.side && (own.at === undefined || (start + own.at >= c.from - 50 && start + own.at <= c.to + 50));
          const cost = through * 10 + (room.use === 'hallway' || flight ? 0 : 3) + (room.use === 'bathroom' && from.use !== 'hallway' ? 30 : 0) + (SIDE_WALL[c.side] ? 1 : 0) - (asked ? 200 : 0) - long(c) / 1e5;
          if (!best || cost < best.cost) best = { cost, room, c };
        }
      }
      if (!best) return no(`${f.rooms.find((r) => !reached.has(r.id))!.name}ga kirib bo‘lmaydi: u yo‘lakka yoki yashash xonasiga tegib tursin`);
      let { room, c } = best;
      reached.add(room.id);
      // The door between the entrance and the passage belongs to the entrance.
      const entrance = room.use === 'hallway' && room.id !== 'kirish' && c.beside === 'kirish' ? f.rooms.find((r) => r.id === 'kirish') : undefined;
      const own = entrance?.contacts.find((x) => x.beside === room.id && long(x) >= 1000);
      if (entrance && own && !f.rooms.some((r) => r.use === 'hallway' && r !== room && r !== entrance && reached.has(r.id))) [room, c] = [entrance, own];
      // Stairs are open to the passage, and so is the turn of a passage.
      if (!c.wall || room.use === 'stairs' || f.rooms.find((r) => r.id === c.beside)!.use === 'stairs') continue;
      const width = Math.min(doorWide(room), Math.floor((long(c) - 200) / 10) * 10);
      const door = put(room, c, `${room.id}-eshik`, 'door', width, 0, 2100, c.from + 150 + width / 2);
      if (!door) return no(`${room.name}ga eshik sig‘maydi`);
      gaps.push(door);
    }
    for (const room of f.rooms) {
      const open = room.contacts.filter((c) => c.beside === null).sort((a, b) => long(b) - long(a));
      if (room.id === 'kirish') {
        const front = open.find((c) => c.side === 'old' && long(c) >= 1200);
        const door = front && put(room, front, 'kirish-tashqi', 'entry', 1000, 0, 2100, (front.from + front.to) / 2);
        if (!door) return no('Kirish xonasi ko‘cha tomonga qarab tursin: eshik o‘sha devorda bo‘ladi');
        gaps.push(door);
        continue;
      }
      if (room.use === 'hallway') {
        // Daylight from every end of a passage.
        open.filter((c) => long(c) >= 1100).forEach((c, i) => {
          const passage = room.id.startsWith('yolak');
          const width = Math.min(SIDE_WALL[c.side] || !passage ? 900 : 1500, Math.floor((long(c) - 300) / 100) * 100);
          const window = put(room, c, passage ? `${room.id === 'yolak2' ? 'yolak' : room.id}-${c.side}${i + 1}` : `${room.id}-deraza${i ? i + 1 : ''}`, 'window', width, 900, 1500, (c.from + c.to) / 2);
          if (window) gaps.push(window);
        });
        continue;
      }
      const small = room.use === 'bathroom' || room.use === 'storage';
      const landing = room.id === 'zina';
      const usual = (c: Contact) => (small ? 600 : room.use === 'stairs' ? 900 : Math.min(windowOf(SIDE_WALL[c.side] ? room.d : room.w, SIDE_WALL[c.side] ? room.w : room.d), Math.floor((long(c) - 400) / 100) * 100));
      const fits = open.filter((c) => long(c) >= 900 && !(room.use === 'stairs' && c.side !== 'orqa'));
      const mine: HouseGap[] = [];
      for (let n = 1; n <= MOST_WINDOWS; n++) {
        const id = `${room.id}-deraza${n > 1 ? n : ''}`;
        const own = input.gaps?.[id];
        if (n > 1 && (!own || own.off)) continue;
        const start = (c: Contact) => (SIDE_WALL[c.side] ? room.y : room.x);
        const on = fits.filter((c) => c.side === own?.side);
        const c = on.find((x) => own?.at !== undefined && start(x) + own.at >= x.from && start(x) + own.at <= x.to) ?? on[0] ?? (n > 1 && mine[0] ? fits.find((x) => outside(room, x) === mine[0]!.wall) : fits[0]);
        if (!c) continue;
        const was = mine[0];
        const window = put(room, c, id, 'window', n > 1 ? 900 : usual(c), landing ? 1800 : small ? 1500 : (was?.sill ?? 900), small || landing ? 600 : (was?.height ?? 1500), (c.from + c.to) / 2);
        const along = (g: HouseGap) => (g.vertical ? g.y : g.x);
        if (window && mine.every((g) => g.wall !== window.wall || Math.abs(along(g) - along(window)) >= (g.width + window.width) / 2 + 120)) mine.push(window);
      }
      if (!small && room.use !== 'stairs' && !mine.length) no(`${room.name}da deraza bo‘lmay qoladi: uning bir tomoni ko‘chaga yoki hovliga chiqsin`);
      gaps.push(...mine);
    }
    const items = rooms.flatMap((room) => {
      const own = gaps.filter((g) => g.id.startsWith(`${room.id}-`));
      if (room.id.startsWith('yolak')) {
        if (lookOf(input, room).rug === 'yoq' || Math.max(room.w, room.d) < 3000) return [];
        const along = room.w >= room.d;
        return [{ id: `${room.id}-rug-0`, type: 'rug', x: Math.round(room.x + room.w / 2), y: Math.round(room.y + room.d / 2), w: Math.max(room.w, room.d) - 1800, d: Math.min(800, Math.min(room.w, room.d) - 300), turn: along ? 0 : 90 } satisfies HouseItem];
      }
      const door = own.find((g) => g.kind === 'door');
      // The doors of other rooms that open from here: the way to them stays free too.
      const near = (v: number, from: number, long: number) => v > from - WALL.outer && v < from + long + WALL.outer;
      const others = gaps.filter((g) => g.kind !== 'window' && !own.includes(g) && near(g.x, room.x, room.w) && near(g.y, room.y, room.d));
      return arranged(room, room.use === 'stairs' || !door || door.y > room.y + room.d / 2, [...own, ...others], input);
    });
    return { rooms, walls, gaps, items };
  });
  const { roof: kind } = frontOf({ input });
  const own = input.outside?.roof;
  const notched = roofed({ w, d, notches, ring }).size.notches.length > 0;
  const shown: RoofKind = notched && !own?.kind && kind === 'gable' ? 'hip' : kind;
  // In a narrow court the eaves of both sides leave the sky between them.
  const eaves = Math.min(own?.eaves ?? EAVES, notched ? 700 : 2000);
  const slope = slopeOf(shown, own);
  const house: House = {
    input, tall, w, d, outerW, outerD, limits, notches, ring, spans, setback, sideways, porch, floors,
    roof: shown === 'flat' ? { kind: 'flat', height: own?.parapet ?? 600, eaves: 0, slope: 0 } : { kind: shown, height: 1000, eaves, slope, free: true },
  };
  const formed = shown === 'flat' ? null : roofShape(house);
  return formed ? { ...house, roof: { ...house.roof, height: Math.round(formed.height), slope: formed.slope } } : house;
}

/** Null: a house like this does not fit the plot, even with the smallest rooms. */
export function makeHouse(input: HouseInput): House | null {
  if (input.room) return roomAlone(input, input.room);
  if (input.free) {
    try {
      const own = freeBuilt(input);
      return own && (!isOwnShape(input) || (!cornersProblem(cornersOf(input)) && placeOf(own).fits)) ? own : null;
    } catch (e) {
      if (e instanceof NoPlan) return null;
      throw e;
    }
  }
  const house = built(input);
  if (!house || !isOwnShape(input)) return house;
  if (cornersProblem(cornersOf(input))) return null;
  if (placeOf(house).fits) return house;
  // A plot with cut corners takes a smaller house, or one that is turned; the sizes the customer has set stay.
  for (const turned of [input.turned, !input.turned])
    for (const k of input.size ? [1] : [0.9, 0.8, 0.7, 0.6]) {
      const size = input.size ?? { w: Math.max(5000, Math.round((house.outerW * k) / 100) * 100), d: Math.max(5000, Math.round((house.outerD * Math.max(k, 0.8)) / 100) * 100) };
      const next = built({ ...input, turned, size });
      if (next && placeOf(next).fits) {
        const own = { ...next, input };
        return placeOf(own).fits ? own : null;
      }
    }
  return null;
}
function built(input: HouseInput): House | null {
  const found = frame(input);
  if (!found) return null;
  const { rows, size, porch, setback, sideways, tight, limits } = found;
  const { w, d, depth, deep, corridor } = size;
  const half = WALL.outer / 2;
  const lower = depth + corridor + 2 * WALL.middle;
  const { shape } = found;
  const upperParts = pieces(found, (rows[0] as [Plan[], Plan[]])[0]);
  // The outer wall of a notch stands so that the corridor behind it stays straight.
  const y2 = depth + WALL.middle - WALL.outer;
  const [firstPart, lastPart] = [upperParts[0] as { x: number; w: number }, upperParts.at(-1) as { x: number; w: number }];
  const notches: Notch[] =
    shape === 'togri'
      ? []
      : shape === 'u'
        ? [{ x1: firstPart.w + WALL.outer, x2: lastPart.x - WALL.outer, y2 }]
        : [
            ...(firstPart.x > 0 ? [{ x1: -WALL.outer, x2: firstPart.x - WALL.outer, y2 }] : []),
            ...(lastPart.x + lastPart.w < w ? [{ x1: lastPart.x + lastPart.w + WALL.outer, x2: w + WALL.outer, y2 }] : []),
          ];

  const floors = rows.map(([top, bottom], level): HouseFloor => {
    const rooms: HouseSpace[] = [];
    const items: HouseItem[] = [];
    const gaps: HouseGap[] = [];
    const cut = (room: HouseSpace, gap: HouseGap) => {
      const next = placed(gap, room, input);
      if (next) gaps.push(next);
    };
    const walls: HouseWall[] = outerWalls({ w, d, notches });
    for (const [row, part, y, wall] of [
      ...pieces(found, top).map((p, i) => ['yuqori', p, 0, i ? `shimol${i + 1}` : 'shimol'] as const),
      ['quyi', { plans: bottom, x: 0, w }, lower, 'janub'] as const,
    ]) {
      const upper = row === 'yuqori';
      const middle = upper ? depth + WALL.middle / 2 : lower - WALL.middle / 2;
      const { plans } = part;
      let x = part.x;
      /** The corridor wall is one piece, but stairs stay open to the corridor. */
      let from = part.x;
      const corridorWall = (to: number) => {
        if (to > from)
          walls.push({ id: `${row}-${from}`, x1: from, y1: middle, x2: to, y2: middle, thickness: WALL.middle, outer: false });
      };
      const own = upper ? depth : deep;
      const spaces = withParts(plans, widths(plans, part.w, own, tight, input.wide), level, input.split);
      spaces.forEach(([[id, name, use], width], i) => {
        const room: HouseSpace = { id, name, use, x, y, w: width, d: own };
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
            wall,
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
            wall,
            x: round(x + room.w / 2),
            y: upper ? -half : d + half,
            width,
            sill: landing ? 1800 : small ? 1500 : 900,
            height: small || landing ? 600 : 1500,
            vertical: false,
          });
        }
        // More windows beside the first, only when the customer has put them.
        const first = gaps.find((g) => g.id === `${id}-deraza`);
        for (let n = 2; first && n <= MOST_WINDOWS; n++) {
          const more = input.gaps?.[`${id}-deraza${n}`];
          if (!more || more.off) continue;
          const { arch: _arch, ...plain } = first;
          const next = placed({ ...plain, id: `${id}-deraza${n}`, width: 900 }, room, input);
          const beside = gaps.filter((g) => g.id.startsWith(`${id}-deraza`));
          if (next && beside.every((g) => Math.abs(next.x - g.x) >= (next.width + g.width) / 2 + 120)) gaps.push(next);
        }
        items.push(...arranged(room, upper, gaps.filter((g) => g.id.startsWith(`${id}-`)), input));
        if (i < spaces.length - 1)
          walls.push({
            id: `${id}-devor`,
            x1: end + WALL.part / 2,
            y1: y,
            x2: end + WALL.part / 2,
            y2: y + own,
            thickness: WALL.part,
            outer: false,
          });
        x = end + WALL.part;
      });
      corridorWall(part.x + part.w);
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
    // The corridor looks into the notch too.
    notches.forEach((n, i) =>
      gaps.push({ id: `yolak-kertik${i ? i + 1 : ''}`, kind: 'window', wall: `kertik${i ? i + 1 : ''}`, x: round((n.x1 + n.x2) / 2), y: n.y2 + half, width: Math.min(1500, Math.floor((n.x2 - n.x1 - 1200) / 100) * 100), sill: 900, height: 1500, vertical: false }),
    );
    return { rooms, walls, gaps, items };
  });
  const outerD = d + 2 * WALL.outer;
  const { roof: kind } = frontOf({ input });
  // About 22 degrees: the ridge is over the middle of the depth, or of the wider part of a house with a notch.
  const across = notches.length ? Math.max(d + WALL.outer - y2, ...upperParts.map((p) => Math.min(p.w + 2 * WALL.outer, outerD))) : outerD;
  const own = input.outside?.roof;
  const notched = notches.length > 0;
  // Over a notch the slopes meet in valleys, so a house of a ready style gets hips there and no gables.
  const shown: RoofKind = notched && !own?.kind && kind === 'gable' ? 'hip' : kind;
  const eaves = own?.eaves ?? EAVES;
  const free = isFreeRoof(input, shown, notched);
  // Never higher than the highest roof, also over a deep house.
  const slope = Math.min(slopeOf(shown, own), MOST_ROOF / (across / 2 + eaves));
  const roof: House['roof'] = shown === 'flat' ? { kind: 'flat', height: own?.parapet ?? 600, eaves: 0, slope: 0 } : { kind: shown, height: round((across / 2 + eaves) * slope), eaves, slope, ...(free && { free }) };
  const house: House = { input, tall: tallOf(input.ceiling ?? CEILING), w, d, outerW: w + 2 * WALL.outer, outerD, limits, backLimits: found.backLimits, notches, ...(notches.length && { notchLimits: found.notchLimits }), setback, sideways, porch, roof, floors };
  const formed = free ? roofShape(house) : null;
  return formed ? { ...house, roof: { ...roof, height: Math.round(formed.height), slope: formed.slope } } : house;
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
    notches: [],
    setback: SETBACK,
    sideways: false,
    porch: 0,
    roof: { kind: 'flat', height: 600, eaves: 0, slope: 0 },
    floors: [
      {
        rooms: [room],
        walls: outerWalls({ w, d, notches: [] }),
        gaps,
        items: arranged(room, true, gaps, input),
      },
    ],
  };
}

/** Square metres of all rooms, corridors included. */
export const livingArea = (house: House): number => sum(house.floors.flatMap((f) => f.rooms.map((r) => (r.w * r.d) / 1e6)));
export const plotSotix = (input: Pick<HouseInput, 'plotLength' | 'plotWidth' | 'yard'>) => groundOf(cornersOf(input)) / 1e8;
