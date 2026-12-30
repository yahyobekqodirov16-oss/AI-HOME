/**
 * What a customer changes on the plan: walls, doors, windows, furniture. Every change is an answer added to the input, the
 * house is made again from it, and null says that it cannot be so. The phone and the server get the same house.
 */
import { PIECES, isPiece, type LookInput, type ModelId, type PieceChoice, type PieceType } from './house-look.js';
import { readyOf } from './ready-models.js';
import { WALL, leastWidth, makeHouse, mayStand, overlap, partOf, widthRange, type House, type HouseGap, type HouseInput, type HouseItem, type HouseSpace } from './house-maker.js';

export type HouseEdit = Pick<HouseInput, 'wide' | 'gaps' | 'split' | 'look'>;
const near = (a: number, b: number, by = 60) => Math.abs(a - b) <= by;
const round = (x: number) => Math.round(x / 50) * 50;
const roomIn = (house: House, id: string) => house.floors.flatMap((f) => f.rooms).find((r) => r.id === id);
const gapIn = (house: House, id: string) => house.floors.flatMap((f) => f.gaps).find((g) => g.id === id);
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
  return [...new Set((house.floors[level]?.rooms ?? []).map((r) => r.y))].flatMap((y) => {
    const row = rowOf(house, level, y);
    return row.slice(0, -1).flatMap((left, i): PlanWall[] => {
      const right = row[i + 1] as HouseSpace;
      const x = left.x + left.w + WALL.part / 2;
      const extra = right.id === partOf(left.id);
      // A bathroom stands over a bathroom in a house of two storeys.
      const fixed = [left, right].some((r) => r.use === 'stairs' || (r.use === 'bathroom' && house.floors.length > 1));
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
  if (!room || !splitUses(room, at).includes(use)) return null;
  return kept(house, { split: { ...house.input.split, [roomId]: { at: round(at), use } } }, partOf(roomId), room.w - round(at) - WALL.part);
}
export function removeWall(house: House, level: number, id: string): HouseEdit | null {
  const wall = planWalls(house, level).find((w) => w.id === id);
  return wall?.extra ? { split: { ...house.input.split, [wall.left.id]: false } } : null;
}

/** The room that a door or a window belongs to, where its middle may be and how wide it may be. */
export function gapRules(house: House, id: string) {
  const gap = gapIn(house, id);
  const floor = house.floors.find((f) => f.gaps.includes(gap as HouseGap));
  const room = floor?.rooms.find((r) => id.startsWith(`${r.id}-`));
  // Windows of the corridor and the stairs stand where the light has to come in.
  if (!gap || !room || !floor || gap.vertical || room.use === 'stairs' || room.id.startsWith('yolak')) return null;
  return { gap, room, at: [room.x + 100 + gap.width / 2, room.x + room.w - 100 - gap.width / 2] as [number, number], width: widthRange(gap, room), second: id.endsWith('deraza2') };
}
export function changeGap(house: House, id: string, part: { x?: number; width?: number }): HouseEdit | null {
  const rules = gapRules(house, id);
  if (!rules) return null;
  const { gap, room } = rules;
  const width = part.width === undefined ? gap.width : Math.max(rules.width[0], Math.min(rules.width[1], part.width));
  const at = Math.round((Math.max(room.x + 100 + width / 2, Math.min(room.x + room.w - 100 - width / 2, part.x ?? gap.x)) - room.x) / 10) * 10;
  const edit = { gaps: { ...house.input.gaps, [id]: { at, width } } };
  const next = makeHouse({ ...house.input, ...edit });
  const same = next && gapIn(next, id);
  // Another window in the way would be lost.
  const all = (h: House) => h.floors.flatMap((f) => f.gaps).length;
  return same && near(same.x, room.x + at) && same.width === width && all(next) === all(house) ? edit : null;
}
export function addWindow(house: House, roomId: string, x: number): HouseEdit | null {
  const room = roomIn(house, roomId);
  if (!room || room.id.startsWith('yolak') || room.use === 'stairs' || room.id === 'kirish') return null;
  const [first, second] = [`${roomId}-deraza`, `${roomId}-deraza2`];
  if (gapIn(house, second)) return null;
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
/** A second window, or the only one of a store room. A room where people live keeps its light. */
export function removeWindow(house: House, id: string): HouseEdit | null {
  const rules = gapRules(house, id);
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
