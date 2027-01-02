/**
 * The house beside the norm for homes, SHNQ 2.08.01-24 (order 01/2-57 of 14.08.2024, changed on 06.04.2026). The norm is
 * written for flats and homes together; for a private house it is used here as the measure of a comfortable size.
 */
import { metres } from './drawing.js';
import { formatNumber } from './format.js';
import { ENTRY_STEPS, PLINTH, STAIR, type House, type HouseFloor, type HouseGap, type HouseSpace, type RoomUse } from './house-maker.js';

export const HOME_NORM = 'SHNQ 2.08.01-24';
export const HOME_NORM_URL = 'https://lex.uz/uz/docs/-7121730';

/** Least floor area in m² and least width in mm, with the clause that says so. */
const LEAST: Partial<Record<RoomUse, { area?: number; width: number; clause: string }>> = {
  living: { area: 16, width: 3000, clause: '35, 36' },
  bedroom: { area: 8, width: 2400, clause: '35, 36' },
  office: { area: 8, width: 2400, clause: '35, 36' },
  kitchen: { area: 8, width: 1700, clause: '35, 39' },
  bathroom: { area: 4, width: 2200, clause: '35, 43' },
  hallway: { area: 4, width: 1400, clause: '35, 40' },
};
const CORRIDOR = { area: 4, width: 1100, clause: '35, 40' };
/** Windows of living rooms and kitchens: at least a tenth of the floor (clause 326). */
export const LIGHT = 10;

/** The windows and doors that belong to a room: they are named after it. */
export const gapsOf = (floor: HouseFloor, room: HouseSpace): HouseGap[] =>
  floor.gaps.filter((g) => (room.id.startsWith('yolak') ? g.id.startsWith(`${room.id === 'yolak2' ? 'yolak' : room.id}-`) : g.id.startsWith(`${room.id}-`)));

export interface RoomCheck {
  id: string;
  name: string;
  floor: number;
  area: number;
  leastArea: number | null;
  width: number;
  leastWidth: number | null;
  /** Floor area for one part of window, null where the norm asks for none. */
  light: number | null;
  clause: string;
  fits: boolean;
}
export function roomChecks(house: House): RoomCheck[] {
  return house.floors.flatMap((floor, i) =>
    floor.rooms.map((room): RoomCheck => {
      const least = room.id.startsWith('yolak') ? CORRIDOR : LEAST[room.use];
      const area = (room.w * room.d) / 1e6;
      const width = Math.min(room.w, room.d);
      const lit = ['living', 'bedroom', 'office', 'kitchen'].includes(room.use);
      const glass = gapsOf(floor, room).reduce((a, g) => a + (g.kind === 'window' ? (g.width * g.height) / 1e6 : 0), 0);
      const light = lit ? area / glass : null;
      return {
        id: room.id,
        name: room.name,
        floor: i,
        area,
        leastArea: least?.area ?? null,
        width,
        leastWidth: least?.width ?? null,
        light,
        clause: least ? (lit ? `${least.clause}, 326` : least.clause) : '',
        fits: area >= (least?.area ?? 0) && width >= (least?.width ?? 0) && (light ?? 0) <= LIGHT,
      };
    }),
  );
}

export interface HomeRule {
  rule: string;
  norm: string;
  here: string;
  fits: boolean;
  /** What it means for the one who will live there. */
  plain: string;
}
/** The room on the other side of the door of this one. */
function roomBefore(floor: HouseFloor, room: HouseSpace): HouseSpace | undefined {
  const g = floor.gaps.find((x) => x.id === `${room.id}-eshik`);
  return g && floor.rooms.find((r) => r !== room && (g.vertical ? g.y > r.y && g.y < r.y + r.d && Math.min(Math.abs(g.x - r.x), Math.abs(g.x - r.x - r.w)) < 200 : g.x > r.x && g.x < r.x + r.w && Math.min(Math.abs(g.y - r.y), Math.abs(g.y - r.y - r.d)) < 200));
}
export function homeRules(house: House): HomeRule[] {
  const { ceiling, riser, perFlight } = house.tall;
  const sills = house.floors.flatMap((f) => f.gaps.filter((g) => g.kind === 'window').map((g) => g.sill));
  const slope = STAIR.going / riser;
  // The rooms from which one comes into a bathroom.
  const before = house.floors.flatMap((f) => f.rooms.filter((r) => r.use === 'bathroom').flatMap((r) => roomBefore(f, r) ?? []));
  const entered = [...new Set(before.map((r) => (r.use === 'hallway' ? 'yo‘lakdan' : `${r.name.toLowerCase()}dan`)))];
  return [
    {
      rule: 'Yashash xonasi va oshxona balandligi (38-band)',
      norm: 'kamida 2,7 m',
      here: `${metres(ceiling)} m`,
      fits: ceiling >= 2700,
      plain: 'Pol pardozidan shiftgacha. Osma shift qilinsa, balandlik kamayadi.',
    },
    {
      rule: 'Deraza ostining poldan balandligi (205-band)',
      norm: '0,9 m, past bo‘lsa himoya kerak',
      here: `eng pasti ${metres(Math.min(...sills))} m`,
      fits: Math.min(...sills) >= 900,
      plain: 'Bola derazadan yiqilmasligi uchun.',
    },
    {
      rule: 'Hammom eshigi osti (48-band)',
      norm: 'panjara yoki kamida 3 mm tirqish',
      here: '10 mm tirqish',
      fits: true,
      plain: 'Hammomdan nam havo chiqib ketadi.',
    },
    {
      rule: 'Hammomga kirish (46-band)',
      norm: 'oshxona va yashash xonasidan emas',
      here: entered.length ? entered.join(', ') : 'yo‘lakdan',
      fits: !before.some((r) => r.use === 'living' || r.use === 'kitchen'),
      plain: 'Hid va nam xonaga kirmaydi.',
    },
    {
      rule: 'Kirish zinasi pog‘onalari soni (178-band)',
      norm: '3 tadan 18 tagacha, bir xil',
      here: `${ENTRY_STEPS.count} ta × ${ENTRY_STEPS.rise} mm`,
      fits: ENTRY_STEPS.count >= 3,
      plain: 'Bir-ikkita pog‘ona ko‘zga tashlanmaydi va odam qoqiladi.',
    },
    {
      rule: 'To‘siqsiz balandlik (179-band)',
      norm: '45 sm gacha',
      here: `${PLINTH / 10} sm`,
      fits: PLINTH <= 450,
      plain: 'Kirish maydonchasi bundan baland bo‘lsa, tutqich shart.',
    },
    ...(house.floors.length > 1
      ? [
          {
            rule: 'Zina eni (8-jadval)',
            norm: 'kamida 0,9 m',
            here: `${metres(STAIR.width)} m`,
            fits: STAIR.width >= 900,
            plain: 'Mebelni olib chiqish uchun ham yetadi.',
          },
          {
            rule: 'Zina qiyaligi (8-jadval)',
            norm: '1:1,25 dan tik emas',
            here: `1:${formatNumber(slope, 2)}`,
            fits: slope >= 1.25,
            plain: 'Son katta bo‘lgani sari zina yotiqroq va qulayroq.',
          },
          {
            rule: 'Bir marshdagi pog‘ona soni (178-band)',
            norm: '3 tadan 18 tagacha, bir xil',
            here: `${perFlight} ta × ${formatNumber(riser, 1)} mm`,
            fits: perFlight >= 3 && perFlight <= 18,
            plain: 'Marsh: to‘xtamay chiqiladigan qism.',
          },
          {
            rule: 'Oraliq maydoncha (8-jadval, 3 va 4-izoh)',
            norm: 'kamida 1 m va marsh enidan kam emas',
            here: `${metres(STAIR.landing)} m`,
            fits: STAIR.landing >= Math.max(1000, STAIR.width),
            plain: 'Burilib olish va dam olish joyi.',
          },
          {
            rule: 'Zina to‘sig‘i balandligi (180-band)',
            norm: 'kamida 1,2 m',
            here: `${metres(STAIR.rail)} m`,
            fits: STAIR.rail >= 1200,
            plain: 'Eski uylardagi 90 sm endi yetarli emas.',
          },
        ]
      : []),
  ];
}
