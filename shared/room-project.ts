/**
 * One room by itself: everything its catalog says beyond the pages of a house. What stands along each wall and where every
 * socket, switch and radiator goes are measured on the same room as the 3D, so a builder can mark them with a tape.
 */
import { box, metres, sizeText, type Shape, type Sheet } from './drawing.js';
import { formatNumber } from './format.js';
import type { Check } from './house-check.js';
import { roomFinish, roomRows, type QuantityLine, type RoomRow } from './house-lists.js';
import { DOORS, FLOORS, PIECES, RUGS, SOFTS, WALLS, WOODS, HAS_SOFT, HAS_WOOD, by, frameOf, isPiece, lookOf, modelsOf, openingsLook, styleOf } from './house-look.js';
import type { House, HouseFloor, HouseItem, HouseSpace } from './house-maker.js';
import { HOME_NORM, homeRules, roomChecks, type HomeRule } from './house-norms.js';
import { blocksOf, boundsOf } from './piece-shapes.js';
import { TINTS, readyOf } from './ready-models.js';
import { roomWalls, wallSheet, type RoomWall } from './stage-drawings.js';
import { electricPlan, heatRows, radiators, socketsNeeded, waterPlan, type Edge } from './systems.js';

export function roomOf(house: House): { floor: HouseFloor; room: HouseSpace; row: RoomRow } {
  const floor = house.floors[0] as HouseFloor;
  return { floor, room: floor.rooms[0] as HouseSpace, row: roomRows(house)[0] as RoomRow };
}
const n = (x: number, digits = 1) => formatNumber(x, digits);
const LETTER = { yuqori: 'A', ong: 'B', quyi: 'V', chap: 'G' } as const satisfies Record<Edge, string>;
const LETTERS = ['A', 'B', 'V', 'G'] as const;
export type WallLetter = (typeof LETTERS)[number];
/** From the left corner of a wall as one stands in the room and looks at it. */
const alongOf = (room: HouseSpace, edge: Edge, x: number, y: number): number =>
  edge === 'yuqori' ? x - room.x : edge === 'quyi' ? room.x + room.w - x : edge === 'ong' ? y - room.y : room.y + room.d - y;
const BACK = { 0: 'yuqori', 90: 'ong', 180: 'quyi', 270: 'chap' } as const;

// ---- Furniture

const colours = (house: House, room: HouseSpace, t: HouseItem): string => {
  const ready = readyOf(t.ready);
  if (ready) return `${ready.n}-tayyor model, ${by(TINTS, ready.tint).name.toLowerCase()}`;
  const look = lookOf(house.input, room);
  const model = modelsOf(t.type).find((m) => m.id === t.model)?.name;
  return [
    model,
    HAS_SOFT.has(t.type) && `mato: ${by(SOFTS, t.soft ?? look.soft).name.toLowerCase()}`,
    HAS_WOOD.has(t.type) && `yog‘och: ${by(WOODS, t.wood ?? look.wood).name.toLowerCase()}`,
    t.type === 'rug' && by(RUGS, look.rug).name.toLowerCase(),
  ].filter(Boolean).join(', ');
};
export interface PieceRow {
  name: string;
  size: string;
  count: number;
  look: string;
}
/** The shopping list of furniture: the same things of the same size and colour are one line. */
export function pieceRows(house: House): PieceRow[] {
  const { floor, room } = roomOf(house);
  const rows = new Map<string, PieceRow>();
  for (const t of floor.items) {
    const row = { name: isPiece(t.type) ? PIECES[t.type].name : 'Buyum', size: sizeText(t.w, t.d), count: 1, look: colours(house, room, t) };
    const key = [row.name, row.size, row.look].join('|');
    const same = rows.get(key);
    if (same) same.count++;
    else rows.set(key, row);
  }
  return [...rows.values()];
}

type Front = [x: number, up: number, w: number, h: number, dark?: boolean];
/** How a piece looks from its front, millimetres from its middle; the heights are those of the 3D pictures. */
function frontOf(t: HouseItem, free: [number, number][]): Front[] {
  const { w } = t;
  const left = -w / 2;
  const ready = readyOf(t.ready);
  if (ready) return [[left, 0, w, ready.h]];
  const blocks = blocksOf(t);
  if (blocks) return [...blocks].sort((a, b) => a.z - b.z).map(boundsOf).map(({ x, up }): Front => [x[0], up[0], x[1] - x[0], up[1] - up[0]]);
  const split = (count: number, up: number, h: number, from = left, wide = w): Front[] => Array.from({ length: count }, (_, i): Front => [from + (wide * i) / count, up, wide / count, h]);
  switch (t.type) {
    case 'bed':
      return [[left, 0, w, 1150], [left + 40, 380, w - 80, 270]];
    case 'nightstand':
      return [[left, 130, w, 370], [left + 12, 324, w - 24, 172]];
    case 'wardrobe':
      return split(Math.max(2, Math.round(w / 500)), 70, 2280);
    case 'dresser':
      return [0, 1, 2].flatMap((i) => split(2, 120 + i * 233, 233));
    case 'bookshelf':
      return [0, 1, 2, 3, 4].flatMap((i) => split(2, 420 * i, 420));
    case 'shoecab':
      return split(2, 120, 560);
    case 'desk':
      return [[left, 715, w, 32], [w / 2 - 420, 60, 400, 655], [left + 30, 0, 40, 715]];
    case 'table':
      return [[left, 715, w, 35], [left + 80, 0, 50, 715], [w / 2 - 130, 0, 50, 715]];
    case 'xontaxta':
      return [[left, 300, w, 45], [left + 70, 0, 70, 300], [w / 2 - 140, 0, 70, 300]];
    case 'korpacha':
      return [[left, 0, w, 150], ...split(Math.max(1, Math.round(w / 700)), 150, 400)];
    case 'tvstand':
      return split(3, 60, 450);
    case 'tv':
      return [[left, 820, w, w * 0.57, true]];
    case 'lamp':
      return [[-10, 0, 20, 1300], [-190, 1300, 380, 290]];
    case 'plant':
      return [[-150, 0, 300, 300], [left, 300, w, 700]];
    case 'officechair':
      return [[-20, 60, 40, 370], [left + 70, 430, w - 140, 90], [left + 85, 520, w - 170, 550]];
    case 'fridge':
      return [[left + 20, 30, w - 40, 730], [left + 20, 760, w - 40, 1230]];
    case 'counter': {
      const count = Math.round(w / 600);
      const uppers = free.filter(([a, b]) => b - a >= 280).flatMap(([a, b]) => split(Math.max(1, Math.round((b - a) / 550)), 1450, 800, a, b - a));
      // The hob is over the oven, the last cupboard on the right; the sink is in the second from the left.
      return [...split(count, 100, 770), [left, 870, w, 40], [w / 2 - w / count + 60, 300, w / count - 120, 340, true], ...uppers];
    }
    default:
      return [[left, 0, w, 750]];
  }
}
/** Things that stand with their back to this wall, as they are seen from the middle of the room. */
function alongWall(floor: HouseFloor, room: HouseSpace, edge: Edge, wall: RoomWall): Shape[] {
  const near = (t: HouseItem) => {
    const back = { yuqori: t.y - t.d / 2 - room.y, quyi: room.y + room.d - t.y - t.d / 2, chap: t.x - t.d / 2 - room.x, ong: room.x + room.w - t.x - t.d / 2 }[edge];
    return BACK[t.turn] === edge && back < 250 && t.type !== 'rug';
  };
  // What hangs or stands in front is drawn last.
  const order = ['tvstand', 'tv'];
  return floor.items
    .filter(near)
    .sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type))
    .flatMap((t) => {
      const middle = alongOf(room, edge, t.x, t.y);
      let free: [number, number][] = [[-t.w / 2, t.w / 2]];
      for (const h of wall.holes) {
        const [a, b] = [h.from - middle - 70, h.to - middle + 70];
        free = free.flatMap(([p, q]) => (b < p || a > q ? [[p, q]] : ([[p, a], [b, q]] as [number, number][]).filter(([m, k]) => k > m)));
      }
      return frontOf(t, free).map(([x, up, w, h, dark]) => box(middle + x, -up - h, w, h, { fill: dark ? '#4a4e51' : '#ece7dc', stroke: 'soft', width: 10 }));
    });
}

// ---- Points

/** Heights from the finished floor, millimetres: usual ones, except the switch and the sockets of the worktop. */
const UP = { rozetka: 300, nam: 1100, plita: 500, kalit: 900, ustki: 1100, suv: 500, oqava: 400, radiator: 150 } as const;
export interface RoomPoint {
  /** `A1`: the wall and its place on it; the lamp has no wall. */
  mark: string;
  wall: WallLetter | null;
  name: string;
  along: number;
  up: number;
  note: string;
  /** A radiator is as long as this. */
  length?: number;
}
export function roomPoints(house: House): RoomPoint[] {
  const { floor, room } = roomOf(house);
  const list: Omit<RoomPoint, 'mark'>[] = [];
  const counter = floor.items.find((t) => t.type === 'counter');
  const overCounter = (edge: Edge, x: number, y: number) => counter && BACK[counter.turn] === edge && Math.abs((counter.turn % 180 ? y - counter.y : x - counter.x)) < counter.w / 2;
  for (const s of electricPlan(house, 0)) {
    if (s.kind === 'chiroq') {
      list.push({ wall: null, name: 'Shift chirog‘i', along: s.x - room.x, up: house.tall.ceiling, note: `G devordan ${metres(s.x - room.x)} m, A devordan ${metres(s.y - room.y)} m` });
      continue;
    }
    const top = s.kind === 'rozetka' && overCounter(s.edge, s.x, s.y);
    const [name, up, note] = s.kind === 'kalit' ? ['Chiroq kaliti', UP.kalit, 'Eshik tutqichi tomonida'] : s.kind === 'plita' ? ['Elektr plita nuqtasi', UP.plita, '32 A, alohida sim va avtomat'] : top ? ['Rozetka', UP.ustki, 'Ish stoli ustida'] : ['Rozetka', s.kind === 'nam' ? UP.nam : UP.rozetka, ''];
    list.push({ wall: LETTER[s.edge], name: name as string, along: alongOf(room, s.edge, s.x, s.y), up: up as number, note: note as string });
  }
  for (const r of radiators(house)) {
    const [x, y] = r.edge === 'yuqori' || r.edge === 'quyi' ? [r.at, 0] : [0, r.at];
    list.push({ wall: LETTER[r.edge], name: 'Radiator o‘rtasi', along: alongOf(room, r.edge, x, y), up: UP.radiator, note: `Uzunligi ${metres(r.length, 1)} m, balandligi 500 mm`, length: r.length });
  }
  if (counter)
    for (const f of waterPlan(house, 0).fixtures) {
      const edge = BACK[counter.turn];
      const along = alongOf(room, edge, f.x, f.y);
      list.push({ wall: LETTER[edge], name: 'Moyka: sovuq va issiq suv', along, up: UP.suv, note: 'Ø20, orasi 150 mm' }, { wall: LETTER[edge], name: 'Moyka: oqava', along, up: UP.oqava, note: `Ø${f.drain}, har metrda 3 sm qiya` });
    }
  const count: Record<string, number> = {};
  return list
    .sort((a, b) => LETTERS.indexOf(a.wall ?? 'G') - LETTERS.indexOf(b.wall ?? 'G') || Number(!a.wall) - Number(!b.wall) || a.along - b.along)
    .map((p) => ({ ...p, mark: `${p.wall ?? 'T'}${(count[p.wall ?? 'T'] = (count[p.wall ?? 'T'] ?? 0) + 1)}` }));
}
const POINT = '#b03a2e';
/** One wall from inside: openings, what stands along it, and every point with the number that the table has. */
export function roomWallSheet(house: House, index: number): Sheet {
  const { floor, room } = roomOf(house);
  const wall = roomWalls(house, floor, room)[index] as RoomWall;
  const letter = LETTERS[index] as WallLetter;
  const edge = (Object.keys(LETTER) as Edge[]).find((e) => LETTER[e] === letter) as Edge;
  const sheet = wallSheet(wall, false, house.tall.ceiling);
  const own = roomPoints(house).filter((p) => p.wall === letter);
  const shapes = [...sheet.shapes, ...own.flatMap((p) => (p.length ? [box(p.along - p.length / 2, -650, p.length, 500, { fill: 'paper', stroke: 'ink', width: 14 })] : [])), ...alongWall(floor, room, edge, wall)];
  // The numbers stand over the furniture, apart from one another.
  const taken: [number, number][] = [];
  for (const p of own) {
    const [x, y] = [p.along, p.length ? -400 : -p.up];
    let ty = y;
    while (taken.some(([a, b]) => Math.abs(a - x) < 330 && Math.abs(b - ty) < 250)) ty -= 250;
    taken.push([x, ty]);
    if (!p.length) shapes.push(box(x - 45, y - 45, 90, 90, { fill: POINT }));
    if (ty !== y) shapes.push({ t: 'line', x1: x, y1: y, x2: x, y2: ty, ink: POINT, width: 12 });
    const side = p.length || ty !== y ? 0 : x > wall.length - 300 ? -190 : 190;
    shapes.push(box(x + side - 135, ty - 105, 270, 210, { fill: 'paper', stroke: POINT, width: 12 }), { t: 'text', x: x + side, y: ty + 62, text: p.mark, size: 170, ink: POINT, bold: true });
  }
  return { ...sheet, shapes };
}

// ---- What was chosen

export function chosenRows(house: House): { what: string; name: string; color: string | null; about: string }[] {
  const { room, row } = roomOf(house);
  const look = lookOf(house.input, room);
  const { door, doorColor } = openingsLook(house.input);
  const items = roomOf(house).floor.items;
  const [wall, floor, wood, soft] = [by(WALLS, look.wall), by(FLOORS, look.floor), by(WOODS, look.wood), by(SOFTS, look.soft)];
  return [
    { what: 'Uslub', name: styleOf(house.input).name, color: null, about: styleOf(house.input).about },
    { what: 'Devor', name: wall.name, color: wall.color, about: row.wallFinish },
    { what: 'Pol', name: floor.name, color: floor.color, about: row.floorKind },
    { what: 'Eshik', name: `${by(DOORS, door).name}, ${doorColor.name.toLowerCase()}`, color: doorColor.color, about: 'Tavaqa, quti va nalichnik bir rangda' },
    { what: 'Deraza romi', name: frameOf(house.input).name, color: frameOf(house.input).color, about: 'Plastik yoki alyumin rom' },
    ...(items.some((t) => HAS_WOOD.has(t.type)) ? [{ what: 'Mebel yog‘ochi', name: wood.name, color: wood.color, about: 'Shkaf, stol va javonlar' }] : []),
    ...(items.some((t) => HAS_SOFT.has(t.type)) ? [{ what: 'Mato', name: soft.name, color: soft.color, about: 'Divan, kreslo, stul yoki karavot' }] : []),
    ...(items.some((t) => t.type === 'rug') ? [{ what: 'Gilam', name: by(RUGS, look.rug).name, color: by(RUGS, look.rug).colors?.[0] ?? null, about: 'O‘lchami mebel jadvalida' }] : []),
  ];
}

// ---- Amounts

export interface RoomAmount extends QuantityLine {
  how: string;
}
export function roomAmounts(house: House): RoomAmount[] {
  const { floor, room, row } = roomOf(house);
  const points = roomPoints(house);
  const [area, walls] = [`Pol ${n(row.floor)} m²`, `Devor ${n(row.walls)} m²`];
  const door = floor.gaps.find((g) => g.kind === 'door');
  const how = (name: string) =>
    name.startsWith('Plintus') ? `Perimetr ${n((2 * (room.w + room.d)) / 1000)} m, eshik ${n((door?.width ?? 0) / 1000)} m ayirilgan`
    : name.startsWith('Devor va shift') ? `${walls} + shift ${n(row.floor)} m², 2 qavat`
    : name.startsWith('Shift') ? `Shift ${n(row.floor)} m², 2 qavat`
    : name.startsWith('Pol styajkasi') || name.startsWith('Plitka') || /^(Laminat|Parket)/.test(name) ? area
    : walls;
  const piece = (name: string, value: number, note: string, unit = 'dona', digits = 0): RoomAmount[] => (value ? [{ name, value, unit, digits, packs: '', how: note }] : []);
  const count = (name: string) => points.filter((p) => p.name === name).length;
  const windows = floor.gaps.filter((g) => g.kind === 'window');
  const rad = radiators(house);
  return [
    ...roomFinish(house, row).map((l) => ({ ...l, how: how(l.name) })),
    ...piece('Ichki eshik to‘plami', floor.gaps.filter((g) => g.kind === 'door').length, `Teshik ${door?.width} × ${door?.height} mm. Eskisi qolsa, olinmaydi`),
    ...windows.flatMap((g) => piece('Deraza', 1, `Teshik ${g.width} × ${g.height} mm. Eskisi qolsa, olinmaydi`)),
    ...piece('Ichki deraza tokchasi', windows.reduce((a, g) => a + g.width + 100, 0) / 1000, 'Deraza enidan 100 mm uzun', 'm', 1),
    ...piece('Radiator', rad.length, rad.map((r) => `${metres(r.length, 1)} m`).join(' + ')),
    ...piece('Rozetka', count('Rozetka'), `Me’yorda kamida ${socketsNeeded(room)} ta`),
    ...piece('Elektr plita nuqtasi', count('Elektr plita nuqtasi'), '32 A'),
    ...piece('Chiroq kaliti', count('Chiroq kaliti'), 'Eshik yonida'),
    ...piece('Shift chirog‘i', count('Shift chirog‘i'), 'Xona o‘rtasida'),
  ];
}

// ---- The work

export interface RoomStage {
  name: string;
  /** Days of work, and of waiting until it dries. */
  days: [number, number];
  dry?: number;
  what: string;
  check: string;
}
const SCREED_DRY = 28;
export function roomStages(house: House): RoomStage[] {
  const { room, row } = roomOf(house);
  const span = (area: number, fast: number, slow: number): [number, number] => [Math.max(1, Math.ceil(area / fast)), Math.max(1, Math.ceil(area / slow))];
  const kitchen = room.use === 'kitchen';
  const board = row.floorKind !== 'Plitka';
  return [
    { name: 'O‘lchash va bo‘shatish', days: [1, 2], what: 'Eski pardoz olinadi. Eni, bo‘yi, ikki diagonal va shift uch joydan o‘lchanadi.', check: 'Diagonallar farqi 20 mm dan oshsa yoki o‘lcham katalogdan farq qilsa, mebel buyurtmasidan oldin qayta hisoblang.' },
    { name: kitchen ? 'Sim, quvur va radiator' : 'Sim va radiator', days: kitchen ? [2, 4] : [1, 3], what: `Rozetka, kalit va chiroq joylari devor chizmasidagi raqam bo‘yicha belgilanadi${kitchen ? ', moyka suvi va oqavasi tortiladi' : ''}.`, check: `Devor yopilishidan oldin simlar suratga olinadi${kitchen ? ', suv quvuri bosim bilan sinaladi' : ''}.` },
    { name: 'Suvoq', days: span(row.walls, 25, 15), dry: 7, what: `Grunt va gipsli suvoq 15 mm, ${n(row.walls)} m².`, check: '2 metrli reykada tirqish 2–3 mm dan oshmasin. Burchaklar tik bo‘lsin: shkaf shu yerga taqaladi.' },
    { name: 'Pol styajkasi', days: [1, 1], dry: SCREED_DRY, what: `40 mm, ${n(row.floor)} m². Eski styajka butun va tekis bo‘lsa, qoldiriladi.`, check: `${board ? `${row.floorKind} qo‘yishdan` : 'Plitkadan'} oldin namligi asbob bilan o‘lchanadi.` },
    { name: row.wallKind === 'Qoplama' ? 'Shift bo‘yog‘i va devor qoplamasi' : 'Shpaklyovka va bo‘yoq', days: span(row.walls + row.floor, 30, 18), dry: 1, what: 'Avval shift, keyin devor, ikki qavat.', check: 'Yon tomondan chiroq tutib qarang: dog‘ va chiziq ko‘rinmasin.' },
    { name: `Pol: ${row.floorKind.toLowerCase()}`, days: span(row.floor, 20, 10), ...(!board && { dry: 2 }), what: board ? 'Taxtalar deraza yorug‘i bo‘ylab yotadi, devordan 10 mm qochiriladi.' : 'Plitka eshikdan ko‘rinadigan butun qatordan boshlanadi.', check: board ? 'Qadamda g‘ijirlamasin, choklar ochilmasin.' : 'Har plitka taqillatib ko‘riladi: ostida bo‘shliq bo‘lsa, ovozi boshqacha.' },
    { name: 'Eshik, plintus, rozetka va chiroq', days: [1, 2], what: 'Eshik tayyor poldan o‘lchab o‘rnatiladi, keyin plintus, rozetka va kalitlar.', check: 'Har rozetka tester bilan tekshiriladi, eshik o‘zi yurib ketmaydi.' },
    { name: 'Mebel', days: kitchen ? [2, 3] : [1, 2], what: kitchen ? 'Oshxona mebeli devorga sathi bilan mahkamlanadi, moyka va plita ulanadi.' : 'Mebel rejadagi joyiga qo‘yiladi, baland shkaf devorga mahkamlanadi.', check: 'Eshik va shkaf tavaqalari bir-biriga tegmasin, o‘tish joyi ochiq qolsin.' },
  ];
}
export const roomDays = (house: House): { work: [number, number]; dry: number } => {
  const list = roomStages(house);
  // Plaster dries while the screed does.
  return { work: [0, 1].map((k) => list.reduce((a, s) => a + (s.days[k] ?? 0), 0)) as [number, number], dry: list.reduce((a, s) => a + (s.name === 'Suvoq' ? 0 : (s.dry ?? 0)), 0) };
};
/** Said openly: what the catalog has taken by itself because nobody has measured it. */
export const ROOM_TAKEN = [
  'Xona to‘g‘ri to‘rtburchak, burchaklari 90°, bitta eshik va unga qarama-qarshi bitta deraza deb olindi.',
  'Deraza devori 38 sm, eshik devori 25 sm deb olindi. Sizniki boshqacha bo‘lsa, tokcha va dobor eni o‘zgaradi.',
  'Yangi teshik ochish yoki devor buzish kerak bo‘lsa, avval konstruktor devor yuk ko‘taradimi, shuni aytadi.',
  'Eski sim, quvur va gazning haqiqiy yo‘li ko‘rilmagan. Teshishdan oldin asbob bilan tekshiriladi.',
  'Radiator quvvati chamalangan: har m² ga 100 Vt. Aniq hisobni isitish ustasi qiladi.',
];

// ---- Checks

export function roomRules(house: House): HomeRule[] {
  const { room } = roomOf(house);
  const check = roomChecks(house)[0];
  const sockets = roomPoints(house).filter((p) => p.name === 'Rozetka').length;
  const heat = heatRows(house)[0];
  if (!check) return [];
  return [
    { rule: 'Xona maydoni (35-band)', norm: `kamida ${n(check.leastArea ?? 0)} m²`, here: `${n(check.area)} m²`, fits: check.area >= (check.leastArea ?? 0), plain: 'Mebel qo‘yilgach ham yurishga joy qoladi.' },
    { rule: `Xona eni (${check.clause.split(', ')[1]}-band)`, norm: `kamida ${metres(check.leastWidth ?? 0)} m`, here: `${metres(check.width)} m`, fits: check.width >= (check.leastWidth ?? 0), plain: 'Eng tor tomoni.' },
    { rule: 'Kunduzgi yorug‘lik (326-band)', norm: 'deraza polning 1:10 qismidan kam emas', here: `1:${n(check.light ?? 0)}`, fits: (check.light ?? 99) < 10.05, plain: '10 m² polga kamida 1 m² deraza.' },
    ...homeRules(house).slice(0, 2),
    { rule: 'Rozetkalar soni (305–307-band)', norm: `kamida ${socketsNeeded(room)} ta`, here: `${sockets} ta`, fits: sockets >= socketsNeeded(room), plain: 'Uzaytirgich kerak bo‘lmaydi.' },
    { rule: 'Radiator quvvati (chama, me’yor emas)', norm: `${heat?.need} Vt atrofida`, here: `${heat?.give} Vt`, fits: (heat?.give ?? 0) >= (heat?.need ?? 0) * 0.9, plain: 'Kam chiqsa, radiator uzunroq yoki ikkita bo‘ladi.' },
  ];
}
export const ROOM_NORM = HOME_NORM;

/** The room looked through before its catalog goes out: a wrong one of these is our own mistake. */
export function checkRoom(house: House): Check[] {
  const { floor, room, row } = roomOf(house);
  const own = (name: string, how: string, wrong: string[]): Check => ({ name, how: wrong.length ? wrong.slice(0, 3).join('; ') : how, result: wrong.length ? 'xato' : 'mos' });
  const walls = roomWalls(house, floor, room);
  const { ceiling } = house.tall;
  const net = walls.map((w) => (w.length * ceiling - w.holes.reduce((a, h) => a + (h.to - h.from) * h.height, 0)) / 1e6);
  const whole = net.reduce((a, x) => a + x, 0);
  const holes = walls.flatMap((w) => w.holes.map((h) => ({ ...h, length: w.length })));
  const outside = floor.items.filter((t) => {
    const [w, d] = t.turn % 180 ? [t.d, t.w] : [t.w, t.d];
    return t.x - w / 2 < room.x - 1 || t.x + w / 2 > room.x + room.w + 1 || t.y - d / 2 < room.y - 1 || t.y + d / 2 > room.y + room.d + 1;
  });
  const points = roomPoints(house);
  const lost = points.filter((p) => {
    const wall = walls.find((w) => w.letter === p.wall);
    if (!wall) return false;
    return p.along < 0 || p.along > wall.length || (!p.length && wall.holes.some((h) => p.along > h.from && p.along < h.to && p.up > h.sill && p.up < h.sill + h.height));
  });
  const rules = roomRules(house);
  const beside = rules.filter((r) => !r.fits);
  return [
    own('Devor maydoni', `${net.map((x) => n(x)).join(' + ')} = ${n(whole)} m², jadvalda ${n(row.walls)} m²`, Math.abs(whole - row.walls) > 0.05 ? [`To‘rt devor ${n(whole, 2)} m², jadvalda ${n(row.walls, 2)} m²`] : []),
    own('Eshik va deraza o‘rni', `rejada ${floor.gaps.length}, devor chizmalarida ${holes.length} ta: har biri o‘z devoriga sig‘adi`, [
      ...(holes.length === floor.gaps.length ? [] : [`Rejada ${floor.gaps.length}, devorlarda ${holes.length}`]),
      ...holes.filter((h) => h.from < 0 || h.to > h.length || h.sill + h.height >= ceiling).map((h) => `${h.mark} devorga sig‘maydi`),
    ]),
    own('Mebel', `${floor.items.length} ta buyumning hammasi xona ichida`, outside.map((t) => `${t.id} devordan chiqib ketgan`)),
    own('Rozetka, kalit va radiator', `${points.length} ta nuqta: hech biri deraza yoki eshik ustiga tushmagan`, lost.map((p) => `${p.mark} ${p.name} joyi noto‘g‘ri`)),
    { name: 'Me’yor', how: beside.length ? `Alohida qarang: ${beside.map((r) => r.rule).join('; ')}` : `${rules.length} ta o‘lchamning hammasi joyida`, result: beside.length ? 'qarang' : 'mos' },
  ];
}
