/** Rooms and the outline of the house changed in words: the same edits that a finger makes on the plan. */
import { z } from 'zod';
import { FREE_NAMES, addBeside, addFree, joinFree, pushSide, removeFree, setFreeHouse, setFreeSize, setFreeUse, swapFree, stoppedBy, toFree, whyNot, type FreeEdit, type FreeUse } from './free-edit.js';
import { FREE_SIDES } from './free-plan.js';
import { HALL_IDS, HALL_WAYS, setHall } from './hall-plan.js';
import { setCount } from './house-edit.js';
import { makeHouse, type House } from './house-maker.js';

export const ROOM_USES = Object.keys(FREE_NAMES) as [FreeUse, ...FreeUse[]];
export const ROOM_WORKS = ['qosh', 'ol', 'olcham', 'sur', 'almashtir', 'birlashtir', 'tur', 'uy', 'soni', 'yolak'] as const;
const metres = z.number().min(-20).max(40);

/** One edit. Rooms go by the names that the customer sees. */
export const roomWish = z.object({
  do: z.enum(ROOM_WORKS),
  room: z.string().max(60).optional(),
  other: z.string().max(60).optional(),
  side: z.enum(FREE_SIDES).optional(),
  use: z.enum(ROOM_USES).optional(),
  storey: z.union([z.literal(1), z.literal(2)]).optional(),
  /** Metres: across, from the yard to the street, and how far a wall goes outwards. */
  w: metres.optional(),
  d: metres.optional(),
  by: metres.optional(),
  /** How the passage goes, for `yolak`. */
  hall: z.enum(HALL_IDS).optional(),
  count: z.number().int().min(1).max(8).optional(),
});
export type RoomWish = z.infer<typeof roomWish>;

const plain = (name: string) => name.toLowerCase().replace(/[‘’'`ʻʼ]/g, '').replace(/\s+/g, ' ').trim();
/** The room that is meant: the whole name, else the only or the first one that begins so. */
export function roomNamed(house: House, name: string | undefined): string | null {
  if (!name) return null;
  const rooms = house.floors.flatMap((f) => f.rooms);
  const word = plain(name);
  return (rooms.find((r) => plain(r.name) === word) ?? rooms.find((r) => word && plain(r.name).startsWith(word)))?.id ?? null;
}

/** The house after these edits, or words for why one of them cannot be. */
export function roomsWished(start: House, wishes: RoomWish[]): House | string {
  let house = toFree(start);
  for (const wish of wishes) {
    const [id, other] = [roomNamed(house, wish.room), roomNamed(house, wish.other)];
    const missing = (wish.room && !id && wish.room) || (wish.other && !other && wish.other);
    if (missing) return `Uyda “${missing}” degan xona yo‘q. Xonalar: ${house.floors.flatMap((f) => f.rooms).map((r) => r.name).join(', ')}.`;
    const edit = done(house, wish, id, other);
    if (edit === undefined) return 'Qaysi xona va nima qilish kerakligi to‘liq aytilmagan.';
    const next = edit && makeHouse({ ...house.input, ...edit });
    if (!next) return whyNot();
    const short = wish.do === 'sur' ? stoppedBy() : null;
    if (short) return `${wish.room} tomoni ${Math.abs(wish.by!)} m ga surilmaydi. ${short} Ko‘pi bilan ${m(moved(house, next, id!, wish.side!))} m mumkin.`;
    house = next;
  }
  return house;
}
/** How far a wall of a room went, in metres. */
function moved(a: House, b: House, id: string, side: RoomWish['side'] & string): number {
  const way = side === 'ong' || side === 'chap' ? 'w' : 'd';
  const size = (h: House) => h.floors.flatMap((f) => f.rooms).find((r) => r.id === id)?.[way] ?? 0;
  return Math.abs(size(b) - size(a)) / 1000;
}
/** `undefined` when the wish lacks something, null when it does not fit. */
function done(house: House, { do: work, side, use, storey = 1, w, d, by, count, hall }: RoomWish, id: string | null, other: string | null): FreeEdit | null | undefined {
  const mm = (m: number) => Math.round(m * 1000);
  if (work === 'uy') return w || d ? setFreeHouse(house, { ...(w && { w: mm(w) }), ...(d && { d: mm(d) }) }) : undefined;
  if (work === 'yolak') return hall && setHall(house, hall);
  if (work === 'soni') return use && count && (use === 'bedroom' || use === 'bathroom') ? (setCount(house, use, count) as FreeEdit | null) : undefined;
  if (work === 'qosh') {
    if (!use) return undefined;
    if (!id) return addFree(house, Math.min(storey, house.floors.length) - 1, use);
    for (const s of side ? [side] : (['ong', 'chap', 'orqa', 'old'] as const)) {
      const edit = addBeside(house, id, s, use);
      if (edit) return edit;
    }
    return null;
  }
  if (!id) return undefined;
  if (work === 'ol') return removeFree(house, id);
  if (work === 'tur') return use && setFreeUse(house, id, use);
  if (work === 'almashtir') return other ? swapFree(house, id, other) : undefined;
  if (work === 'birlashtir') return other ? joinFree(house, id, other) : undefined;
  if (work === 'sur') return side && by ? pushSide(house, id, side, side === 'ong' || side === 'old' ? mm(by) : -mm(by)) : undefined;
  const wide = w ? setFreeSize(house, id, 'w', mm(w)) : undefined;
  if (!d || wide === null) return wide;
  const now = wide ? makeHouse({ ...house.input, ...wide })! : house;
  const deep = setFreeSize(now, id, 'd', mm(d));
  return deep && { ...wide, ...deep };
}

const SIDE = { old: 'ko‘cha tomonga', orqa: 'hovli tomonga', ong: 'o‘ngga', chap: 'chapga' } as const;
const m = (x: number | undefined) => String(x).replace('.', ',');
export function roomWishText({ do: work, room, other, side, use, w, d, by, count, hall }: RoomWish): string {
  const kind = use ? FREE_NAMES[use].toLowerCase() : '';
  const size = [w ? `eni ${m(w)} m` : '', d ? `bo‘yi ${m(d)} m` : ''].filter(Boolean).join(', ');
  switch (work) {
    case 'qosh': return `yangi ${kind}`;
    case 'ol': return `${room} olinadi`;
    case 'olcham': return `${room} ${size}`;
    case 'sur': return `${room} ${side ? SIDE[side] : ''} ${m(Math.abs(by ?? 0))} m ${(by ?? 0) < 0 ? 'kichrayadi' : 'kattalashadi'}`;
    case 'almashtir': return `${room} bilan ${other} joy almashadi`;
    case 'birlashtir': return `${room} bilan ${other} birlashadi`;
    case 'tur': return `${room} endi ${kind}`;
    case 'uy': return `uy ${size}`;
    case 'yolak': return hall === 'yoq' ? 'yo‘laksiz uy' : `yo‘lak ${HALL_WAYS.find((h) => h.id === hall)?.name.toLowerCase() ?? ''}`;
    case 'soni': return `${count} ${kind}`;
  }
}
