/**
 * What a customer changes on the plan: walls, doors, windows, furniture. Every change is an answer added to the input, the
 * house is made again from it, and null says that it cannot be so. The phone and the server get the same house.
 */
import { addFree, placeGap, placesOf, removeFree, renameFree, setFreeSize, setFreeUse, shiftFree } from './free-edit.js';
import { PIECES, isPiece, type LookInput, type ModelId, type PieceChoice, type PieceType } from './house-look.js';
import { readyOf } from './ready-models.js';
import { MOST_ROOMS, MOST_WINDOWS, WALL, leastWidth, makeHouse, mayStand, overlap, partOf, roomPlan, roomsFit, widthRange, windowTop, type House, type HouseGap, type HouseInput, type HouseItem, type HouseSpace, type RoomPlan, type RoomUse } from './house-maker.js';

export type HouseEdit = Pick<HouseInput, 'wide' | 'gaps' | 'split' | 'look' | 'rooms' | 'notch' | 'notchAt' | 'back' | 'size' | 'free'>;
const near = (a: number, b: number, by = 60) => Math.abs(a - b) <= by;
const round = (x: number) => Math.round(x / 50) * 50;
const roomIn = (house: House, id: string) => house.floors.flatMap((f) => f.rooms).find((r) => r.id === id);
export const gapIn = (house: House, id: string) => house.floors.flatMap((f) => f.gaps).find((g) => g.id === id);
/** The rooms of a row from left to right. */
const rowOf = (house: House, level: number, y: number) => (house.floors[level]?.rooms ?? []).filter((r) => r.y === y && !r.id.startsWith('yolak')).sort((a, b) => a.x - b.x);

export interface PlanWall {
  id: string;
  left: HouseSpace;
  right: HouseSpace;
  x: number;
  /** Where its middle may stand; the same number twice: it stays. */
  range: [number, number];
  /** Put by the customer, or a store room that the program has added: it can be taken away. */
  extra: boolean;
}
/** Walls between rooms of one row. Those by the stairs stay: they stand one above another. */
export function planWalls(house: House, level: number): PlanWall[] {
  // In a free house walls are taken by free-edit.ts.
  if (house.input.free) return [];
  return [...new Set((house.floors[level]?.rooms ?? []).map((r) => r.y))].flatMap((y) => {
    const row = rowOf(house, level, y);
    return row.slice(0, -1).flatMap((left, i): PlanWall[] => {
      const right = row[i + 1] as HouseSpace;
      const x = left.x + left.w + WALL.part / 2;
      const extra = right.id === partOf(left.id);
      // A bathroom stands over a bathroom in a house of two storeys.
      const fixed = [left, right].some((r) => r.use === 'stairs' || (r.use === 'bathroom' && house.floors.length > 1 && !house.input.rooms));
      const range: [number, number] = fixed ? [x, x] : [Math.min(x, left.x + leastWidth(left.use) + WALL.part / 2), Math.max(x, right.x + right.w - leastWidth(right.use) - WALL.part / 2)];
      return [{ id: `${left.id}-devor`, left, right, x, range, extra }];
    });
  });
}
/** The widths of the row as the rooms of the program have them: parts made by extra walls count with their room. */
function widthsOf(house: House, level: number, y: number): Record<string, number> {
  const list: Record<string, number> = {};
  let main = '';
  const row = rowOf(house, level, y);
  row.forEach((r, i) => {
    const before = row[i - 1];
    if (before && r.id === partOf(before.id)) list[main] = (list[main] ?? 0) + r.w + WALL.part;
    else list[(main = r.id)] = r.w;
  });
  return list;
}
export function moveWall(house: House, level: number, id: string, to: number): HouseEdit | null {
  const wall = planWalls(house, level).find((w) => w.id === id);
  if (!wall) return null;
  const by = Math.round((Math.max(wall.range[0], Math.min(wall.range[1], to)) - wall.x) / 10) * 10;
  const { left, right } = wall;
  if (!by) return null;
  const { input } = house;
  if (wall.extra) {
    const own = input.split?.[left.id];
    return kept(house, { split: { ...input.split, [left.id]: { at: left.w + by, use: own ? own.use : 'storage' } } }, left.id, left.w + by);
  }
  const list = widthsOf(house, level, left.y);
  const main = Object.keys(list).find((key) => key === left.id) ?? Object.keys(list)[Object.keys(list).indexOf(right.id) - 1];
  if (!main || list[right.id] === undefined) return null;
  const wide = { ...input.wide, ...list, [main]: (list[main] ?? 0) + by, [right.id]: (list[right.id] ?? 0) - by };
  // Extra walls of the row stay where they are, and no new one comes by itself when a room grows.
  const row = rowOf(house, level, left.y);
  const split = { ...input.split };
  for (const key of Object.keys(list)) {
    const part = row.find((r) => r.id === partOf(key));
    const own = split[key];
    if (part) split[key] = { at: (row.find((r) => r.id === key)?.w ?? 0) - (key === right.id ? by : 0), use: own ? own.use : 'storage' };
    else if ((wide[key] ?? 0) >= 5800) split[key] = false;
  }
  return kept(house, { wide, split }, right.id, right.x + by, 'x');
}
/** The change, if the house made with it really has the asked number. */
function kept(house: House, edit: HouseEdit, id: string | null, value: number, key: 'w' | 'x' = 'w'): HouseEdit | null {
  const next = makeHouse({ ...house.input, ...edit });
  if (!next) return null;
  const room = id ? roomIn(next, id) : null;
  return !id || (room && near(room[key], value)) ? edit : null;
}
/** What the right part of a room can become when a wall is put at this place. */
export function splitUses(room: HouseSpace, at: number): ('storage' | 'office' | 'bedroom' | 'living')[] {
  const right = room.w - at - WALL.part;
  if (room.use === 'stairs' || room.use === 'bathroom' || room.id.startsWith('yolak') || room.id === 'kirish' || room.id.endsWith('q') || at < leastWidth(room.use)) return [];
  return (['storage', 'office', 'bedroom', 'living'] as const).filter((use) => right >= leastWidth(use));
}
export function addWall(house: House, roomId: string, at: number, use: 'storage' | 'office' | 'bedroom' | 'living'): HouseEdit | null {
  const room = roomIn(house, roomId);
  if (!room || house.input.free || !splitUses(room, at).includes(use)) return null;
  return kept(house, { split: { ...house.input.split, [roomId]: { at: round(at), use } } }, partOf(roomId), room.w - round(at) - WALL.part);
}
export function removeWall(house: House, level: number, id: string): HouseEdit | null {
  const wall = planWalls(house, level).find((w) => w.id === id);
  return wall?.extra ? { split: { ...house.input.split, [wall.left.id]: false } } : null;
}

// ---- Rooms: added, taken away, moved, given another purpose

export const ROOM_USES_NAMED = { bedroom: 'Yotoqxona', living: 'Mehmonxona', kitchen: 'Oshxona', bathroom: 'Hammom', office: 'Ish xonasi', storage: 'Omborxona' } as const satisfies Partial<Record<RoomUse, string>>;
export type PlannedUse = keyof typeof ROOM_USES_NAMED;
const spotOf = (plan: RoomPlan, id: string) => {
  for (const [level, f] of plan.entries())
    for (const row of ['top', 'bottom'] as const) {
      const at = f[row].findIndex((x) => x.id === id);
      if (at >= 0) return { level, row, at, room: f[row][at]! };
    }
  return null;
};
/** The rooms changed and the house made with them; null when it does not fit or is no house any more. */
function planned(house: House, make: (plan: RoomPlan) => boolean, same = false): HouseEdit | null {
  const rooms = roomPlan(house.input);
  if (!make(rooms) || !roomsFit(rooms, house.input.storeys) || rooms.some((f) => [f.top, f.bottom].some((r) => !r.length || r.length > MOST_ROOMS))) return null;
  // Widths that were set by hand belong to the old rows.
  const edit: HouseEdit = same ? { rooms } : { rooms, wide: undefined };
  return makeHouse({ ...house.input, ...edit }) ? edit : null;
}
/** Only the entrance and the stairs keep their place and their purpose. */
export const isMovable = (room: Pick<HouseSpace, 'id' | 'use'>) => room.use !== 'stairs' && room.id !== 'kirish' && !room.id.startsWith('yolak') && !room.id.endsWith('q');
const freeName = (plan: RoomPlan, use: PlannedUse) => {
  const names = new Set(plan.flatMap((f) => [...f.top, ...f.bottom]).map((x) => x.name));
  const name = ROOM_USES_NAMED[use];
  if (use !== 'bedroom' && !names.has(name)) return name;
  for (let n = use === 'bedroom' ? 1 : 2; ; n++) if (!names.has(`${name} ${n}`)) return `${name} ${n}`;
};
export function addRoom(house: House, level: number, row: 'top' | 'bottom', use: PlannedUse): HouseEdit | null {
  if (house.input.free) return addFree(house, level, use);
  return planned(house, (plan) => {
    const list = plan[level]?.[row];
    if (!list) return false;
    const ids = new Set(plan.flatMap((f) => [...f.top, ...f.bottom]).map((x) => x.id));
    let n = 1;
    while (ids.has(`xona${n}`)) n++;
    // Stairs stay at the end of the house.
    const at = list.at(-1)?.use === 'stairs' ? list.length - 1 : list.length;
    list.splice(at, 0, { id: `xona${n}`, use, name: freeName(plan, use) });
    return true;
  });
}
export function removeRoom(house: House, id: string): HouseEdit | null {
  if (house.input.free) return removeFree(house, id);
  return planned(house, (plan) => {
    const spot = spotOf(plan, id);
    if (!spot || !isMovable(spot.room)) return false;
    plan[spot.level]![spot.row].splice(spot.at, 1);
    return true;
  });
}
/** One place to the left or to the right, or to the other side of the corridor. */
export function shiftRoom(house: House, id: string, way: 'chap' | 'ong' | 'narigi'): HouseEdit | null {
  if (house.input.free) return shiftFree(house, id, way);
  return planned(house, (plan) => {
    const spot = spotOf(plan, id);
    if (!spot || spot.room.use === 'stairs') return false;
    const list = plan[spot.level]![spot.row];
    if (way === 'narigi') {
      if (!isMovable(spot.room)) return false;
      const other = plan[spot.level]![spot.row === 'top' ? 'bottom' : 'top'];
      list.splice(spot.at, 1);
      other.splice(Math.max(other[0]?.use === 'stairs' ? 1 : 0, Math.min(other.at(-1)?.use === 'stairs' ? other.length - 1 : other.length, spot.at)), 0, spot.room);
      return true;
    }
    const to = spot.at + (way === 'chap' ? -1 : 1);
    const beside = list[to];
    if (!beside || beside.use === 'stairs') return false;
    [list[spot.at], list[to]] = [beside, spot.room];
    return true;
  });
}
export function setRoomUse(house: House, id: string, use: PlannedUse): HouseEdit | null {
  if (house.input.free) return setFreeUse(house, id, use);
  return planned(house, (plan) => {
    const spot = spotOf(plan, id);
    if (!spot || !isMovable(spot.room)) return false;
    spot.room.name = '';
    spot.room.name = freeName(plan, use);
    spot.room.use = use;
    return true;
  });
}
/** As many bedrooms or bathrooms as asked: rooms are added where there is more place, the last ones go first. */
export function setCount(house: House, use: 'bedroom' | 'bathroom', count: number): HouseEdit | null {
  const own = (h: House) => h.floors.flatMap((f, level) => f.rooms.filter((r) => r.use === use).map((r) => ({ r, level })));
  let now = house;
  let edit: HouseEdit = {};
  for (let i = 0; i < 8 && own(now).length !== count; i++) {
    const list = own(now);
    let step: HouseEdit | null = null;
    if (list.length > count) step = list.toReversed().reduce<HouseEdit | null>((found, { r }) => found ?? removeRoom(now, r.id), null);
    else if (now.input.free) {
      for (const level of now.floors.length > 1 ? (use === 'bedroom' ? [1, 0] : [0, 1]) : [0]) step ??= addFree(now, level, use);
    } else {
      const rows = roomPlan(now.input).flatMap((f, level) => (['top', 'bottom'] as const).map((row) => ({ level, row, full: f[row].length })));
      // Bedrooms go upstairs and towards the yard first, where it is quiet.
      rows.sort((a, b) => a.full - b.full || b.level - a.level || (a.row === 'top' ? -1 : 1));
      for (const { level, row } of rows) step ??= addRoom(now, level, row, use);
    }
    const next: House | null = step && makeHouse({ ...now.input, ...step });
    if (!step || !next) return null;
    [now, edit] = [next, { ...edit, ...step }];
  }
  // As many as there are already is no change, not a failure.
  return own(now).length === count ? edit : null;
}
/** The clear depth of a room: the whole row gets it, and the row over the corridor what is left of the house. */
export function setDepth(house: House, roomId: string, to: number): HouseEdit | null {
  if (house.input.free) return setFreeSize(house, roomId, 'd', to);
  const room = roomIn(house, roomId);
  const passage = house.floors[0]?.rooms.find((r) => r.id === 'yolak');
  if (!room || !passage || room.id.startsWith('yolak')) return null;
  const top = passage.y - WALL.middle;
  const both = top + house.d - passage.y - passage.d - WALL.middle;
  const edit: HouseEdit = { back: Math.round((room.y === 0 ? to : both - to) / 50) * 50 };
  const has = (e: HouseEdit) => {
    const next = makeHouse({ ...house.input, ...e });
    return Boolean(next) && Math.abs((roomIn(next!, roomId)?.d ?? 0) - to) < 60;
  };
  if (has(edit)) return edit;
  // The row across the corridor has nothing to give: the house itself gets deeper or shallower.
  const grown: HouseEdit = { size: { w: house.outerW, d: Math.round((house.outerD + to - room.d) / 10) * 10 }, back: room.y === 0 ? to : top };
  return has(grown) ? grown : null;
}
/** The clear width of a room: its neighbours give or take the rest. */
export function setWidth(house: House, level: number, roomId: string, to: number): HouseEdit | null {
  if (house.input.free) return setFreeSize(house, roomId, 'w', to);
  const room = roomIn(house, roomId);
  if (!room) return null;
  const by = to - room.w;
  const walls = planWalls(house, level);
  const go = (wall: PlanWall | undefined, dx: number) => (wall && wall.x + dx >= wall.range[0] && wall.x + dx <= wall.range[1] ? moveWall(house, level, wall.id, wall.x + dx) : null);
  const beside = go(walls.find((w) => w.left.id === roomId), by) ?? go(walls.find((w) => w.right.id === roomId), -by);
  if (beside || by === 0) return beside;
  // The neighbours have nothing to give: the house itself gets wider or narrower.
  const list = widthsOf(house, level, room.y);
  if (list[roomId] === undefined) return null;
  return kept(house, { size: { w: house.outerW + by, d: house.outerD }, wide: { ...house.input.wide, ...list, [roomId]: list[roomId] + by } }, roomId, to);
}
export function renameRoom(house: House, id: string, name: string): HouseEdit | null {
  if (house.input.free) return renameFree(house, id, name);
  const own = name.trim().slice(0, 24);
  return own ? planned(house, (plan) => {
    const spot = spotOf(plan, id);
    if (spot) spot.room.name = own;
    return spot !== null;
  }, true) : null;
}

/** Walls along the yard side of the corridor and around a notch: dragging one changes the outline of the house. */
export interface OutlineWall {
  id: string;
  way: 'x' | 'y';
  at: number;
  from: number;
  to: number;
}
export function outlineWalls(house: House): OutlineWall[] {
  const o = WALL.outer;
  const { input, notches, w } = house;
  const corridor = house.floors[0]?.rooms.find((r) => r.id === 'yolak');
  if (!corridor || input.free) return [];
  return [
    { id: 'orqa', way: 'y', at: corridor.y - WALL.middle / 2, from: notches[0]?.x1 === -o ? notches[0].x2 : 0, to: notches.at(-1)?.x2 === w + o ? notches.at(-1)!.x1 : w },
    ...(input.shape && input.shape !== 'togri'
      ? notches.flatMap((n, i): OutlineWall[] => [
          ...(n.x1 > -o ? [{ id: `kertik${i}-chap`, way: 'x' as const, at: n.x1 - o / 2, from: -o, to: n.y2 }] : []),
          ...(n.x2 < w + o ? [{ id: `kertik${i}-ong`, way: 'x' as const, at: n.x2 + o / 2, from: -o, to: n.y2 }] : []),
        ])
      : []),
  ];
}
export function moveOutline(house: House, id: string, to: number): HouseEdit | null {
  const o = WALL.outer;
  const wall = outlineWalls(house).find((x) => x.id === id);
  if (!wall) return null;
  const by = Math.round((to - wall.at) / 50) * 50;
  if (!by) return null;
  const { notches, input } = house;
  const [first] = notches;
  let edit: HouseEdit;
  if (id === 'orqa') edit = { back: Math.max(3000, Math.min(6000, wall.at - WALL.middle / 2 + by)) };
  else if (!first) return null;
  else if (input.shape === 't') {
    const [left, right] = [first.x2 + o, house.w + o - (notches[1]?.x1 ?? 0)];
    const [a, b] = id.startsWith('kertik0') ? [left + by, right] : [left, right - by];
    edit = { notch: Math.max(1000, round((a + b) / 2)), notchAt: Math.max(1000, a) };
  } else {
    const wide = first.x2 - first.x1 + (id.endsWith('chap') ? -by : by);
    edit = { notch: Math.max(1000, wide), wide: undefined };
    // The other side of a U stays where it is.
    if (input.shape === 'u') edit.notchAt = Math.max(1000, first.x1 - o + (id.endsWith('chap') ? by : 0));
  }
  const next = makeHouse({ ...input, ...edit });
  return next && outlineWalls(next).some((x) => x.id === id && Math.abs(x.at - wall.at) >= 40) ? edit : null;
}

/** The room that a door or a window belongs to, where its middle may be and how wide it may be. */
export function gapRules(house: House, id: string) {
  const gap = gapIn(house, id);
  const floor = house.floors.find((f) => f.gaps.includes(gap as HouseGap));
  const room = floor?.rooms.find((r) => id.startsWith(`${r.id}-`));
  // Windows of the corridor and the stairs stand where the light has to come in.
  if (!gap || !room || !floor || (gap.vertical && !house.input.free) || room.use === 'stairs' || (room.id.startsWith('yolak') && gap.kind === 'window')) return null;
  if (house.input.free) {
    const along = gap.vertical ? gap.y : gap.x;
    const piece = placesOf(house, id).find((c) => (c.side === 'ong' || c.side === 'chap') === gap.vertical && along > c.from && along < c.to && Math.abs(c.at - (gap.vertical ? gap.x : gap.y)) < WALL.outer);
    if (!piece) return null;
    const long = piece.to - piece.from;
    const [least, most] = widthRange(gap, { ...room, w: long + 200 });
    return { gap, room, at: [piece.from + 100 + gap.width / 2, piece.to - 100 - gap.width / 2] as [number, number], width: [least, Math.min(most, Math.floor((long - 200) / 50) * 50)] as [number, number], second: /deraza\d$/.test(id) };
  }
  return { gap, room, at: [room.x + 100 + gap.width / 2, room.x + room.w - 100 - gap.width / 2] as [number, number], width: widthRange(gap, room), second: /deraza\d$/.test(id) };
}
export function changeGap(house: House, id: string, part: { x?: number; width?: number }): HouseEdit | null {
  const rules = gapRules(house, id);
  if (!rules) return null;
  const { gap, room } = rules;
  if (house.input.free) return freeGap(house, rules, part);
  const width = part.width === undefined ? gap.width : Math.max(rules.width[0], Math.min(rules.width[1], part.width));
  const at = Math.round((Math.max(room.x + 100 + width / 2, Math.min(room.x + room.w - 100 - width / 2, part.x ?? gap.x)) - room.x) / 10) * 10;
  const edit = { gaps: { ...house.input.gaps, [id]: { ...house.input.gaps?.[id], at, width } } };
  const next = makeHouse({ ...house.input, ...edit });
  const same = next && gapIn(next, id);
  // Another window in the way would be lost.
  const all = (h: House) => h.floors.flatMap((f) => f.gaps).length;
  return same && near(same.x, room.x + at) && same.width === width && all(next) === all(house) ? edit : null;
}
/** `x` goes along the wall, whichever way the wall goes. */
function freeGap(house: House, { gap, room, at: [low, high], width: range }: NonNullable<ReturnType<typeof gapRules>>, part: { x?: number; width?: number }): HouseEdit | null {
  const width = Math.max(range[0], Math.min(range[1], part.width ?? gap.width));
  const [a, b] = [low + (width - gap.width) / 2, high - (width - gap.width) / 2];
  const start = gap.vertical ? room.y : room.x;
  const along = Math.max(a, Math.min(b, part.x ?? (gap.vertical ? gap.y : gap.x)));
  const at = Math.round((along - start) / 10) * 10;
  const side = gap.vertical ? (gap.x < room.x + room.w / 2 ? 'chap' : 'ong') : gap.y < room.y + room.d / 2 ? 'orqa' : 'old';
  const edit = { gaps: { ...house.input.gaps, [gap.id]: { ...house.input.gaps?.[gap.id], side, at, width } } } as const;
  const next = makeHouse({ ...house.input, ...edit });
  const same = next && gapIn(next, gap.id);
  const all = (h: House) => h.floors.flatMap((f) => f.gaps).length;
  return same && same.vertical === gap.vertical && near(same.vertical ? same.y : same.x, start + at) && same.width === width && all(next) === all(house) ? edit : null;
}
/** The height of a window, how high it stands over the floor, its shape. */
export function shapeWindow(house: House, id: string, part: { sill?: number; height?: number; form?: 'togri' | 'ark' }): HouseEdit | null {
  const gap = gapIn(house, id);
  if (!gap || gap.kind !== 'window' || !gapRules(house, id)) return null;
  const top = windowTop(house.input);
  const height = Math.max(450, Math.min(top, part.height ?? gap.height));
  // A higher window goes down first where there is no place above it.
  const sill = Math.max(0, Math.min(top - height, part.sill ?? gap.sill));
  const form = part.form ?? (gap.arch ? 'ark' : 'togri');
  if (height === gap.height && sill === gap.sill && (form === 'ark') === Boolean(gap.arch)) return null;
  return { gaps: { ...house.input.gaps, [id]: { ...house.input.gaps?.[id], sill, height, form } } };
}
/** The same window everywhere where people live: one size and one shape. */
export function likeThis(house: House, id: string): HouseEdit | null {
  const gap = gapIn(house, id);
  if (!gap || gap.kind !== 'window') return null;
  const gaps = { ...house.input.gaps };
  for (const floor of house.floors)
    for (const g of floor.gaps) {
      const rules = gapRules(house, g.id);
      if (!rules || g.kind !== 'window' || g.id === id || g.height < 1000) continue;
      gaps[g.id] = { ...gaps[g.id], sill: gap.sill, height: gap.height, form: gap.arch ? 'ark' : 'togri' };
    }
  return { gaps };
}
/** This many windows of one width, evenly along the wall. */
export function setWindows(house: House, roomId: string, count: number): HouseEdit | null {
  const room = roomIn(house, roomId);
  if (!room || count < 1 || count > MOST_WINDOWS || room.id.startsWith('yolak') || room.use === 'stairs' || room.id === 'kirish') return null;
  if (house.input.free) return freeWindows(house, room, count);
  const names = Array.from({ length: MOST_WINDOWS }, (_, i) => `${roomId}-deraza${i ? i + 1 : ''}`);
  const now = names.flatMap((n) => gapIn(house, n) ?? []);
  const one = now[0];
  const width = Math.min(Math.max(one?.width ?? 1200, 600), Math.floor((room.w - 200 - 200 * (count - 1)) / count / 100) * 100);
  if (width < 600) return null;
  const gaps = { ...house.input.gaps };
  names.forEach((name, i) => {
    if (i >= count) return void delete gaps[name];
    const { off: _off, ...was } = gaps[name] ?? {};
    gaps[name] = { ...(i ? { ...gaps[names[0]!], ...was } : was), at: Math.round((room.w * (i + 0.5)) / count / 10) * 10, width };
    delete gaps[name].off;
  });
  const next = makeHouse({ ...house.input, gaps });
  return next && names.filter((n) => gapIn(next, n)).length === count ? { gaps } : null;
}
/** In a free house they stand one after another on every wall of the room that looks outside, the longest first. */
function freeWindows(house: House, room: HouseSpace, count: number): HouseEdit | null {
  const names = Array.from({ length: MOST_WINDOWS }, (_, i) => `${room.id}-deraza${i ? i + 1 : ''}`);
  const first = gapIn(house, names[0]!);
  const gaps = { ...house.input.gaps };
  for (const n of names) delete gaps[n]?.off;
  if (!first) {
    const { [names[0]!]: _off, ...rest } = gaps;
    return count === 1 && makeHouse({ ...house.input, gaps: rest }) ? { gaps: rest } : null;
  }
  const places = placesOf(house, names[0]!).sort((a, b) => b.to - b.from - a.to + a.from);
  // The wall of the first window is filled first.
  const own = (c: (typeof places)[number]) => (c.side === 'ong' || c.side === 'chap') === first.vertical && Math.abs(c.at - (first.vertical ? first.x : first.y)) < WALL.outer;
  places.sort((a, b) => Number(own(b)) - Number(own(a)));
  const share = places.map(() => 0);
  for (let i = 0; i < count; i++) {
    const widths = places.map((c, k) => (c.to - c.from) / (share[k]! + 1));
    const k = widths[0]! >= 1900 || i === 0 ? 0 : widths.indexOf(Math.max(...widths));
    share[k]!++;
  }
  let n = 0;
  for (const [k, c] of places.entries()) {
    const long = c.to - c.from;
    const width = Math.min(Math.max(first.width, 600), Math.floor((long - 200 - 200 * (share[k]! - 1)) / Math.max(1, share[k]!) / 100) * 100);
    if (share[k] && width < 600) return null;
    const start = c.side === 'ong' || c.side === 'chap' ? room.y : room.x;
    for (let j = 0; j < share[k]!; j++) gaps[names[n]!] = { ...(n ? { ...gaps[names[0]!], ...gaps[names[n]!] } : gaps[names[0]!]), side: c.side, at: Math.round((c.from - start + (long * (j + 0.5)) / share[k]!) / 10) * 10, width, off: false }, n++;
  }
  for (const name of names.slice(count)) delete gaps[name];
  const next = makeHouse({ ...house.input, gaps });
  return next && names.filter((x) => gapIn(next, x)).length === count ? { gaps } : null;
}
export const windowCount = (house: House, roomId: string): number => house.floors.flatMap((f) => f.gaps).filter((g) => g.kind === 'window' && g.id.startsWith(`${roomId}-deraza`)).length;
export function addWindow(house: House, roomId: string, x: number, y?: number): HouseEdit | null {
  const room = roomIn(house, roomId);
  if (!room || room.id.startsWith('yolak') || room.use === 'stairs' || room.id === 'kirish') return null;
  if (house.input.free) {
    // One more, and it goes to the wall that was pressed; if it has no place there, the program finds one.
    const count = windowCount(house, roomId);
    const names = Array.from({ length: MOST_WINDOWS }, (_, i) => `${roomId}-deraza${i ? i + 1 : ''}`);
    const id = names.find((n) => !gapIn(house, n));
    const gaps = id && { ...house.input.gaps, [id]: { width: 900 } };
    const next = gaps && makeHouse({ ...house.input, gaps });
    const there = next && gapIn(next, id) && y !== undefined ? placeGap(next, id, x, y) : null;
    const direct = there ?? (id && y !== undefined ? pressed(house, room, id, x, y) : null);
    return direct ?? setWindows(house, roomId, count + 1);
  }
  const [first, second] = [`${roomId}-deraza`, `${roomId}-deraza2`];
  if (gapIn(house, second)) return setWindows(house, roomId, windowCount(house, roomId) + 1);
  const { [first]: old, ...rest } = house.input.gaps ?? {};
  if (!gapIn(house, first)) return { gaps: old ? { ...rest, [first]: { at: Math.round(x - room.x) } } : rest };
  const was = gapIn(house, first) as HouseGap;
  // Beside a wide window there is place only when both are narrower: they share the wall.
  for (const [own, width] of [[was.width, 900], [Math.min(was.width, 1200), 900], [900, 900], [600, 600]] as const) {
    const side = x < was.x ? -1 : 1;
    const free = room.w - 200 - own - width - 200;
    if (free < 0) continue;
    const limits = [room.x + 100 + width / 2, room.x + room.w - 100 - width / 2] as const;
    let at = Math.max(limits[0], Math.min(limits[1], x));
    let mid = was.x;
    const need = (own + width) / 2 + 200;
    if (Math.abs(at - mid) < need) mid = at - side * need;
    const [a, b] = [room.x + 100 + own / 2, room.x + room.w - 100 - own / 2];
    if (mid < a || mid > b) {
      mid = Math.max(a, Math.min(b, mid));
      at = mid + side * need;
    }
    if (at < limits[0] || at > limits[1]) continue;
    const edit = { gaps: { ...house.input.gaps, [first]: { at: Math.round((mid - room.x) / 10) * 10, width: own }, [second]: { at: Math.round((at - room.x) / 10) * 10, width } } };
    const next = makeHouse({ ...house.input, ...edit });
    if (next && gapIn(next, second)) return edit;
  }
  return null;
}
/** A window written straight into the wall that is nearest to this point. */
function pressed(house: House, room: HouseSpace, id: string, x: number, y: number): HouseEdit | null {
  const sides = [['orqa', y - room.y, x - room.x], ['old', room.y + room.d - y, x - room.x], ['chap', x - room.x, y - room.y], ['ong', room.x + room.w - x, y - room.y]] as const;
  for (const [side, , at] of [...sides].sort((a, b) => a[1] - b[1])) {
    const gaps = { ...house.input.gaps, [id]: { side, at: Math.max(0, Math.round(at / 10) * 10), width: 900 } };
    const next = makeHouse({ ...house.input, gaps });
    if (next && gapIn(next, id)) return { gaps };
  }
  return null;
}
/** A second window, or the only one of a store room. A room where people live keeps its light. */
export function removeWindow(house: House, id: string): HouseEdit | null {
  const rules = gapRules(house, id);
  // The first of several goes: the others share its wall again.
  if (rules?.gap.kind === 'window' && !rules.second && windowCount(house, rules.room.id) > 1) return setWindows(house, rules.room.id, windowCount(house, rules.room.id) - 1);
  if (!rules || rules.gap.kind !== 'window' || (!rules.second && rules.room.use !== 'storage')) return null;
  const { [id]: _gone, ...gaps } = house.input.gaps ?? {};
  return { gaps: rules.second ? gaps : { ...gaps, [id]: { off: true } } };
}

const floorOf = (house: House, roomId: string) => house.floors.find((f) => f.rooms.some((r) => r.id === roomId));
const thingsOf = (house: House, roomId: string) => floorOf(house, roomId)?.items.filter((t) => t.id.startsWith(`${roomId}-`)) ?? [];
export const keyOf = (roomId: string, item: Pick<HouseItem, 'id'>) => item.id.slice(roomId.length + 1);
/** The look with one thing of a room changed. */
export function withPiece(look: LookInput | undefined, roomId: string, key: string, part: PieceChoice | null): LookInput {
  const room = look?.rooms?.[roomId];
  const { [key]: was, ...rest } = room?.pieces ?? {};
  return { ...look, rooms: { ...look?.rooms, [roomId]: { ...room, pieces: part ? { ...rest, [key]: { ...was, ...part } } : rest } } };
}
/** May this thing stand so: inside, away from doors, not in another thing. Chairs go under a table, a rug under everything. */
export function fits(house: House, roomId: string, item: HouseItem, without: string[] = []): boolean {
  const floor = floorOf(house, roomId);
  const room = floor?.rooms.find((r) => r.id === roomId);
  if (!floor || !room) return false;
  if (!mayStand(room, floor.gaps.filter((g) => g.id.startsWith(`${roomId}-`)), item)) return false;
  return !thingsOf(house, roomId).some((t) => t.id !== item.id && t.type !== 'rug' && !without.includes(t.id) && overlap(t, item, (t.type === 'chair') !== (item.type === 'chair') || t.type === 'tv' ? 160 : 40));
}
/** What goes along with it: chairs of a table, night tables of a bed. */
const partnersOf = (house: House, roomId: string, item: HouseItem) =>
  thingsOf(house, roomId).filter((t) => Math.hypot(t.x - item.x, t.y - item.y) < 1500 && ((item.type === 'table' && t.type === 'chair') || (item.type === 'bed' && t.type === 'nightstand') || (item.type === 'desk' && t.type === 'officechair') || (item.type === 'tvstand' && t.type === 'tv')));
/** Moved or turned: the look, or null when it does not go there. */
export function movePiece(house: House, roomId: string, item: HouseItem, to: { x?: number; y?: number; turn?: HouseItem['turn'] }): LookInput | null {
  const room = roomIn(house, roomId);
  if (!room) return null;
  const [w, d] = (to.turn ?? item.turn) % 180 ? [item.d, item.w] : [item.w, item.d];
  const x = Math.round(Math.max(room.x + w / 2, Math.min(room.x + room.w - w / 2, to.x ?? item.x)));
  const y = Math.round(Math.max(room.y + d / 2, Math.min(room.y + room.d - d / 2, to.y ?? item.y)));
  const next: HouseItem = { ...item, x, y, turn: to.turn ?? item.turn };
  const partners = partnersOf(house, roomId, item);
  if (!fits(house, roomId, next, partners.map((t) => t.id))) return null;
  return withPiece(house.input.look, roomId, keyOf(roomId, item), { x: x - room.x, y: y - room.y, turn: next.turn });
}
const TALL: ReadonlySet<string> = new Set(['wardrobe', 'bookshelf', 'vitrina', 'filecab', 'bunkbed', 'soat', 'ilgich', 'oyna']);
const MIDDLE: ReadonlySet<string> = new Set(['coffeetable', 'table', 'xontaxta', 'orol']);
/** A new thing on the first free place: along the walls first, tables and seats in the middle too. */
export function addPiece(house: House, roomId: string, type: PieceType, body: { model?: ModelId; ready?: string } = {}): { look: LookInput; id: string } | null {
  const room = roomIn(house, roomId);
  if (!room || room.id.startsWith('yolak')) return null;
  const ready = readyOf(body.ready);
  const { w, d } = ready?.type === type ? ready : PIECES[type];
  const used = Object.keys(house.input.look?.rooms?.[roomId]?.pieces ?? {});
  let n = 1;
  while (used.includes(`y${n}-${type}`)) n++;
  if (used.length >= 30) return null;
  const key = `y${n}-${type}`;
  const step = 100;
  const spots: Pick<HouseItem, 'x' | 'y' | 'turn'>[] = [];
  const along = (from: number, to: number) => Array.from({ length: Math.max(0, Math.floor((to - from) / step) + 1) }, (_, i) => from + i * step);
  const gap = 20;
  for (const x of along(room.x + w / 2 + gap, room.x + room.w - w / 2)) spots.push({ x, y: room.y + d / 2 + gap, turn: 0 }, { x, y: room.y + room.d - d / 2 - gap, turn: 180 });
  for (const y of along(room.y + w / 2 + gap, room.y + room.d - w / 2)) spots.push({ x: room.x + d / 2 + gap, y, turn: 270 }, { x: room.x + room.w - d / 2 - gap, y, turn: 90 });
  // Corners look settled, the middle of a wall less so.
  const corner = (s: { x: number; y: number }) => Math.min(...[room.x, room.x + room.w].flatMap((x) => [room.y, room.y + room.d].map((y) => Math.hypot(s.x - x, s.y - y))));
  spots.sort((a, b) => corner(a) - corner(b));
  for (const y of along(room.y + 300 + d / 2, room.y + room.d - d / 2)) for (const x of along(room.x + 300 + w / 2, room.x + room.w - w / 2)) spots.push({ x, y, turn: 0 });
  const middle = MIDDLE.has(type);
  if (middle) spots.sort((a, b) => corner(b) - corner(a));
  const windows = floorOf(house, roomId)?.gaps.filter((g) => g.kind === 'window' && g.id.startsWith(`${roomId}-`)) ?? [];
  const tall = ready ? ready.h > 1200 : TALL.has(type);
  for (const spot of spots) {
    const item: HouseItem = { id: `${roomId}-${key}`, type, w, d, ...spot, x: Math.round(spot.x), y: Math.round(spot.y) };
    const [sw] = spot.turn % 180 ? [d] : [w];
    if (tall && windows.some((g) => Math.abs(g.y - item.y) < 1200 && Math.abs(g.x - item.x) < (g.width + sw) / 2)) continue;
    if (!fits(house, roomId, item)) continue;
    return { look: withPiece(house.input.look, roomId, key, { type, ...body, x: item.x - room.x, y: item.y - room.y, turn: item.turn }), id: item.id };
  }
  return null;
}
/** The thing with another body. A finished one has a size of its own: its back stays where it was, or it moves a little until it fits. */
export function dressPiece(house: House, roomId: string, item: HouseItem, to: { model: ModelId } | { ready: string }): LookInput | null {
  const room = roomIn(house, roomId);
  const look = house.input.look;
  const key = keyOf(roomId, item);
  const ready = 'ready' in to ? readyOf(to.ready) : undefined;
  if (!room || !isPiece(item.type) || ('ready' in to && ready?.type !== item.type)) return null;
  if (!ready && !item.ready) return withPiece(look, roomId, key, to);
  const { w, d } = ready ?? usualSize(house, roomId, key, item.type);
  const back = (item.d - d) / 2;
  const [bx, by] = ({ 0: [0, -1], 90: [1, 0], 180: [0, 1], 270: [-1, 0] } as const)[item.turn];
  const without = partnersOf(house, roomId, item).map((t) => t.id);
  const [sw, sd] = item.turn % 180 ? [d, w] : [w, d];
  for (const far of [0, 100, 200, 300, 450, 600])
    for (const [ax, ay] of far ? ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const) : ([[0, 0]] as const)) {
      const x = Math.round(Math.max(room.x + sw / 2, Math.min(room.x + room.w - sw / 2, item.x + bx * back + ax * far)));
      const y = Math.round(Math.max(room.y + sd / 2, Math.min(room.y + room.d - sd / 2, item.y + by * back + ay * far)));
      if (sw > room.w || sd > room.d || !fits(house, roomId, { ...item, w, d, x, y }, item.type === 'bed' ? [] : without)) continue;
      return withPiece(look, roomId, key, { x: x - room.x, y: y - room.y, turn: item.turn, ready: ready?.id ?? '', ...('model' in to && { model: to.model }) });
    }
  return null;
}
/** The size of a thing without its finished model: the plan may have given it another one than usual. */
function usualSize(house: House, roomId: string, key: string, type: PieceType): { w: number; d: number } {
  const bare = makeHouse({ ...house.input, look: withPiece(house.input.look, roomId, key, { ready: '' }) });
  return (bare && thingsOf(bare, roomId).find((t) => t.id === `${roomId}-${key}`)) ?? PIECES[type];
}
