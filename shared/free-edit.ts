/**
 * Changes of a house whose rooms stand anywhere: walls pushed and pulled, rooms added, cut, joined, moved. Every change gives
 * the whole list of rooms; the house is made from it, and a change that gives no house is no change.
 */
import { FREE_LEAST, FREE_SIDES, freeShape, isPassage, normal, type Contact, type FreeRoom, type FreeSide } from './free-plan.js';
import { freeProblem, makeHouse, type House, type HouseInput, type RoomUse } from './house-maker.js';
import { WALL } from './wall.js';

export type FreeEdit = Pick<HouseInput, 'free' | 'gaps' | 'wide' | 'split' | 'rooms' | 'notch' | 'notchAt' | 'back' | 'size'>;
const PLAIN = { wide: undefined, split: undefined, rooms: undefined, notch: undefined, notchAt: undefined, back: undefined, size: undefined } as const;
const upright = (side: FreeSide) => side === 'chap' || side === 'ong';
const touch = (a: [number, number], b: [number, number]) => Math.min(a[1], b[1]) - Math.max(a[0], b[0]) > 1;
const spanOf = (r: FreeRoom, side: FreeSide): [number, number] => (upright(side) ? [r.y, r.y + r.d] : [r.x, r.x + r.w]);
const lineOf = (r: FreeRoom, side: FreeSide) => (side === 'chap' ? r.x : side === 'ong' ? r.x + r.w : side === 'orqa' ? r.y : r.y + r.d);
const FACING = { chap: 'ong', ong: 'chap', orqa: 'old', old: 'orqa' } as const;

/** The rooms of any house as they stand, on the lines of its walls. */
export function freeRooms(house: House): FreeRoom[] {
  if (house.input.free) return normal(house.input.free.rooms);
  const reach = WALL.middle + 10;
  return house.floors.flatMap((f, level) =>
    f.rooms.map((r): FreeRoom => {
      const edge = (side: FreeSide): number => {
        const [low, high] = upright(side) ? [r.y, r.y + r.d] : [r.x, r.x + r.w];
        const at = side === 'chap' ? r.x : side === 'ong' ? r.x + r.w : side === 'orqa' ? r.y : r.y + r.d;
        const out = side === 'chap' || side === 'orqa' ? -1 : 1;
        for (const q of f.rooms) {
          if (q === r || !touch([low, high], upright(side) ? [q.y, q.y + q.d] : [q.x, q.x + q.w])) continue;
          const other = side === 'chap' ? q.x + q.w : side === 'ong' ? q.x : side === 'orqa' ? q.y + q.d : q.y;
          const far = (other - at) * out;
          if (far >= 0 && far <= reach) return Math.round((other + at) / 2);
        }
        return Math.round(at);
      };
      const [x, y] = [edge('chap'), edge('orqa')];
      return { id: r.id, use: r.use as FreeRoom['use'], name: r.name, level: level as 0 | 1, x, y, w: edge('ong') - x, d: edge('old') - y };
    }),
  );
}
/** The same house with its rooms free; the one given when it cannot be so. */
export function toFree(house: House): House {
  if (house.input.free || house.input.room) return house;
  const gaps = { ...house.input.gaps };
  for (const f of house.floors)
    for (const g of f.gaps) {
      if (g.kind === 'entry' || g.id.startsWith('yolak')) continue;
      const room = f.rooms.find((r) => g.id.startsWith(`${r.id}-`));
      if (room) gaps[g.id] = { ...gaps[g.id], side: g.y > room.y + room.d / 2 ? 'old' : 'orqa', at: g.x - room.x, width: g.width };
    }
  return makeHouse({ ...house.input, ...PLAIN, gaps, free: { rooms: freeRooms(house) } }) ?? house;
}

// ---- Ground for every change

const LINES = { x: ['chap', 'ong'], y: ['orqa', 'old'] } as const;
/** The change written as an answer, if a house can be made so. */
export function freeEdit(house: House, rooms: FreeRoom[], gaps: HouseInput['gaps'] = house.input.gaps): FreeEdit | null {
  const edit: FreeEdit = { ...PLAIN, free: { rooms: normal(rooms) }, ...(gaps && { gaps }) };
  const input = { ...house.input, ...edit };
  if (makeHouse(input)) return edit;
  refused = freeProblem(input) ?? 'Uy yerga sig‘maydi';
  return null;
}
/** Why the last change that was asked for could not be, in words for the customer. */
let refused: string | null = null;
export function whyNot(usual = 'Bunday qilib bo‘lmaydi: joy yetmaydi.'): string {
  const own = refused;
  refused = null;
  return own ? `Bunday qilib bo‘lmaydi. ${own}.` : usual;
}
/** Why a wall stopped before the place it was pulled to, or null when it went all the way. */
export function stoppedBy(): string | null {
  const own = refused;
  refused = null;
  return own && `Shu yergacha bo‘ladi. ${own}.`;
}
const passage = isPassage;
/** The entrance and the stairs are needed where they are. A passage is a room like the others: whether one still comes everywhere is asked of the house. */
const settled = (r: Pick<FreeRoom, 'id' | 'use'>) => r.use === 'stairs' || r.id === 'kirish';

interface Edge {
  id: string;
  side: FreeSide;
}
const keyed = (e: Edge) => `${e.id} ${e.side}`;
/** Lies anything of this side of the room at the edge of the house? */
const exposed = (rooms: FreeRoom[], r: FreeRoom, side: FreeSide): boolean => {
  const own = spanOf(r, side);
  const beside = rooms.filter((q) => q !== r && q.level === r.level && lineOf(q, FACING[side]) === lineOf(r, side)).map((q) => spanOf(q, side)).filter((s) => touch(s, own));
  return beside.reduce((all, [a, b]) => all + Math.min(b, own[1]) - Math.max(a, own[0]), 0) < own[1] - own[0] - 1;
};
/** All sides that have to go together with these, so that no gap opens in the house and both storeys stay one over another. */
function together(rooms: FreeRoom[], first: Edge[], storeys: boolean): Edge[] {
  const found = new Map(first.map((e) => [keyed(e), e]));
  const wait = [...first];
  const take = (e: Edge) => void (found.has(keyed(e)) || (found.set(keyed(e), e), wait.push(e)));
  while (wait.length) {
    const { id, side } = wait.pop()!;
    const r = rooms.find((x) => x.id === id)!;
    const [line, own] = [lineOf(r, side), spanOf(r, side)];
    for (const q of rooms) {
      if (q === r || !touch(spanOf(q, side), own)) continue;
      if (q.level === r.level && lineOf(q, FACING[side]) === line) take({ id: q.id, side: FACING[side] });
      // At the edge of the house, and by the stairs, the other storey goes along.
      if (q.level !== r.level && (storeys || (r.use === 'stairs' && q.use === 'stairs') || exposed(rooms, r, side)))
        for (const s of [side, FACING[side]] as const) if (lineOf(q, s) === line && (storeys || s === side)) take({ id: q.id, side: s });
    }
  }
  return [...found.values()];
}
const shifted = (rooms: FreeRoom[], edges: Edge[], by: number): FreeRoom[] =>
  rooms.map((r) => {
    const own = edges.filter((e) => e.id === r.id).map((e) => e.side);
    const next = { ...r };
    if (own.includes('chap')) [next.x, next.w] = [next.x + by, next.w - by];
    if (own.includes('ong')) next.w += by;
    if (own.includes('orqa')) [next.y, next.d] = [next.y + by, next.d - by];
    if (own.includes('old')) next.d += by;
    return next;
  });
/** As far of the asked way as the house allows. */
function pushed(house: House, rooms: FreeRoom[], edges: Edge[], by: number): { edit: FreeEdit; by: number } | null {
  const whole = Math.round(by / 50) * 50;
  const go = (to: number) => {
    const edit = to ? freeEdit(house, shifted(rooms, edges, to)) : null;
    return edit && { edit, by: to };
  };
  const all = go(whole);
  if (all) refused = null;
  if (all || Math.abs(whole) < 100) return all;
  // Half as near every time: nearly always what stops it is one least size.
  let [good, bad] = [0, whole];
  let best: ReturnType<typeof go> = null;
  while (Math.abs(bad - good) > 50) {
    const mid = Math.round((good + bad) / 100) * 50;
    if (mid === good || mid === bad) break;
    const next = go(mid);
    if (next) [good, best] = [mid, next];
    else bad = mid;
  }
  return best;
}

// ---- Walls

export interface FreeWall {
  id: string;
  way: 'x' | 'y';
  at: number;
  from: number;
  to: number;
  outer: boolean;
  edges: Edge[];
}
/** Every wall of a storey that can be taken hold of: inner ones, and those around the house. */
export function freeWalls(house: House, level: number): FreeWall[] {
  const rooms = freeRooms(house);
  const own = rooms.filter((r) => r.level === level);
  const list: FreeWall[] = [];
  for (const way of ['x', 'y'] as const) {
    const [low, high] = LINES[way];
    for (const line of [...new Set(own.flatMap((r) => [lineOf(r, low), lineOf(r, high)]))]) {
      const sides = own.flatMap((r) => [low, high].filter((s) => lineOf(r, s) === line).map((side) => ({ r, side })));
      for (const outer of [false, true]) {
        // Pieces along the line: what lies between two rooms, and what lies at the edge.
        const marks = [...new Set(sides.flatMap(({ r, side }) => spanOf(r, side)))].sort((a, b) => a - b);
        let now: FreeWall | null = null;
        marks.slice(0, -1).forEach((a, i) => {
          const b = marks[i + 1]!;
          const here = sides.filter(({ r, side }) => touch(spanOf(r, side), [a, b]));
          const is = here.length === (outer ? 1 : 2) && !(here.some((h) => h.r.use === 'stairs') && here.some((h) => h.r.use === 'hallway') && way === 'y');
          // A wall at the edge goes on only on the same side of the house.
          if (!is || (outer && now && now.edges[0]!.side !== here[0]!.side)) now = null;
          if (!is) return;
          if (!now) list.push((now = { id: `${way}${line}-${a}${outer ? 'u' : ''}`, way, at: line, from: a, to: b, outer, edges: [] }));
          now.to = b;
          for (const { r, side } of here) if (!now.edges.some((e) => e.id === r.id && e.side === side)) now.edges.push({ id: r.id, side });
        });
      }
    }
  }
  return list;
}
/** A wall moved to a new line; near another wall it takes the line of that one. */
export function moveFreeWall(house: House, level: number, id: string, to: number): FreeEdit | null {
  refused = null;
  const wall = freeWalls(house, level).find((w) => w.id === id);
  if (!wall) return null;
  const rooms = freeRooms(house);
  const carries = !wall.outer && Boolean(house.spans?.some((s) => s.way === wall.way && s.at === wall.at && touch([s.from, s.to], [wall.from, wall.to])));
  return pushed(house, rooms, together(rooms, wall.edges, carries), snapped(rooms, wall.way, wall.at, to) - wall.at)?.edit ?? null;
}
const snapped = (rooms: FreeRoom[], way: 'x' | 'y', from: number, to: number): number => {
  const lines = rooms.flatMap((r) => LINES[way].map((s) => lineOf(r, s))).filter((l) => l !== from && Math.abs(l - to) <= 120);
  return lines.sort((a, b) => Math.abs(a - to) - Math.abs(b - to))[0] ?? to;
};
/** One side of one room moved, out of the house or into it: so steps, wings and courts come. */
export function pushSide(house: House, id: string, side: FreeSide, by: number): FreeEdit | null {
  refused = null;
  const rooms = freeRooms(house);
  const room = rooms.find((r) => r.id === id);
  if (!room || !by) return null;
  const way = upright(side) ? 'x' : 'y';
  const line = lineOf(room, side);
  const to = snapped(rooms, way, line, line + by);
  // The stairs stand in one line with the room beside them: a small step in the outer wall there is of no use to anybody.
  const row = rooms.filter((r) => r !== room && r.level === room.level && lineOf(r, side) === line && (r.use === 'stairs' || room.use === 'stairs') && exposed(rooms, room, side) && exposed(rooms, r, side) && meets(spanOf(r, side), spanOf(room, side)));
  if (row.length) {
    const whole = pushed(house, rooms, together(rooms, [room, ...row].map((r) => ({ id: r.id, side })), false), to - line);
    if (whole) return whole.edit;
  }
  const alone = pushed(house, rooms, together(rooms, [{ id, side }], false), to - line);
  if (alone || !rooms.some((r) => r.level !== room.level)) return alone?.edit ?? null;
  // Upstairs or downstairs the rooms at this wall are others: those that reach over the ends go whole.
  const own = aligned(rooms, room, side);
  const list = own ?? rooms;
  let [a, b] = spanOf(room, side);
  const at = list.filter((r) => lineOf(r, side) === line && exposed(list, r, side));
  for (let n = 0; n < 2 * at.length; n++) for (const r of at) if (touch(spanOf(r, side), [a, b])) [a, b] = [Math.min(a, spanOf(r, side)[0]), Math.max(b, spanOf(r, side)[1])];
  return pushed(house, list, together(list, at.filter((r) => touch(spanOf(r, side), [a, b])).map((r) => ({ id: r.id, side })), false), to - line)?.edit ?? null;
}
const meets = (a: [number, number], b: [number, number]) => Math.min(a[1], b[1]) - Math.max(a[0], b[0]) >= 0;
/** Steps of the outer walls that are smaller than this look like a mistake. */
const SMALL_STEP = 1200;
/** The outer walls without their small steps: what stands back comes out to the wall beside it. */
export function straighten(house: House): FreeEdit | null {
  refused = null;
  let now = house;
  let last: FreeEdit | null = null;
  for (let again = true, n = 0; again && n < 12; n++) {
    again = false;
    const rooms = freeRooms(now);
    search: for (const r of rooms)
      for (const side of FREE_SIDES) {
        if (!exposed(rooms, r, side)) continue;
        const [line, out] = [lineOf(r, side), side === 'ong' || side === 'old' ? 1 : -1];
        for (const q of rooms) {
          const far = (lineOf(q, side) - line) * out;
          if (q === r || q.level !== r.level || far < 1 || far > SMALL_STEP || !meets(spanOf(q, side), spanOf(r, side)) || !exposed(rooms, q, side)) continue;
          const edit = freeEdit(now, shifted(rooms, together(rooms, [{ id: r.id, side }], false), far * out));
          const next = edit && makeHouse({ ...now.input, ...edit });
          if (!next || next.ring!.length >= (now.ring?.length ?? 99)) continue;
          [now, last, again] = [next, edit, true];
          break search;
        }
      }
  }
  return last;
}
/** The walls of the other storey at this side brought over the ends of this room, where they are near. */
function aligned(rooms: FreeRoom[], room: FreeRoom, side: FreeSide): FreeRoom[] | null {
  let list = rooms;
  const line = lineOf(room, side);
  const [low, high] = LINES[upright(side) ? 'y' : 'x'];
  for (const end of spanOf(room, side)) {
    const others = list.filter((r) => r.level !== room.level && lineOf(r, side) === line);
    const ends = others.flatMap((r) => [low, high].map((s) => ({ id: r.id, side: s, at: lineOf(r, s) })));
    if (!ends.length || ends.some((e) => e.at === end)) continue;
    const near = ends.filter((e) => !exposed(list, list.find((r) => r.id === e.id)!, e.side)).sort((p, q) => Math.abs(p.at - end) - Math.abs(q.at - end))[0];
    if (!near || Math.abs(near.at - end) > 1500) return null;
    list = shifted(list, together(list, [near], false), end - near.at);
  }
  return list === rooms ? null : list;
}
/** The clear width or depth of a room. The neighbour gives or takes the rest; `hovli` or `chap` side first where the other cannot. */
export function setFreeSize(house: House, id: string, way: 'w' | 'd', to: number): FreeEdit | null {
  refused = null;
  const room = house.floors.flatMap((f) => f.rooms).find((r) => r.id === id);
  if (!room) return null;
  const by = Math.round((to - room[way]) / 50) * 50;
  const sides = way === 'w' ? (['ong', 'chap'] as const) : (['old', 'orqa'] as const);
  for (const side of sides) {
    const edit = by && pushSide(house, id, side, side === 'ong' || side === 'old' ? by : -by);
    const next = edit && makeHouse({ ...house.input, ...edit });
    if (next && Math.abs(next.floors.flatMap((f) => f.rooms).find((r) => r.id === id)![way] - to) < 60) return edit;
  }
  return null;
}
/** The whole house wider or deeper. Stairs and narrow passages keep their size. */
export function setFreeHouse(house: House, size: { w?: number; d?: number }): FreeEdit | null {
  refused = null;
  let rooms = freeRooms(house);
  for (const way of ['w', 'd'] as const) {
    const by = Math.round(size[way] ?? 0) - (way === 'w' ? house.outerW : house.outerD);
    if (size[way] === undefined || Math.abs(by) < 10) continue;
    const pos = way === 'w' ? 'x' : 'y';
    const lines = [...new Set(rooms.flatMap((r) => [r[pos], r[pos] + r[way]]))].sort((a, b) => a - b);
    const cells = lines.slice(1).map((b, i) => {
      const a = lines[i]!;
      const firm = rooms.some((r) => r[pos] < b && r[pos] + r[way] > a && (r.use === 'stairs' || (r.use === 'hallway' && r[way] < 2600)));
      return { long: b - a, give: firm ? 0 : b - a };
    });
    const give = cells.reduce((all, c) => all + c.give, 0);
    if (!give || -by >= give) return null;
    const next = new Map<number, number>([[lines[0]!, 0]]);
    let [at, left, rest] = [0, by, give];
    cells.forEach((c, i) => {
      const own = i === cells.length - 1 || !c.give ? (c.give ? left : 0) : Math.round((left * c.give) / rest / 10) * 10;
      [left, rest] = [left - own, rest - c.give];
      at += c.long + own;
      next.set(lines[i + 1]!, at);
    });
    rooms = rooms.map((r) => ({ ...r, [pos]: next.get(r[pos])!, [way]: next.get(r[pos] + r[way])! - next.get(r[pos])! }));
  }
  return freeEdit(house, rooms);
}

// ---- Rooms

export const FREE_NAMES = { bedroom: 'Yotoqxona', living: 'Mehmonxona', kitchen: 'Oshxona', bathroom: 'Hammom', office: 'Ish xonasi', storage: 'Omborxona', hallway: 'Yo‘lak' } as const satisfies Partial<Record<RoomUse, string>>;
export type FreeUse = keyof typeof FREE_NAMES;
/** Usual clear [along the wall, away from it] of a new room. */
const USUAL: Record<FreeUse, [number, number]> = { bedroom: [3600, 4000], living: [5000, 5000], kitchen: [3600, 4000], bathroom: [2200, 2600], office: [3000, 3400], storage: [1800, 2400], hallway: [1500, 3000] };
const nameFor = (rooms: FreeRoom[], use: FreeUse) => {
  const names = new Set(rooms.map((r) => r.name));
  const name = FREE_NAMES[use];
  if (use !== 'bedroom' && !names.has(name)) return name;
  for (let n = use === 'bedroom' ? 1 : 2; ; n++) if (!names.has(`${name} ${n}`)) return `${name} ${n}`;
};
function newRoom(rooms: FreeRoom[], use: FreeUse, place: Pick<FreeRoom, 'level' | 'x' | 'y' | 'w' | 'd'>): FreeRoom {
  // `yolak` and `yolak2` are those of a house with one straight passage on each storey.
  const word = use === 'hallway' ? 'yolak' : 'xona';
  let n = use === 'hallway' ? 3 : 1;
  while (rooms.some((r) => r.id === `${word}${n}`)) n++;
  return { id: `${word}${n}`, use, name: nameFor(rooms, use), ...place };
}
const withRoom = (rooms: FreeRoom[], use: FreeUse, place: Parameters<typeof newRoom>[2]) => [...rooms, newRoom(rooms, use, place)];

/** A wall across a room: what is on its far side becomes another room. `at` is clear, from the left or from the yard. */
export function splitFree(house: House, id: string, way: 'x' | 'y', at: number, use: FreeUse): FreeEdit | null {
  refused = null;
  const rooms = freeRooms(house);
  const room = rooms.find((r) => r.id === id);
  if (!room || settled(room)) return null;
  const clear = house.floors.flatMap((f) => f.rooms).find((r) => r.id === id)!;
  const line = Math.round(((way === 'x' ? clear.x : clear.y) + at + WALL.part / 2) / 10) * 10;
  const [start, long] = way === 'x' ? [room.x, room.w] : [room.y, room.d];
  if (line <= start + 500 || line >= start + long - 500) return null;
  const [pos, size] = way === 'x' ? (['x', 'w'] as const) : (['y', 'd'] as const);
  const rest = rooms.map((r) => (r === room ? { ...r, [size]: line - start } : r));
  return freeEdit(house, withRoom(rest, use, { level: room.level, x: room.x, y: room.y, w: room.w, d: room.d, [pos]: line, [size]: start + long - line }));
}
/** A room beside the house at this side of a room, on every storey. */
export function addBeside(house: House, id: string, side: FreeSide, use: FreeUse): FreeEdit | null {
  refused = null;
  const rooms = freeRooms(house);
  const room = rooms.find((r) => r.id === id);
  if (!room || !exposed(rooms, room, side)) return null;
  const [a, b] = spanOf(room, side);
  const line = lineOf(room, side);
  const [usual, away] = USUAL[use];
  const deep = away + WALL.middle / 2;
  // As wide as the room it stands at; at a long one as wide as is usual, at either end.
  const wides = [...new Set([b - a, ...(b - a > usual + 1200 ? [usual + WALL.middle / 2] : []), ...(b - a < usual ? [usual + WALL.middle / 2] : [])])];
  for (const wide of wides)
    for (const from of [...new Set([a, b - wide])]) {
      const place = { x: side === 'chap' ? line - deep : side === 'ong' ? line : from, y: side === 'orqa' ? line - deep : side === 'old' ? line : from, w: upright(side) ? deep : wide, d: upright(side) ? wide : deep };
      let list = withRoom(rooms, use, { level: room.level, ...place });
      if (house.floors.length > 1) list = withRoom(list, room.level ? 'office' : 'bedroom', { level: room.level ? 0 : 1, ...place });
      const edit = freeEdit(house, list);
      if (edit) return edit;
    }
  return null;
}
/** Room made in the middle of the house: everything to the right of a wall goes on, and what crosses it gets longer. */
function inserted(rooms: FreeRoom[], after: FreeRoom, side: 'ong' | 'old', wide: number, use: FreeUse): FreeRoom[] {
  const [pos, size] = side === 'ong' ? (['x', 'w'] as const) : (['y', 'd'] as const);
  const line = lineOf(after, side);
  const list = rooms.map((r) => {
    if (r[pos] >= line) return { ...r, [pos]: r[pos] + wide };
    return r !== after && r[pos] + r[size] >= line ? { ...r, [size]: r[size] + wide } : r;
  });
  return withRoom(list, use, { level: after.level, x: after.x, y: after.y, w: after.w, d: after.d, [pos]: line, [size]: wide });
}
/** One more room where it fits best: the house grows if the plot allows it, else a large room is shared. */
export function addFree(house: House, level: number, use: FreeUse): FreeEdit | null {
  refused = null;
  const rooms = freeRooms(house);
  const spaces = new Map(house.floors.flatMap((f) => f.rooms).map((r) => [r.id, r]));
  const own = rooms.filter((r) => r.level === level);
  const byPassage = (r: FreeRoom) => own.some((q) => q.use === 'hallway' && q !== r && FREE_SIDES.some((s) => lineOf(q, FACING[s]) === lineOf(r, s) && touch(spanOf(q, s), spanOf(r, s))));
  const good = (edit: FreeEdit | null) => {
    const next = edit && makeHouse({ ...house.input, ...edit });
    if (!next) return null;
    // Nothing else may lose its light or its shape.
    const worst = Math.max(...next.floors.flatMap((f) => f.rooms).filter((r) => r.use !== 'hallway').map((r) => Math.max(r.w, r.d) / Math.min(r.w, r.d)));
    return { edit: edit!, cost: worst + next.outerW * next.outerD * 1e-9 };
  };
  const tries: { edit: FreeEdit; cost: number }[] = [];
  for (const r of own) {
    if (!byPassage(r) || r.use === 'stairs') continue;
    for (const wide of [USUAL[use][0] + WALL.part, FREE_LEAST[use][0] + 200 + WALL.part]) {
      const found = good(freeEdit(house, inserted(rooms, r, 'ong', wide, use)));
      if (!found) continue;
      tries.push(found);
      break;
    }
  }
  const best = tries.sort((a, b) => a.cost - b.cost)[0];
  if (best && best.cost < 3) return best.edit;
  for (const r of own.filter((x) => !settled(x)).sort((a, b) => b.w * b.d - a.w * a.d)) {
    const s = spaces.get(r.id)!;
    const ways = s.w >= s.d ? (['x', 'y'] as const) : (['y', 'x'] as const);
    for (const way of ways) {
      const long = way === 'x' ? s.w : s.d;
      for (const at of [long - USUAL[use][0] - WALL.part, long - FREE_LEAST[use][0] - 100 - WALL.part]) {
        const edit = at >= FREE_LEAST[s.use][0] ? splitFree(house, r.id, way, at, use) : null;
        if (edit) return edit;
      }
    }
  }
  if (best) return best.edit;
  for (const r of own) for (const side of FREE_SIDES) {
    const edit = side === 'old' ? null : addBeside(house, r.id, side, use);
    if (edit) return edit;
  }
  return null;
}
/** Two rooms made one; what stays is the larger. Only where they make a rectangle together. */
export function joinFree(house: House, id: string, other: string): FreeEdit | null {
  refused = null;
  const rooms = freeRooms(house);
  const [a, b] = [rooms.find((r) => r.id === id), rooms.find((r) => r.id === other)];
  if (!a || !b || a.level !== b.level || (settled(a) && settled(b))) return null;
  const [p, q] = [passage(a), passage(b)];
  // A piece of a passage goes into the room beside it, not the room into the passage.
  const [keep, gone] = settled(a) || (!settled(b) && (p !== q ? q : a.w * a.d >= b.w * b.d)) ? [a, b] : [b, a];
  const [x, y] = [Math.min(a.x, b.x), Math.min(a.y, b.y)];
  const [w, d] = [Math.max(a.x + a.w, b.x + b.w) - x, Math.max(a.y + a.d, b.y + b.d) - y];
  if (w * d !== a.w * a.d + b.w * b.d) return null;
  return freeEdit(house, rooms.filter((r) => r !== gone).map((r) => (r === keep ? { ...r, x, y, w, d } : r)));
}
/** Without this room: its neighbours take the place, or, if none can, the house becomes smaller there. */
export function removeFree(house: House, id: string, cut = false): FreeEdit | null {
  refused = null;
  const rooms = freeRooms(house);
  const room = rooms.find((r) => r.id === id);
  if (!room || settled(room)) return null;
  const rest = rooms.filter((r) => r !== room);
  const filled = FREE_SIDES.flatMap((side) => {
    const own = spanOf(room, side);
    const list = rest.filter((q) => q.level === room.level && lineOf(q, FACING[side]) === lineOf(room, side) && touch(spanOf(q, side), own));
    const whole = list.length > 0 && list.every((q) => spanOf(q, side)[0] >= own[0] && spanOf(q, side)[1] <= own[1]) && list.reduce((all, q) => all + spanOf(q, side)[1] - spanOf(q, side)[0], 0) === own[1] - own[0];
    if (!whole || list.some((q) => q.use === 'stairs')) return [];
    const deep = upright(side) ? room.w : room.d;
    const edges = list.map((q) => ({ id: q.id, side: FACING[side] }));
    return [{ next: shifted(rest, edges, side === 'chap' || side === 'orqa' ? deep : -deep), cost: list.length + (list.some(settled) ? 5 : 0) + Math.max(...list.map((q) => q.w * q.d)) * 1e-9 }];
  }).sort((a, b) => a.cost - b.cost);
  const smaller = () => {
    // The other storey gives up the same place, if a room of its own stands exactly there.
    const over = rest.filter((q) => q.level !== room.level && q.x < room.x + room.w && q.x + q.w > room.x && q.y < room.y + room.d && q.y + q.d > room.y);
    if (over.some((q) => settled(q) || q.x < room.x || q.y < room.y || q.x + q.w > room.x + room.w || q.y + q.d > room.y + room.d)) return null;
    return freeEdit(house, rest.filter((q) => !over.includes(q)));
  };
  const first = cut ? smaller() : null;
  if (first) return first;
  for (const { next } of cut ? [] : filled) {
    const edit = freeEdit(house, next);
    if (edit) return edit;
  }
  return cut ? null : smaller();
}
/** Two rooms in the place of each other, each of the size that is there. */
export function swapFree(house: House, id: string, other: string): FreeEdit | null {
  refused = null;
  const rooms = freeRooms(house);
  const [a, b] = [rooms.find((r) => r.id === id), rooms.find((r) => r.id === other)];
  if (!a || !b || a === b || [a, b].some((r) => r.use === 'stairs' || passage(r))) return null;
  const at = ({ level, x, y, w, d }: FreeRoom) => ({ level, x, y, w, d });
  // Doors and windows come again where the new walls have place for them.
  const gaps = Object.fromEntries(Object.entries(house.input.gaps ?? {}).filter(([k]) => !k.startsWith(`${id}-`) && !k.startsWith(`${other}-`)));
  return freeEdit(house, rooms.map((r) => (r === a ? { ...a, ...at(b) } : r === b ? { ...b, ...at(a) } : r)), gaps);
}
export function setFreeUse(house: House, id: string, use: FreeUse): FreeEdit | null {
  refused = null;
  const rooms = freeRooms(house);
  const room = rooms.find((r) => r.id === id);
  if (!room || settled(room) || room.use === use) return null;
  const others = rooms.filter((r) => r !== room);
  // Passages are known by their name: a room that becomes one, or was one, is another room.
  const next = passage(room) || use === 'hallway' ? newRoom(others, use, { level: room.level, x: room.x, y: room.y, w: room.w, d: room.d }) : { ...room, use, name: nameFor(others, use) };
  return freeEdit(house, rooms.map((r) => (r === room ? next : r)));
}
export function renameFree(house: House, id: string, name: string): FreeEdit | null {
  const own = name.trim().slice(0, 24);
  return own ? freeEdit(house, freeRooms(house).map((r) => (r.id === id ? { ...r, name: own } : r))) : null;
}

// ---- Doors and windows

/** The pieces of wall around a room where this opening could be: doors between rooms, windows and the way in at the edge. */
export function placesOf(house: House, id: string): Contact[] {
  const level = house.floors.findIndex((f) => f.gaps.some((g) => g.id === id));
  const gap = house.floors[level]?.gaps.find((g) => g.id === id);
  const room = gap && freeShape(freeRooms(house)).floors[level]!.rooms.find((r) => id.startsWith(`${r.id}-`));
  if (!gap || !room) return [];
  return room.contacts.filter((c) => (gap.kind === 'door') === (c.beside !== null) && c.to - c.from >= 800 && (gap.kind !== 'entry' || c.side === 'old'));
}
/** A door or a window in the wall of its room that is nearest to this point. */
export function placeGap(house: House, id: string, x: number, y: number): FreeEdit | null {
  const gap = house.floors.flatMap((f) => f.gaps).find((g) => g.id === id);
  const room = house.floors.flatMap((f) => f.rooms).find((r) => id.startsWith(`${r.id}-`));
  if (!gap || !room) return null;
  const places = placesOf(house, id).map((c) => {
    const along = Math.max(c.from, Math.min(c.to, upright(c.side) ? y : x));
    return { c, along, far: upright(c.side) ? Math.hypot(c.at - x, along - y) : Math.hypot(along - x, c.at - y) };
  });
  const spot = places.sort((a, b) => a.far - b.far)[0];
  if (!spot) return null;
  const { c, along } = spot;
  const half = gap.width / 2 + 100;
  const width = Math.min(gap.width, Math.floor((c.to - c.from - 200) / 50) * 50);
  const middle = c.to - c.from < 2 * half ? (c.from + c.to) / 2 : Math.max(c.from + half, Math.min(c.to - half, along));
  const at = Math.round((middle - (upright(c.side) ? room.y : room.x)) / 10) * 10;
  const gaps = { ...house.input.gaps, [id]: { ...house.input.gaps?.[id], side: c.side, at, width } };
  const next = makeHouse({ ...house.input, gaps });
  const same = next?.floors.flatMap((f) => f.gaps).find((g) => g.id === id);
  const count = (h: House) => h.floors.flatMap((f) => f.gaps).length;
  if (!next || !same || count(next) < count(house) || same.vertical !== upright(c.side) || Math.abs((same.vertical ? same.y : same.x) - middle) > 60) return null;
  return { gaps };
}
/** What stands on this side of a room, the one with the longest common wall first. */
export function besides(house: House, id: string, side: FreeSide): FreeRoom[] {
  const rooms = freeRooms(house);
  const room = rooms.find((r) => r.id === id);
  if (!room) return [];
  const own = spanOf(room, side);
  const common = (q: FreeRoom) => Math.min(own[1], spanOf(q, side)[1]) - Math.max(own[0], spanOf(q, side)[0]);
  return rooms.filter((q) => q !== room && q.level === room.level && lineOf(q, FACING[side]) === lineOf(room, side) && common(q) > 1).sort((a, b) => common(b) - common(a));
}
/** One place to the left or to the right, or over the passage: the two rooms change places. */
export function shiftFree(house: House, id: string, way: 'chap' | 'ong' | 'narigi'): FreeEdit | null {
  const across = (side: 'orqa' | 'old') => {
    const hall = besides(house, id, side).find((q) => q.use === 'hallway' && q.id !== 'kirish');
    const room = hall && freeRooms(house).find((r) => r.id === id)!;
    return room ? besides(house, hall.id, side).filter((q) => touch(spanOf(q, side), spanOf(room, side))) : [];
  };
  const list = way === 'narigi' ? [...across('old'), ...across('orqa')] : besides(house, id, way);
  for (const q of list) {
    const edit = swapFree(house, id, q.id);
    if (edit) return edit;
  }
  return null;
}
/** One storey or two: the lower one stays as it is, the upper one begins with rooms over the same walls. */
export function setFreeStoreys(house: House, storeys: 1 | 2): (FreeEdit & { storeys: 1 | 2 }) | null {
  const rooms = freeRooms(house);
  if (house.floors.length === storeys) return null;
  const made = (list: FreeRoom[]) => {
    const edit = { ...PLAIN, storeys, free: { rooms: normal(list) }, ...(house.input.gaps && { gaps: house.input.gaps }) };
    return makeHouse({ ...house.input, ...edit }) ? edit : null;
  };
  if (storeys === 1) {
    const ground = rooms.filter((r) => r.level === 0);
    return made(ground.map((r) => (r.use === 'stairs' ? { ...newRoom(ground, 'storage', r) } : r)));
  }
  const hall = (r: FreeRoom) => besides(house, r.id, 'old').some((q) => q.use === 'hallway');
  const wide = 2200 + WALL.part;
  const tries = [
    ...rooms.filter((r) => hall(r) && !settled(r)).reverse().map((r) => inserted(rooms, r, 'ong', wide, 'storage')),
    // No place beside the house: a small room gives its own.
    ...rooms.filter((r) => hall(r) && (r.use === 'storage' || r.use === 'office' || r.use === 'bedroom')).map((r) => [...rooms.filter((q) => q !== r), { ...r, id: 'xona99' }]),
  ];
  for (const list of tries) {
    const stairs = list.at(-1)!;
    const ground = list.map((r): FreeRoom => (r === stairs ? { ...r, id: 'zina', use: 'stairs', name: 'Zina' } : r));
    const all = [...ground];
    for (const r of ground) {
      if (r.id === 'zina' || passage(r)) {
        all.push({ ...r, id: r.id === 'zina' ? 'zina2' : `yolak${r.id.slice(5) || ''}2`.slice(0, 7), level: 1 });
        continue;
      }
      const use = r.id === 'kirish' ? 'office' : r.use === 'kitchen' || r.use === 'living' ? 'bedroom' : (r.use as FreeUse);
      all.push(newRoom(all, use, { level: 1, x: r.x, y: r.y, w: r.w, d: r.d }));
    }
    for (const use of ['office', 'bathroom', 'storage'] as const) {
      const name = nameFor(all.filter((r) => r.level === 0 || r.use !== 'office'), use);
      const edit = made(all.map((r) => (r.level === 1 && r.use === 'office' ? { ...r, use, name } : r)));
      if (edit) return edit;
    }
  }
  return null;
}
