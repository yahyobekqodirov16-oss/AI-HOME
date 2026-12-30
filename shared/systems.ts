/**
 * What makes the house work: sun, heating, water, sewage, air and electricity, placed in the same house as the drawings.
 * Places are exact, powers and pipe sizes are usual starting values: an engineer calculates them.
 */
import { formatNumber } from './format.js';
import { gapsOf } from './house-norms.js';
import { type House, type HouseFloor, type HouseGap, type HouseSpace, type StreetSide } from './house-maker.js';
import { roomNumber } from './drawing.js';
import { makeYard, pipeLength } from './yard.js';

// ---- Sun

/** Qo‘qon. */
export const PLACE = { name: 'Qo‘qon', latitude: 40.53 } as const;
const rad = Math.PI / 180;
export interface SunDay {
  name: string;
  /** Height at noon and side of the world at sunrise, degrees; hours of light. */
  noon: number;
  rise: number;
  hours: number;
}
/** From the latitude alone: the sun is lowest on 22 December and highest on 21 June. */
export const sunDays = (latitude: number = PLACE.latitude): SunDay[] =>
  ([['21-iyun', 23.44], ['21-mart va 23-sentabr', 0], ['22-dekabr', -23.44]] as const).map(([name, tilt]) => ({
    name,
    noon: 90 - latitude + tilt,
    rise: Math.acos(Math.sin(tilt * rad) / Math.cos(latitude * rad)) / rad,
    hours: (2 * Math.acos(-Math.tan(latitude * rad) * Math.tan(tilt * rad))) / rad / 15,
  }));

export const streetOf = (house: House): StreetSide => house.input.street ?? 'janub';
export const SIDE_NAME: Record<StreetSide, string> = { janub: 'janub', shimol: 'shimol', sharq: 'sharq', garb: 'g‘arb' };
/** Degrees that the north is turned clockwise from the top of the drawing. */
export const northTurn = (house: House): number => ({ janub: 0, sharq: 90, shimol: 180, garb: 270 })[streetOf(house)];
export type Edge = 'yuqori' | 'quyi' | 'chap' | 'ong';
/** Which side of the world an edge of the house plan looks at. */
export function worldSide(house: House, edge: Edge): StreetSide {
  // On the plot a house across the street is turned a quarter: its top looks to the right.
  const turned = house.sideways ? ({ yuqori: 'ong', ong: 'quyi', quyi: 'chap', chap: 'yuqori' } as const)[edge] : edge;
  const angle = ({ yuqori: 0, ong: 90, quyi: 180, chap: 270 }[turned] - northTurn(house) + 360) % 360;
  return ({ 0: 'shimol', 90: 'sharq', 180: 'janub', 270: 'garb' } as Record<number, StreetSide>)[angle] ?? 'janub';
}
export const edgeOf = (room: HouseSpace, g: HouseGap): Edge => (g.vertical ? (g.x < room.x + room.w / 2 ? 'chap' : 'ong') : g.y < room.y + room.d / 2 ? 'yuqori' : 'quyi');
const SUN: Record<StreetSide, string> = {
  janub: 'Kunduzi quyosh tushadi. Qishda chuqur kiradi va isitadi, yozda baland turadi',
  shimol: 'Yil bo‘yi mayin, soyali yorug‘lik. Yozda salqin',
  sharq: 'Ertalab quyosh, tushdan keyin soya. Yozda kechqurun salqin',
  garb: 'Tushdan keyin quyosh. Yozda qiziydi, parda yoki soyabon kerak',
};

export interface Placement {
  number: string;
  name: string;
  /** Sides of the world of its windows. */
  sides: StreetSide[];
  sun: string;
  why: string;
}
/** Why every room stands where it stands: said from the plan itself, not from a list of good words. */
export function placements(house: House): Placement[] {
  const many = house.floors.length > 1;
  return house.floors.flatMap((floor, i) =>
    floor.rooms.map((room, k): Placement => {
      const windows = gapsOf(floor, room).filter((g) => g.kind === 'window');
      const sides = [...new Set(windows.map((g) => worldSide(house, edgeOf(room, g))))];
      const hall = floor.rooms.find((r) => r.use === 'hallway' && r.y > 0 && r.id !== 'yolak');
      const beside = (id: HouseSpace | undefined) => id && Math.min(Math.abs(room.x + room.w - id.x), Math.abs(id.x + id.w - room.x)) < 400 && Math.abs(room.y - id.y) < 400;
      const baths = house.floors.flatMap((f) => f.rooms.filter((r) => r.use === 'bathroom'));
      const above = many && baths.length > 1 && Math.abs((baths[0]?.x ?? 0) - (baths[1]?.x ?? 1e6)) < 100;
      const why = (() => {
        switch (room.use) {
          case 'living':
            return beside(hall) ? 'Kirishning yonida: mehmon yotoqxonalar oldidan o‘tmaydi' : 'Kirish qavatida, yo‘lakdan alohida eshik bilan';
          case 'kitchen':
            return `${beside(hall) ? 'Kirishga yaqin, bozorlik uzoq tashilmaydi' : 'Kirish qavatida'}. Ish stoli deraza tagida, kun yorug‘ida`;
          case 'bedroom':
            return i > 0 ? 'Yuqori qavatda: mehmon va oshxona shovqinidan uzoq' : room.y === 0 ? 'Ko‘cha va kirishning orqa tomonida, tinch' : 'Yo‘lakdan alohida eshik bilan';
          case 'bathroom':
            return above ? 'Hammomlar ustma-ust: quvurlar bitta tik ustunda, qisqa' : 'Suv va kanalizatsiya kiradigan orqa devor yonida, quvur qisqa';
          case 'stairs':
            return 'Yo‘lak oxirida: xonalardan o‘tmasdan chiqiladi, derazasi bor';
          case 'hallway':
            return room.id.startsWith('yolak') ? 'Hamma xona shu yerdan ochiladi, ikki uchidagi deraza shamollatadi' : 'Tashqi sovuq havo va chang shu yerda qoladi';
          case 'storage':
            return 'Quyosh kam kerak bo‘lgani uchun kichik derazali tomonda';
          default:
            return 'Yo‘lakdan alohida eshik bilan';
        }
      })();
      return { number: roomNumber(i, k), name: room.name, sides, sun: sides.length === 1 ? SUN[sides[0] as StreetSide] : sides.length ? 'Ikki tomondan yorug‘, shamol o‘tib turadi' : 'Derazasiz', why };
    }),
  );
}

// ---- Heating

/** Usual starting values, not a heat calculation. */
export const HEAT = { perM2: 100, perMetre: 1300, reserve: 1.2 } as const;
export interface Radiator {
  room: string;
  floor: number;
  edge: Edge;
  /** Middle along the wall and length, millimetres of the plan. */
  at: number;
  length: number;
  kind: 'radiator' | 'sochiq';
}
const size = (floor: HouseFloor, room: HouseSpace) =>
  floor.items
    .filter((t) => t.x > room.x && t.x < room.x + room.w && t.y > room.y && t.y < room.y + room.d && t.type !== 'rug')
    .map((t) => {
      const [w, d] = t.turn % 180 ? [t.d, t.w] : [t.w, t.d];
      return { x0: t.x - w / 2, x1: t.x + w / 2, y0: t.y - d / 2, y1: t.y + d / 2 };
    });
const EDGES: Edge[] = ['chap', 'ong', 'yuqori', 'quyi'];
/** A free piece of wall as long as `need`: no furniture before it, no door or window in it. */
export function freeWall(floor: HouseFloor, room: HouseSpace, need: number, deep = 450, order: Edge[] = EDGES, taken: { edge: Edge; at: number; length: number }[] = []): { edge: Edge; at: number } | null {
  const busy = size(floor, room);
  const gaps = gapsOf(floor, room);
  for (const edge of order) {
    const lengthwise = edge === 'yuqori' || edge === 'quyi';
    if (room.use === 'stairs') continue;
    const [from, to] = lengthwise ? [room.x, room.x + room.w] : [room.y, room.y + room.d];
    const middle = (from + to) / 2;
    const spots: number[] = [];
    for (let at = from + need / 2 + 100; at <= to - need / 2 - 100; at += 50) spots.push(at);
    const free = spots
      .filter((at) => {
        const [a, b] = [at - need / 2 - 60, at + need / 2 + 60];
        const strip = { yuqori: [room.y, room.y + deep], quyi: [room.y + room.d - deep, room.y + room.d], chap: [room.x, room.x + deep], ong: [room.x + room.w - deep, room.x + room.w] }[edge] as [number, number];
        if (busy.some((t) => (lengthwise ? t.x0 < b && t.x1 > a && t.y0 < strip[1] && t.y1 > strip[0] : t.y0 < b && t.y1 > a && t.x0 < strip[1] && t.x1 > strip[0]))) return false;
        if (taken.some((t) => t.edge === edge && Math.abs(t.at - at) < (t.length + need) / 2 + 100)) return false;
        return gaps.every((g) => edgeOf(room, g) !== edge || Math.abs((g.vertical ? g.y : g.x) - at) > (g.width + need) / 2 + 80);
      })
      .sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle));
    if (free[0] !== undefined) return { edge, at: free[0] };
  }
  return null;
}
export function radiators(house: House): Radiator[] {
  return house.floors.flatMap((floor, i) =>
    floor.rooms.flatMap((room): Radiator[] => {
      if (room.use === 'storage' || room.use === 'stairs') return [];
      const windows = gapsOf(floor, room).filter((g) => g.kind === 'window' && g.height > 1000);
      const busy = size(floor, room);
      // Under the windows, where the cold comes in (SHNQ 2.08.01-24, 282), if nothing stands there.
      const under = windows
        .filter((g) => !busy.some((t) => (g.vertical ? t.y0 < g.y + g.width / 2 && t.y1 > g.y - g.width / 2 && Math.min(Math.abs(t.x0 - g.x), Math.abs(t.x1 - g.x)) < 500 : t.x0 < g.x + g.width / 2 && t.x1 > g.x - g.width / 2 && Math.min(Math.abs(t.y0 - g.y), Math.abs(t.y1 - g.y)) < 500)))
        .map((g): Radiator => ({ room: room.id, floor: i, edge: edgeOf(room, g), at: g.vertical ? g.y : g.x, length: Math.min(Math.max(600, g.width - 200), 1800), kind: 'radiator' }));
      if (under.length) {
        // One window is not enough for a large room: the rest goes to free walls.
        const watts = ((room.w * room.d) / 1e6) * HEAT.perM2;
        for (let k = 0; k < 4; k++) {
          const left = watts - under.reduce((a, r) => a + r.length, 0) * (HEAT.perMetre / 1000);
          if (left <= watts * 0.1) break;
          const long = Math.min(1800, Math.max(600, Math.ceil((left / HEAT.perMetre) * 10) * 100));
          const found = [long, 1200, 800, 600].flatMap((length) => {
            const spot = length <= long && freeWall(floor, room, length, 450, ['yuqori', 'quyi', 'ong', 'chap'], under);
            return spot ? [{ ...spot, length }] : [];
          })[0];
          if (!found) break;
          under.push({ room: room.id, floor: i, ...found, kind: 'radiator' });
        }
        return under;
      }
      const wet = room.use === 'bathroom';
      const need = Math.max(600, Math.ceil(((room.w * room.d) / 1e6) * (HEAT.perM2 / HEAT.perMetre) * 10) * 100);
      const spot = freeWall(floor, room, wet ? 500 : need, 450, wet ? ['chap', 'ong', 'yuqori', 'quyi'] : ['ong', 'chap', 'yuqori', 'quyi']);
      return spot ? [{ room: room.id, floor: i, ...spot, length: wet ? 500 : need, kind: wet ? 'sochiq' : 'radiator' }] : [];
    }),
  );
}
export interface HeatRow {
  number: string;
  name: string;
  area: number;
  /** Watts. */
  need: number;
  give: number;
  units: string;
}
export function heatRows(house: House): HeatRow[] {
  const all = radiators(house);
  return house.floors.flatMap((floor, i) =>
    floor.rooms.map((room, k): HeatRow => {
      const own = all.filter((r) => r.room === room.id && r.floor === i);
      const area = (room.w * room.d) / 1e6;
      return {
        number: roomNumber(i, k),
        name: room.name,
        area,
        need: Math.round((area * HEAT.perM2) / 10) * 10,
        give: own.reduce((a, r) => a + (r.kind === 'sochiq' ? 500 + Math.round(area * 5) * 10 : Math.round((r.length / 1000) * HEAT.perMetre)), 0),
        units: own.map((r) => (r.kind === 'sochiq' ? 'sochiq quritgich + iliq pol' : `${formatNumber(r.length / 1000, 1)} m`)).join(' + ') || 'yo‘lakdan isiydi',
      };
    }),
  );
}
export type Line = [number, number][];
/** Where a radiator is joined to the pipes. */
const joint = (room: HouseSpace, r: Radiator): [number, number] =>
  r.edge === 'chap' ? [room.x + 80, r.at] : r.edge === 'ong' ? [room.x + room.w - 80, r.at] : r.edge === 'yuqori' ? [r.at, room.y + 80] : [r.at, room.y + room.d - 80];
export interface HeatPlan {
  /** The box with taps, one on every storey; from it every radiator has its own pair of pipes in the floor. */
  box: [number, number];
  loops: { line: Line; radiator: Radiator }[];
  /** Metres of pipe, there and back. */
  length: number;
}
export function heatPlan(house: House, index: number): HeatPlan {
  const floor = house.floors[index] as HouseFloor;
  const corridor = floor.rooms.find((r) => r.id.startsWith('yolak')) ?? (floor.rooms[0] as HouseSpace);
  // By the wall of the bathroom: water and heating rise in one place.
  const bath = floor.rooms.find((r) => r.use === 'bathroom') ?? corridor;
  const gaps = floor.gaps.filter((g) => g.kind === 'door' && Math.abs(g.y - corridor.y) < 400);
  let bx = bath.x + bath.w - 400;
  if (gaps.some((g) => Math.abs(g.x - bx) < g.width / 2 + 300)) bx = bath.x + bath.w / 2 + 500;
  const at: [number, number] = [bx, corridor.y + 60];
  const list = radiators(house).filter((r) => r.floor === index);
  const loops = list.map((radiator, i) => {
    const room = floor.rooms.find((r) => r.id === radiator.room) as HouseSpace;
    const end = joint(room, radiator);
    // Side by side along the corridor, then into the room.
    const lane = corridor.y + 260 + (i * (corridor.d - 520)) / Math.max(1, list.length - 1);
    const inside = room.id === corridor.id;
    const turnX = inside ? end[0] : Math.min(room.x + room.w - 250, Math.max(room.x + 250, end[0]));
    const line: Line = [at, [bx, lane], [turnX, lane], ...(inside ? [] : ([[turnX, end[1]]] as Line)), end];
    return { radiator, line };
  });
  const long = (l: Line) => l.slice(1).reduce((a, [x, y], i) => a + Math.hypot(x - (l[i]?.[0] ?? 0), y - (l[i]?.[1] ?? 0)), 0);
  return { box: at, loops, length: (2 * loops.reduce((a, l) => a + long(l.line), 0)) / 1000 };
}
export const heatPower = (house: House): number => heatRows(house).reduce((a, r) => a + r.need, 0);

// ---- Water and sewage

export interface Fixture {
  name: string;
  x: number;
  y: number;
  /** Diameter of the drain. */
  drain: 50 | 110;
  hot: boolean;
}
export interface WaterPlan {
  /** The upright sewer pipe, goes above the roof. */
  stack: [number, number] | null;
  rise: [number, number];
  fixtures: Fixture[];
  drains: { line: Line; size: number }[];
  cold: Line[];
  hot: Line[];
}
export function waterPlan(house: House, index: number): WaterPlan {
  const floor = house.floors[index] as HouseFloor;
  const bath = floor.rooms.find((r) => r.use === 'bathroom');
  const fixtures = floor.items.flatMap((t): Fixture[] => {
    if (t.type === 'toilet') return [{ name: 'Unitaz', x: t.x, y: t.y, drain: 110, hot: false }];
    if (t.type === 'vanity') return [{ name: 'Rakovina', x: t.x, y: t.y, drain: 50, hot: true }];
    if (t.type === 'shower') return [{ name: 'Dush', x: t.x, y: t.y, drain: 50, hot: true }];
    if (t.type === 'bathtub') return [{ name: 'Vanna', x: t.x, y: t.y, drain: 50, hot: true }];
    if (t.type === 'washer') return [{ name: 'Kir mashinasi', x: t.x, y: t.y, drain: 50, hot: false }];
    if (t.type === 'counter') {
      // The sink is in the second cupboard from the left, seen from the room.
      const n = Math.round(t.w / 600);
      const off = -t.w / 2 + (t.w / n) * 1.5;
      const [x, y] = t.turn === 180 ? [t.x - off, t.y] : t.turn === 90 ? [t.x, t.y + off] : t.turn === 270 ? [t.x, t.y - off] : [t.x + off, t.y];
      return [{ name: 'Moyka', x, y, drain: 50, hot: true }];
    }
    return [];
  });
  if (!bath) return { stack: null, rise: [0, 0], fixtures, drains: [], cold: [], hot: [] };
  const stack: [number, number] = [bath.x + bath.w - 130, bath.y + 130];
  const rise: [number, number] = [stack[0] - 900, bath.y + 130];
  // A long way under the floor needs the wide pipe.
  const drains = fixtures.map((f) => ({ size: Math.abs(f.y - stack[1]) > 4000 ? 110 : f.drain, line: [[f.x, f.y], [stack[0] - (f.drain === 110 ? 0 : 60), f.y], stack] as Line }));
  const pipe = (off: number, f: Fixture): Line => {
    const wall = bath.x + 130 + off;
    const near = f.x < rise[0] ? [[rise[0] + off, rise[1] + off], [wall, rise[1] + off], [wall, f.y - off], [f.x, f.y - off]] : [[rise[0] + off, rise[1] + off], [rise[0] + off, f.y - 120 - off], [f.x, f.y - 120 - off]];
    return near as Line;
  };
  return { stack, rise, fixtures, drains, cold: fixtures.map((f) => pipe(0, f)), hot: fixtures.filter((f) => f.hot).map((f) => pipe(110, f)) };
}

// ---- Electricity

export interface Socket {
  room: string;
  x: number;
  y: number;
  /** Out of the wall into the room. */
  edge: Edge;
  kind: 'rozetka' | 'nam' | 'plita' | 'kalit' | 'chiroq';
}
/** How many sockets the norm asks for: SHNQ 2.08.01-24, 305–307 and 309. */
export function socketsNeeded(room: HouseSpace): number {
  const area = (room.w * room.d) / 1e6;
  if (room.use === 'kitchen') return area > 8 ? 4 : 3;
  if (room.use === 'bathroom') return 2;
  if (room.use === 'stairs') return 0;
  if (room.use === 'hallway' || room.use === 'storage') return Math.max(1, Math.ceil(area / 10));
  return Math.ceil(area / 6);
}
export function electricPlan(house: House, index: number): Socket[] {
  const floor = house.floors[index] as HouseFloor;
  const list: Socket[] = [];
  for (const room of floor.rooms) {
    const gaps = gapsOf(floor, room);
    const put = (edge: Edge, at: number, kind: Socket['kind']) => {
      const [x, y] = { yuqori: [at, room.y], quyi: [at, room.y + room.d], chap: [room.x, at], ong: [room.x + room.w, at] }[edge] as [number, number];
      list.push({ room: room.id, x, y, edge, kind });
    };
    const blocked = (edge: Edge, at: number) => gaps.some((g) => edgeOf(room, g) === edge && Math.abs((g.vertical ? g.y : g.x) - at) < g.width / 2 + (g.kind === 'window' ? -200 : 180));
    // Beside the bed, behind the television, over the worktop; then in the corners that are left.
    const wants: [Edge, number][] = [];
    const items = floor.items.filter((t) => t.x > room.x && t.x < room.x + room.w && t.y > room.y && t.y < room.y + room.d);
    const back = { 0: 'yuqori', 90: 'ong', 180: 'quyi', 270: 'chap' } as const;
    const cooker = items.find((t) => t.type === 'counter');
    // Over the worktop a socket is as high as the window.
    const inWindow = (edge: Edge, at: number) => cooker !== undefined && back[cooker.turn] === edge && Math.abs(at - (cooker.turn % 180 ? cooker.y : cooker.x)) < cooker.w / 2 && gaps.some((g) => g.kind === 'window' && edgeOf(room, g) === edge && Math.abs((g.vertical ? g.y : g.x) - at) < g.width / 2 + 90);
    for (const t of items) {
      const [edge, at] = [back[t.turn], t.turn % 180 ? t.y : t.x];
      if (t.type === 'nightstand' || t.type === 'tvstand' || t.type === 'fridge' || t.type === 'washer' || t.type === 'vanity') wants.push([edge, at + (t.type === 'vanity' ? 550 : 0)]);
      if (t.type === 'tvstand') wants.push([edge, at + 300]);
      if (t.type === 'counter') wants.push([edge, at - t.w / 2 + 350], [edge, at + t.w / 2 - 350], [edge, at + t.w / 2 - 150], [edge, at - t.w / 2 + 650]);
      if (t.type === 'sofa') wants.push([edge, at + t.w / 2 + 150]);
    }
    for (const edge of room.w > room.d * 2 ? (['quyi', 'yuqori'] as const) : (['chap', 'ong', 'yuqori', 'quyi'] as const)) {
      const [from, to] = edge === 'yuqori' || edge === 'quyi' ? [room.x, room.x + room.w] : [room.y, room.y + room.d];
      if (to - from < 1000) continue;
      const n = Math.max(1, Math.round((to - from) / 4000));
      for (let i = 0; i < n; i++) wants.push([edge, from + ((to - from) * (i + 0.72)) / n]);
      wants.push([edge, from + 500], [edge, to - 500]);
    }
    const need = socketsNeeded(room);
    const taken: [Edge, number][] = [];
    for (const [edge, at] of wants) {
      if (taken.length >= need) break;
      if (blocked(edge, at) || inWindow(edge, at) || taken.some(([e, a]) => e === edge && Math.abs(a - at) < 280)) continue;
      taken.push([edge, at]);
      put(edge, at, room.use === 'bathroom' ? 'nam' : 'rozetka');
    }
    if (cooker) {
      const n = Math.round(cooker.w / 600);
      const off = (cooker.w / 2 - cooker.w / n / 2) * (cooker.turn === 180 || cooker.turn === 270 ? -1 : 1);
      put(back[cooker.turn], (cooker.turn % 180 ? cooker.y : cooker.x) + off, 'plita');
    }
    const door = gaps.find((g) => g.kind === 'door') ?? gaps.find((g) => g.kind === 'entry');
    if (door) put(edgeOf(room, door), (door.vertical ? door.y : door.x) + door.width / 2 + 210, 'kalit');
    const lamps = room.use === 'hallway' || room.use === 'bathroom' || room.use === 'storage' ? Math.max(1, Math.round(Math.max(room.w, room.d) / 1700)) : 1;
    for (let i = 0; i < lamps; i++) {
      const k = (i + 0.5) / lamps;
      list.push({ room: room.id, edge: 'yuqori', kind: 'chiroq', x: room.w > room.d ? room.x + room.w * k : room.x + room.w / 2, y: room.w > room.d ? room.y + room.d / 2 : room.y + room.d * k });
    }
  }
  return list;
}

// ---- Tables

export interface SystemRow {
  name: string;
  value: string;
  how: string;
}
export function systemRows(house: House): SystemRow[] {
  const f = (x: number, d = 0) => formatNumber(x, d);
  const power = heatPower(house);
  const rad = radiators(house);
  const yard = makeYard(house);
  const boiler = yard.sheds.find((s) => s.kind === 'qozonxona');
  const inner = boiler ? ((boiler.w - 500) * (boiler.d - 500)) / 1e6 : 0;
  const sockets = house.floors.flatMap((_, i) => electricPlan(house, i));
  const count = (k: Socket['kind']) => sockets.filter((s) => s.kind === k).length;
  const service = yard.pipes.find((p) => p.kind === 'isitish');
  return [
    { name: 'Issiqlik quvvati', value: `${f(power / 1000, 1)} kVt`, how: `Taxmin: har m² ga ${HEAT.perM2} Vt` },
    { name: 'Qozon quvvati', value: `${f(Math.ceil((power * HEAT.reserve) / 1000))} kVt dan`, how: 'Taxmin: 20 foiz zaxira bilan' },
    { name: 'Qozonxona', value: boiler ? `ichi ${f(inner, 1)} m²` : 'joy topilmadi', how: boiler ? 'Hovlida alohida bino, shovqin va tutun yotoqxonadan uzoq' : 'Yer kichik: muhandis bilan boshqa joy tanlang' },
    { name: 'Radiator', value: `${rad.filter((r) => r.kind === 'radiator').length} ta, jami ${f(rad.filter((r) => r.kind === 'radiator').reduce((a, r) => a + r.length, 0) / 1000, 1)} m`, how: 'Deraza tagida, balandligi 500 mm' },
    { name: 'Sochiq quritgich', value: `${rad.filter((r) => r.kind === 'sochiq').length} ta`, how: 'Hammomlarda, pol ham isitiladi' },
    { name: 'Isitish quvuri Ø16', value: `${f(house.floors.reduce((a, _, i) => a + heatPlan(house, i).length, 0))} m`, how: 'Kollektordan har radiatorga borish va qaytish' },
    ...(service ? [{ name: 'Isitish quvuri Ø32, hovlida', value: `${f(pipeLength(service) * 2, 1)} m`, how: 'Issiq qatlam bilan, borish va qaytish' }] : []),
    { name: 'Rozetka', value: `${count('rozetka') + count('nam')} ta`, how: `Shundan ${count('nam')} tasi hammomda, namdan himoyalangan` },
    { name: 'Elektr plita nuqtasi', value: `${count('plita')} ta, 32 A`, how: 'Alohida sim va avtomat' },
    { name: 'Chiroq va kalit', value: `${count('chiroq')} va ${count('kalit')} ta`, how: 'Kalit eshik yonida, poldan 0,9 m' },
  ];
}
export const SYSTEM_RULES: { rule: string; clause: string }[] = [
  { rule: 'Radiator deraza tagiga qo‘yiladi. Uyning o‘z qozoni bo‘lsa, ichki devorga ham mumkin.', clause: '282-band' },
  { rule: 'Issiq suvning kamida 25 foizi quyosh isitgichidan olinishi kerak.', clause: '277-band' },
  { rule: 'Oshxona va hammomda havo ventilyatorli kanal orqali tortiladi.', clause: '291 va 297-band' },
  { rule: 'Kanalizatsiya tik quvuri tomdan yuqoriga chiqadi.', clause: '271-band' },
  { rule: 'Qozon mo‘risi ventilyatsiya kanali bo‘lib xizmat qilmaydi.', clause: '296-band' },
  { rule: 'Xonada har 6 m² ga, yo‘lakda har 10 m² ga bitta rozetka.', clause: '305 va 306-band' },
  { rule: 'Oshxonada 4 ta rozetka (8 m² gacha bo‘lsa 3 ta), elektr plitaga 32 A.', clause: '307-band' },
  { rule: 'Hammomdagi rozetka IP54, dush yoki vannadan kamida 0,6 m uzoqda.', clause: '309-band' },
];
