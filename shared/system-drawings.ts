/** Drawings of the plot with its garden, the pipes in the ground, the sun, and heating, water and electricity on every storey. */
import { outline } from './house-shape.js';
import { SMALL, box, chain, columns, fit, furniture, metres, opening, roomNumber, scaled, sizeText, type Ink, type Shape, type Sheet } from './drawing.js';
import { WALL, type House, type HouseFloor } from './house-maker.js';
import { PLACE, SIDE_NAME, electricPlan, heatPlan, northTurn, radiators, streetOf, sunDays, waterPlan, type Edge, type Line, type Socket } from './systems.js';
import { CAR_FORMS, CAR_NAMES, CAR_PAINT, carOutline } from './car-shape.js';
import { boundsOf } from './piece-blocks.js';
import { blocksOfExtra } from './yard-shapes.js';
import { THINGS, isBuilding } from './yard-things.js';
import { groundOf, middleOf } from './plot-shape.js';
import { fenceStrips } from './fence-blocks.js';
import type { FenceId } from './fence-look.js';
import { makeYard, type AreaKind, type PipeKind, type Yard, type YardCar, type YardPiece } from './yard.js';

const rad = Math.PI / 180;
export const INK = { cold: '#1565c0', hot: '#d0342c', sewer: '#7a4f23', power: '#b36b00', air: '#2e7d5b', sun: '#d98a00' } as const satisfies Record<string, Ink>;
export const PIPE_INK: Record<PipeKind, Ink> = { suv: INK.cold, kanalizatsiya: INK.sewer, isitish: INK.hot, elektr: INK.power };
const text = (x: number, y: number, words: string, size: number, more: Partial<Extract<Shape, { t: 'text' }>> = {}): Shape => ({ t: 'text', x, y, text: words, size, ink: 'ink', ...more });
const stroke = (points: Line, ink: Ink, width: number, dash = false): Shape[] =>
  points.slice(1).map(([x2, y2], i) => ({ t: 'line', x1: points[i]?.[0] ?? 0, y1: points[i]?.[1] ?? 0, x2, y2, ink, width, ...(dash && { dash }) }));

/** An arrow to the north with the letters of the four sides. */
export function compass(house: House, x: number, y: number, r: number): Shape[] {
  const at = (side: number, far: number): [number, number] => {
    const a = (side + northTurn(house)) * rad;
    return [x + Math.sin(a) * far, y - Math.cos(a) * far];
  };
  return [
    { t: 'circle', x, y, r, fill: 'paper', stroke: 'ink', width: r / 22 },
    { t: 'poly', points: [at(0, r * 0.86), at(90, r * 0.2), at(270, r * 0.2)], fill: 'ink' },
    { t: 'poly', points: [at(180, r * 0.86), at(90, r * 0.2), at(270, r * 0.2)], fill: 'paper', stroke: 'ink', width: r / 26 },
    ...([[0, 'Sh'], [90, 'Shq'], [180, 'J'], [270, 'G‘']] as const).map(([side, name]) => {
      const [tx, ty] = at(side, r * 1.4);
      return text(tx, ty + r * 0.15, name, r * 0.46, { bold: side === 0 });
    }),
  ];
}

const LOOK: Record<AreaKind, Ink> = {
  'yo‘l': '#c9ccd0',
  trotuar: '#e2e2df',
  ariq: '#b9d7e6',
  'ko‘cha-bog‘': '#d6e6c8',
  maydon: '#dcd6cb',
  'yo‘lak': '#e9e4da',
  maysa: '#dcedcd',
  gulzor: '#efd3da',
  ekin: '#e2d8bd',
  'bog‘': '#e6efd9',
};
const CROWN: Record<string, Ink> = { chinor: '#9fc08a', atirgul: '#d56a83' };

const total = (yard: Yard) => yard.D + yard.street.garden + yard.street.walk + yard.street.ditch + yard.street.road;
/** A thing of the yard seen from above: its larger parts, the higher ones over the lower. */
function pieceFromAbove(s: YardPiece): Shape[] {
  const [w, d] = s.turn % 180 ? [s.d, s.w] : [s.w, s.d];
  const [cos, sin] = [Math.cos((s.turn * Math.PI) / 180), Math.sin((s.turn * Math.PI) / 180)];
  const at = (x: number, z: number): [number, number] => [s.x + s.w / 2 + x * cos - z * sin, s.y + s.d / 2 + x * sin + z * cos];
  const parts = blocksOfExtra(s.kind, w, d, THINGS[s.kind].h).map((b) => ({ b, k: boundsOf(b) }));
  const large = parts.filter(({ k }) => (k.x[1] - k.x[0]) * (k.z[1] - k.z[0]) > (w * d) / 40).sort((a, b) => a.k.up[1] - b.k.up[1]);
  return large.map(({ b, k }): Shape => {
    const look: { fill: Ink; stroke: Ink; width: number } = { fill: ABOVE[b.paint] ?? 'paper', stroke: '#6d6a63', width: 14 };
    const flat = (b.round || b.ball) && !b.lean && !b.roll && Math.abs(b.w - b.d) < 1;
    if (flat) {
      const [x, y] = at(b.x, b.z);
      return { t: 'circle', x, y, r: Math.max(b.w, b.top ?? 0) / 2, ...look };
    }
    return { t: 'poly', points: [at(k.x[0], k.z[0]), at(k.x[1], k.z[0]), at(k.x[1], k.z[1]), at(k.x[0], k.z[1])], ...look };
  });
}
const ABOVE: Record<string, Ink> = { soft: '#d9a58c', quiet: '#efe9dc', wood: '#d9bd97', metal: '#9a9da0', steel: '#d4d6d8', glass: '#e3f0f0', water: '#a9d3e6', stone: '#e2ddd2', red: '#d58f86', blue: '#9db8d1', green: '#a9c39c', sand: '#efe0b8', leaf: '#9fc08a', clay: '#cfa88f', screen: '#85888a' };
function carFromAbove(c: YardCar): Shape[] {
  const { body, glass } = carOutline(c.body);
  const at = ([x, z]: [number, number]): [number, number] => [c.x + x, c.y + z];
  return [
    { t: 'poly', points: body.map(at), fill: 'paper', stroke: '#3c4043', width: 34 },
    ...glass.map((p): Shape => ({ t: 'poly', points: p.map(at), fill: '#b9c6cc', stroke: '#3c4043', width: 14 })),
  ];
}
const FENCE_INK: Partial<Record<FenceId, Ink>> = { yashil: '#8fb07a', panjara: 'ink', shtaket: '#a9794f', profnastil: '#6a4a3c', beton: '#8d8f90' };
/** Everything that stands on the plot, pale when pipes are drawn over it. */
function ground(yard: Yard, pale: boolean): Shape[] {
  const { D } = yard;
  const line = 40;
  const light = (ink: Ink): Ink => (pale ? 'paper' : ink);
  const shapes: Shape[] = [{ t: 'poly', points: yard.corners, fill: light('#eef3e4') }];
  const order: AreaKind[] = ['yo‘l', 'ariq', 'trotuar', 'ko‘cha-bog‘', 'bog‘', 'maysa', 'ekin', 'gulzor', 'yo‘lak', 'maydon'];
  /** Pieces of the lawn are one green ground. */
  const edge = (kind: AreaKind) => (kind === 'maysa' && !pale ? {} : { stroke: '#a9a9a4' as Ink, width: line / 2 });
  for (const kind of order)
    for (const a of yard.areas.filter((x) => x.kind === kind)) shapes.push(a.poly ? { t: 'poly', points: a.poly, fill: light(LOOK[kind]), ...edge(kind) } : box(a.x, a.y, a.w, a.d, { fill: light(LOOK[kind]), ...edge(kind) }));
  // The street fence has holes where the gates are.
  for (const q of fenceStrips(yard)) shapes.push({ t: 'poly', points: q.points, fill: FENCE_INK[q.kind] ?? 'wall' });
  for (const r of yard.fence.runs) if (r.kind === 'yoq') shapes.push({ t: 'line', x1: r.a[0], y1: r.a[1], x2: r.b[0], y2: r.b[1], ink: 'soft', width: line, dash: true });
  for (const g of yard.gates) shapes.push({ t: 'line', x1: g.x - g.w / 2, y1: D - 100, x2: g.x + g.w / 2, y2: D - 100, ink: 'soft', width: line, dash: true });
  shapes.push({ t: 'poly', points: yard.outline, fill: 'paper', stroke: 'ink', width: line * 2.4 });
  for (const s of yard.sheds) {
    const closed = s.kind === 'qozonxona' || (isBuilding(s.kind) && s.kind !== 'tandir');
    shapes.push(box(s.x, s.y, s.w, s.d, { fill: s.kind === 'hovuz' ? light('#a9d3e6') : closed ? 'paper' : 'none' as Ink, stroke: closed ? 'ink' : 'soft', width: closed ? line * 2 : line }));
  }
  if (!pale) {
    for (const s of yard.extras) shapes.push(...pieceFromAbove(s));
    for (const c of yard.cars) shapes.push(...carFromAbove(c));
  }
  if (!pale)
    for (const p of yard.trees)
      shapes.push({ t: 'circle', x: p.x, y: p.y, r: p.r, fill: CROWN[p.kind] ?? '#b7d3a0', stroke: '#6f8f5a', width: line / 2 }, { t: 'circle', x: p.x, y: p.y, r: Math.min(110, p.r / 3), fill: '#5b4630' });
  return shapes;
}
/** The plot without numbers, for moving things on it by finger. */
export const plotShapes = (yard: Yard): Shape[] => ground(yard, false);
const chains = (yard: Yard, size: number, x: number[], y: number[]): Shape[] => {
  const k = size / SMALL;
  const at = (points: number[], line: number, vertical: boolean) => chain(points.map((p) => p / k), line / k, vertical, SMALL, k).map((s) => scaled(s, k));
  return [...at(x, -size * 1.8, false), ...at([0, yard.W], -size * 4.2, false), ...at(y, -size * 1.8, true), ...at([0, yard.D], -size * 4.2, true)];
};
/** A name on a white plate, so that it is read over anything. */
const plate = (x: number, y: number, words: string, size: number, room = 1e9): Shape[] => {
  const s = fit(words, size, room);
  const w = words.length * s * 0.56 + s * 0.6;
  return [box(x - w / 2, y - s * 0.95, w, s * 1.35, { fill: 'paper' }), text(x, y, words, s)];
};
const sheetOf = (name: string, yard: Yard, size: number, shapes: Shape[]): Sheet => ({ name, x: -size * 6, y: -size * 6, w: yard.W + size * 11, h: total(yard) + size * 6.4, shapes });

/** Numbered things of the plot; the same numbers stand in the list beside the drawing. */
export function plotItems(house: House): { n: number; name: string; size: string; x: number; y: number }[] {
  const yard = makeYard(house);
  const items: { name: string; size: string; x: number; y: number }[] = [];
  const area = (name: string) => yard.areas.find((a) => a.name === name);
  for (const g of yard.gates) items.push({ name: g.kind === 'darvoza' ? 'Darvoza' : 'Kichik eshik', size: `eni ${metres(g.w, 1)} m`, x: g.x, y: yard.D });
  for (const name of ['Avto yo‘l', 'Kirish yo‘lagi']) {
    const a = area(name);
    if (a) items.push({ name, size: sizeText(a.w, a.d), x: a.x + a.w / 2, y: a.y + a.d * 0.72 });
  }
  for (const s of yard.sheds) items.push({ name: s.name, size: sizeText(s.w, s.d), x: s.x + s.w / 2, y: s.y + (s.kind === 'so‘ri' ? s.d * 0.75 : s.kind === 'ayvoncha' ? 350 : s.d * (s.kind === 'avto' ? 0.3 : 0.5)) });
  const open = area('Mashina joyi');
  if (open) items.push({ name: open.name, size: sizeText(open.w, open.d), x: open.x + open.w / 2, y: open.y + 500 });
  for (const kind of ['maysa', 'gulzor', 'ekin'] as const) {
    const list = yard.areas.filter((a) => a.kind === kind);
    const big = [...list].sort((a, b) => b.w * b.d - a.w * a.d)[0];
    const [x, y] = big?.poly ? middleOf(big.poly) : [(big?.x ?? 0) + (big?.w ?? 0) / 2, (big?.y ?? 0) + (big?.d ?? 0) / 2];
    if (big) items.push({ name: big.name, size: `${metres(list.reduce((n, a) => n + (a.poly ? groundOf(a.poly) : a.w * a.d) / 1000, 0), 1)} m²`, x, y });
  }
  const fruit = yard.trees.filter((t) => !['atirgul', 'chinor'].includes(t.kind) && t.y < yard.D);
  const first = fruit[0];
  if (first) items.push({ name: 'Mevali daraxtlar', size: `${fruit.length} dona`, x: first.x, y: first.y });
  items.push({ name: 'Ko‘cha bog‘i', size: `eni ${metres(yard.street.garden, 1)} m`, x: yard.front[0] + (yard.front[1] - yard.front[0]) * 0.62, y: yard.D + yard.street.garden / 2 });
  items.push({ name: 'Piyoda yo‘lagi va ariq', size: `${metres(yard.street.walk, 1)} va ${metres(yard.street.ditch, 1)} m`, x: yard.front[0] + (yard.front[1] - yard.front[0]) * 0.62, y: yard.D + yard.street.garden + yard.street.walk / 2 });
  return items.map((x, i) => ({ n: i + 1, ...x }));
}
const badge = (x: number, y: number, n: number, size: number): Shape[] => [
  { t: 'circle', x, y, r: size * 0.82, fill: 'ink' },
  { t: 'text', x, y: y + size * 0.34, text: String(n), size: size * 0.95, ink: 'paper', bold: true },
];
export function gardenSheet(house: House): Sheet {
  const yard = makeYard(house);
  const { W, D, house: h } = yard;
  const size = total(yard) / 62;
  const shapes = ground(yard, false);
  shapes.push(text(h.x + h.w / 2, h.y + h.d / 2, 'UY', size * 1.9, { bold: true }), text(h.x + h.w / 2, h.y + h.d / 2 + size * 1.7, sizeText(h.w, h.d), size * 1.05));
  if (house.porch) shapes.push(text(h.x + h.w / 2, h.y + h.d / 2 + size * 3.1, `shundan ayvon ${metres(house.porch)} m`, size * 0.9));
  shapes.push(text((yard.front[0] + yard.front[1]) / 2, total(yard) - yard.street.road * 0.42, `Ko‘cha (${SIDE_NAME[streetOf(house)]} tomon)`, size * 1.2));
  for (const i of plotItems(house)) shapes.push(...badge(i.x, i.y, i.n, size));
  shapes.push(...chains(yard, size, [0, h.x, h.x + h.w, W], [0, h.y, h.y + h.d, D]));
  shapes.push(...compass(house, W - size * 3.4, total(yard) - size * 3.2, size * 1.5));
  return sheetOf('Hovli rejasi', yard, size, shapes);
}
const CAR_PLACE: Record<YardCar['place'], string> = { garaj: 'Garaj ichida', soyabon: 'Avto soyaboni ostida', 'ochiq joy': 'Ochiq mashina joyida', 'avto yo‘l': 'Avto yo‘lda, darvozadan keyin' };
/** The cars and the smaller things have a drawing and numbers of their own: the plan of the plot has enough of them. */
export function extraItems(house: House): { n: number; name: string; size: string; about: string; x: number; y: number }[] {
  const yard = makeYard(house);
  return [
    ...yard.cars.map((c, i) => ({ name: `${i + 1}-mashina: ${CAR_NAMES[c.body].toLowerCase()}, ${CAR_PAINT[c.colour][0].toLowerCase()}`, size: sizeText(CAR_FORMS[c.body].w, CAR_FORMS[c.body].l), about: CAR_PLACE[c.place], x: c.x, y: c.y })),
    ...yard.extras.map((s) => ({ name: s.name, size: s.turn % 180 ? sizeText(s.d, s.w) : sizeText(s.w, s.d), about: THINGS[s.kind].about, x: s.x + s.w / 2, y: s.y + s.d / 2 })),
  ].map((x, i) => ({ n: i + 1, ...x }));
}
export function extrasSheet(house: House): Sheet {
  const yard = makeYard(house);
  const size = total(yard) / 62;
  const h = yard.house;
  const shapes = [...ground(yard, false), text(h.x + h.w / 2, h.y + h.d / 2, 'UY', size * 1.9, { bold: true })];
  for (const i of extraItems(house)) shapes.push(...badge(i.x, i.y, i.n, size));
  return sheetOf('Mashinalar va hovli jihozlari', yard, size, shapes);
}
const POINT: Record<Yard['points'][number]['kind'], string> = { 'suv-hisoblagich': 'Suv hisoblagichi', kuzatuv: 'Kuzatuv', septik: 'Septik', 'jo‘mrak': 'Jo‘mrak', chiroq: 'Chiroq', elektr: 'Elektr' };
export function pipesSheet(house: House): Sheet {
  const yard = makeYard(house);
  const { D, W, house: h } = yard;
  const size = total(yard) / 62;
  const shapes = ground(yard, true);
  shapes.push(text(h.x + h.w / 2, h.y + h.d / 2, 'UY', size * 1.9, { bold: true }));
  const boiler = yard.sheds.find((s) => s.kind === 'qozonxona');
  for (const s of yard.sheds) if (isBuilding(s.kind)) shapes.push(text(s.x + s.w / 2, s.y + s.d / 2 + size * 0.3, s.name, fit(s.name, size, s.w * 0.9)));
  if (boiler) shapes.push(text(boiler.x + boiler.w / 2, boiler.y + boiler.d / 2 + size * 0.3, 'Qozonxona', fit('Qozonxona', size, boiler.w * 0.9)));
  for (const p of yard.pipes) shapes.push(...stroke(p.points, PIPE_INK[p.kind], p.kind === 'kanalizatsiya' ? 170 : 110, p.kind === 'elektr'));
  const seen = new Set<string>();
  for (const p of yard.points) {
    const ink = p.kind === 'septik' || p.kind === 'kuzatuv' ? INK.sewer : p.kind === 'elektr' || p.kind === 'chiroq' ? INK.power : INK.cold;
    shapes.push({ t: 'circle', x: p.x, y: p.y, r: Math.max(p.r, 170), fill: 'paper', stroke: ink, width: 70 });
    if (seen.has(p.kind)) continue;
    seen.add(p.kind);
    const words = POINT[p.kind];
    const right = p.x < W * 0.62;
    const wide = words.length * size * 0.56;
    shapes.push(...plate(p.x + (right ? 1 : -1) * (Math.max(p.r, 170) + size * 0.7 + wide / 2), p.y + size * 0.32, words, size));
  }
  // How far the dirty water is from the house and from the neighbours.
  const septic = yard.points.filter((p) => p.kind === 'septik');
  const main = septic[0];
  if (main) {
    const x = main.x + main.r + size * 2.6;
    const k = size / SMALL;
    shapes.push(...chain([main.y + main.r, h.y].map((p) => p / k), x / k, true, SMALL, k).map((s) => scaled(s, k)));
    shapes.push(...chain([0, main.y - main.r].map((p) => p / k), x / k, true, SMALL, k).map((s) => scaled(s, k)));
  }
  shapes.push(text((yard.front[0] + yard.front[1]) / 2, total(yard) - yard.street.road * 0.42, 'Ko‘cha', size * 1.2));
  const own = yard.points.find((p) => p.kind === 'suv-hisoblagich');
  shapes.push(...chains(yard, size, [0, h.x, h.x + h.w, W], [0, ...septic.slice(0, 1).map((p) => p.y), h.y, h.y + h.d, own?.y ?? D, D]));
  return sheetOf('Hovlidagi quvurlar', yard, size, shapes);
}

// ---- The sun

/** Height and side of the sun, degrees, by the hour of the sun itself (12 is noon). */
export function sunAt(tilt: number, hour: number, latitude: number = PLACE.latitude): { up: number; side: number } {
  const t = (hour - 12) * 15 * rad;
  const [a, d] = [latitude * rad, tilt * rad];
  const up = Math.asin(Math.sin(a) * Math.sin(d) + Math.cos(a) * Math.cos(d) * Math.cos(t));
  const side = Math.atan2(-Math.cos(d) * Math.sin(t), Math.sin(d) * Math.cos(a) - Math.cos(d) * Math.sin(a) * Math.cos(t));
  return { up: up / rad, side: (side / rad + 360) % 360 };
}
/** The way of the sun over the house on three days, seen from above: the edge of the circle is the horizon. */
export function sunSheet(house: House): Sheet {
  const R = 1000;
  const turn = northTurn(house);
  const yard = makeYard(house);
  const at = ({ up, side }: { up: number; side: number }): [number, number] => {
    const [r, a] = [(R * (90 - up)) / 90, (side + turn) * rad];
    return [r * Math.sin(a), -r * Math.cos(a)];
  };
  const shapes: Shape[] = [{ t: 'circle', x: 0, y: 0, r: R, fill: '#fbf7ee', stroke: 'ink', width: 7 }];
  for (const up of [30, 60]) shapes.push({ t: 'circle', x: 0, y: 0, r: (R * (90 - up)) / 90, stroke: 'line', width: 4 });
  const { house: h } = yard;
  const k = 420 / Math.max(h.w, h.d);
  shapes.push(box((-h.w * k) / 2, (-h.d * k) / 2, h.w * k, h.d * k, { fill: 'paper', stroke: 'ink', width: 9 }), text(0, 16, 'UY', 60, { bold: true }));
  shapes.push(text(0, (h.d * k) / 2 + 58, 'old tomoni', 40, { ink: 'soft' }));
  const days = [
    [23.44, '#d0342c', 'iyun'],
    [0, '#d98a00', 'mart, sentabr'],
    [-23.44, '#1565c0', 'dekabr'],
  ] as const;
  for (const [tilt, ink, name] of days) {
    const half = Math.acos(-Math.tan(PLACE.latitude * rad) * Math.tan(tilt * rad)) / rad / 15;
    const points: Line = Array.from({ length: 49 }, (_, i) => at(sunAt(tilt, 12 - half + (half * 2 * i) / 48)));
    shapes.push(...stroke(points, ink, 14));
    for (let hour = Math.ceil(12 - half); hour <= 12 + half; hour += 1) {
      const [x, y] = at(sunAt(tilt, hour));
      shapes.push({ t: 'circle', x, y, r: hour % 3 ? 11 : 24, fill: ink });
      if (hour % 3 === 0 && tilt !== 0) {
        const long = Math.hypot(x, y) || 1;
        const far = tilt > 0 ? -58 : 58;
        shapes.push(text(x + (x / long) * far, y + (y / long) * far + 14, `${hour}:00`, 40));
      }
    }
    void name;
  }
  for (const [side, name] of [[0, 'SHIMOL'], [90, 'SHARQ'], [180, 'JANUB'], [270, 'G‘ARB']] as const) {
    const a = (side + turn) * rad;
    const [x, y] = [Math.sin(a) * R, -Math.cos(a) * R];
    const flat = Math.abs(x) > Math.abs(y);
    shapes.push(text(x * 1.02 + (flat ? Math.sign(x) * 26 : 0), y * 1.07 + 20, name, 56, { bold: true, ...(flat && { anchor: x > 0 ? 'start' : 'end' }) }));
  }
  return { name: 'Quyosh yo‘li', x: -1300, y: -1160, w: 2600, h: 2320, shapes };
}
/** How deep the sun comes through a window that looks to the south, at noon in June and in December. */
export function raySheet(sill: number, height: number, name: string, ceiling: number): Sheet {
  const deep = 5600;
  const wall = WALL.outer;
  const head = sill + height;
  const y = (mm: number) => -mm;
  const shapes: Shape[] = [
    box(-1500, 0, deep + 1500, 160, { fill: 'floor', stroke: 'ink', width: 12 }),
    box(-wall, y(sill), wall, sill, { fill: 'wall' }),
    box(-wall, y(ceiling), wall, ceiling - head, { fill: 'wall' }),
    box(-wall, y(ceiling) - 200, deep + wall, 200, { fill: 'floor', stroke: 'ink', width: 12 }),
    box(-wall / 2 - 35, y(head), 70, height, { fill: 'glass', stroke: 'ink', width: 10 }),
  ];
  const [june, , december] = sunDays();
  const list = [[june, INK.hot, 'iyun', 1], [december, INK.cold, 'dekabr', 2]] as const;
  for (const [day, ink, month, n] of list) {
    if (!day) continue;
    const slope = Math.tan(day.noon * rad);
    // The top ray passes under the outer edge of the lintel, the low one over the inner edge of the sill.
    const reach = head / slope - wall;
    const back = Math.min(1400, 1500 / slope);
    shapes.push({ t: 'line', x1: -wall - back, y1: y(head + back * slope), x2: Math.max(reach, -wall + 1), y2: reach > 0 ? 0 : y(head - wall * slope), ink, width: 26 });
    const near = Math.max(0, sill / slope);
    if (reach > near + 50) shapes.push({ t: 'poly', points: [[-wall, y(head)], [reach, 0], [near, 0], [0, y(sill)]], fill: n === 1 ? '#fbe3df' : '#dce9f7' });
    if (reach > 100) shapes.push(...chain([0, reach], 330 + n * 330, false, 170));
    shapes.push(text(n === 1 ? 1500 : 3300, y(n === 1 ? 2250 : 1500), `${month}: ${metres(day.noon * 1000, 0)}°, ${reach > 0 ? `${metres(reach, 1)} m ichkariga` : 'xonaga kirmaydi'}`, 190, { ink, bold: true }));
  }
  shapes.push(text(deep * 0.86, -1250, 'xona ichi', 190, { ink: 'soft' }), text(-1000, -250, 'tashqari', 190, { ink: 'soft' }));
  return { name, x: -1700, y: y(ceiling) - 1300, w: deep + 1900, h: ceiling + 2700, shapes };
}

// ---- Storeys

const pale = (s: Shape): Shape => {
  const dim = (ink: Ink | undefined, to: Ink): Ink | undefined => (ink === undefined ? undefined : ink === 'paper' ? 'paper' : to);
  if (s.t === 'line' || s.t === 'path') return { ...s, ink: '#c4c4c4', width: s.width * 0.8 };
  if (s.t === 'text') return { ...s, ink: '#b0b0b0' };
  const [fill, edge] = [dim(s.fill, s.fill === 'wall' ? '#c9c9c9' : 'paper'), dim(s.stroke, '#c4c4c4')];
  return { ...s, ...(fill && { fill }), ...(edge && { stroke: edge }) };
};
/** The storey in pale grey with the numbers of the rooms: pipes and wires are drawn over it. */
function base(house: House, index: number): Shape[] {
  const floor = house.floors[index] as HouseFloor;
  const o = WALL.outer;
  const shapes: Shape[] = [];
  if (index === 0 && house.porch) {
    shapes.push(box(-o, house.d + o, house.outerW, house.porch, { fill: 'paper', stroke: '#c4c4c4', width: 16 }));
    for (const x of columns(house)) shapes.push(box(x - 125, house.d + o + house.porch - 325, 250, 250, { fill: '#c9c9c9' }));
  }
  shapes.push({ t: 'poly', points: outline(house), fill: '#c9c9c9' });
  for (const r of floor.rooms) shapes.push(box(r.x, r.y, r.w, r.d, { fill: 'paper' }));
  for (const r of floor.rooms.filter((x) => x.use === 'stairs')) shapes.push(box(r.x, r.y + r.d - 5, r.w, WALL.middle + 10, { fill: 'paper' }));
  shapes.push(...floor.items.flatMap(furniture).map(pale));
  const thick = new Map(floor.walls.map((x) => [x.id, x.thickness]));
  for (const g of floor.gaps) shapes.push(...opening(g, thick.get(g.wall) ?? o).map(pale));
  return shapes;
}
const numbers = (house: House, index: number): Shape[] =>
  (house.floors[index] as HouseFloor).rooms.flatMap((r, i): Shape[] => {
    const x = r.x + 420;
    const y = r.y + (r.d > 2500 ? 420 : r.d / 2 + 60);
    return [box(x - 300, y - 230, 600, 310, { fill: 'paper', stroke: 'soft', width: 8 }), text(x, y, roomNumber(index, i), 230, { bold: true })];
  });
const storey = (house: House, index: number, name: string, shapes: Shape[]): Sheet => {
  const o = WALL.outer;
  const below = index === 0 ? house.porch : 0;
  const m = 150;
  return { name: house.floors.length > 1 ? `${name}, ${index + 1}-qavat` : name, x: -o - m, y: -o - m, w: house.outerW + 2 * m, h: house.outerD + below + 2 * m, shapes: [...base(house, index), ...shapes, ...numbers(house, index)] };
};
const against = (edge: Edge, x: number, y: number, w: number, d: number, look: Parameters<typeof box>[4]): Shape =>
  edge === 'yuqori' ? box(x - w / 2, y, w, d, look) : edge === 'quyi' ? box(x - w / 2, y - d, w, d, look) : edge === 'chap' ? box(x, y - w / 2, d, w, look) : box(x - d, y - w / 2, d, w, look);

export function heatSheet(house: House, index: number): Sheet {
  const floor = house.floors[index] as HouseFloor;
  const plan = heatPlan(house, index);
  const shapes: Shape[] = [];
  for (const { line } of plan.loops) {
    shapes.push(...stroke(line, INK.hot, 34));
    shapes.push(...stroke(line.map(([x, y]) => [x + 62, y + 62]), INK.cold, 34));
  }
  for (const r of radiators(house).filter((x) => x.floor === index)) {
    const room = floor.rooms.find((x) => x.id === r.room);
    if (!room) continue;
    const [x, y] = { yuqori: [r.at, room.y], quyi: [r.at, room.y + room.d], chap: [room.x, r.at], ong: [room.x + room.w, r.at] }[r.edge] as [number, number];
    shapes.push(against(r.edge, x, y, r.length, 170, { fill: INK.hot, stroke: 'paper', width: 14 }));
    const up = r.edge === 'chap' || r.edge === 'ong';
    const [tx, ty] = [x + (r.edge === 'chap' ? 330 : r.edge === 'ong' ? -290 : 0), y + (r.edge === 'yuqori' ? 390 : r.edge === 'quyi' ? -250 : 0)];
    shapes.push(box(tx - (up ? 190 : 270), ty - (up ? 270 : 180), up ? 230 : 540, up ? 540 : 230, { fill: 'paper' }), text(tx, ty, `${r.length}`, 180, { bold: true, turned: up }));
  }
  const [bx, by] = plan.box;
  shapes.push(box(bx - 330, by - 60, 660, 180, { fill: 'ink' }), text(bx, by - 130, 'K', 230, { bold: true }));
  return storey(house, index, 'Isitish', shapes);
}
export function waterSheet(house: House, index: number): Sheet {
  const plan = waterPlan(house, index);
  const shapes: Shape[] = [];
  for (const d of plan.drains) shapes.push(...stroke(d.line, INK.sewer, d.size === 110 ? 100 : 55));
  for (const l of plan.cold) shapes.push(...stroke(l, INK.cold, 34));
  for (const l of plan.hot) shapes.push(...stroke(l, INK.hot, 34));
  for (const f of plan.fixtures) shapes.push({ t: 'circle', x: f.x, y: f.y, r: 90, fill: 'paper', stroke: INK.sewer, width: 40 });
  if (plan.stack) {
    const [x, y] = plan.stack;
    shapes.push({ t: 'circle', x, y, r: 120, fill: INK.sewer, stroke: 'ink', width: 20 }, text(x - 20, y - 330, 'KT', 220, { bold: true }));
    const [rx, ry] = plan.rise;
    shapes.push({ t: 'circle', x: rx, y: ry, r: 75, fill: INK.cold, stroke: 'ink', width: 16 }, { t: 'circle', x: rx + 170, y: ry, r: 75, fill: INK.hot, stroke: 'ink', width: 16 }, text(rx + 80, ry - 330, 'SQ', 220, { bold: true }));
  }
  // Bad air leaves the kitchen and the bathroom by a channel of its own.
  const floor = house.floors[index] as HouseFloor;
  for (const r of floor.rooms.filter((x) => x.use === 'kitchen' || x.use === 'bathroom')) {
    const [x, y] = r.use === 'kitchen' ? [r.x + r.w - 700, r.y + 260] : [r.x + 260, r.y + r.d - 300];
    shapes.push(box(x - 160, y - 160, 320, 320, { fill: 'paper', stroke: INK.air, width: 40 }), { t: 'line', x1: x - 160, y1: y - 160, x2: x + 160, y2: y + 160, ink: INK.air, width: 30 }, { t: 'line', x1: x + 160, y1: y - 160, x2: x - 160, y2: y + 160, ink: INK.air, width: 30 });
    shapes.push(text(x + 330, y + 70, 'V', 230, { bold: true, ink: INK.air }));
  }
  return storey(house, index, 'Suv, kanalizatsiya va havo', shapes);
}
const NORMAL: Record<Edge, [number, number]> = { yuqori: [0, 1], quyi: [0, -1], chap: [1, 0], ong: [-1, 0] };
/** Signs of electricity, used on the plan and in its key. */
export function socketSign(s: Pick<Socket, 'x' | 'y' | 'edge' | 'kind'>): Shape[] {
  const [nx, ny] = NORMAL[s.edge];
  const at = (out: number, along = 0): [number, number] => [s.x + nx * out - ny * along, s.y + ny * out + nx * along];
  const ink = INK.power;
  if (s.kind === 'chiroq') {
    const r = 150;
    const q = r * Math.SQRT1_2;
    return [
      { t: 'circle', x: s.x, y: s.y, r, fill: '#fff3cf', stroke: ink, width: 26 },
      { t: 'line', x1: s.x - q, y1: s.y - q, x2: s.x + q, y2: s.y + q, ink, width: 22 },
      { t: 'line', x1: s.x + q, y1: s.y - q, x2: s.x - q, y2: s.y + q, ink, width: 22 },
    ];
  }
  if (s.kind === 'kalit') {
    const [cx, cy] = at(90);
    const [ex, ey] = at(330, 130);
    return [{ t: 'line', x1: cx, y1: cy, x2: ex, y2: ey, ink: 'ink', width: 30 }, { t: 'circle', x: cx, y: cy, r: 75, fill: 'ink' }];
  }
  const r = s.kind === 'plita' ? 190 : 140;
  const arc: Line = Array.from({ length: 13 }, (_, i) => at(40 + Math.sin((i * Math.PI) / 12) * r, Math.cos((i * Math.PI) / 12) * r));
  return [{ t: 'poly', points: arc, fill: s.kind === 'nam' ? INK.cold : s.kind === 'plita' ? INK.hot : ink }, ...stroke([at(40 + r), at(40 + r + 110)], s.kind === 'nam' ? INK.cold : s.kind === 'plita' ? INK.hot : ink, 30)];
}
export const electricSheet = (house: House, index: number): Sheet => storey(house, index, 'Elektr', electricPlan(house, index).flatMap(socketSign));

/** The key of the storey drawings. */
export type KeyLine = { ink: Ink; text: string; wide?: boolean; dash?: boolean } | { sign: Socket['kind']; text: string };
