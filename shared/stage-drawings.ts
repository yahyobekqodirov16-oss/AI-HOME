/** Drawings of the building stages: every one is made from the house and the sizes in house-stages.ts. */
import {
  AXES,
  axis,
  box,
  chain,
  columns,
  fit,
  furniture,
  levelMark,
  markOf,
  metres,
  opening,
  openingTypes,
  roofCut,
  sizeText,
  wallTop,
  type Ink,
  type Shape,
  type Sheet,
} from './drawing.js';
import { PLINTH, SLAB, WALL, type House, type HouseFloor, type HouseGap, type HouseSpace } from './house-maker.js';
import { cutOf, faces, outerWalls, outline, spansOf, wings } from './house-shape.js';
import { flightsInto, turnsOf } from './house-lists.js';
import { APRON } from './yard-things.js';
import {
  BASE,
  BELT,
  FLAT,
  LINTEL,
  MESH,
  PLATE,
  ROW,
  TIMBER,
  carriers,
  cores,
  flatRoof,
  lintels,
  padBarCount,
  padWidth,
  pitchedRoof,
  roofRise,
  trenchWidth,
  type PitchedRoof,
} from './house-stages.js';
import { ROOFS } from './outside-look.js';
import { areaOf, type RoofShape } from './roof-shape.js';

export const CONCRETE: Ink = '#c9c5bb';
export const STEEL: Ink = '#b03a2e';
export const WOOD: Ink = '#cf9f5f';
export const BRICK: Ink = '#d9a489';
export const SOIL: Ink = '#e6dcc8';
export const SAND: Ink = '#efe2b4';
const o = WALL.outer;

export const line = (x1: number, y1: number, x2: number, y2: number, ink: Ink = 'ink', width = 16, dash = false): Shape => ({
  t: 'line',
  x1,
  y1,
  x2,
  y2,
  ink,
  width,
  ...(dash && { dash }),
});
export const text = (x: number, y: number, words: string, size = 260, ink: Ink = 'ink', more: Partial<Extract<Shape, { t: 'text' }>> = {}): Shape => ({
  t: 'text',
  x,
  y,
  text: words,
  size,
  ink,
  ...more,
});
/** A note with a line from it to the thing it is about. */
export const note = (x: number, y: number, tx: number, ty: number, words: string, size: number): Shape[] => [
  line(x, y, tx, ty, 'ink', size / 16),
  { t: 'circle', x, y, r: size / 6, fill: 'ink' },
  text(tx + (tx > x ? size / 3 : -size / 3), ty + size / 3, words, size, 'ink', { anchor: tx > x ? 'start' : 'end' }),
];
const PAD = 2300;
/** Chains between the axes and their marks, the same on every plan of the structure. */
function axes(house: House, below = 0): Shape[] {
  const { lines, uprights } = carriers(house);
  const xs = [-o / 2, house.w + o / 2];
  const ys = [-o / 2, ...lines, house.d + o / 2];
  const [down, left] = [house.d + o + below + 900, -o - 1000];
  const sides = outerWalls(house).filter((l) => (house.ring ? l.x1 === l.x2 && !xs.includes(l.x1) : /-(chap|ong)$/.test(l.id))).map((l) => l.x1);
  sides.push(...uprights.map((s) => s.x));
  sides.sort((a, b) => a - b);
  return [
    ...chain(xs, down),
    ...(sides.length ? chain([xs[0] as number, ...sides, xs[1] as number], -o - 1350) : []),
    ...chain(ys, left, true),
    ...axis(xs[0] as number, down + 640, '1'),
    ...axis(xs[1] as number, down + 640, '2'),
    ...ys.toReversed().flatMap((y, i) => axis(left - 660, y, AXES[i] ?? String(i))),
  ];
}
const plan = (house: House, name: string, shapes: Shape[], below = 0): Sheet => ({
  name,
  x: -o - PAD,
  y: -o - PAD + 600,
  w: house.outerW + PAD + 1500,
  h: house.outerD + below + 2 * PAD - 600,
  shapes,
});
/** Strips along all walls that carry: the ring and the lines, by the width of each. */
function strips(house: House, outer: number, middle: number, fill: Ink, inner: Ink = 'paper', stroke: Ink = 'ink'): Shape[] {
  const { lines, spans, uprights } = carriers(house);
  if (house.ring) {
    const look = { fill, stroke, width: 14 } as const;
    return [
      { t: 'poly', points: outline(house, (outer - o) / 2), fill, stroke, width: 20 },
      { t: 'poly', points: outline(house, -(outer + o) / 2), fill: inner, stroke, width: 14 },
      ...spans.map((s) => box(s.x1 + outer / 2 - 15, s.y - middle / 2, s.x2 - s.x1 - outer + 30, middle, look)),
      ...uprights.map((s) => box(s.x - middle / 2, s.y1 + outer / 2 - 15, middle, s.y2 - s.y1 - outer + 30, look)),
    ];
  }
  const [x0, y0] = [-o / 2 - outer / 2, -o / 2 - outer / 2];
  const [w, d] = [house.w + o + outer, house.d + o + outer];
  const edges = [y0 + outer, ...lines.flatMap((y) => [y - middle / 2, y + middle / 2]), y0 + d - outer];
  if (house.notches.length) {
    const grow = (outer - o) / 2;
    const row = wings(house).map(([a, b]) => [a - grow + outer, b + grow - outer] as const);
    const first = edges[2] ?? 0;
    // The corridor follows the notch: its outer wall may be thicker than the inner one beside it.
    const top = [
      ...row.map(([a, b]) => ({ a, b, y: first })),
      ...house.notches.map((n) => ({ a: n.x1 > -o ? n.x1 + grow - outer : x0 + outer, b: n.x2 < house.w + o ? n.x2 - grow + outer : x0 + w - outer, y: n.y2 - grow + outer })),
    ].sort((p, q) => p.a - q.a);
    const bend = (i: number) => (i === 0 ? x0 + outer : i === top.length ? x0 + w - outer : (top[i]!.a + top[i - 1]!.b) / 2);
    const look = { fill: inner, stroke, width: 14 } as const;
    return [
      { t: 'poly', points: outline(house, grow), fill, stroke, width: 20 },
      ...row.map(([a, b]) => box(a, edges[0]!, b - a, edges[1]! - edges[0]!, look)),
      { t: 'poly', points: [[x0 + outer, edges[3]!], ...top.flatMap((p, i): [number, number][] => [[bend(i), p.y], [bend(i + 1), p.y]]), [x0 + w - outer, edges[3]!]], ...look },
      box(x0 + outer, edges[4]!, w - 2 * outer, edges[5]! - edges[4]!, look),
    ];
  }
  const rooms: Shape[] = [];
  for (let i = 0; i < edges.length; i += 2) {
    const [a, b] = [edges[i] as number, edges[i + 1] as number];
    if (b > a) rooms.push(box(x0 + outer, a, w - 2 * outer, b - a, { fill: inner, stroke, width: 14 }));
  }
  return [box(x0, y0, w, d, { fill, stroke, width: 20 }), ...rooms];
}

/** The widest room by the yard, with the walls beside it. */
const widestRoom = (house: House): [number, number] => {
  const list = (house.floors[0] as HouseFloor).rooms;
  const r = list.filter((x) => x.y < 1 && x.d > 2200).sort((a, b) => b.w - a.w)[0] ?? list[0]!;
  return [r.x - o, r.x + r.w + o];
};
/** The widest part of the row towards the yard: words about it stand there. */
const widest = (house: House): readonly [number, number] => house.ring ? widestRoom(house) : wings(house).reduce((p, q) => (q[1] - q[0] > p[1] - p[0] ? q : p));
const midTop = (house: House) => (house.notches.length ? (widest(house)[0] + widest(house)[1]) / 2 : house.w / 2);
const topFit = (house: House, words: string) => (house.notches.length ? fit(words, 300, widest(house)[1] - widest(house)[0] - 1800) : 300);

/** 1. Marking the house on the ground: axes, pegs and the diagonal that proves the corners. */
export function pegSheet(house: House): Sheet {
  const { diagonal } = carriers(house);
  const [x0, y0, x1, y1] = [-o / 2, -o / 2, house.w + o / 2, house.d + o / 2];
  const out = 700;
  return plan(
    house,
    'Belgilash chizmasi',
    [
      box(-o - 1000, -o - 1000, house.outerW + 2000, house.outerD + house.porch + 2000, { fill: SOIL }),
      { t: 'poly', points: outline(house), fill: 'paper', stroke: 'soft', width: 14 },
      ...(house.porch ? [box(-o, house.d + o, house.outerW, house.porch, { fill: 'floor', stroke: 'soft', width: 14 })] : []),
      line(x0, y0, x1, y1, STEEL, 18, true),
      line(x1, y0, x0, y1, STEEL, 18, true),
      ...[y0, y1, ...carriers(house).lines].map((y) => line(x0 - out, y, x1 + out, y)),
      ...[x0, x1].map((x) => line(x, y0 - out, x, y1 + out)),
      ...outerWalls(house).filter((l) => (house.ring ? l.x1 === l.x2 && l.x1 !== x0 && l.x1 !== x1 : /-(chap|ong)$/.test(l.id))).map((l) => line(l.x1, y0 - out, l.x1, l.y2 + out)),
      ...carriers(house).corners.map(([x, y]): Shape => ({ t: 'circle', x, y, r: 130, fill: 'ink' })),
      // The outer corners outside a notch are pegs too: the diagonals are measured from them.
      ...(house.notches.length ? [x0, x1].flatMap((x) => [y0, y1].map((y): Shape => ({ t: 'circle', x, y, r: 130, stroke: 'ink', width: 30 }))) : []),
      box((x0 + x1) / 2 - 2100, (y0 + y1) / 2 - 330, 4200, 660, { fill: 'paper', stroke: STEEL, width: 14 }),
      text((x0 + x1) / 2, (y0 + y1) / 2 + 110, `Ikkala diagonal ${diagonal} mm`, 310, 'ink', { bold: true }),
      ...axes(house, house.porch),
    ],
    house.porch,
  );
}

/** 2. The trench from above with its width everywhere. */
export function trenchSheet(house: House): Sheet {
  const tw = trenchWidth(house);
  const { lines } = carriers(house);
  const [x0, x1, y0, y1] = [-o / 2, house.w + o / 2, -o / 2, house.d + o / 2];
  const shapes = strips(house, tw, tw, SOIL);
  for (const x of columns(house))
    shapes.push(box(x - 450, house.d + o + house.porch - 200 - 450, 900, 900, { fill: SOIL, stroke: 'ink', width: 14 }));
  shapes.push(
    ...[y0, y1, ...lines].map((y) => line(x0, y, x1, y, 'soft', 10, true)),
    ...[x0, x1].map((x) => line(x, y0, x, y1, 'soft', 10, true)),
    text(midTop(house), y0 + tw / 2 + 700, `Xandaq ${tw} mm, chuqurligi ${BASE.depth} mm`, house.ring ? 190 : topFit(house, `Xandaq ${tw} mm, chuqurligi ${BASE.depth} mm`), 'ink', { bold: true }),
    ...chain([x0 - tw / 2, x0 + tw / 2, x1 - tw / 2, x1 + tw / 2], -o - 750),
    ...chain([y0 - tw / 2, y0 + tw / 2, ...lines.flatMap((y) => [y - tw / 2, y + tw / 2]), y1 - tw / 2, y1 + tw / 2], house.w + o + 750, true),
    ...axes(house, house.porch),
  );
  return plan(house, 'Xandaq rejasi', shapes, house.porch);
}

/** 3. The foundation from above: the pad, the strip on it, bars and pads of the veranda columns. */
export function foundationSheet(house: House): Sheet {
  const pw = padWidth(house);
  const { lines } = carriers(house);
  const [x0, x1, y0, y1] = [-o / 2, house.w + o / 2, -o / 2, house.d + o / 2];
  const shapes = strips(house, pw, pw, CONCRETE);
  const edge = house.ring ? faces(house).filter((f) => f.side === 'chap' && f.at === -o).sort((a, b) => b.to - b.from - a.to + a.from)[0] : undefined;
  const cut = edge ? (edge.from + edge.to) / 2 : house.notches[0]?.x1 === -o ? y1 - 1500 : y0 + 1500;
  // The strip lies over the pad, then the rooms are cut out of the pad again.
  shapes.push(...strips(house, BASE.stemOuter, BASE.stemMiddle, '#7c7a75', CONCRETE), ...shapes.slice(1));
  for (const x of columns(house)) {
    const y = house.d + o + house.porch - 200;
    shapes.push(box(x - 300, y - 300, 600, 600, { fill: CONCRETE, stroke: 'ink', width: 14 }), box(x - 150, y - 150, 300, 300, { fill: '#7c7a75' }));
  }
  if (house.porch) shapes.push(text(house.w / 2, house.d + o + house.porch / 2, 'Ustun osti 600 × 600 mm', 260));
  shapes.push(
    ...chain([x0 - pw / 2, x0 - BASE.stemOuter / 2, x0 + BASE.stemOuter / 2, x0 + pw / 2], -o - 750),
    ...chain([x1 - pw / 2, x1 - BASE.stemOuter / 2, x1 + BASE.stemOuter / 2, x1 + pw / 2], -o - 750),
    ...chain([y0 - pw / 2, y0 + pw / 2, ...lines.flatMap((y) => [y - pw / 2, y + pw / 2]), y1 - pw / 2, y1 + pw / 2], house.w + o + 750, true),
    text(midTop(house), (lines[0] ?? 0) / 2, `Tovon ${pw} × ${BASE.padHeight} mm`, 300, 'ink', { bold: true }),
    text(midTop(house), (lines[0] ?? 0) / 2 + 420, `Tasma ${BASE.stemOuter} va ${BASE.stemMiddle} mm`, 300),
    // Where the section on the next drawing is cut.
    line(x0 - pw, cut, x0 + pw, cut, STEEL, 40),
    text(x0 + pw + 200, cut + 90, 'K-1', 280, STEEL, { bold: true, anchor: 'start' }),
    ...axes(house, house.porch),
  );
  return plan(house, 'Poydevor rejasi', shapes, house.porch);
}

/** 4. The foundation cut across: layers, sizes, bars. Up is minus, the finished floor is 0. */
export function foundationDetail(house: House): Sheet {
  const pw = padWidth(house);
  const tw = trenchWidth(house);
  const yard = PLINTH;
  const bottom = yard + BASE.depth;
  const padTop = bottom - BASE.bedding - BASE.padHeight;
  const s = 70;
  const [half, stem] = [pw / 2, BASE.stemOuter / 2];
  const shapes: Shape[] = [
    box(-tw / 2 - 500, yard, tw + 1500, BASE.depth + 250, { fill: SOIL }),
    box(-tw / 2, yard, tw, BASE.depth, { fill: '#f3ecdc', stroke: 'soft', width: 5 }),
    box(-tw / 2, bottom - BASE.bedding, tw, BASE.bedding, { fill: SAND, stroke: 'ink', width: 5 }),
    // Layers of the floor inside the house.
    box(stem, BASE.floorFinish, 1000 + tw / 2 - stem, BASE.floorConcrete, { fill: CONCRETE, stroke: 'ink', width: 5 }),
    box(stem, 0, 1000 + tw / 2 - stem, BASE.floorFinish, { fill: 'paper', stroke: 'ink', width: 5 }),
    box(stem, BASE.floorFinish + BASE.floorConcrete, 1000 + tw / 2 - stem, BASE.floorGravel, { fill: SAND, stroke: 'ink', width: 5 }),
    box(stem, BASE.floorFinish + BASE.floorConcrete + BASE.floorGravel, 1000 + tw / 2 - stem, PLINTH + BASE.topsoil - BASE.floorFinish - BASE.floorConcrete - BASE.floorGravel, { fill: '#f3ecdc', stroke: 'soft', width: 5 }),
    box(-half, padTop, pw, BASE.padHeight, { fill: CONCRETE, stroke: 'ink', width: 9 }),
    box(-stem, 0, 2 * stem, padTop, { fill: CONCRETE, stroke: 'ink', width: 9 }),
    box(-stem, -30, 2 * stem, 30, { fill: 'ink' }),
    box(-o / 2, -330, o, 300, { fill: BRICK, stroke: 'ink', width: 7 }),
    ...[-255, -180, -105].map((y) => line(-o / 2, y, o / 2, y, 'paper', 8)),
    line(-tw / 2 - 700, yard, -stem, yard, 'ink', 14),
  ];
  const count = padBarCount(house);
  const bars = Array.from({ length: count }, (_, i) => -half + 60 + ((pw - 120) * i) / (count - 1));
  const low = padTop + BASE.padHeight - 50;
  shapes.push(line(-half + 40, low + 12, half - 40, low + 12, STEEL, 10));
  for (const x of bars) shapes.push({ t: 'circle', x, y: low - 5, r: 13, fill: STEEL });
  const ring = [-stem + 45, 45, stem - 45, padTop + 180] as const;
  shapes.push({
    t: 'poly',
    points: [
      [ring[0], ring[1]],
      [ring[2], ring[1]],
      [ring[2], ring[3]],
      [ring[0], ring[3]],
    ],
    stroke: STEEL,
    width: 8,
  });
  for (const x of [ring[0] + 18, ring[2] - 18]) for (const y of [ring[1] + 18, ring[3] - 18]) shapes.push({ t: 'circle', x, y, r: 13, fill: STEEL });
  shapes.push(
    ...chain([0, padTop, padTop + BASE.padHeight, bottom], -tw / 2 - 330, true, s),
    ...chain([yard, bottom], -tw / 2 - 560, true, s),
    ...chain([-half, -stem, stem, half], bottom + 140, false, s),
    ...chain([-tw / 2, tw / 2], bottom + 310, false, s),
    text(-tw / 2 - 250, yard - 30, `Hovli −${metres(PLINTH, 3)}`, s, 'ink', { anchor: 'start' }),
    text(tw / 2 + 1000, -40, 'Pol 0,000', s, 'ink', { anchor: 'end' }),
  );
  const right = tw / 2 + 1080;
  const notes: [number, number, string][] = [
    [stem - 20, -15, 'Sement gidroizolyatsiya 30 mm'],
    [tw / 2 + 700, BASE.floorFinish / 2, `Styajka va pardoz ${BASE.floorFinish} mm`],
    [tw / 2 + 600, BASE.floorFinish + 50, `Beton ${BASE.floorConcrete} mm, to‘r Ø6 200 × 200`],
    [tw / 2 + 500, BASE.floorFinish + BASE.floorConcrete + 50, `Shag‘al ${BASE.floorGravel} mm`],
    [tw / 2 + 400, 420, 'Qatlamlab shibbalangan tuproq'],
    [ring[2] - 18, ring[1] + 330, 'Tasma: 4Ø12, xomut Ø8 har 300'],
    [bars.at(-1) ?? 0, low - 5, `Tovon: ${count}Ø12, ko‘ndalang Ø10 har 200`],
    [tw / 2 - 60, bottom - 50, `Qum-shag‘al ${BASE.bedding} mm`],
  ];
  notes.forEach(([x, y, words], i) => shapes.push(...note(x, y, right, -160 + i * 230, words, s)));
  return { name: 'Poydevor kesimi, K-1', x: -tw / 2 - 800, y: -450, w: tw + 3300, h: bottom + 450 + 450, shapes };
}

/** Joints of walls where steel mesh lies between the bricks. */
export function wallJoints(house: House, index: number): [number, number][] {
  const floor = house.floors[index] as HouseFloor;
  const { lines, corners, spans, uprights } = carriers(house);
  if (house.ring)
    return [
      ...corners,
      ...spans.flatMap((s): [number, number][] => [[s.x1 + o / 2, s.y], [s.x2 - o / 2, s.y]]),
      ...uprights.flatMap((s): [number, number][] => [[s.x, s.y1 + o / 2], [s.x, s.y2 - o / 2]]),
      ...floor.walls.filter((w) => w.thickness === WALL.part).flatMap((w): [number, number][] => [[w.x1, w.y1], [w.x2, w.y2]]),
    ];
  const [y0, y1] = [-o / 2, house.d + o / 2];
  return [
    ...corners,
    ...spans.flatMap((s): [number, number][] => [[s.x1, s.y], [s.x2, s.y]]),
    ...floor.walls
      .filter((w) => w.thickness === WALL.part)
      .flatMap((w): [number, number][] => [
        [w.x1, w.y1 === 0 ? y0 : (lines.at(-1) ?? 0)],
        [w.x1, w.y1 === 0 ? (lines[0] ?? 0) : y1],
      ]),
  ];
}

/** Every outer wall with its openings: those at the edge outside the plan, the others beside themselves. */
function freeChains(house: House, holes: (wall: string) => number[]): Shape[] {
  return faces(house).flatMap((f) => {
    const far = f.at === (f.vertical ? (f.out < 0 ? -o : house.w + o) : f.out < 0 ? -o : house.d + o);
    if (!far && f.to - f.from < 1500) return [];
    const away = f.side === 'old' && far ? 480 : far ? 750 : 420;
    return chain([f.from, ...holes(f.id), f.to], f.at + f.out * away, f.vertical);
  });
}
/** 5. Plan for the bricklayer: walls with their thickness, exact places of openings, lintels, cores and mesh. */
export function masonrySheet(house: House, index: number): Sheet {
  const floor = house.floors[index] as HouseFloor;
  const { w, d } = house;
  const types = lintels(house);
  const shapes: Shape[] = [{ t: 'poly', points: outline(house), fill: BRICK, stroke: 'ink', width: 18 }];
  for (const r of floor.rooms) shapes.push(box(r.x, r.y, r.w, r.d, { fill: 'paper', stroke: 'ink', width: 10 }));
  for (const r of floor.rooms.filter((x) => x.use === 'stairs'))
    shapes.push(box(r.x, r.y + r.d - 5, r.w, WALL.middle + 10, { fill: 'paper' }));
  const thickness = new Map(floor.walls.map((x) => [x.id, x.thickness]));
  for (const g of floor.gaps) {
    const t = thickness.get(g.wall) ?? o;
    const mark = types.find((x) => x.thickness === t && x.opening === g.width)?.mark ?? '';
    shapes.push(
      g.vertical
        ? box(g.x - t / 2, g.y - g.width / 2, t, g.width, { fill: 'paper', stroke: 'ink', width: 12 })
        : box(g.x - g.width / 2, g.y - t / 2, g.width, t, { fill: 'paper', stroke: 'ink', width: 12 }),
    );
    const size = fit(mark, 210, g.width - 40);
    shapes.push(text(g.x, g.y + size / 3, mark, size, 'ink', { turned: g.vertical }));
  }
  for (const c of cores(house)) shapes.push(box(c.x - c.w / 2, c.y - c.d / 2, c.w, c.d, { fill: STEEL }));
  for (const [x, y] of wallJoints(house, index)) shapes.push({ t: 'circle', x, y, r: 75, fill: 'paper', stroke: STEEL, width: 26 });
  // Doors from the partitions, on the room side of the corridor walls.
  const lines = carriers(house).lines;
  // In a house of a free outline every room has its own sizes, and the doors are measured from its walls.
  if (house.ring)
    for (const g of floor.gaps.filter((x) => x.kind === 'door')) {
      const room = floor.rooms.find((r) => g.id === `${r.id}-eshik`);
      if (!room) continue;
      if (g.vertical) shapes.push(...chain([room.y, g.y - g.width / 2, g.y + g.width / 2, room.y + room.d], g.x + (g.into === 'left' ? -1 : 1) * 620, true, 220));
      else shapes.push(...chain([room.x, g.x - g.width / 2, g.x + g.width / 2, room.x + room.w], g.y + (g.into === 'up' ? -1 : 1) * 620, false, 220));
    }
  (house.ring ? [] : lines).forEach((y, i) => {
    const upper = i === 0;
    const row = floor.rooms.filter((r) => (upper ? r.y === 0 : r.y > 0 && r.y + r.d === d));
    const doors = floor.gaps.filter((g) => g.kind === 'door' && Math.abs(g.y - y) < 1).flatMap((g) => [g.x - g.width / 2, g.x + g.width / 2]);
    // A notch of the outline parts the row: each part has its own chain, the notch has one outside.
    const parts: (typeof row)[] = [];
    for (const r of [...row].sort((a, b) => a.x - b.x)) {
      const before = parts.at(-1)?.at(-1);
      if (before && r.x - before.x - before.w < 1000) parts.at(-1)?.push(r);
      else parts.push([r]);
    }
    for (const part of parts) {
      const [from, to] = [Math.min(...part.map((r) => r.x)), Math.max(...part.map((r) => r.x + r.w))];
      shapes.push(...chain([...part.flatMap((r) => [r.x, r.x + r.w]), ...doors.filter((x) => x > from && x < to)], y + (upper ? -1 : 1) * 620, false, 220));
    }
  });
  for (const r of floor.rooms) {
    const flat = r.d < 2000;
    const y = flat ? r.y + r.d / 2 + 80 : r.y === 0 ? r.y + r.d * 0.4 : r.y + r.d * 0.62;
    const size = fit(r.name, 280, r.w - 200);
    shapes.push(text(r.x + r.w / 2, y, r.name, size, 'soft'));
    if (!flat) shapes.push(text(r.x + r.w / 2, y + 380, sizeText(r.w, r.d), fit(sizeText(r.w, r.d), 250, r.w - 200), 'soft'));
  }
  const holes = (wall: string) =>
    floor.gaps.filter((g) => g.wall === wall).flatMap((g) => (g.vertical ? [g.y - g.width / 2, g.y + g.width / 2] : [g.x - g.width / 2, g.x + g.width / 2]));
  shapes.push(
    ...(house.ring ? freeChains(house, holes) : [
    ...chain([-o, ...wings(house).flat(), ...holes('shimol'), ...holes('shimol2'), w + o], -o - 750),
    ...house.notches.flatMap((n, i) => chain([n.x1, ...holes(i ? `kertik${i + 1}` : 'kertik'), n.x2], n.y2 - 420)),
    ...chain([-o, ...holes('janub'), w + o], d + o + 480),
    ...chain([-o, ...holes('sharq'), d + o], w + o + 750, true),
    ]),
    ...axes(house, 420),
  );
  return plan(house, house.floors.length > 1 ? `${index + 1}-qavat, terish rejasi` : 'Terish rejasi', shapes, 420);
}

/** 6. One outer wall cut through a window, brick row by brick row. */
export function wallSection(house: House): Sheet {
  const { ceiling } = house.tall;
  const s = 95;
  const g = (house.floors[0] as HouseFloor).gaps.find((x) => x.kind === 'window' && x.height > 1000) as HouseGap;
  const [sill, head] = [g.sill, g.sill + g.height];
  const top = ceiling + SLAB;
  const shapes: Shape[] = [
    box(-100, 0, o + 200, PLINTH, { fill: CONCRETE, stroke: 'ink', width: 10 }),
    box(0, -30, o, 30, { fill: 'ink' }),
    box(0, -sill, o, sill, { fill: BRICK, stroke: 'ink', width: 10 }),
    box(0, -ceiling, o, ceiling - head - LINTEL.height, { fill: BRICK, stroke: 'ink', width: 10 }),
    box(0, -head - LINTEL.height, o, LINTEL.height, { fill: CONCRETE, stroke: 'ink', width: 10 }),
    box(o * 0.35, -head, 70, g.height, { fill: 'glass', stroke: 'ink', width: 8 }),
    box(0, -top, o, BELT.height, { fill: CONCRETE, stroke: 'ink', width: 10 }),
    box(o, -ceiling - PLATE.thickness, 1500, PLATE.thickness, { fill: CONCRETE, stroke: 'ink', width: 10 }),
    box(o, -top, 1500, SLAB - PLATE.thickness, { fill: 'floor', stroke: 'ink', width: 6 }),
    box(o, 0, 1500, BASE.floorFinish + BASE.floorConcrete, { fill: 'floor', stroke: 'ink', width: 6 }),
  ];
  for (let y = ROW; y < ceiling; y += ROW)
    if (y < sill || y > head + LINTEL.height) shapes.push(line(0, -y, o, -y, 'paper', 9));
  for (let y: number = MESH.rows; y * ROW < ceiling; y += MESH.rows)
    if (y * ROW < sill) shapes.push(line(-60, -y * ROW, o + 60, -y * ROW, STEEL, 16));
  const cage = (y: number, h: number) => {
    shapes.push({ t: 'poly', points: [[45, y + 45], [o - 45, y + 45], [o - 45, y + h - 45], [45, y + h - 45]], stroke: STEEL, width: 9 });
    for (const x of [65, o - 65]) for (const p of [y + 65, y + h - 65]) shapes.push({ t: 'circle', x, y: p, r: 15, fill: STEEL });
  };
  cage(-top, BELT.height);
  cage(-head - LINTEL.height, LINTEL.height);
  shapes.push(line(o, -ceiling - 40, o + 1500, -ceiling - 40, STEEL, 10));
  shapes.push(
    ...chain([0, -sill, -head, -head - LINTEL.height, -ceiling, -top], -330, true, s),
    ...chain([PLINTH, 0, -ceiling, -top], -620, true, s),
    ...chain([0, o], PLINTH + 170, false, s),
  );
  const at = o + 1700;
  const notes: [number, number, string][] = [
    [o - 60, -top + 60, `Belbog‘ ${o} × ${BELT.height} mm, 4Ø${BELT.bar}, xomut Ø6 har ${BELT.ringStep}`],
    [o + 900, -ceiling - PLATE.thickness / 2, `Yaxlit plita ${PLATE.thickness} mm, to‘r Ø${PLATE.bar} har ${PLATE.step}`],
    [o - 30, -ceiling + 35, `${(ceiling - head - LINTEL.height) / ROW} qator g‘isht`],
    [o - 60, -head - LINTEL.height / 2, `Peremichka ${LINTEL.height} mm (${LINTEL.height / ROW} qator), 4Ø${LINTEL.bar}`],
    [o * 0.35 + 60, -head + g.height / 2, `Deraza ${g.width} × ${g.height} mm (${g.height / ROW} qator)`],
    [o - 40, -MESH.rows * ROW, `Burchak to‘ri 2Ø${MESH.bar}, har ${MESH.rows} qatorda (${MESH.rows * ROW} mm)`],
    [o - 30, -sill / 2, `Deraza osti ${sill / ROW} qator × ${ROW} mm = ${sill} mm`],
    [o - 20, -15, 'Gidroizolyatsiya 30 mm'],
  ];
  notes.forEach(([x, y, words]) => shapes.push(...note(x, y, at, Math.min(y, -15), words, s)));
  return { name: 'Devor kesimi, qatorlar bilan', x: -850, y: -top - 250, w: 5500, h: top + PLINTH + 600, shapes };
}

/** 7. The belt over the walls and the slab between them. */
export function plateSheet(house: House, index: number): Sheet {
  const floor = house.floors[index] as HouseFloor;
  const { lines } = carriers(house);
  const stairs = index + 1 < house.floors.length ? floor.rooms.find((r) => r.use === 'stairs') : undefined;
  const shapes = strips(house, o, WALL.middle, STEEL, CONCRETE);
  const edges = [0, ...lines.flatMap((y) => [y - WALL.middle / 2, y + WALL.middle / 2]), house.d];
  if (house.ring)
    // Words and the steel in every large field of the slab.
    for (const r of floor.rooms.filter((x) => Math.min(x.w, x.d) > 2200 && x.use !== 'stairs')) {
      const words = `Plita ${PLATE.thickness} mm`;
      const [px, py] = [r.x + r.w / 2, r.y + r.d * 0.62];
      for (const [dx, dy] of [[700, 0], [0, 700]] as const) shapes.push(line(px - dx, py - dy, px + dx, py + dy, 'ink', 24));
      shapes.push(text(px, r.y + r.d * 0.25, words, fit(words, 290, r.w - 300), 'ink', { bold: true }), text(px + 130, py - 300, `Ø${PLATE.bar} har ${PLATE.step}`, 220, 'ink', { anchor: 'start' }));
    }
  for (let i = 0; i < (house.ring ? 0 : edges.length); i += 2) {
    const [a, b] = [edges[i] as number, edges[i + 1] as number];
    const y = (a + b) / 2;
    // Over the wings the words stand in the widest one.
    const [wa, wb] = house.notches.length && i === 0 ? wings(house).reduce((p, q) => (q[1] - q[0] > p[1] - p[0] ? q : p)) : [0, house.w];
    const x = wa + (wb - wa) * (i === 0 ? 0.3 : 0.5);
    const words = `Plita ${PLATE.thickness} mm, oraliq ${metres(b - a)} m`;
    const size = Math.min(290, (b - a) * 0.22, fit(words, 290, (wb - wa) * 0.58));
    if (b - a > 2000) {
      const [px, py] = [wa + (wb - wa) * 0.8, y];
      for (const [dx, dy] of [[900, 0], [0, 900]] as const) shapes.push(line(px - dx, py - dy, px + dx, py + dy, 'ink', 24));
      shapes.push(text(px + 130, py - 420, `Ø${PLATE.bar} har ${PLATE.step}`, 220, 'ink', { anchor: 'start' }));
    }
    shapes.push(text(x, y + size / 3, words, size, 'ink', { bold: b - a > 2000 }));
  }
  if (stairs)
    shapes.push(
      box(stairs.x, stairs.y, stairs.w, stairs.d, { fill: 'paper', stroke: 'ink', width: 20 }),
      line(stairs.x, stairs.y, stairs.x + stairs.w, stairs.y + stairs.d, 'soft', 14),
      line(stairs.x + stairs.w, stairs.y, stairs.x, stairs.y + stairs.d, 'soft', 14),
      box(stairs.x + 100, stairs.y + stairs.d / 2 - 380, stairs.w - 200, 700, { fill: 'paper' }),
      text(stairs.x + stairs.w / 2, stairs.y + stairs.d / 2 - 60, 'Zina o‘rni', 260),
      text(stairs.x + stairs.w / 2, stairs.y + stairs.d / 2 + 240, sizeText(stairs.w, stairs.d), fit(sizeText(stairs.w, stairs.d), 240, stairs.w - 220)),
    );
  shapes.push(
    ...chain([-o, 0, house.w, house.w + o], -o - 750),
    ...chain([-o, ...edges, house.d + o], house.w + o + 750, true),
    ...axes(house),
  );
  return plan(house, house.floors.length > 1 ? `${index + 1}-qavat ustidagi belbog‘ va plita` : 'Belbog‘ va plita rejasi', shapes);
}

const roofFrame = (r: { x0: number; x1: number; y0: number; y1: number }) => ({ x: r.x0 - 1700, y: r.y0 - 1000, w: r.x1 - r.x0 + 3100, h: r.y1 - r.y0 + 2500 });

/** 8. The roof from above: slopes, ridge, edges and how the water runs. */
export function roofSheet(house: House): Sheet {
  const roof = pitchedRoof(house);
  if (!roof) return flatRoofSheet(house);
  const { x0, x1, y0, y1 } = roof;
  const main = roof.parts[0]!;
  const middle = (main.y0 + main.y1) / 2;
  const shapes: Shape[] = [
    { t: 'poly', points: roof.outline, fill: 'floor', stroke: 'ink', width: 34 },
    { t: 'poly', points: outline(house), stroke: 'soft', width: 14 },
    ...roof.lines.map((l) => line(l.a[0], l.a[1], l.b[0], l.b[1], 'ink', l.kind === 'tizma' ? 44 : 30, l.kind === 'yondova')),
  ];
  const arrow = (x: number, y: number, dx: number, dy: number): Shape[] => {
    const [ex, ey] = [x + dx * 1100, y + dy * 1100];
    return [
      line(x, y, ex, ey, 'ink', 22),
      { t: 'poly', points: [[ex + dx * 200, ey + dy * 200], [ex + dy * 100, ey + dx * 100], [ex - dy * 100, ey - dx * 100]], fill: 'ink' },
    ];
  };
  const slope = `${Math.round(roof.percent)}%`;
  const words = { tizma: 'Tizma', qirra: 'Qirra', yondova: 'Yondova', siniq: 'Siniq' };
  if (roof.free) {
    shapes.push(...freeRoofMarks(roof.free, arrow));
    for (const l of roof.lines) {
      const [mx, my] = [(l.a[0] + l.b[0]) / 2, (l.a[1] + l.b[1]) / 2];
      if (l.kind === 'tizma' && l.length > 1500) shapes.push(text(mx + (l.a[1] === l.b[1] ? 0 : 130), my - (l.a[1] === l.b[1] ? 130 : 0), `${words[l.kind]} ${l.length}`, fit(`${words[l.kind]} ${l.length}`, 260, l.length), 'ink', l.a[1] === l.b[1] ? { bold: true } : { anchor: 'start', turned: true }));
    }
    shapes.push(...chain([x0, x0 + house.roof.eaves, x1 - house.roof.eaves, x1], y1 + 600), ...chain([x0, x1], y1 + 1150));
    shapes.push(...chain([y0, y0 + house.roof.eaves, y1 - house.roof.eaves, y1], x0 - 600, true), ...chain([y0, y1], x0 - 1150, true));
    return { name: 'Tom rejasi', ...roofFrame(roof), shapes };
  }
  if (house.notches.length) {
    shapes.push(...arrow(house.w / 2, middle + 1200, 0, 1), text(house.w / 2 + 250, middle + 1900, slope, 330, 'ink', { anchor: 'start' }));
    for (const p of roof.parts.slice(1)) {
      const [mx, free] = [(p.x0 + p.x1) / 2, main.y0 - p.y0];
      if (p.upright) for (const s of [-1, 1]) shapes.push(...arrow(mx + s * 350, p.y0 + Math.max(p.lean, free * 0.75), s, 0));
      shapes.push(text(mx, p.y0 + Math.min(p.lean * 0.35, 700) + 100, slope, 280));
    }
    // One of every kind has its length written beside it.
    for (const l of roof.lines) {
      const [mx, my] = [(l.a[0] + l.b[0]) / 2, (l.a[1] + l.b[1]) / 2];
      const label = `${words[l.kind]} ${l.length}`;
      if (l.kind === 'tizma' && l.a[1] === l.b[1]) shapes.push(text(mx, my - 130, label, fit(label, 260, l.length), 'ink', { bold: true }));
      else if (l.length > 1500) shapes.push(text(mx + 130, my, String(l.length), 230, 'ink', { anchor: 'start', turned: l.kind === 'tizma' }));
    }
    const ends = roof.outline.map(([x]) => x);
    shapes.push(...chain(ends, y1 + 600), ...chain([x0, x1], y1 + 1150));
    shapes.push(...chain(roof.outline.map(([, y]) => y), x0 - 600, true), ...chain([y0, y1], x0 - 1150, true));
    return { name: 'Tom rejasi', ...roofFrame(roof), shapes };
  }
  shapes.push(...arrow(house.w / 2, middle - 1500, 0, -1), text(house.w / 2 + 250, middle - 2000, slope, 330, 'ink', { anchor: 'start' }));
  shapes.push(...arrow(house.w / 2, middle + 1500, 0, 1), text(house.w / 2 + 250, middle + 2150, slope, 330, 'ink', { anchor: 'start' }));
  const { lean } = main;
  if (lean) {
    const far = Math.min(1900, lean * 0.35);
    shapes.push(...arrow(x0 + lean - far, middle, -1, 0), ...arrow(x1 - lean + far, middle, 1, 0));
    shapes.push(text(x0 + lean * 0.45, middle - 200, slope, 300), text(x1 - lean * 0.45, middle - 200, slope, 300));
  }
  const [left, right] = [x0 + lean, x1 - lean];
  const hip = roof.lines.find((l) => l.kind === 'qirra')?.length;
  if (roof.ridge > 1800) shapes.push(text((left + right) / 2, middle - 130, `Tizma ${roof.ridge}`, fit(`Tizma ${roof.ridge}`, 280, roof.ridge), 'ink', { bold: true }));
  if (hip) shapes.push(text((x0 + left) / 2 + 200, (y0 + middle) / 2 - 300, `Qirra ${hip}`, 260, 'ink', { anchor: 'start' }));
  shapes.push(...chain([x0, x0 + house.roof.eaves, x1 - house.roof.eaves, x1], y1 + 600), ...chain(lean && roof.ridge > 1 ? [x0, left, right, x1] : [x0, x1], y1 + 1150));
  shapes.push(...chain([y0, y0 + house.roof.eaves, y1 - house.roof.eaves, y1], x0 - 600, true), ...chain([y0, middle, y1], x0 - 1150, true));
  return { name: 'Tom rejasi', ...roofFrame(roof), shapes };
}

/** Which way the water runs on every large slope, and what stands on the roof. */
function freeRoofMarks(roof: RoofShape, arrow: (x: number, y: number, dx: number, dy: number) => Shape[]): Shape[] {
  const shapes: Shape[] = [];
  const large = [...new Set(roof.pieces.map((p) => p.slope))].map((n) => roof.pieces.filter((p) => p.slope === n).sort((a, b) => areaOf(b.points) - areaOf(a.points))[0]!);
  for (const p of large) {
    if (areaOf(p.points) < 5e6) continue;
    const [a, b] = p.plane;
    const s = Math.hypot(a, b);
    const [x, y] = [0, 1].map((k) => p.points.reduce((all, v) => all + v[k]!, 0) / p.points.length) as [number, number];
    shapes.push(...arrow(x + (a / s) * 500, y + (b / s) * 500, -a / s, -b / s), text(x + 260, y + 120, `${Math.round((Math.atan(s) * 180) / Math.PI)}°`, 300, 'ink', { anchor: 'start' }));
  }
  for (const t of roof.things.filter((q) => !q.left && q.kind !== 'fronton')) {
    const points = t.kind === 'mori' ? [[t.x - t.w / 2, t.y - t.w / 2], [t.x + t.w / 2, t.y - t.w / 2], [t.x + t.w / 2, t.y + t.w / 2], [t.x - t.w / 2, t.y + t.w / 2]] : t.glass!;
    if (t.kind !== 'dormer') shapes.push({ t: 'poly', points: points.map((p) => [p[0]!, p[1]!]), fill: t.kind === 'mori' ? BRICK : 'glass', stroke: 'ink', width: 20 });
    shapes.push(text(t.x, t.y - t.up_[1] * 350 + 80, t.kind === 'mori' ? 'Mo‘ri' : t.kind === 'oyna' ? 'Tom oynasi' : 'Tom derazasi', 220));
  }
  return shapes;
}

/** 9. Every rafter in its place. */
export function rafterSheet(house: House): Sheet | null {
  const roof = pitchedRoof(house);
  if (!roof) return null;
  const { x0, x1, y0, y1 } = roof;
  const shapes: Shape[] = [
    { t: 'poly', points: roof.outline, stroke: 'soft', width: 12 },
    { t: 'poly', points: outline(house, 75 - o / 2), stroke: WOOD, width: 150 },
    ...carriers(house).spans.map((s) => line(s.x1, s.y, s.x2, s.y, WOOD, 150)),
    ...carriers(house).uprights.map((s) => line(s.x, s.y1, s.x, s.y2, WOOD, 150)),
  ];
  for (const r of roof.rafters) {
    shapes.push(line(r.a[0], r.a[1], r.b[0], r.b[1], 'ink', 50));
  }
  for (const l of roof.lines) shapes.push(line(l.a[0], l.a[1], l.b[0], l.b[1], STEEL, l.kind === 'tizma' ? 70 : 90));
  for (const p of roof.posts) shapes.push(box(p.x - 130, p.y - 130, 260, 260, { fill: 'ink' }));
  const xs = roof.rafters.filter((r) => r.way === 'y' && r.a[1] === y1).map((r) => r.a[0]).sort((a, b) => a - b);
  const from = xs.findIndex((x) => x > house.w * 0.35);
  if (from >= 0 && xs.length > from + 1) shapes.push(...chain(xs.slice(from, from + 5), y1 + 550, false, 210));
  shapes.push(...chain([x0, x1], y1 + 1150));
  shapes.push(...chain([y0, -o / 2, ...carriers(house).lines, house.d + o / 2, y1], x0 - 600, true), ...chain([y0, y1], x0 - 1150, true));
  return { name: 'Stropil rejasi', ...roofFrame(roof), shapes };
}

/** 10. The roof cut across: timber, supports and heights. */
export function roofSection(house: House): Sheet {
  const roof = pitchedRoof(house);
  if (!roof) return flatRoofDetail(house);
  if (roof.free) return freeRoofSection(house, roof);
  // With a notch the cut goes through it: there the roof over the street part is seen alone.
  const main = roof.parts[0]!;
  const { y0, y1, height } = main;
  const middle = (y0 + y1) / 2;
  const north = house.notches.length ? house.notches[0]!.y2 + o : 0;
  const lines = carriers(house).lines.filter((y) => y > north);
  const up = (y: number) => -roofRise(main, roof.slope, y);
  const k = Math.hypot(1, roof.slope);
  const thick = 200 * k;
  const shapes: Shape[] = [
    box(north - o, 0, house.d + 2 * o - north, SLAB, { fill: CONCRETE, stroke: 'ink', width: 14 }),
    box(north - o, SLAB, o, 500, { fill: BRICK, stroke: 'ink', width: 14 }),
    box(house.d, SLAB, o, 500, { fill: BRICK, stroke: 'ink', width: 14 }),
    ...lines.map((y) => box(y - WALL.middle / 2, SLAB, WALL.middle, 500, { fill: BRICK, stroke: 'ink', width: 14 })),
    box(north, -200, house.d - north, 200, { fill: '#f4e9a8', stroke: 'soft', width: 8 }),
    ...lines.map((y) => box(y - 75, up(y) + thick, 150, -up(y) - thick, { fill: WOOD, stroke: 'ink', width: 10 })),
    ...lines.map((y) => box(y - 75, up(y) + thick, 150, 150, { fill: WOOD, stroke: 'ink', width: 14 })),
    ...[north - o / 2, house.d + o / 2].map((y) => box(y - 75, Math.min(-10, up(y) + thick), 150, 150, { fill: WOOD, stroke: 'ink', width: 14 })),
  ];
  for (const [a, b] of [[y0, middle], [y1, middle]] as const) {
    shapes.push({ t: 'poly', points: [[a, 0], [b, -height], [b, -height + thick], [a, thick]], fill: WOOD, stroke: 'ink', width: 14 });
    shapes.push(line(a, -90, b, -height - 90, 'ink', 45));
  }
  shapes.push(
    // Braces from the posts.
    ...lines.map((y) => line(y, -300, y + Math.sign(y - middle) * 1300, up(y + Math.sign(y - middle) * 1300) + thick, WOOD, 90)),
    ...chain([0, -height], y0 - 700, true),
    ...chain([y0, north - o / 2, ...lines, house.d + o / 2, y1], SLAB + 1050),
    ...chain([y0, middle, y1], SLAB + 1650),
    text((y0 + middle) / 2 - 500, -height * 0.5 - 520, `Stropil ${TIMBER.rafter.join(' × ')}, ${Math.round(main.run * k)} mm`, 230, 'ink', { bold: true }),
    text((y1 + middle) / 2 + 700, -height * 0.5 - 520, `Nishab ${Math.round(roof.degrees)}°`, 230, 'ink', { bold: true }),
    text((north + (lines[0] ?? 0)) / 2, -55, 'Issiqlik qatlami 200 mm', 170),
    ...levelMark(y1 + 700, -height, wallTop(house) + height),
    ...levelMark(y1 + 700, 0, wallTop(house)),
  );
  return { name: 'Tom kesimi', x: y0 - 1200, y: -height - 900, w: y1 - y0 + 3300, h: height + SLAB + 2900, shapes };
}

/** The roof of the customer cut from the yard to the street: its true line with the posts under it. */
function freeRoofSection(house: House, roof: PitchedRoof): Sheet {
  const { x, y0: from, y1: to } = cutOf(house);
  const [y0, y1] = house.ring ? [from - o - roof.free!.eaves, to + o + roof.free!.eaves] : [roof.y0, roof.y1];
  const cut = roofCut(house, x).filter(([, h], i, all) => h > 0 || i === 0 || i === all.length - 1);
  const height = Math.max(...cut.map(([, h]) => h));
  const lines = carriers(house).lines.filter((y) => roof.rise(x, y) > 600);
  const shapes: Shape[] = [
    box(from - o, 0, to - from + 2 * o, SLAB, { fill: CONCRETE, stroke: 'ink', width: 14 }),
    box(from - o, SLAB, o, 500, { fill: BRICK, stroke: 'ink', width: 14 }),
    box(to, SLAB, o, 500, { fill: BRICK, stroke: 'ink', width: 14 }),
    ...carriers(house).lines.map((y) => box(y - WALL.middle / 2, SLAB, WALL.middle, 500, { fill: BRICK, stroke: 'ink', width: 14 })),
    box(from, -200, to - from, 200, { fill: '#f4e9a8', stroke: 'soft', width: 8 }),
    ...lines.map((y) => box(y - 75, -roof.rise(x, y) + 200, 150, roof.rise(x, y) - 200, { fill: WOOD, stroke: 'ink', width: 10 })),
    ...[from - o / 2, to + o / 2].map((y) => box(y - 75, -150, 150, 150, { fill: WOOD, stroke: 'ink', width: 14 })),
  ];
  for (let i = 1; i < cut.length; i++) {
    const [[a, h1], [b, h2]] = [cut[i - 1]!, cut[i]!];
    if (Math.abs(b - a) < 60) {
      if (Math.abs(h1 - h2) > 300) shapes.push(line(a, -h1, b, -h2, 'ink', 40));
      continue;
    }
    const thick = TIMBER.rafter[1] * Math.hypot(1, (h2 - h1) / (b - a));
    shapes.push({ t: 'poly', points: [[a, -h1], [b, -h2], [b, -h2 + thick], [a, -h1 + thick]], fill: WOOD, stroke: 'ink', width: 14 }, line(a, -h1 - 90, b, -h2 - 90, 'ink', 45));
  }
  shapes.push(
    ...chain([0, -height], y0 - 700, true),
    ...chain([y0, from - o / 2, ...carriers(house).lines, to + o / 2, y1], SLAB + 1050),
    ...chain([y0, y1], SLAB + 1650),
    text((y0 + y1) / 2, -height - 420, `${ROOFS[house.roof.kind].name}, stropil ${TIMBER.rafter.join(' × ')} mm, ${Math.round(roof.degrees)}°`, 230, 'ink', { bold: true }),
    ...levelMark(y1 + 700, -height, wallTop(house) + height),
    ...levelMark(y1 + 700, 0, wallTop(house)),
  );
  return { name: 'Tom kesimi', x: y0 - 1200, y: -height - 900, w: y1 - y0 + 3300, h: height + SLAB + 2900, shapes };
}

function flatRoofSheet(house: House): Sheet {
  const r = flatRoof(house);
  const p = FLAT.parapetWidth;
  const [x0, x1, y0, y1] = [-o, house.w + o, -o, house.d + o];
  // The watershed runs through the whole house, also beside a notch.
  const main = house.ring ? spansOf(house)[0]! : null;
  const middle = main ? main.y + main.d / 2 : house.notches.length ? Math.max(house.d / 2, house.notches[0]!.y2 + 700) : house.d / 2;
  const shapes: Shape[] = [
    { t: 'poly', points: outline(house), fill: '#7c7a75', stroke: 'ink', width: 24 },
    { t: 'poly', points: outline(house, -p), fill: 'floor', stroke: 'ink', width: 14 },
    line(main ? main.x + p : x0 + p, middle, main ? main.x + main.w - p : x1 - p, middle, 'ink', 20, true),
    text(main ? main.x + main.w / 2 : house.w / 2, middle - 130, `Suv ayirg‘ich, eng baland joyi +${r.fall} mm`, 280),
  ];
  for (const s of [-1, 1])
    for (const x of main ? [main.x + main.w * 0.25, main.x + main.w * 0.75] : s < 0 && house.notches.length ? wings(house).map(([a, b]) => (a + b) / 2) : [house.w * 0.25, house.w * 0.75]) {
      const [a, b] = main ? [middle + s * Math.min(1100, main.d * 0.15), middle + s * Math.min(2600, main.d * 0.36)] : [middle + s * 1100, middle + s * 2600];
      shapes.push(line(x, a, x, b, 'ink', 22), { t: 'poly', points: [[x, b + s * 200], [x - 100, b], [x + 100, b]], fill: 'ink' });
      shapes.push(text(x + 200, (a + b) / 2, `${FLAT.slope * 100}%`, 300, 'ink', { anchor: 'start' }));
    }
  for (let i = 0; i < r.drains; i++) {
    const [x, y] = main ? [main.x + main.w * (i < 2 ? 0.5 : 0.1), i % 2 ? main.y + main.d - p - 300 : main.y + p + 300] : [i % 2 || !house.notches.length ? house.w * (i < 2 ? 0.5 : 0.1) : midTop(house) - 600, i % 2 ? y1 - p - 300 : y0 + p + 300];
    shapes.push({ t: 'circle', x, y, r: 160, fill: 'paper', stroke: 'ink', width: 30 }, text(x + 280, y + 90, 'Suv tushirgich Ø110', 250, 'ink', { anchor: 'start' }));
  }
  shapes.push(...chain([x0, x0 + p, x1 - p, x1], y1 + 700), ...chain([y0, y0 + p, y1 - p, y1], x0 - 700, true));
  shapes.push(...chain([x0, x1], y1 + 1250), ...chain([y0, y1], x0 - 1250, true));
  return { name: 'Tom rejasi', x: x0 - 1800, y: y0 - 700, w: house.outerW + 2600, h: house.outerD + 2500, shapes };
}
function flatRoofDetail(house: House): Sheet {
  const r = flatRoof(house);
  const s = 60;
  const p = FLAT.parapetWidth;
  const long = 1500;
  const layers: [number, Ink, string][] = [
    [PLATE.thickness, CONCRETE, `Yaxlit plita ${PLATE.thickness} mm`],
    [12, 'ink', 'Bug‘ to‘suvchi plyonka'],
    [FLAT.insulation, '#f4e9a8', `Issiqlik qatlami ${FLAT.insulation} mm`],
    [FLAT.screed + 40, 'floor', `Nishab styajkasi ${FLAT.screed}–${FLAT.screed + r.fall} mm, ${FLAT.slope * 100}%`],
    [20, 'ink', 'Gidroizolyatsiya, 2 qavat'],
  ];
  // The drawing stands on the underside of the slab; the parapet is measured from the top of the walls, as on the facade.
  const shapes: Shape[] = [
    box(-o + 130, 0, o, 350, { fill: BRICK, stroke: 'ink', width: 8 }),
    box(-o + 130, -SLAB, o, SLAB, { fill: CONCRETE, stroke: 'ink', width: 8 }),
    box(-o + 130, -SLAB - house.roof.height + 60, p, house.roof.height - 60, { fill: BRICK, stroke: 'ink', width: 8 }),
    box(-o + 90, -SLAB - house.roof.height, p + 80, 60, { fill: 'ink' }),
  ];
  let y = 0;
  layers.forEach(([h, fill, words], i) => {
    y -= h;
    shapes.push(box(130, y, long, h, { fill, stroke: 'ink', width: 5 }));
    shapes.push(...note(long - i * 170, y + h / 2, long + 330, 200 - i * 190, words, s));
  });
  shapes.push(line(-o + 130 + p, -SLAB - 300, -o + 130 + p, -SLAB, 'ink', 18), line(-o + 130 + p, -SLAB, 130, -SLAB - 40, 'ink', 18), line(130, -SLAB - 40, 160, y + 6, 'ink', 18));
  shapes.push(...note(-o + 140 + p, -SLAB - 220, 700, -SLAB - 420, 'Parapetga 300 mm ko‘tariladi', s));
  shapes.push(...chain([0, -SLAB, -SLAB - house.roof.height], -o - 120, true, s), ...chain([-o + 130, -o + 130 + p, 130], 480, false, s));
  return { name: 'Tekis tom kesimi', x: -o - 420, y: -SLAB - house.roof.height - 180, w: 3600, h: house.roof.height + SLAB + 850, shapes };
}

/** Openings of a room seen from inside, wall by wall: up, right, down, left on the plan. */
export interface RoomWall {
  name: string;
  letter: string;
  length: number;
  holes: { from: number; to: number; sill: number; height: number; kind: HouseGap['kind']; mark: string }[];
  /** No wall: stairs open to the corridor. */
  open?: [number, number][];
}
export function roomWalls(house: House, floor: HouseFloor, room: HouseSpace): RoomWall[] {
  const types = openingTypes(house);
  const own = (vertical: boolean, at: (g: HouseGap) => boolean, map: (g: HouseGap) => number) =>
    floor.gaps
      .filter((g) => g.vertical === vertical && at(g))
      .map((g) => ({ from: map(g) - g.width / 2, to: map(g) + g.width / 2, sill: g.sill, height: g.height, kind: g.kind, mark: markOf(types, g) }))
      .sort((a, b) => a.from - b.from);
  const inX = (g: HouseGap) => g.x > room.x && g.x < room.x + room.w;
  const inY = (g: HouseGap) => g.y > room.y && g.y < room.y + room.d;
  const near = (a: number, b: number) => Math.abs(a - b) <= o / 2 + 1;
  const stairs = (house.ring ? flightsInto(floor, room) : floor.rooms.filter((r) => r.use === 'stairs' && room.id.startsWith('yolak'))).map((r): [number, number] => [r.x - (house.ring ? room.x : 0), r.x + r.w - (house.ring ? room.x : 0)]);
  const list: RoomWall[] = [
    { name: 'Yuqori devor', letter: 'A', length: room.w, holes: own(false, (g) => inX(g) && near(g.y, room.y), (g) => g.x - room.x) },
    { name: 'O‘ng devor', letter: 'B', length: room.d, holes: own(true, (g) => inY(g) && near(g.x, room.x + room.w), (g) => g.y - room.y) },
    { name: 'Quyi devor', letter: 'V', length: room.w, holes: own(false, (g) => inX(g) && near(g.y, room.y + room.d), (g) => room.x + room.w - g.x) },
    { name: 'Chap devor', letter: 'G', length: room.d, holes: own(true, (g) => inY(g) && near(g.x, room.x), (g) => room.y + room.d - g.y) },
  ];
  if (stairs.length) (list[0] as RoomWall).open = stairs;
  if (room.use === 'stairs') (list[2] as RoomWall).open = [[0, room.w]];
  // A turn of the passage; walls are drawn as one stands before them.
  for (const t of turnsOf(floor, room)) {
    const [k, a, b] = t.side === 'orqa' ? [0, t.from - room.x, t.to - room.x] : t.side === 'ong' ? [1, t.from - room.y, t.to - room.y] : t.side === 'old' ? [2, room.x + room.w - t.to, room.x + room.w - t.from] : [3, room.y + room.d - t.to, room.y + room.d - t.from];
    const wall = list[k] as RoomWall;
    wall.open = [...(wall.open ?? []), [a, b]];
  }
  return list;
}

/** One wall of a room from inside with its openings and finish. */
export function wallSheet(wall: RoomWall, tiled: boolean, ceiling: number): Sheet {
  const { length: L, holes } = wall;
  const shapes: Shape[] = [box(0, -ceiling, L, ceiling, { fill: 'paper', stroke: 'ink', width: 24 })];
  if (tiled) {
    for (let y = 600; y < ceiling; y += 600) shapes.push(line(0, -y, L, -y, 'line', 9));
    for (let x = 300; x < L; x += 300) shapes.push(line(x, 0, x, -ceiling, 'line', 9));
  } else shapes.push(box(0, -80, L, 80, { fill: 'floor', stroke: 'soft', width: 8 }));
  for (const [a, b] of wall.open ?? [])
    shapes.push(box(a, -ceiling, b - a, ceiling, { fill: 'floor', stroke: 'soft', width: 12 }), text((a + b) / 2, -ceiling / 2, 'Ochiq', 240, 'soft'));
  for (const h of holes) {
    shapes.push(box(h.from, -h.sill - h.height, h.to - h.from, h.height, { fill: h.kind === 'window' ? 'glass' : 'floor', stroke: 'ink', width: 22 }));
    const size = fit(h.mark, 230, h.to - h.from - 60);
    shapes.push(text((h.from + h.to) / 2, -h.sill - h.height / 2 + 80, h.mark, size, 'ink', { bold: true }));
  }
  shapes.push(...chain([0, ...holes.flatMap((h) => [h.from, h.to]), L], 480, false, 230));
  if (holes.length) shapes.push(...chain([0, L], 980, false, 230));
  const first = holes[0];
  shapes.push(...chain(first ? [0, -first.sill, -first.sill - first.height, -ceiling] : [0, -ceiling], -420, true, 230));
  const clear = (L * ceiling - holes.reduce((a, h) => a + (h.to - h.from) * h.height, 0) - (wall.open ?? []).reduce((a, [p, q]) => a + (q - p) * ceiling, 0)) / 1e6;
  shapes.push(text(0, -ceiling - 170, `${wall.letter}. ${wall.name}, ${clear.toFixed(1).replace('.', ',')} m²`, 270, 'ink', { bold: true, anchor: 'start' }));
  return { name: wall.name, x: -900, y: -ceiling - 520, w: Math.max(L, 3600) + 1100, h: ceiling + 1720, shapes };
}

/** A room alone with its furniture, openings and floor. */
export function roomSheet(floor: HouseFloor, room: HouseSpace): Sheet {
  const { x, y, w, d } = room;
  const t = 200;
  const shapes: Shape[] = [box(x - t, y - t, w + 2 * t, d + 2 * t, { fill: 'wall' }), box(x, y, w, d, { fill: 'paper' })];
  const near = floor.gaps.filter((g) =>
    g.vertical ? g.y > y && g.y < y + d && (Math.abs(g.x - x) < o || Math.abs(g.x - x - w) < o) : g.x > x && g.x < x + w && (Math.abs(g.y - y) < o || Math.abs(g.y - y - d) < o),
  );
  const things = floor.items.filter((i) => i.id.startsWith(`${room.id}-`));
  shapes.push(...things.flatMap(furniture));
  for (const g of near) {
    // The wall is drawn thinner than it is, so the opening is moved to it.
    const moved = g.vertical ? { ...g, x: g.x < x + w / 2 ? x - t / 2 : x + w + t / 2 } : { ...g, y: g.y < y + d / 2 ? y - t / 2 : y + d + t / 2 };
    const mine = g.kind === 'window' || (g.into === 'up' ? moved.y > y + d / 2 : g.into === 'down' ? moved.y < y + d / 2 : g.into === 'left' ? moved.x > x + w / 2 : moved.x < x + w / 2);
    shapes.push(...(mine ? opening(moved, t) : opening(moved, t).slice(0, 1)));
  }
  const along = (up: boolean) => near.filter((g) => !g.vertical && g.y < y + d / 2 === up).flatMap((g) => [g.x - g.width / 2, g.x + g.width / 2]);
  const aside = (left: boolean) => near.filter((g) => g.vertical && g.x < x + w / 2 === left).flatMap((g) => [g.y - g.width / 2, g.y + g.width / 2]);
  shapes.push(...chain([x, ...along(true), x + w], y - t - 380, false, 210), ...chain([x, ...along(false), x + w], y + d + t + 420, false, 210));
  shapes.push(...chain([x, x + w], y + d + t + 900, false, 210), ...chain([y, ...aside(true), y + d], x - t - 380, true, 210));
  if (aside(false).length) shapes.push(...chain([y, ...aside(false), y + d], x + w + t + 380, true, 210));
  const letters: [number, number, string][] = [
    [x + w / 2, y + 330, 'A'],
    [x + w - 260, y + d / 2 + 90, 'B'],
    [x + w / 2, y + d - 160, 'V'],
    [x + 260, y + d / 2 + 90, 'G'],
  ];
  for (const [lx, ly, letter] of letters) shapes.push({ t: 'circle', x: lx, y: ly - 80, r: 150, fill: 'paper', stroke: STEEL, width: 14 }, text(lx, ly, letter, 220, STEEL, { bold: true }));
  return { name: room.name, x: x - t - 900, y: y - t - 850, w: w + 2 * t + 1300 + (aside(false).length ? 500 : 0), h: d + 2 * t + 2100, shapes };
}

/** How rain is kept away from the ground under the house: the blind area, its slope and the gutter. */
export function apronSection(): Sheet {
  const { width, slope, base, edge } = APRON;
  const s = 70;
  const stem = BASE.stemOuter / 2;
  const fall = Math.round(width * slope);
  const slab = 80;
  // The yard is at 0, the outer edge of the apron stands over it, and it rises towards the wall.
  const out = -edge;
  const wall = out - fall;
  const end = stem + width;
  const pad = BASE.depth - BASE.bedding - BASE.padHeight;
  const shapes: Shape[] = [
    box(-900, 0, 900 + end + 1100, BASE.depth + 150, { fill: SOIL }),
    box(-900, -PLINTH, 900 - stem, PLINTH, { fill: '#f3ecdc', stroke: 'soft', width: 5 }),
    box(-500, pad, 1000, BASE.padHeight, { fill: CONCRETE, stroke: 'ink', width: 9 }),
    box(-stem, -PLINTH, 2 * stem, PLINTH + pad, { fill: CONCRETE, stroke: 'ink', width: 9 }),
    box(-o / 2, -PLINTH - 700, o, 700, { fill: BRICK, stroke: 'ink', width: 7 }),
    { t: 'poly', points: [[stem, wall + slab], [end, out + slab], [end, base], [stem, base]], fill: '#d8c8a4', stroke: 'ink', width: 5 },
    { t: 'poly', points: [[stem, wall], [end, out], [end, out + slab], [stem, wall + slab]], fill: CONCRETE, stroke: 'ink', width: 9 },
    // The ditch that takes the water on.
    { t: 'poly', points: [[end + 250, 0], [end + 330, 260], [end + 630, 260], [end + 710, 0]], fill: 'paper', stroke: 'ink', width: 9 },
    { t: 'poly', points: [[end + 300, 150], [end + 330, 260], [end + 630, 260], [end + 660, 150]], fill: 'glass' },
    line(end, 0, end + 250, 0, 'ink', 14),
    line(end + 710, 0, end + 1100, 0, 'ink', 14),
    line(stem + 350, wall - 420 + 350 * slope, end - 150, wall - 420 + (width - 150) * slope, '#3b7ea1', 14),
    { t: 'poly', points: [[end - 60, wall - 420 + width * slope], [end - 200, wall - 475 + width * slope], [end - 200, wall - 365 + width * slope]], fill: '#3b7ea1' },
    text(stem + 700, wall - 480, `${slope * 100}%, ${fall} mm pasayadi`, s, 'ink'),
    ...chain([stem, end], BASE.depth + 330, false, s),
    text(end + 480, 400, 'Ariq', s, 'ink'),
  ];
  const right = end + 1250;
  const notes: [number, number, string][] = [
    [stem + 60, wall + 20, 'Devor bilan chok bitum bilan to‘ldiriladi'],
    [end - 300, out + slab / 2 - 8, `Beton yoki plitka ${slab} mm`],
    [end - 10, out + 10, `Cheti hovlidan ${edge} mm baland`],
  ];
  shapes.push(line(end - 450, base - 40, end - 450, 330, 'ink', 5), { t: 'circle', x: end - 450, y: base - 40, r: s / 6, fill: 'ink' }, text(end - 560, 410, `Shibbalangan tuproq, ${base} mm`, s, 'ink'));
  notes.forEach(([x, y, words], i) => shapes.push(...note(x, y, right, -330 + i * 150, words, s)));
  return { name: 'Otmostka kesimi', x: -950, y: -PLINTH - 750, w: end + 1250 + 950 + 1650, h: PLINTH + 750 + BASE.depth + 450, shapes };
}
