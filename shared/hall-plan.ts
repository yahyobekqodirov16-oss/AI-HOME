/**
 * Other ways for the passage of a house: along it, across it, with a turn, with a branch, short, or none at all. The rooms
 * are the same ones; they are put around the new passage so that each keeps about its floor. Lines of the walls, millimetres.
 */
import { freeEdit, freeRooms, toFree, type FreeEdit } from './free-edit.js';
import { FREE_LEAST, FREE_REACH, freeShape, isPassage, type FreeRoom } from './free-plan.js';
import { makeHouse, type House, type HouseInput } from './house-maker.js';
import { WALL } from './wall.js';

export const HALL_WAYS = [
  { id: 'kondalang', name: 'Ko‘ndalang' },
  { id: 'boyiga', name: 'Bo‘yiga' },
  { id: 'burilgan', name: 'Burilgan' },
  { id: 'tarmoqli', name: 'Tarmoqli' },
  { id: 'kalta', name: 'Kalta' },
  { id: 'yoq', name: 'Yo‘laksiz' },
] as const;
export type HallWay = (typeof HALL_WAYS)[number]['id'];
export const HALL_IDS = HALL_WAYS.map((h) => h.id) as [HallWay, ...HallWay[]];

type Box = Pick<FreeRoom, 'x' | 'y' | 'w' | 'd'>;
/** Rooms stand in it one after another along `way`; all of it lies at the edge of the house. */
interface Strip extends Box {
  way: 'x' | 'y';
  /** The first room has to reach this far, else no door comes to it. */
  first?: number;
  front?: boolean;
}
interface Frame {
  passages: Box[];
  /** Only on the ground floor; else the passage goes on there. */
  entry?: Box;
  stairs?: Box;
  hall?: Box;
  strips: Strip[];
}
const t = WALL.middle;
const PASSAGE = 1500 + t;
const ENTRY = 2200 + t;
/** What a door and the walls at its sides take of a wall. */
const DOOR = 1150 + t;

const frames: Record<Exclude<HallWay, 'kalta'>, (w: number, d: number, stairs?: [number, number]) => Frame[]> = {
  kondalang: (w, d, s) =>
    [0, -400, 400, -800, 800].map((by) => {
      const m = Math.max(Math.round((d - PASSAGE) / 2 / 50) * 50 + by, s?.[1] ?? 0);
      const e = s ? w - s[0] : w;
      return { passages: [{ x: 0, y: m, w, d: PASSAGE }], ...(s && { stairs: { x: e, y: 0, w: s[0], d: m } }), strips: [{ x: 0, y: 0, w: e, d: m, way: 'x' }, { x: 0, y: m + PASSAGE, w, d: d - m - PASSAGE, way: 'x', front: true }] };
    }),
  boyiga: (w, d, s) => {
    const c = Math.max(PASSAGE, s?.[0] ?? 0);
    return [0.5, 0.44, 0.56, 0.38, 0.62].map((k) => {
      const a = Math.round(((w - c) * k) / 50) * 50;
      const top = s?.[1] ?? 0;
      const first = top ? top + DOOR : 0;
      return { passages: [{ x: a, y: top, w: c, d: d - top }], entry: { x: a, y: d - ENTRY, w: c, d: ENTRY }, ...(s && { stairs: { x: a, y: 0, w: c, d: top } }), strips: [{ x: 0, y: 0, w: a, d, way: 'y', first }, { x: a + c, y: 0, w: w - a - c, d, way: 'y', first }] };
    });
  },
  burilgan: (w, d, s) =>
    [0.32, 0.38, 0.44, 0.26].flatMap((k) =>
      [0.38, 0.44, 0.32].map((j) => {
        const a = Math.round((w * k) / 50) * 50;
        const m = Math.max(Math.round((d * j) / 50) * 50, s?.[1] ?? 0);
        const e = s ? w - s[0] : w;
        const r = a + PASSAGE;
        return { passages: [{ x: a, y: m, w: w - a, d: PASSAGE }, { x: a, y: m + PASSAGE, w: PASSAGE, d: d - m - PASSAGE }], entry: { x: a, y: d - ENTRY, w: PASSAGE, d: ENTRY }, ...(s && { stairs: { x: e, y: 0, w: s[0], d: m } }), strips: [{ x: 0, y: 0, w: a, d, way: 'y', first: m + DOOR }, { x: a, y: 0, w: e - a, d: m, way: 'x' }, { x: r, y: m + PASSAGE, w: w - r, d: d - m - PASSAGE, way: 'x', front: true }] };
      }),
    ),
  tarmoqli: (w, d, s) =>
    [0.5, 0.42, 0.34, 0.58].flatMap((k) =>
      [0, -400, 400].map((by) => {
        const m = Math.max(Math.round((d - PASSAGE) / 2 / 50) * 50 + by, s?.[1] ?? 0);
        const e = s ? w - s[0] : w;
        const a = Math.round(((e - PASSAGE) * k) / 50) * 50;
        return { passages: [{ x: 0, y: m, w, d: PASSAGE }, { x: a, y: 0, w: PASSAGE, d: m }], ...(s && { stairs: { x: e, y: 0, w: s[0], d: m } }), strips: [{ x: 0, y: 0, w: a, d: m, way: 'x' }, { x: a + PASSAGE, y: 0, w: e - a - PASSAGE, d: m, way: 'x' }, { x: 0, y: m + PASSAGE, w, d: d - m - PASSAGE, way: 'x', front: true }] };
      }),
    ),
  yoq: (w, d, s) =>
    s
      ? []
      : [4600, 4200, 3800, 5000].flatMap((c) =>
          [0.5, 0.43, 0.57].map((k) => {
            const a = Math.round(((w - c) * k) / 50) * 50;
            return { passages: [], entry: { x: a, y: d - ENTRY, w: c, d: ENTRY }, hall: { x: a, y: 0, w: c, d: d - ENTRY }, strips: [{ x: 0, y: 0, w: a, d, way: 'y' }, { x: a + c, y: 0, w: w - a - c, d, way: 'y' }] };
          }),
        ),
};

const SMALL_ROOMS = new Set<FreeRoom['use']>(['bathroom', 'storage']);
const MOST_SMALL = 11e6;
interface Item {
  room: FreeRoom;
  want: number;
}
/** The least a room takes along a strip; Infinity where it cannot stand in it. */
const least = ({ room }: Item, across: number): number => {
  const [thin, long] = FREE_LEAST[room.use];
  const clear = across - t;
  return clear < thin ? Infinity : (clear >= long ? thin : long) + t;
};
/** How far along the strip each room goes, and how far that is from what was asked. Null: they do not fit. */
function laid(strip: Strip, items: Item[]): { long: number[]; cost: number } | null {
  const [total, across] = strip.way === 'x' ? [strip.w, strip.d] : [strip.d, strip.w];
  if (!items.length || across < 1000) return null;
  const low = items.map((i, n) => (i.room.id === 'kirish' ? ENTRY : Math.max(least(i, across), n === 0 ? (strip.first ?? 0) : 0)));
  const high = items.map((i) => (i.room.id === 'kirish' ? ENTRY + 600 : across - t > FREE_REACH ? FREE_REACH + t : Infinity));
  if (low.some((l, i) => l > high[i]!) || low.reduce((a, b) => a + b, 0) > total || high.reduce((a, b) => a + b, 0) < total) return null;
  // Those that are held at their least or their most stay so; the rest share what is left.
  const long = items.map(() => 0);
  const open = new Set(items.keys());
  let left = total;
  while (open.size) {
    const all = [...open].reduce((a, i) => a + items[i]!.want, 0);
    const size = (i: number) => (left * items[i]!.want) / all;
    const under = [...open].filter((i) => size(i) < low[i]!);
    const over = [...open].filter((i) => size(i) > high[i]!);
    const gap = (list: number[], to: number[]) => list.reduce((a, i) => a + Math.abs(size(i) - to[i]!), 0);
    const held = !under.length && !over.length ? null : gap(under, low) >= gap(over, high) ? ([under, low] as const) : ([over, high] as const);
    if (!held) {
      for (const i of open) long[i] = size(i);
      break;
    }
    for (const i of held[0]) ((long[i] = held[1][i]!), (left -= long[i]!), open.delete(i));
  }
  let at = 0;
  const round = long.map((l, i) => {
    const from = at;
    at = i === long.length - 1 ? total : Math.round((from + l) / 50) * 50;
    return at - from;
  });
  const cost = round.reduce((all, l, i) => {
    const { room, want } = items[i]!;
    const shape = Math.max(l, across) / Math.min(l, across);
    // One comes in at the middle of the front rather than at its corner.
    const corner = room.id === 'kirish' && (i === 0 || i === round.length - 1) ? 0.2 : 0;
    // A bathroom or a store is not where what is left over goes.
    const spare = SMALL_ROOMS.has(room.use) ? 4 * Math.max(0, Math.log(((l - t) * (across - t)) / MOST_SMALL)) ** 2 : 0;
    return all + corner + spare + Math.log((l * across) / want) ** 2 + Math.max(0, shape - 1.7) ** 2 + (strip.front && room.use === 'bathroom' ? 0.15 : 0) + (!strip.front && room.use === 'kitchen' ? 0.05 : 0);
  }, 0);
  return { long: round, cost };
}
/** Every room in one of the strips: first the large ones where there is most place, then any better exchange. */
function shared(strips: Strip[], items: Item[]): { parts: Item[][]; cost: number } | null {
  if (items.length < strips.length) return null;
  const area = (s: Strip) => s.w * s.d;
  const cost = (parts: Item[][]) => parts.reduce((all, p, i) => all + (laid(strips[i]!, p)?.cost ?? 50 + 20 * Math.abs(Math.log((p.reduce((a, x) => a + x.want, 0) + 1e6) / area(strips[i]!)))), 0);
  let best: { parts: Item[][]; cost: number } | null = null;
  for (let start = 0; start < 3; start++) {
    let parts: Item[][] = strips.map(() => []);
    for (const item of [...items].sort((a, b) => b.want - a.want)) {
      const free = parts.map((p, i) => area(strips[i]!) - p.reduce((a, x) => a + x.want, 0) + (item.room.id === 'kirish' && !strips[i]!.front ? -1e12 : 0));
      const order = [...free.keys()].sort((a, b) => free[b]! - free[a]!);
      parts[order[Math.min(item.room.id === 'kirish' ? 0 : item === items[0] ? start : 0, order.length - 1)]!]!.push(item);
    }
    let now = cost(parts);
    for (let again = true; again; ) {
      again = false;
      const tries: Item[][][] = [];
      parts.forEach((p, i) =>
        p.forEach((a, n) =>
          parts.forEach((q, j) => {
            if (a.room.id === 'kirish' && i !== j) return;
            // Into every place of every strip, and in exchange for every other room.
            for (let m = 0; m <= q.length; m++) {
              const next = parts.map((x) => [...x]);
              next[i]!.splice(n, 1);
              next[j]!.splice(m, 0, a);
              tries.push(next);
              const b = q[m];
              if (!b || i >= j || b.room.id === 'kirish') continue;
              const turned = parts.map((x) => [...x]);
              [turned[i]![n], turned[j]![m]] = [b, a];
              tries.push(turned);
            }
          }),
        ),
      );
      for (const next of tries) {
        const c = cost(next);
        if (c < now - 1e-6) [parts, now, again] = [next, c, true];
      }
    }
    if (parts.every((p, i) => laid(strips[i]!, p)) && (!best || now < best.cost)) best = { parts, cost: now };
  }
  return best;
}

/** Doors stay as wide and windows as they look; where they stand is found again. */
const looks = (gaps: HouseInput['gaps']): HouseInput['gaps'] => gaps && Object.fromEntries(Object.entries(gaps).map(([id, { at: _, side: __, ...rest }]) => [id, rest]));
/** Is every room reached without going through a bedroom? */
function wellReached(house: House): boolean {
  return house.floors.every((f) =>
    f.gaps.every((g) => {
      if (g.kind !== 'door') return true;
      const room = f.rooms.find((r) => g.id.startsWith(`${r.id}-`));
      const from = f.rooms.find((r) => r !== room && (g.vertical ? g.y > r.y && g.y < r.y + r.d && Math.min(Math.abs(g.x - r.x), Math.abs(g.x - r.x - r.w)) < 200 : g.x > r.x && g.x < r.x + r.w && Math.min(Math.abs(g.y - r.y), Math.abs(g.y - r.y - r.d)) < 200));
      return from?.use === 'hallway' || from?.use === 'living' || from?.use === 'kitchen';
    }),
  );
}
const over = (r: Box, q: Box) => r.x < q.x + q.w && r.x + r.w > q.x && r.y < q.y + q.d && r.y + r.d > q.y;

function arranged(house: House, rooms: FreeRoom[], way: Exclude<HallWay, 'kalta'>, w: number, d: number): { edit: FreeEdit; cost: number }[] {
  const clear = new Map(freeShape(rooms).floors.flatMap((f) => f.rooms).map((r) => [r.id, r.w * r.d]));
  const flight = rooms.find((r) => r.use === 'stairs');
  const found: { rooms: FreeRoom[]; cost: number }[] = [];
  for (const frame of frames[way](w, d, flight && [Math.max(flight.w, 2100 + t), flight.d])) {
    const list: FreeRoom[] = [];
    let cost = 0;
    const whole = house.floors.every((_, level) => {
      const own = rooms.filter((r) => r.level === level && !isPassage(r));
      const living = frame.hall && own.filter((r) => r.use === 'living').sort((a, b) => b.w * b.d - a.w * a.d)[0];
      if (frame.hall && !living) return false;
      if (living) list.push({ ...living, ...frame.hall! });
      const entry = level === 0 ? frame.entry : undefined;
      const names = level ? ['yolak2', 'yolak4'] : ['yolak', 'yolak3'];
      frame.passages.forEach((p, i) => {
        const cut = entry && over(p, entry) ? { ...p, d: p.d - entry.d } : p;
        list.push({ id: names[i]!, use: 'hallway', name: i ? 'Yo‘lak 2' : 'Yo‘lak', level: level as 0 | 1, ...cut });
      });
      const items = own.filter((r) => r !== living && r.use !== 'stairs' && !(r.id === 'kirish' && frame.entry)).map((room) => ({ room, want: (Math.sqrt(SMALL_ROOMS.has(room.use) ? Math.min(MOST_SMALL, clear.get(room.id)!) : clear.get(room.id)!) + t) ** 2 }));
      if (entry) list.push({ ...own.find((r) => r.id === 'kirish')!, ...entry });
      if (frame.stairs) list.push({ ...own.find((r) => r.use === 'stairs')!, ...frame.stairs });
      const made = shared(frame.strips, items);
      if (!made) return false;
      cost += made.cost;
      made.parts.forEach((part, i) => {
        const strip = frame.strips[i]!;
        let at = 0;
        laid(strip, part)!.long.forEach((long, n) => {
          const { room } = part[n]!;
          list.push({ ...room, ...(strip.way === 'x' ? { x: strip.x + at, y: strip.y, w: long, d: strip.d } : { x: strip.x, y: strip.y + at, w: strip.w, d: long }) });
          at += long;
        });
      });
      return true;
    });
    if (whole) found.push({ rooms: list, cost });
  }
  const good: { edit: FreeEdit; cost: number }[] = [];
  for (const f of found.sort((a, b) => a.cost - b.cost).slice(0, 8)) {
    const edit = freeEdit(house, f.rooms, looks(house.input.gaps));
    const next = edit && makeHouse({ ...house.input, ...edit });
    if (!next || !wellReached(next)) continue;
    good.push({ edit, cost: f.cost });
    break;
  }
  return good;
}

/** The ends of a straight passage given to the rooms at its ends. */
function shortened(house: House): FreeEdit | null {
  let now = house;
  let last: FreeEdit | null = null;
  for (let level = 0; level < house.floors.length; level++)
    for (const end of ['chap', 'ong'] as const) {
      const rooms = freeRooms(now);
      const hall = rooms.filter((r) => r.level === level && isPassage(r)).sort((a, b) => b.w - a.w)[0];
      if (!hall) continue;
      const beside = rooms.filter((r) => r.level === level && r !== hall && r.use !== 'stairs' && r.id !== 'kirish' && (end === 'chap' ? r.x === hall.x : r.x + r.w === hall.x + hall.w) && (r.y + r.d === hall.y || r.y === hall.y + hall.d));
      const tries = beside.filter((r) => hall.w - r.w >= 1200 + t).sort((a, b) => b.w - a.w);
      for (const r of tries) {
        const next = rooms.map((q) => (q === r ? { ...q, y: Math.min(q.y, hall.y), d: q.d + hall.d } : q === hall ? { ...q, x: end === 'chap' ? q.x + r.w : q.x, w: q.w - r.w } : q));
        const edit = freeEdit(now, next, looks(now.input.gaps));
        const made = edit && makeHouse({ ...now.input, ...edit });
        if (!made || !wellReached(made)) continue;
        [now, last] = [made, edit];
        break;
      }
    }
  return last;
}

/** The same house with its passage another way. The outline becomes a rectangle, of the same size if the rooms fit it so. */
export function setHall(given: House, way: HallWay): FreeEdit | null {
  const house = toFree(given);
  if (!house.input.free) return null;
  if (way === 'kalta') {
    const own = shortened(house);
    if (own) return own;
    const across = setHall(house, 'kondalang');
    const next = across && makeHouse({ ...house.input, ...across });
    return next ? shortened(next) : null;
  }
  const rooms = freeRooms(house);
  const [w, d] = [house.w, house.d];
  const floor = Math.max(...[0, 1].map((level) => rooms.filter((r) => r.level === level).reduce((a, r) => a + r.w * r.d, 0)));
  // The same outline first, then others with the same floor, the nearest first.
  const wide = [...(Math.abs(w * d - floor) < floor * 0.03 ? [w] : []), ...Array.from({ length: 23 }, (_, i) => 7000 + i * 500).sort((a, b) => Math.abs(a - w) - Math.abs(b - w))];
  const tries: { edit: FreeEdit; cost: number }[] = [];
  for (const [i, x] of wide.entries()) {
    const y = i === 0 && x === w ? d : Math.round(floor / x / 50) * 50;
    if (y < 6000 || y > 22_000) continue;
    const [best] = arranged(house, rooms, way, x, y);
    if (best) tries.push({ ...best, cost: best.cost + Math.abs(x - w) / 2500 });
    // Near enough to what the rooms were.
    if (tries.some((q) => q.cost < 1.2) || tries.length >= 4) break;
  }
  return tries.sort((a, b) => a.cost - b.cost)[0]?.edit ?? null;
}
