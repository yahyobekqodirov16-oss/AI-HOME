/**
 * Drawings of the house as plain shapes in millimetres. The app shows them as SVG and the PDF prints the same shapes,
 * so a number cannot differ between them. What to draw follows the usual set of an architectural project: the plot,
 * a plan of every storey with axes and three chains of sizes, the front views with levels, a section.
 */
import { formatNumber } from './format.js';
import { cutOf, faces, footprint, outline, sideOf, wings, type Face } from './house-shape.js';
import { pitchedRoof } from './house-stages.js';
import { FINISHES, wallWish, type FinishId, type RoofSide } from './outside-look.js';
import { roofShape } from './roof-shape.js';
import { cornersOf, groundOf, placeOf, type Place } from './plot-shape.js';
import {
  PLINTH,
  SLAB,
  STAIR,
  WALL,
  archPoints,
  archRise,
  frontOf,
  leavesOf,
  type House,
  type HouseFloor,
  type HouseGap,
  type HouseItem,
  type HouseSpace,
} from './house-maker.js';

/** A named ink is chosen by the app or the PDF (light, dark, paper); facades have colours of their own. */
export type Ink = 'ink' | 'soft' | 'line' | 'wall' | 'paper' | 'floor' | 'glass' | 'ground' | `#${string}`;
export type Shape =
  | { t: 'poly'; points: [number, number][]; fill?: Ink; stroke?: Ink; width?: number }
  | { t: 'line'; x1: number; y1: number; x2: number; y2: number; ink: Ink; width: number; dash?: boolean }
  | { t: 'path'; d: string; ink: Ink; width: number }
  | { t: 'circle'; x: number; y: number; r: number; fill?: Ink; stroke?: Ink; width?: number }
  | {
      t: 'text';
      x: number;
      y: number;
      text: string;
      size: number;
      ink: Ink;
      bold?: boolean;
      turned?: boolean;
      anchor?: 'start' | 'end';
    };
export interface Sheet {
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  shapes: Shape[];
}

export const box = (x: number, y: number, w: number, h: number, look: Omit<Extract<Shape, { t: 'poly' }>, 't' | 'points'>): Shape => ({
  t: 'poly',
  points: [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ],
  ...look,
});
/** "3,50 × 4,00 m": the clear size of a room. */
export const sizeText = (w: number, d: number): string => `${metres(w)} × ${metres(d)} m`;
export const metres = (mm: number, digits = 2): string => (mm / 1000).toFixed(digits).replace('.', ',');
export const areaText = (mm2: number): string => `${formatNumber(mm2 / 1e6, 1)} m²`;
/** A level as on real drawings: +2,700, 0,000, -0,450. */
export const levelText = (mm: number): string => (mm === 0 ? '0,000' : `${mm > 0 ? '+' : '−'}${metres(Math.abs(mm), 3)}`);
export const SMALL = 260;
/** Letters are about this wide for their size; used to keep a text inside its room. */
const LETTER = 0.58;
export const fit = (text: string, size: number, room: number) => Math.min(size, room / (text.length * LETTER));

/** One line of sizes: a tick at every point, the distance between two points written over it, in millimetres. */
export function chain(points: number[], at: number, vertical = false, size = SMALL, real = 1): Shape[] {
  const list = [...new Set(real === 1 ? points.map(Math.round) : points)].sort((a, b) => a - b);
  const [first, last] = [list[0] ?? 0, list.at(-1) ?? 0];
  // Ticks as large as the letters: a detail is drawn smaller than a plan.
  const t = size < 150 ? size / SMALL : 1;
  const put = (a: number, b: number): [number, number] => (vertical ? [b, a] : [a, b]);
  const line = (a1: number, b1: number, a2: number, b2: number, width: number): Shape => {
    const [x1, y1] = put(a1, b1);
    const [x2, y2] = put(a2, b2);
    return { t: 'line', x1, y1, x2, y2, ink: 'ink', width };
  };
  let beside = false;
  const shapes: Shape[] = [line(first - 120 * t, at, last + 120 * t, at, 14 * t)];
  for (const p of list) shapes.push(line(p, at - 110 * t, p, at + 110 * t, 14 * t), line(p - 80 * t, at + 80 * t, p + 80 * t, at - 80 * t, 34 * t));
  list.slice(1).forEach((p, i) => {
    const from = list[i] ?? 0;
    const text = String(Math.round((p - from) * real));
    // A short distance has no place for its number on the line, so the number is smaller and stands off it, in turns on both sides.
    const small = fit(text, size, p - from - 40 * t);
    const tight = small < size * 0.6;
    const [x, y] = put((p + from) / 2, at + (tight ? (beside ? size * 1.05 : -size * 1.15 - 90 * t) : -90 * t));
    beside = tight && !beside;
    shapes.push({ t: 'text', x, y, text, size: tight ? size * 0.72 : Math.max(small, size * 0.6), ink: 'ink', turned: vertical });
  });
  return shapes;
}

/** Doors and windows of one size have one mark, as in the table of openings. */
export interface OpeningType {
  mark: string;
  kind: HouseGap['kind'];
  width: number;
  height: number;
  sill: number;
  count: number;
  arch?: boolean;
}
const KIND_ORDER = ['entry', 'door', 'window'] as const;
export function openingTypes(house: House): OpeningType[] {
  const types = new Map<string, OpeningType>();
  for (const g of house.floors.flatMap((f) => f.gaps)) {
    const key = [g.kind, g.width, g.height, g.sill, g.arch ?? false].join();
    const same = types.get(key);
    if (same) same.count++;
    else types.set(key, { mark: '', kind: g.kind, width: g.width, height: g.height, sill: g.sill, count: 1, ...(g.arch && { arch: true }) });
  }
  const list = [...types.values()].sort(
    (a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || b.width - a.width || b.height - a.height,
  );
  let [doors, windows] = [0, 0];
  for (const type of list) type.mark = type.kind === 'window' ? `D-${++windows}` : `E-${++doors}`;
  return list;
}
export const markOf = (types: OpeningType[], g: HouseGap): string =>
  types.find((t) => t.kind === g.kind && t.width === g.width && t.height === g.height && t.sill === g.sill && !t.arch === !g.arch)?.mark ?? '';

/** Every room has a number: storey, then its place in the list. */
export const roomNumber = (floor: number, index: number): string => `${floor + 1}${String(index + 1).padStart(2, '0')}`;

/** Turns a piece of furniture that is drawn with its back up. */
export function furniture(item: HouseItem): Shape[] {
  const { x, y, w, d, turn, type } = item;
  const place = (px: number, py: number): [number, number] => {
    const [a, b] = [px - w / 2, py - d / 2];
    if (turn === 90) return [x - b, y + a];
    if (turn === 180) return [x - a, y - b];
    if (turn === 270) return [x + b, y - a];
    return [x + a, y + b];
  };
  const part = (px: number, py: number, pw: number, ph: number, fill: Ink = 'paper'): Shape => ({
    t: 'poly',
    points: [place(px, py), place(px + pw, py), place(px + pw, py + ph), place(px, py + ph)],
    fill,
    stroke: 'soft',
    width: 16,
  });
  const stroke = (x1: number, y1: number, x2: number, y2: number): Shape => {
    const [a, b] = [place(x1, y1), place(x2, y2)];
    return { t: 'line', x1: a[0], y1: a[1], x2: b[0], y2: b[1], ink: 'soft', width: 14 };
  };
  const round = (px: number, py: number, r: number): Shape => {
    const [cx, cy] = place(px, py);
    return { t: 'circle', x: cx, y: cy, r, fill: 'paper', stroke: 'soft', width: 14 };
  };
  const whole = part(0, 0, w, d);
  switch (type) {
    case 'bed':
      return [whole, part(90, 90, w / 2 - 130, 380), part(w / 2 + 40, 90, w / 2 - 130, 380), stroke(0, 640, w, 640)];
    case 'cornersofa': {
      if (item.ready) return [whole];
      const [deep, couch] = [Math.min(920, d), Math.min(960, w / 2)];
      const left = item.model === 'chap';
      return [part(0, 0, w, deep), part(left ? 0 : w - couch, 0, couch, d), stroke(0, 220, w, 220)];
    }
    case 'bunkbed':
    case 'kidbed':
    case 'cot':
      return [whole, part(80, 60, w - 160, Math.min(300, d * 0.3)), ...(type === 'bunkbed' ? [stroke(0, 0, w, d)] : [])];
    case 'plant':
    case 'lamp':
    case 'pouf':
    case 'yonstol':
    case 'barstool':
      return [round(w / 2, d / 2, Math.min(w, d) / 2)];
    case 'pianino':
      return [whole, stroke(0, d * 0.55, w, d * 0.55)];
    case 'korpacha':
      return [whole, stroke(0, 160, w, 160)];
    case 'bathtub':
      return [whole, part(70, 70, w - 140, d - 140), round(w - 260, d / 2, 50)];
    case 'sofa':
      return [whole, stroke(0, 220, w, 220), stroke(w / 2, 220, w / 2, d)];
    case 'wardrobe':
    case 'bookshelf':
    case 'vitrina':
    case 'filecab':
      return [whole, stroke(0, 0, w, d), stroke(0, d, w, 0)];
    case 'shower':
      return [whole, stroke(0, 0, w, d), stroke(0, d, w, 0), round(w / 2, d / 2, 60)];
    case 'toilet':
      return [part(0, 0, w, 200), round(w / 2, d - 240, Math.min(w / 2, 230))];
    case 'vanity':
      return [whole, round(w / 2, d / 2, 150)];
    case 'washer':
      return [whole, round(w / 2, d / 2, 200)];
    case 'counter': {
      // As in the pictures: the sink in the second cupboard, the hob over the last one.
      const one = w / Math.round(w / 600);
      return [
        whole,
        part(one * 1.5 - 250, 110, 500, 380),
        ...[-130, 130].flatMap((x) => [round(w - one / 2 + x, 190, 80), round(w - one / 2 + x, 420, 80)]),
      ];
    }
    case 'stair-u': {
      // Two flights with a landing by the outer wall.
      const [landing, steps] = [STAIR.landing, Math.round((d - STAIR.landing) / STAIR.going)];
      const run = (d - landing) / steps;
      const half = w / 2;
      return [
        whole,
        stroke(0, landing, w, landing),
        stroke(half, landing, half, d),
        ...Array.from({ length: steps - 1 }, (_, i) => stroke(0, landing + (i + 1) * run, w, landing + (i + 1) * run)),
        // The arrow shows the way up: from the corridor on the left, back on the right.
        stroke(half / 2, d - run / 2, half / 2, landing / 2),
        stroke(half / 2, landing / 2, half * 1.5, landing / 2),
        stroke(half * 1.5, landing / 2, half * 1.5, d - run / 2),
        stroke(half * 1.5, d - run / 2, half * 1.5 - 90, d - run / 2 - 220),
        stroke(half * 1.5, d - run / 2, half * 1.5 + 90, d - run / 2 - 220),
      ];
    }
    case 'tv':
      return [];
    case 'rug':
      return [{ ...(whole as Extract<Shape, { t: 'poly' }>), fill: 'floor' }];
    default:
      return [whole];
  }
}

export function opening(g: HouseGap, thickness: number): Shape[] {
  const t = thickness;
  const [x, y] = [g.x, g.y];
  const half = g.width / 2;
  // The wall is open here, then the window or the door is drawn in it.
  const hole = g.vertical
    ? box(x - t / 2 - 6, y - half, t + 12, g.width, { fill: 'paper' })
    : box(x - half, y - t / 2 - 6, g.width, t + 12, { fill: 'paper' });
  if (g.kind === 'window') {
    const lines = [-t / 2, -30, 30, t / 2].map((o): Shape =>
      g.vertical
        ? { t: 'line', x1: x + o, y1: y - half, x2: x + o, y2: y + half, ink: 'ink', width: 14 }
        : { t: 'line', x1: x - half, y1: y + o, x2: x + half, y2: y + o, ink: 'ink', width: 14 },
    );
    return [hole, ...lines];
  }
  const way = g.into === 'up' || g.into === 'left' ? -1 : 1;
  if (g.vertical) {
    const side = x + (way * t) / 2;
    return [
      hole,
      { t: 'line', x1: side, y1: y - half, x2: side + way * g.width, y2: y - half, ink: 'ink', width: 30 },
      { t: 'path', d: `M${side + way * g.width} ${y - half}A${g.width} ${g.width} 0 0 ${way < 0 ? 0 : 1} ${side} ${y + half}`, ink: 'soft', width: 12 },
    ];
  }
  const edge = y + (way * t) / 2;
  const [hinge, free] = [x - half, x + half];
  return [
    hole,
    { t: 'line', x1: hinge, y1: edge, x2: hinge, y2: edge + way * g.width, ink: 'ink', width: 30 },
    {
      t: 'path',
      d: `M${hinge} ${edge + way * g.width}A${g.width} ${g.width} 0 0 ${way < 0 ? 1 : 0} ${free} ${edge}`,
      ink: 'soft',
      width: 12,
    },
  ];
}

/** A free place for the text of a room: away from furniture and from the way of its door. */
function freePlace(room: HouseSpace, floor: HouseFloor, w: number, h: number): [number, number] {
  const busy = floor.items
    .filter((i) => i.id.startsWith(`${room.id}-`) && i.type !== 'rug' && i.type !== 'tv')
    .map((i) => {
      const [a, b] = i.turn % 180 ? [i.d, i.w] : [i.w, i.d];
      return [i.x - a / 2, i.y - b / 2, i.x + a / 2, i.y + b / 2] as const;
    });
  for (const g of floor.gaps) {
    if (g.kind === 'window') continue;
    if (g.vertical) {
      const [left, right] = g.into === 'left' ? [g.x - g.width - 200, g.x] : [g.x, g.x + g.width + 200];
      busy.push([left, g.y - g.width / 2, right, g.y + g.width / 2]);
      continue;
    }
    const [top, bottom] = g.into === 'up' ? [g.y - g.width - 200, g.y] : [g.y, g.y + g.width + 200];
    busy.push([g.x - g.width / 2, top, g.x + g.width / 2, bottom]);
  }
  let best: [number, number] = [room.x + room.w / 2, room.y + room.d / 2];
  let least = Infinity;
  const [mx, my] = best;
  const edge = 90;
  for (let y = room.y + h / 2 + edge + 180; y <= room.y + room.d - h / 2 - edge - 180; y += 50)
    for (let x = room.x + w / 2 + edge; x <= room.x + room.w - w / 2 - edge + 1; x += 50) {
      const covered = busy.reduce((sum, [x0, y0, x1, y1]) => {
        const [a, b] = [Math.min(x + w / 2, x1) - Math.max(x - w / 2, x0), Math.min(y + h / 2, y1) - Math.max(y - h / 2, y0)];
        return sum + (a > 0 && b > 0 ? a * b : 0);
      }, 0);
      // The middle of the room is best among free places.
      const cost = covered + (Math.abs(x - mx) + Math.abs(y - my)) * 20;
      if (cost < least) [least, best] = [cost, [x, y]];
    }
  return best;
}
const label = (room: HouseSpace, floor: HouseFloor, number: string): Shape[] => {
  const dims = sizeText(room.w, room.d);
  const area = areaText(room.w * room.d);
  if (room.d < 2000) {
    const [x, y] = [room.x + room.w / 2, room.y + room.d / 2 + 90];
    return [{ t: 'text', x, y, text: `${number}. ${room.name}, ${dims}, ${area}`, size: 260, ink: 'ink', bold: true }];
  }
  const size = fit(room.name, 330, room.w - 300);
  const small = fit(dims, 270, room.w - 300);
  const w = Math.min(room.w - 200, Math.max(room.name.length * size, dims.length * small) * LETTER + 60);
  const h = size + small * 2.6 + 60;
  const [x, middle] = freePlace(room, floor, w, h);
  const y = middle - h / 2 + size;
  return [
    box(x - w / 2, middle - h / 2, w, h, { fill: 'paper' }),
    { t: 'text', x, y, text: room.name, size, ink: 'ink', bold: true },
    { t: 'text', x, y: y + small * 1.25, text: dims, size: small, ink: 'ink' },
    { t: 'text', x, y: y + small * 2.5, text: `${number} · ${area}`, size: small * 0.9, ink: 'soft' },
  ];
};

/** Letters of the axes from the street to the yard. */
export const AXES = ['A', 'B', 'V', 'G', 'D', 'E', 'J', 'Z', 'I', 'K', 'L', 'M'] as const;
export const axis = (x: number, y: number, text: string): Shape[] => [
  { t: 'circle', x, y, r: 260, fill: 'paper', stroke: 'ink', width: 14 },
  { t: 'text', x, y: y + 95, text, size: 280, ink: 'ink' },
];

/** Plan of a storey, cut through the windows. Sizes on the chains are in millimetres. */
export function planSheet(house: House, index: number): Sheet {
  const floor = house.floors[index] as HouseFloor;
  const types = openingTypes(house);
  const { w, d } = house;
  const o = WALL.outer;
  const shapes: Shape[] = [];
  if (index === 0 && house.porch) {
    shapes.push(box(-o, d + o, house.outerW, house.porch, { fill: 'floor', stroke: 'ink', width: 16 }));
    for (const x of columns(house)) shapes.push(box(x - 125, d + o + house.porch - 325, 250, 250, { fill: 'wall' }));
    shapes.push({
      t: 'text',
      x: w / 2,
      y: d + o + house.porch / 2 + 90,
      text: `Ayvon, ${sizeText(house.outerW, house.porch)}`,
      size: 270,
      ink: 'ink',
    });
  }
  shapes.push({ t: 'poly', points: outline(house), fill: 'wall' });
  for (const r of floor.rooms) shapes.push(box(r.x, r.y, r.w, r.d, { fill: 'paper' }));
  // Stairs are open to the corridor.
  for (const r of floor.rooms.filter((x) => x.use === 'stairs'))
    shapes.push(box(r.x, r.y + r.d - 5, r.w, WALL.middle + 10, { fill: 'paper' }));
  shapes.push(...floor.items.flatMap(furniture));
  if (index > 0) {
    const down = floor.rooms.find((r) => r.use === 'stairs');
    const stairs = house.floors[0]?.items.find((i) => i.type === 'stair-u');
    if (down && stairs) shapes.push(...furniture(stairs));
  }
  const thickness = new Map(floor.walls.map((x) => [x.id, x.thickness]));
  for (const g of floor.gaps) {
    shapes.push(...opening(g, thickness.get(g.wall) ?? o));
    const text = markOf(types, g);
    const outside = g.kind === 'window' || g.kind === 'entry';
    if (g.vertical && g.kind === 'door') shapes.push({ t: 'text', x: g.x + (g.into === 'left' ? -1 : 1) * 330, y: g.y + 70, text, size: 200, ink: 'soft' });
    else if (g.vertical)
      shapes.push({ t: 'text', x: g.x + (sideOf(g.wall) === 'chap' ? 1 : -1) * (o / 2 + 360), y: g.y - g.width / 2 - 60, text, size: 200, ink: 'soft' });
    else if (outside) shapes.push({ t: 'text', x: g.x, y: sideOf(g.wall) === 'orqa' ? g.y + o / 2 + 260 : g.y - o / 2 - 90, text, size: 200, ink: 'soft' });
    else shapes.push({ t: 'text', x: g.x + 40, y: g.y + (g.into === 'up' ? -1 : 1) * 330 + 70, text, size: 200, ink: 'soft' });
  }
  floor.rooms.forEach((r, i) => shapes.push(...label(r, floor, roomNumber(index, i))));

  // Outside first the openings, then the rooms, then the whole.
  const row = (upper: boolean) =>
    floor.rooms.filter((r) => (house.ring ? !floor.rooms.some((q) => q !== r && q.x < r.x + r.w - 1 && q.x + q.w > r.x + 1 && (upper ? q.y < r.y : q.y > r.y)) : upper ? r.y === 0 : r.y > 0 && r.y + r.d === d));
  const across = (upper: boolean) => {
    const holes = floor.gaps
      .filter((g) => !g.vertical && (house.ring ? sideOf(g.wall) === (upper ? 'orqa' : 'old') : upper ? g.wall.startsWith('shimol') : g.wall === 'janub'))
      .flatMap((g) => [g.x - g.width / 2, g.x + g.width / 2]);
    const ends = house.ring ? faces(house).filter((f) => f.side === (upper ? 'orqa' : 'old')).flatMap((f) => [f.from, f.to]) : upper ? wings(house).flat() : [];
    const rooms = [...row(upper).flatMap((r) => [r.x, r.x + r.w]), ...ends];
    holes.push(...ends);
    return [
      [-o, ...holes, w + o],
      [-o, ...rooms, w + o],
      [-o, w + o],
    ];
  };
  const below = index === 0 ? house.porch : 0;
  across(true).forEach((points, i) => shapes.push(...chain(points, -o - 550 - i * 620)));
  across(false).forEach((points, i) => shapes.push(...chain(points, d + o + below + 700 + i * 620)));
  // The notch has sizes of its own, inside it.
  for (const n of house.ring ? [] : house.notches) {
    const holes = floor.gaps.filter((g) => !g.vertical && g.wall.startsWith('kertik') && g.x > n.x1 && g.x < n.x2).flatMap((g) => [g.x - g.width / 2, g.x + g.width / 2]);
    shapes.push(...chain([n.x1, ...holes, n.x2], n.y2 - 420), ...chain([-o, n.y2], n.x1 > -o ? n.x1 + 420 : n.x2 - 420, true));
  }
  const column = floor.rooms.filter((r) => !floor.rooms.some((q) => (house.ring ? q !== r && q.y < r.y + r.d - 1 && q.y + q.d > r.y + 1 : q.y === r.y) && q.x < r.x));
  shapes.push(...chain([-o, ...column.flatMap((r) => [r.y, r.y + r.d]), d + o], -o - 550, true));
  shapes.push(...chain([-o, d + o], -o - 1170, true));
  // Axes of the walls that carry the slab.
  const across_ = d + o + below + 700 + 2 * 620 + 560;
  shapes.push(...axis(-o / 2, across_, '1'), ...axis(w + o / 2, across_, '2'));
  const down = -o - 1170 - 560;
  const carriers = [-o / 2, ...new Set((house.spans ? house.spans.filter((s) => s.way === 'y').map((s) => s.at) : floor.walls.filter((x) => x.thickness === WALL.middle).map((x) => x.y1))), d + o / 2];
  carriers.sort((a, b) => b - a).forEach((y, i) => shapes.push(...axis(down, y, AXES[i] ?? String(i))));
  const [x0, y0] = [down - 320, -o - 550 - 2 * 620 - 480];
  return {
    name: house.floors.length > 1 ? `${index + 1}-qavat rejasi` : 'Uy rejasi',
    x: x0,
    y: y0,
    w: w + o + 420 - x0,
    h: across_ + 320 - y0,
    shapes,
  };
}

/** Columns of the veranda, by the middle; none stands in front of the entrance. */
export function columns(house: House): number[] {
  if (!house.porch) return [];
  const [from, to] = [-WALL.outer + 200, house.w + WALL.outer - 200];
  const entry = house.floors[0]?.gaps.find((g) => g.kind === 'entry');
  const count = Math.max(2, Math.round((to - from) / 2600));
  return Array.from({ length: count + 1 }, (_, i) => Math.round(from + ((to - from) * i) / count)).map((x) => {
    const near = entry && Math.abs(x - entry.x) < entry.width / 2 + 250;
    return near ? entry.x + (x < entry.x ? -1 : 1) * (entry.width / 2 + 350) : x;
  });
}

export interface FrontLook {
  wall: Ink;
  trim: Ink;
  roof: Ink;
  plinth: Ink;
  /** What the outside is finished with; the table of finishes says the same. */
  finish: string;
}
export const FRONT_LOOK: Record<House['input']['front'], FrontLook> = {
  zamonaviy: {
    wall: '#e9e7e2',
    trim: '#3d4246',
    roof: '#4a4d50',
    plinth: '#8d8f90',
    finish: 'Och rangli fasad bo‘yog‘i, to‘q kulrang rom',
  },
  milliy: {
    wall: '#ead9ba',
    trim: '#7a4e2b',
    roof: '#8a4a35',
    plinth: '#a08d6f',
    finish: 'Qum rangli fasad bo‘yog‘i, yog‘och ayvon',
  },
  klassik: {
    wall: '#f3eee4',
    trim: '#c9bda6',
    roof: '#6a4a3c',
    plinth: '#b3aa99',
    finish: 'Sut rangli fasad bo‘yog‘i, bezak ramkalar',
  },
  gishtli: { wall: '#b4694a', trim: '#f0e6da', roof: '#3b3532', plinth: '#6f5a50', finish: 'Pardoz g‘isht, bo‘yoqsiz' },
  minimal: { wall: '#f4f3f0', trim: '#1f2224', roof: '#e2e0dc', plinth: '#a9a9a7', finish: 'Oq fasad bo‘yog‘i, qora ingichka rom' },
  hitek: { wall: '#a7abad', trim: '#26292b', roof: '#33373a', plinth: '#5d6163', finish: 'Beton ko‘rinishli kulrang fasad, qora rom' },
  loft: { wall: '#8f4a38', trim: '#1d1f20', roof: '#2b2a29', plinth: '#4a4441', finish: 'To‘q qizil pardoz g‘isht, qora rom' },
  travertin: { wall: '#dccbb0', trim: '#efe5d3', roof: '#b39f80', plinth: '#9b8b72', finish: 'Travertin plita, tosh ramkalar' },
  sharqona: { wall: '#f1e4c9', trim: '#4f7f86', roof: '#7d4733', plinth: '#b09a76', finish: 'Iliq oq fasad, feruza bezak, ayvon' },
  ortayer: { wall: '#f6efe2', trim: '#d9a77a', roof: '#b4593a', plinth: '#c4ae8d', finish: 'Oq suvoq, sopol rang ramka va tom' },
  skandinav: { wall: '#f2f2ef', trim: '#2c3134', roof: '#2e3336', plinth: '#85898a', finish: 'Oq fasad bo‘yog‘i, qora tom va rom' },
  barn: { wall: '#a9794f', trim: '#24272a', roof: '#26292c', plinth: '#6d6f70', finish: 'Yog‘och taxta (planken), qora tom va rom' },
};
/** The style with the colours the customer has given: for the whole house. */
export function frontLook(house: House): FrontLook & { door: Ink } {
  const style = FRONT_LOOK[house.input.front];
  const own = house.input.outside;
  const ink = (colour: string | undefined, usual: Ink): Ink => (colour as Ink | undefined) ?? usual;
  if (!own) return { ...style, door: '#5b4636' };
  const all = own.walls?.hamma;
  const mixed = Object.keys(own.walls ?? {}).some((k) => k !== 'hamma');
  const finish = mixed ? 'Devorlar har xil, siz tanlagan pardoz va ranglar' : all ? `${FINISHES.find((f) => f.id === frontOf(house).facade)!.words}, siz tanlagan rang` : style.finish;
  return { wall: ink(all?.colour, style.wall), trim: ink(own.trim, style.trim), roof: ink(own.roof?.colour, style.roof), plinth: ink(own.plinth, style.plinth), door: ink(own.door, '#5b4636'), finish };
}
/** Finish and colour of one side of one storey. */
export function wallLook(house: House, storey: number, side: RoofSide): { finish: FinishId; colour: Ink } {
  const own = wallWish(house.input.outside, storey, side);
  return { finish: own.finish ?? frontOf(house).facade, colour: (own.colour as Ink | undefined) ?? FRONT_LOOK[house.input.front].wall };
}
/** Height of the arch over its springs at this distance from the left edge of the window. */
const archAt = (g: Pick<HouseGap, 'width' | 'height'>, along: number) => archPoints(g, 40).reduce((p, q) => (Math.abs(q[0] + g.width / 2 - along) < Math.abs(p[0] + g.width / 2 - along) ? q : p))[1];
/** A window with an arched top as seen from outside, `more` larger all around: its corner is (x, y). */
export function archShape(g: Pick<HouseGap, 'width' | 'height'> & { sill?: number }, x: number, y: number, more: number, look: Omit<Extract<Shape, { t: 'poly' }>, 't' | 'points'>): Shape {
  const wide = { width: g.width + 2 * more, height: g.height + more };
  const spring = y - more + archRise(wide);
  const [mid, foot] = [x + g.width / 2, y + g.height + (g.sill ? more : 0)];
  return { t: 'poly', points: [[mid - wide.width / 2, foot], ...archPoints(wide).map(([a, up]): [number, number] => [mid + a, spring - up]), [mid + wide.width / 2, foot]], ...look };
}
/** A flat canopy over the entrance: only plain fronts have it. */
export const hasCanopy = (house: House): boolean => !house.porch && (house.input.outside?.canopy ?? frontOf(house).frames === 'yoq');
/** A colour made darker (below 0) or lighter. */
export function shade(ink: Ink, by: number): Ink {
  if (!ink.startsWith('#')) return ink;
  const part = (i: number) => {
    const v = parseInt(ink.slice(i, i + 2), 16);
    return Math.round(by < 0 ? v * (1 + by) : v + (255 - v) * by).toString(16).padStart(2, '0');
  };
  return `#${part(1)}${part(3)}${part(5)}`;
}
/** The top of the roof along a cut from the yard to the street: only the points where it bends. */
export function roofCut(house: House, x: number): [number, number][] {
  const roof = pitchedRoof(house);
  if (!roof) return [];
  const step = 50;
  const points: [number, number][] = roof.free && roof.rise(x, roof.y0) > 5 ? [[roof.y0, 0]] : [];
  for (let y = roof.y0; y <= roof.y1; y += step) points.push([y, roof.rise(x, y)]);
  points.push([roof.y1, 0]);
  return points.filter(([y, h], i) => {
    const [p, q] = [points[i - 1], points[i + 1]];
    return !p || !q || Math.abs((h - p[1]) / (y - p[0]) - (q[1] - h) / (q[0] - y)) > 0.05;
  });
}
/** Height of the walls above the ground floor level, with the slab over the last storey. */
export const wallTop = (house: House): number => house.floors.length * (house.tall.ceiling + SLAB);
export const houseTop = (house: House): number => wallTop(house) + house.roof.height;

export type Side = 'old' | 'orqa' | 'ong';
export const SIDE_NAMES: Record<Side, string> = { old: 'Old fasad', orqa: 'Orqa fasad', ong: 'Yon fasad' };

export const levelMark = (x: number, y: number, mm: number): Shape[] => [
  { t: 'line', x1: x - 500, y1: y, x2: x + 1150, y2: y, ink: 'ink', width: 12 },
  {
    t: 'poly',
    points: [
      [x, y],
      [x - 110, y - 160],
      [x + 110, y - 160],
    ],
    stroke: 'ink',
    width: 12,
  },
  { t: 'text', x: x + 180, y: y - 60, text: levelText(mm), size: SMALL, ink: 'ink', anchor: 'start' },
];

/** What is not glass of the house itself: the windows of the roof are not in the plans. */
const ROOF_GLASS = '#a9cad8';
type Flat = [number, number];
/** Windows that lie in the roof and chimneys, as seen from one side. */
function roofThings(house: House, side: Side, place: (at: number) => number, top: number): Shape[] {
  const made = roofShape(house);
  if (!made) return [];
  const flank = side === 'ong';
  const on = ([x, y, z]: readonly number[]): Flat => [place(flank ? y! : x!), -top - z!];
  return made.things.filter((t) => !t.left).flatMap((t): Shape[] => {
    if (t.kind === 'mori') {
      const x = place(flank ? t.y : t.x);
      return [box(x - t.w / 2, -top - chimneyTop(house, t), t.w, chimneyTop(house, t) - t.z, { fill: '#a06a50', stroke: 'ink', width: 14 }), box(x - t.w / 2 - 50, -top - chimneyTop(house, t) - 50, t.w + 100, 50, { fill: 'ink' })];
    }
    return t.glass && t.side === side ? [{ t: 'poly', points: t.glass.map(on), fill: ROOF_GLASS, stroke: 'ink', width: 30 }] : [];
  });
}
/** A chimney goes half a metre over the ridge. */
export const chimneyTop = (house: House, t: { z: number }): number => Math.max(house.roof.height + 500, t.z + 1200);
/** The roof of the customer from one side: its slopes and gables from the far ones to the near ones. */
function roofFront(house: House, side: Side, place: (at: number) => number, top: number): Shape[] {
  const made = roofShape(house);
  if (!made) return [];
  const look = frontLook(house);
  const last = house.floors.length - 1;
  const flank = side === 'ong';
  const toEye = (x: number, y: number) => (flank ? x : side === 'old' ? y : -y);
  const on = ([x, y, z]: readonly number[]): Flat => [place(flank ? y! : x!), -top - z!];
  const list: { near: number; shape: Shape }[] = [];
  const mid = (points: readonly (readonly number[])[]) => points.reduce((a, p) => a + toEye(p[0]!, p[1]!), 0) / points.length;
  for (const p of made.pieces) {
    const [a, b] = p.plane;
    // A slope is seen when it falls towards the eye.
    const falls = -toEye(a, b);
    if (falls < 1e-4) continue;
    list.push({ near: mid(p.points), shape: { t: 'poly', points: p.points.map(([x, y]) => on([x, y, a * x + b * y + p.plane[2]])), fill: falls < 0.3 ? shade(look.roof, 0.08) : look.roof, stroke: 'ink', width: 14 } });
  }
  for (const w of made.walls) if (w.side === side) list.push({ near: mid(w.points) + 1, shape: { t: 'poly', points: w.points.map(on), fill: w.of === 'dormer' ? look.trim : wallLook(house, last, side).colour, stroke: 'ink', width: 14 } });
  return [...list.sort((p, q) => p.near - q.near).map((x) => x.shape), ...roofThings(house, side, place, top)];
}

/** Outer walls seen from one side, the nearest last; one that stands wholly behind another is not seen. */
export function seenFrom(house: House, side: Side): Face[] {
  const looking = faces(house).filter((f) => f.side === side).sort((a, b) => a.out * (a.at - b.at));
  return looking.filter((f, i) => !looking.slice(i + 1).some((k) => k.from <= f.from && k.to >= f.to));
}
/** The house seen from one side, with its real windows and doors, levels in metres and sizes in millimetres. */
export function frontSheet(house: House, side: Side, bare = false): Sheet {
  const { ceiling } = house.tall;
  const look = frontLook(house);
  const o = WALL.outer;
  const flank = side === 'ong';
  const wide = flank ? house.outerD : house.outerW;
  /** Along the wall as seen from outside, from its left end. */
  const place = (at: number) => (flank ? house.d + o - at : side === 'orqa' ? house.w + o - at : at + o);
  const along = (g: HouseGap) => place(flank ? g.y : g.x);
  const front = frontOf(house);
  const visible = seenFrom(house, side);
  const top = wallTop(house);
  const { roof } = house;
  // Up is minus: the drawing has the ground floor at zero.
  const shapes: Shape[] = [];
  const seen = house.floors.flatMap((f, i) =>
    f.gaps.filter((g) => visible.some((v) => v.id === g.wall)).map((g) => ({ g, base: i * (ceiling + SLAB) })),
  );
  shapes.push({ t: 'line', x1: -1500, y1: PLINTH, x2: wide + 1500, y2: PLINTH, ink: 'ink', width: 40 });
  const nearest = visible.at(-1);
  // Storeys of one look are one wall, others are laid one over the other.
  const storeys = house.floors.map((_, i) => wallLook(house, i, side));
  const even = storeys.every((x) => x.finish === storeys[0]!.finish && x.colour === storeys[0]!.colour);
  const body = (f: Face) => {
    const [a, b] = [place(f.from), place(f.to)].sort((p, q) => p - q) as [number, number];
    const far = nearest !== undefined && Math.abs(f.at - nearest.at) > 1;
    shapes.push(box(a, 0, b - a, PLINTH, { fill: far ? shade(look.plinth, -0.12) : look.plinth, stroke: 'ink', width: 14 }));
    for (const [i, { finish, colour }] of (even ? storeys.slice(0, 1) : storeys).entries()) {
      const [low, high] = even ? [0, top] : [i * (ceiling + SLAB), (i + 1) * (ceiling + SLAB)];
      // A wall that stands further away is a little darker.
      shapes.push(box(a, -high, b - a, high - low, { fill: far ? shade(colour, -0.1) : colour, stroke: 'ink', width: 18 }));
      const seam = shade(colour, finish === 'yogoch' ? -0.18 : finish === 'tosh' ? -0.14 : 0.16);
      const rows = finish === 'gisht' ? 300 : finish === 'tosh' ? 600 : 0;
      if (rows) for (let y = low + rows; y < high; y += rows) shapes.push({ t: 'line', x1: a, y1: -y, x2: b, y2: -y, ink: seam, width: 10 });
      if (finish === 'yogoch') for (let x = a + 300; x < b - 50; x += 300) shapes.push({ t: 'line', x1: x, y1: -high, x2: x, y2: -low, ink: seam, width: 12 });
    }
    if (roof.kind === 'flat') shapes.push(box(a - 60, -top - roof.height, b - a + 120, roof.height, { fill: far ? shade(look.roof, -0.1) : look.roof, stroke: 'ink', width: 18 }));
  };
  visible.forEach(body);
  const e = roof.eaves;
  const pitched = house.notches.length ? pitchedRoof(house) : null;
  if (roof.free) shapes.push(...roofFront(house, side, place, top));
  else if (pitched) {
    // Parts of the roof one behind another, the nearest last.
    const near = (p: (typeof pitched.parts)[number]) => (flank ? p.x1 : side === 'old' ? p.y1 : -p.y0);
    const [main, ...rest] = pitched.parts;
    const parts = flank ? [...pitched.parts].sort((p, q) => near(p) - near(q)) : side === 'old' ? [...rest, main!] : [main!, ...rest];
    for (const p of parts) {
      const [a, b] = (flank ? [p.y0, p.y1] : [p.x0, p.x1]).map(place).sort((m, n) => m - n) as [number, number];
      const lean = flank === p.upright ? p.lean : p.run;
      shapes.push({ t: 'poly', points: [[a, -top], [a + lean, -top - p.height], [b - lean, -top - p.height], [b, -top]], fill: look.roof, stroke: 'ink', width: 18 });
    }
  } else if (roof.kind !== 'flat') {
    const gableSide = roof.kind === 'gable' && flank;
    // The ridge runs along the front; hips lean in by half of the depth.
    const lean =
      roof.kind === 'hip' ? Math.min(wide / 2 + e, flank ? wide / 2 + e : house.outerD / 2 + e) : gableSide ? wide / 2 + e : 0;
    shapes.push({
      t: 'poly',
      points: [
        [-e, -top],
        [-e + lean, -top - roof.height],
        [wide + e - lean, -top - roof.height],
        [wide + e, -top],
      ],
      fill: gableSide ? look.wall : look.roof,
      stroke: 'ink',
      width: 18,
    });
    if (gableSide)
      for (const s of [-1, 1])
        shapes.push({
          t: 'line',
          x1: wide / 2 + s * (wide / 2 + e),
          y1: -top,
          x2: wide / 2,
          y2: -top - roof.height,
          ink: look.roof,
          width: 160,
        });
  }
  if (!roof.free && roof.kind !== 'flat') shapes.push(...roofThings(house, side, place, top));
  for (const { g, base } of seen) {
    const [x, y] = [along(g) - g.width / 2, -base - g.sill - g.height];
    const frame = front.frames === 'yoq' ? 0 : 120;
    if (frame && g.arch) shapes.push(archShape(g, x, y, frame, { fill: look.trim, stroke: 'ink', width: 10 }));
    else if (frame)
      shapes.push(
        box(x - frame, y - frame, g.width + 2 * frame, g.height + (g.sill ? 2 : 1) * frame, {
          fill: look.trim,
          stroke: 'ink',
          width: 10,
        }),
      );
    if (g.kind === 'window') {
      const pane = { fill: 'glass', stroke: frame ? 'ink' : look.trim, width: frame ? 24 : 60 } as const;
      shapes.push(g.arch ? archShape(g, x, y, 0, pane) : box(x, y, g.width, g.height, pane));
      const parts = leavesOf(g.width);
      for (let i = 1; i < parts; i++) {
        const at = x + (g.width * i) / parts;
        shapes.push({ t: 'line', x1: at, y1: y + (g.arch ? archRise(g) - archAt(g, at - x) : 0), x2: at, y2: y + g.height, ink: frame ? 'ink' : look.trim, width: frame ? 24 : 50 });
      }
    } else {
      shapes.push(box(x, y, g.width, g.height, { fill: look.door, stroke: 'ink', width: 24 }));
      shapes.push({ t: 'circle', x: x + g.width - 130, y: y + g.height / 2, r: 45, fill: '#d8c9b0' });
      if (!house.porch)
        for (let i = 0; i < 3; i++)
          shapes.push(
            box(x - 250 - i * 150, i * 150, g.width + 500 + i * 300, 150, { fill: '#b9bab8', stroke: 'ink', width: 12 }),
          );
      if (hasCanopy(house)) shapes.push(box(x - 500, y - 280, g.width + 1000, 160, { fill: look.trim }));
    }
  }
  if (house.porch) {
    if (side === 'old') {
      for (const c of columns(house))
        shapes.push(box(c + o - 100, -2500, 200, 2500, { fill: look.trim, stroke: 'ink', width: 12 }));
      shapes.push(box(-200, -2800, wide + 400, 300, { fill: look.trim, stroke: 'ink', width: 14 }));
    } else if (flank) {
      shapes.push(box(-house.porch, 0, house.porch, PLINTH, { fill: look.plinth, stroke: 'ink', width: 14 }));
      shapes.push(box(-house.porch + 75, -2500, 200, 2500, { fill: look.trim, stroke: 'ink', width: 12 }));
      shapes.push(box(-house.porch - 150, -2800, house.porch + 150, 300, { fill: look.trim, stroke: 'ink', width: 14 }));
    }
  }
  if (bare) {
    // Only the look, for choosing: no sizes.
    const [high, edge] = [top + roof.height + PLINTH, 900];
    return { name: SIDE_NAMES[side], x: -edge, y: PLINTH - high - 500, w: wide + 2 * edge, h: high + 700, shapes };
  }
  const left = flank ? house.porch : 0;
  // Heights of the ground floor window on the left, levels on the right.
  const sample = seen.find(({ g }) => g.kind === 'window' && g.height > 1000) ?? seen.find(({ g }) => g.kind === 'window');
  const heights = [PLINTH, 0, -top, -top - roof.height];
  shapes.push(...chain(heights, -left - 1500, true));
  if (sample)
    shapes.push(
      ...chain(
        [0, -sample.base - sample.g.sill, -sample.base - sample.g.sill - sample.g.height, -sample.base - ceiling - SLAB],
        -left - 900,
        true,
      ),
    );
  const levels = [-PLINTH, 0, ...house.floors.map((_, i) => (i + 1) * (ceiling + SLAB)), houseTop(house)];
  for (const mm of levels) shapes.push(...levelMark(wide + 1300, -mm, mm));
  const holes = seen.filter(({ base }) => base === 0).flatMap(({ g }) => [along(g) - g.width / 2, along(g) + g.width / 2]);
  shapes.push(...chain([0, ...holes, ...(visible.length > 1 ? visible.flatMap((f) => [place(f.from), place(f.to)]) : []), wide], PLINTH + 750));
  shapes.push(...chain([0, wide], PLINTH + 1370));
  const x0 = -left - 2100;
  const y0 = -top - roof.height - 500;
  return { name: SIDE_NAMES[side], x: x0, y: y0, w: wide + 2650 - x0, h: PLINTH + 1700 - y0, shapes };
}

/** The house cut across through a window of a front room: heights of floors, windows and the roof. */
export function sectionSheet(house: House): Sheet {
  const { ceiling } = house.tall;
  const o = WALL.outer;
  const top = wallTop(house);
  const { roof } = house;
  const cut = cutOf(house);
  /** The house is cut where it is deepest, and the drawing begins at its back wall there. */
  const outerD = cut.y1 - cut.y0 + 2 * o;
  const first = house.floors[0] as HouseFloor;
  const carriers = (house.spans ? [...new Set(house.spans.filter((s) => s.way === 'y' && s.from < cut.x && s.to > cut.x).map((s) => s.at - cut.y0))] : [...new Set(first.walls.filter((x) => x.thickness === WALL.middle).map((x) => x.y1))]).sort((a, b) => a - b);
  /** The middle of the deepest room that is cut: words stand there. */
  const edges = [0, ...carriers, cut.y1 - cut.y0];
  const clearMiddle = edges.slice(1).map((b, i) => [edges[i]!, b] as const).sort((p, q) => q[1] - q[0] - p[1] + p[0]).map(([a, b]) => (a + b) / 2 + o)[0]!;
  const shapes: Shape[] = [];
  shapes.push({ t: 'line', x1: -1500, y1: PLINTH, x2: outerD + 1500, y2: PLINTH, ink: 'ink', width: 40 });
  // Under the ground only a sign: the foundation is calculated by an engineer.
  for (const x of [0, ...carriers.map((y) => y + o - WALL.middle / 2), outerD - o])
    shapes.push({ t: 'line', x1: x + 150, y1: PLINTH, x2: x + 150, y2: PLINTH + 500, ink: 'soft', width: 30, dash: true });
  shapes.push(box(0, 0, outerD, PLINTH, { fill: 'floor', stroke: 'ink', width: 14 }));
  const e = roof.eaves;
  if (roof.kind === 'flat')
    for (const x of [0, outerD - 250]) shapes.push(box(x, -top - roof.height, 250, roof.height, { fill: 'wall' }));
  else
    shapes.push({
      t: 'poly',
      points: house.notches.length || roof.free
        ? roofCut(house, cut.x).map(([y, high]): [number, number] => [y - cut.y0 + o, -top - high])
        : [
            [-e, -top],
            [outerD / 2, -top - roof.height],
            [outerD + e, -top],
          ],
      fill: 'floor',
      stroke: 'ink',
      width: 30,
    });
  house.floors.forEach((floor, i) => {
    const base = i * (ceiling + SLAB);
    for (const [x, t] of [[0, o], ...carriers.map((y) => [y + o - WALL.middle / 2, WALL.middle]), [outerD - o, o]] as [
      number,
      number,
    ][])
      shapes.push(box(x, -base - ceiling, t, ceiling, { fill: 'wall' }));
    shapes.push(box(0, -base - ceiling - SLAB, outerD, SLAB, { fill: 'wall' }));
    for (const [wall, x] of [
      ['shimol', 0],
      ['janub', outerD - o],
    ] as const) {
      const at = wall === 'janub' ? cut.y1 + o / 2 : cut.y0 - o / 2;
      const g = floor.gaps.find((k) => (house.ring ? !k.vertical && Math.abs(k.y - at) < 2 : k.wall === wall) && k.kind === 'window' && k.height > 1000);
      if (g) shapes.push(box(x - 5, -base - g.sill - g.height, o + 10, g.height, { fill: 'glass', stroke: 'ink', width: 14 }));
    }
    const x = outerD - o - 700;
    shapes.push(...chain([-base, -base - ceiling], x, true));
    shapes.push({ t: 'text', x: house.ring ? clearMiddle : outerD / 2, y: -base - ceiling / 2, text: `${i + 1}-qavat`, size: 300, ink: 'ink', bold: true });
  });
  const window = first.gaps.find((g) => g.kind === 'window' && g.height > 1000);
  if (window) shapes.push(...chain([0, -window.sill, -window.sill - window.height, -ceiling, -ceiling - SLAB], -900, true));
  shapes.push(...chain([PLINTH, 0, -top, -top - roof.height], -1500, true));
  for (const mm of [-PLINTH, 0, ...house.floors.flatMap((_, i) => [(i + 1) * (ceiling + SLAB)]), houseTop(house)])
    shapes.push(...levelMark(outerD + 1300, -mm, mm));
  shapes.push(
    ...chain(
      [0, o, ...carriers.flatMap((y) => [y + o - WALL.middle / 2, y + o + WALL.middle / 2]), outerD - o, outerD],
      PLINTH + 1000,
    ),
  );
  shapes.push(...chain([0, outerD], PLINTH + 1620));
  const y0 = -top - roof.height - 500;
  return { name: 'Kesim', x: -2100, y: y0, w: outerD + 2650 + 2100, h: PLINTH + 1950 - y0, shapes };
}

/** Where the house stands on the plot. */
export const placeOnPlot = (house: House): Place => placeOf(house);
/** From the plan of the house to the plot, in millimetres. */
export function toPlot(house: House): (x: number, y: number) => [number, number] {
  const p = placeOnPlot(house);
  const o = WALL.outer;
  return house.sideways ? (x, y) => [p.x + p.w - (y + o), p.y + x + o] : (x, y) => [p.x + x + o, p.y + y + o];
}

/** The house and its veranda on the plot, corner after corner. */
export function plotOutline(house: House): [number, number][] {
  const put = toPlot(house);
  const street = house.d + WALL.outer;
  return outline(house).map(([x, y]) => put(x, y === street ? y + house.porch : y));
}
/** Free ground of the plot around the house and its veranda, mm². */
export const yardArea = (house: House): number => groundOf(cornersOf(house.input)) - footprint(house) - house.outerW * house.porch;

export function plotSheet(house: House): Sheet {
  const { W, D, w, d, x, y, front, back, right } = placeOnPlot(house);
  const text = Math.max(W, D) / 38;
  const at = (points: number[], line: number, vertical = false) => {
    // The plot is much larger than the house, so its sizes are drawn larger too.
    const k = text / SMALL;
    return chain(
      points.map((p) => p / k),
      line / k,
      vertical,
      SMALL,
      k,
    ).map((s) => scaled(s, k));
  };
  const shapes: Shape[] = [
    box(-W * 0.1, D, W * 1.2, text * 3.2, { fill: 'floor' }),
    { t: 'text', x: W / 2, y: D + text * 2, text: 'Ko‘cha', size: text, ink: 'soft' },
    { t: 'poly', points: cornersOf(house.input), fill: 'ground', stroke: 'ink', width: text / 6 },
    { t: 'poly', points: plotOutline(house), fill: 'paper', stroke: 'ink', width: text / 4 },
    { t: 'text', x: x + w / 2, y: y + d / 2, text: house.porch ? 'Uy va ayvon' : 'Uy', size: fit(house.porch ? 'Uy va ayvon' : 'Uy', text * 1.3, w * 0.9), ink: 'ink', bold: true },
    {
      t: 'text',
      x: x + w / 2,
      y: y + d / 2 + text * 1.4,
      text: sizeText(w, d),
      size: fit(sizeText(w, d), text, w * 0.9),
      ink: 'ink',
    },
  ];
  if (back > text * 5)
    shapes.push({
      t: 'text',
      x: W / 2,
      y: back / 2,
      text: `Hovli, ${areaText(yardArea(house))}`,
      size: fit('Hovli, 000,0 m²', text, W * 0.8),
      ink: 'ink',
    });
  shapes.push(...at([0, x, x + w, W], -text * 1.6), ...at([0, W], -text * 4));
  shapes.push(...at([0, back, D - front, D], -text * 1.6, true), ...at([0, D], -text * 4, true));
  void right;
  const pad = text * 6;
  return { name: 'Yer va uy joylashuvi', x: -pad, y: -pad, w: W + pad + text * 2, h: D + pad + text * 3.4, shapes };
}
export function scaled(s: Shape, k: number): Shape {
  if (s.t === 'line') return { ...s, x1: s.x1 * k, y1: s.y1 * k, x2: s.x2 * k, y2: s.y2 * k, width: s.width * k };
  if (s.t === 'text') return { ...s, x: s.x * k, y: s.y * k, size: s.size * k };
  return s;
}
