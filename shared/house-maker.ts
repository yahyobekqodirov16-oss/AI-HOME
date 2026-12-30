/**
 * Makes a first house plan from a few answers: plot size, storeys, bedrooms. Everything is in millimetres, y grows
 * towards the street, (0, 0) is the inner corner of the outer walls. The same numbers go to the 2D drawing, the
 * front view and the 3D editor, so they cannot differ. It is a layout for a talk with an architect: wall thickness is
 * the usual one for brick, not a structural calculation.
 */
import { z } from 'zod';

export const WALL = { outer: 380, middle: 250, part: 120 } as const;
export const CEILING = 2700;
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
export const STAIR = { steps: 18, going: 260, width: 1000, gap: 100, landing: 1000, slab: 150, rail: 1200 } as const;
/** Steps in one flight: the last rise of a flight is the landing or the floor. */
export const FLIGHT = STAIR.steps / 2;
export const RISE = (CEILING + SLAB) / STAIR.steps;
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

const plotSide = z.number().min(8, 'Yer tomoni 8 metrdan kichik bo‘lmasin').max(100, 'Yer tomoni 100 metrdan katta bo‘lmasin');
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
  /** Size over the outer walls. */
  outerW: number;
  outerD: number;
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

type Plan = [string, string, RoomUse];
const bed = (n: number): Plan => [`yotoq${n}`, `Yotoqxona ${n}`, 'bedroom'];
const LIVING: Plan = ['mehmon', 'Mehmonxona', 'living'];
const KITCHEN: Plan = ['oshxona', 'Oshxona', 'kitchen'];
const HALL: Plan = ['kirish', 'Kirish', 'hallway'];
const STAIRS: Plan = ['zina', 'Zina', 'stairs'];

/** Two rows of rooms with a corridor between them, for every storey. */
function program({ storeys, bedrooms }: HouseInput): [Plan[], Plan[]][] {
  const bath = (n?: number): Plan => [`hammom${n ?? ''}`, n ? `Hammom ${n}` : 'Hammom', 'bathroom'];
  if (storeys === 1) {
    const beds = Array.from({ length: bedrooms }, (_, i) => bed(i + 1));
    return bedrooms === 4
      ? [[beds, [LIVING, HALL, KITCHEN, bath()]]]
      : [
          [
            [...beds, bath()],
            [LIVING, HALL, KITCHEN],
          ],
        ];
  }
  const rest: Plan = ['dam', 'Dam olish xonasi', 'living'];
  const upper: Plan[] =
    bedrooms === 4 ? [bed(3), bed(4)] : bedrooms === 3 ? [bed(3), rest] : [rest, ['ish', 'Ish xonasi', 'office']];
  // Bathrooms and stairs stand above each other.
  return [
    [
      [bed(1), bath(1), STAIRS],
      [LIVING, HALL, KITCHEN],
    ],
    [[bed(2), bath(2), ['zina2', 'Zina', 'stairs']], upper],
  ];
}

const mix = ([big, small]: readonly [number, number, ...unknown[]], k: number) => small + (big - small) * k;
const round = (x: number) => Math.round(x / 10) * 10;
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
      if (w <= plotW && d <= plotD) return { rows, size, porch, setback, sideways: false, tight };
      if (d <= plotW && w <= plotD) return { rows, size, porch, setback, sideways: true, tight };
    }
  }
  return null;
}

/** Clear widths of one row that fill the house exactly. */
function widths(row: Plan[], total: number, depth: number, tight: boolean): number[] {
  const least = (use: RoomUse) => (tight && use === 'bathroom' ? TIGHT_BATHROOM : WIDTHS[use][1]);
  const free = total - WALL.part * (row.length - 1);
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
  return list;
}

/** A bedroom much wider than needed gives a part of it to a store room. */
function withStorage(plans: Plan[], list: number[], level: number): [Plan, number][] {
  return plans.flatMap((plan, i): [Plan, number][] => {
    const width = list[i] ?? 0;
    if (plan[2] !== 'bedroom' || width < 5800) return [[plan, width]];
    const storage = Math.min(2400, round((width - WALL.part) * 0.36));
    return [
      [plan, width - WALL.part - storage],
      [level ? ['kiyim', 'Kiyinish xonasi', 'storage'] : ['ombor', 'Omborxona', 'storage'], storage],
    ];
  });
}

/** Places things in a room by its corridor side: `along` from the left wall, `deep` from the corridor wall. */
function furnish(room: HouseSpace, upper: boolean): HouseItem[] {
  const { id, use, x, y, w, d } = room;
  const items: HouseItem[] = [];
  const put = (type: string, along: number, deep: number, iw: number, id_: number, turn: HouseItem['turn']) => {
    items.push({
      id: `${id}-${type}-${items.length}`,
      type,
      x: Math.round(x + along),
      y: Math.round(upper ? y + d - deep : y + deep),
      w: iw,
      d: id_,
      turn,
    });
  };
  /** Back to the outer wall. */
  const far: HouseItem['turn'] = upper ? 0 : 180;
  if (use === 'bedroom') {
    const middle = d * 0.55;
    put('bed', w - 1000, middle, 1600, 2000, 90);
    put('nightstand', w - 225, middle - 1050, 450, 450, 90);
    put('nightstand', w - 225, middle + 1050, 450, 450, 90);
    put('wardrobe', 300, d - 1000, 1800, 600, 270);
  }
  if (use === 'living') {
    const middle = d * 0.6;
    put('rug', w / 2 + 200, middle, 2400, 1700, 90);
    put('sofa', w - 450, middle, 2200, 880, 90);
    put('coffeetable', w - 1550, middle, 1100, 600, 90);
    put('tvstand', 200, middle, 1600, 400, 270);
    put('tv', 200, middle, 1230, 80, 270);
  }
  if (use === 'kitchen') {
    const counter = w - 750;
    put('counter', counter / 2, d - 300, counter, 600, far);
    put('fridge', w - 360, d - 350, 700, 700, far);
    const [cx, cy] = [w - 1150, d * 0.4];
    put('table', cx, cy, 1200, 800, 0);
    for (const side of [-300, 300]) {
      put('chair', cx + side, cy - 600, 450, 450, upper ? 180 : 0);
      put('chair', cx + side, cy + 600, 450, 450, upper ? 0 : 180);
    }
  }
  if (use === 'office') {
    put('desk', w / 2 + 300, d - 350, 1400, 600, far);
    put('officechair', w / 2 + 300, d - 1000, 650, 650, upper ? 180 : 0);
    put('bookshelf', w - 170, d * 0.4, 1200, 300, 90);
  }
  if (use === 'bathroom') {
    put('shower', w - 450, d - 450, 900, 900, far);
    put('toilet', w - 350, d - 1500, 400, 700, 90);
    put('vanity', w - 225, d - 2400, 600, 450, 90);
    put('washer', 300, d - 300, 600, 600, far);
  }
  if (use === 'storage') {
    put(
      id === 'kiyim' ? 'wardrobe' : 'bookshelf',
      w - (id === 'kiyim' ? 300 : 170),
      d * 0.55,
      id === 'kiyim' ? 1800 : 1200,
      id === 'kiyim' ? 600 : 300,
      90,
    );
  }
  if (id === 'kirish') put('shoecab', w - 180, d * 0.45, 1000, 350, 90);
  if (id === 'zina') {
    const deep = STAIR.landing + (FLIGHT - 1) * STAIR.going;
    put('stair-u', w / 2, d - deep / 2, 2 * STAIR.width + STAIR.gap, deep, far);
  }
  return items;
}

/** Null: a house like this does not fit the plot, even with the smallest rooms. */
export function makeHouse(input: HouseInput): House | null {
  const found = frame(input);
  if (!found) return null;
  const { rows, size, porch, setback, sideways, tight } = found;
  const { w, d, depth, corridor } = size;
  const half = WALL.outer / 2;
  const lower = depth + corridor + 2 * WALL.middle;

  const floors = rows.map(([top, bottom], level): HouseFloor => {
    const rooms: HouseSpace[] = [];
    const items: HouseItem[] = [];
    const gaps: HouseGap[] = [];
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
      const spaces = withStorage(plans, widths(plans, w, depth, tight), level);
      spaces.forEach(([[id, name, use], width], i) => {
        const room: HouseSpace = { id, name, use, x, y, w: width, d: depth };
        rooms.push(room);
        items.push(...furnish(room, upper));
        const end = x + room.w;
        if (use === 'stairs') {
          corridorWall(x - (i ? WALL.part : 0));
          from = end + WALL.part;
        } else {
          const width = use === 'bathroom' ? 700 : use === 'storage' ? 800 : use === 'hallway' ? 1000 : 900;
          gaps.push({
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
          gaps.push({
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
              : // Whole steps of 300 mm: fewer kinds of windows to order.
                Math.min(2100, Math.max(1200, Math.round((room.w * 0.42) / 300) * 300));
          // The landing of the stairs is half a storey up, so the window there stands above it.
          const landing = id === 'zina';
          gaps.push({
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
    rooms.push({ id: level ? 'yolak2' : 'yolak', name: 'Yo‘lak', use: 'hallway', x: 0, y: depth + WALL.middle, w, d: corridor });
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
  return { input, w, d, outerW: w + 2 * WALL.outer, outerD, setback, sideways, porch, roof, floors };
}

/** Square metres of all rooms, corridors included. */
export const livingArea = (house: House): number => sum(house.floors.flatMap((f) => f.rooms.map((r) => (r.w * r.d) / 1e6)));
export const plotSotix = ({ plotLength, plotWidth }: Pick<HouseInput, 'plotLength' | 'plotWidth'>) =>
  (plotLength * plotWidth) / 100;

const FLOOR_MATERIAL: Record<RoomUse, string> = {
  bedroom: 'oakwhite',
  living: 'oakhoney',
  office: 'oakhoney',
  kitchen: 'tile600',
  hallway: 'tile600',
  stairs: 'tile600',
  bathroom: 'terrazzo',
  storage: 'tile600',
};
/** The same house as a project of the 3D editor (vendor/floorcery/src/types/project.ts). */
export function editorProject(house: House): Record<string, unknown> {
  const levels = house.floors.map((floor, i) => {
    // Two storeys have the same names for walls, but ids are for the whole project.
    const own = (id: string) => (i ? `q2-${id}` : id);
    const wallSegments = floor.walls.map((w) => ({
      id: own(w.id),
      start: { x: w.x1, y: w.y1 },
      end: { x: w.x2, y: w.y2 },
      thickness: w.thickness,
      height: CEILING,
      type: w.outer ? 'exterior' : 'partition',
      loadBearing: false,
      materialId: null,
      legacyKind: w.outer ? 'e' : 'n',
      legacyRect: [
        Math.min(w.x1, w.x2) - (w.x1 === w.x2 ? w.thickness / 2 : 0),
        Math.min(w.y1, w.y2) - (w.y1 === w.y2 ? w.thickness / 2 : 0),
        Math.max(w.x1, w.x2) + (w.x1 === w.x2 ? w.thickness / 2 : 0),
        Math.max(w.y1, w.y2) + (w.y1 === w.y2 ? w.thickness / 2 : 0),
        w.outer ? 'e' : 'n',
      ],
    }));
    const thickness = new Map(floor.walls.map((w) => [w.id, w.thickness]));
    const openings = floor.gaps.map((g) => ({
      id: own(g.id),
      type: g.kind === 'window' ? 'windowbuilt' : g.kind === 'entry' ? 'doorentry' : 'dooropen',
      cx: g.x,
      cy: g.y,
      w: g.width,
      d: thickness.get(g.wall) ?? WALL.part,
      rot: g.vertical ? 90 : 0,
      wallId: own(g.wall),
      ...(g.kind === 'window'
        ? { sillHeight: g.sill, windowHeight: g.height, sections: leavesOf(g.width), color: '#bae6fd' }
        : { h: g.height, color: '#c8ab8d' }),
    }));
    const furniture = floor.items.map((f) => ({
      id: own(f.id),
      type: f.type,
      cx: f.x,
      cy: f.y,
      w: f.w,
      d: f.d,
      rot: f.turn,
      ...(f.type === 'stair-u' && {
        rise: CEILING + SLAB,
        h: CEILING + SLAB,
        steps: STAIR.steps,
        going: STAIR.going,
        width: STAIR.width,
        landing: STAIR.landing,
        landingType: 'landing',
        turn: 'right',
        handrail: 'right',
        openingAbove: true,
        toLevel: 'qavat-2',
      }),
    }));
    return {
      furniture: [...openings, ...furniture],
      rooms: Object.fromEntries(
        floor.rooms.map((r) => [r.id, { name: r.name, mat: FLOOR_MATERIAL[r.use], ...(r.use !== 'stairs' && { use: r.use }) }]),
      ),
      architecture: {
        version: 2,
        ceilingHeight: CEILING,
        walls: wallSegments.map((w) => w.legacyRect),
        wallSegments,
        angledWalls: [],
        wallSchemaVersion: 1,
        windows: [],
        doors: [],
        slides: [],
        rooms: floor.rooms.map((r) => ({
          id: r.id,
          name: r.name,
          mat: FLOOR_MATERIAL[r.use],
          at: [r.x + r.w / 2, r.y + r.d / 2],
          poly: [
            [r.x, r.y],
            [r.x + r.w, r.y],
            [r.x + r.w, r.y + r.d],
            [r.x, r.y + r.d],
          ],
        })),
      },
      demolished: [],
      measures: [],
    };
  });
  const [first, second] = levels;
  return {
    ...first,
    layoutType: 'empty',
    archVersion: 1,
    ...(second && {
      levels: [
        { id: 'qavat-1', name: '1-qavat' },
        { id: 'qavat-2', name: '2-qavat', content: second },
      ],
      activeLevelId: 'qavat-1',
    }),
  };
}
