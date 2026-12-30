/**
 * The yard around the house, from the street to the far end: gate, drive, paths, trees, garden, boiler room, water and
 * sewage. Millimetres on the plot: (0, 0) is the far left corner, y grows towards the street. The drawings, the 3D
 * pictures and the list of materials all read this one model.
 */
import { formatNumber } from './format.js';
import { WALL, type House } from './house-maker.js';
import { placeOnPlot, toPlot } from './drawing.js';

/** Distances with a source. ShNQ 2.07.01-23, https://lex.uz/uz/docs/-7024185 */
export const YARD_NORM = {
  name: 'ShNQ 2.07.01-23',
  url: 'https://lex.uz/uz/docs/-7024185',
  /** Clause 100. */
  house: 3000,
  shed: 1000,
  /** Clause 96. */
  green: 0.3,
  treeFromNeighbour: 1000,
  /** Clause 485, table 35. */
  treeFromHouse: 5000,
  treeFromSewer: 1500,
  treeFromWater: 2000,
  treeFromPath: 700,
  /** Clause 80: a yard toilet from the houses of a private plot; the septic tank keeps the same. */
  dirt: 10_000,
  well: 25_000,
} as const;

export type AreaKind = 'yo‘l' | 'trotuar' | 'ariq' | 'ko‘cha-bog‘' | 'maydon' | 'yo‘lak' | 'maysa' | 'gulzor' | 'ekin' | 'bog‘';
export interface YardArea {
  kind: AreaKind;
  name: string;
  x: number;
  y: number;
  w: number;
  d: number;
}
export type TreeKind = 'o‘rik' | 'gilos' | 'olma' | 'nok' | 'anor' | 'shaftoli' | 'chinor' | 'atirgul';
export interface YardTree {
  kind: TreeKind;
  x: number;
  y: number;
  /** Radius of the crown and height of the grown tree. */
  r: number;
  h: number;
}
export type PipeKind = 'suv' | 'kanalizatsiya' | 'isitish' | 'elektr';
export interface YardPipe {
  kind: PipeKind;
  name: string;
  points: [number, number][];
  size: string;
}
export interface YardPoint {
  kind: 'suv-hisoblagich' | 'kuzatuv' | 'septik' | 'jo‘mrak' | 'chiroq' | 'elektr';
  name: string;
  x: number;
  y: number;
  r: number;
}
export interface YardGate {
  kind: 'darvoza' | 'eshikcha';
  /** Middle, on the street fence. */
  x: number;
  w: number;
}
export interface YardShed {
  kind: 'qozonxona' | 'ayvoncha' | 'so‘ri' | 'avto';
  name: string;
  x: number;
  y: number;
  w: number;
  d: number;
  h: number;
}
export interface Yard {
  W: number;
  D: number;
  house: { x: number; y: number; w: number; d: number };
  /** Depths of the strips outside the fence, from the fence outwards. */
  street: { garden: number; walk: number; ditch: number; road: number };
  fence: { height: number; frontHeight: number; thick: number };
  gates: YardGate[];
  areas: YardArea[];
  sheds: YardShed[];
  trees: YardTree[];
  pipes: YardPipe[];
  points: YardPoint[];
  /** Sewage goes to a tank in the yard, or to the street when the plot has no place for a tank. */
  sewage: 'septik' | 'ko‘cha';
}

export const PAVING = 60;
export const DRIVE = 3500;
const TREES: Record<TreeKind, [r: number, h: number]> = {
  'o‘rik': [1700, 4000],
  gilos: [1500, 4200],
  olma: [1600, 3600],
  nok: [1400, 4000],
  shaftoli: [1400, 3200],
  anor: [1000, 2400],
  chinor: [1700, 5000],
  atirgul: [350, 900],
};
type Rect = { x: number; y: number; w: number; d: number };
const inside = (r: Rect, x: number, y: number, more = 0) => x > r.x - more && x < r.x + r.w + more && y > r.y - more && y < r.y + r.d + more;
const hits = (a: Rect, b: Rect, more = 0) => a.x < b.x + b.w + more && b.x < a.x + a.w + more && a.y < b.y + b.d + more && b.y < a.y + a.d + more;
const near = (points: [number, number][], x: number, y: number): number =>
  Math.min(
    ...points.slice(1).map(([x2, y2], i) => {
      const [x1, y1] = points[i] as [number, number];
      const long = (x2 - x1) ** 2 + (y2 - y1) ** 2 || 1;
      const t = Math.max(0, Math.min(1, ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / long));
      return Math.hypot(x - x1 - t * (x2 - x1), y - y1 - t * (y2 - y1));
    }),
  );

export function makeYard(house: House): Yard {
  const p = placeOnPlot(house);
  const { W, D } = p;
  const put = toPlot(house);
  const home = { x: p.x, y: p.y, w: p.w, d: p.d };
  const [left, right] = [p.x, W - p.x - p.w];
  /** The wide free side of the house: the car and the shaded seat go there. */
  const onRight = right >= left;
  const side = Math.max(left, right);
  const entry = house.floors[0]?.gaps.find((g) => g.kind === 'entry');
  const [doorX, doorY] = put(entry?.x ?? house.w / 2, house.d + WALL.outer + house.porch);
  const areas: YardArea[] = [];
  const sheds: YardShed[] = [];
  const gates: YardGate[] = [];
  const points: YardPoint[] = [];
  const pipes: YardPipe[] = [];
  const area = (kind: AreaKind, name: string, x: number, y: number, w: number, d: number) => {
    if (w > 200 && d > 200) areas.push({ kind, name, x: Math.round(x), y: Math.round(y), w: Math.round(w), d: Math.round(d) });
  };
  const street = { garden: 2000, walk: 1500, ditch: 600, road: 6000 };
  area('ko‘cha-bog‘', 'Ko‘cha bog‘i', 0, D, W, street.garden);
  area('trotuar', 'Piyoda yo‘lagi', 0, D + street.garden, W, street.walk);
  area('ariq', 'Ariq', 0, D + street.garden + street.walk, W, street.ditch);
  area('yo‘l', 'Ko‘cha', 0, D + street.garden + street.walk + street.ditch, W, street.road);

  // The car: beside the house, or on a deep front court.
  const beside = side >= DRIVE + 1600;
  const gateW = 3600;
  const parks = beside || p.front >= 7000;
  const driveX = onRight ? W - DRIVE - 1000 : 1000;
  const driveTop = beside ? p.y + Math.max(0, p.d - 7000) : p.y + p.d + 1200;
  if (parks) {
    area('maydon', 'Avto yo‘l', driveX, driveTop, DRIVE, D - driveTop);
    gates.push({ kind: 'darvoza', x: driveX + DRIVE / 2, w: gateW });
    area('maydon', 'Darvoza oldi', driveX, D, DRIVE, street.garden + street.walk + street.ditch);
    if (beside) sheds.push({ kind: 'avto', name: 'Avto soyaboni', x: driveX, y: driveTop, w: DRIVE, d: 5600, h: 2700 });
  }
  // On foot: from the small gate to the entrance.
  const path = 1400;
  const straight = !house.sideways;
  const walkX = straight ? doorX : parks ? driveX + DRIVE + 900 : Math.max(1200, left / 2);
  const gateX = straight || parks || walkX ? walkX : doorX;
  gates.push({ kind: 'eshikcha', x: gateX, w: 1000 });
  area('yo‘lak', 'Ko‘chadan yo‘lak', gateX - path / 2, D, path, street.garden);
  if (straight) area('yo‘lak', 'Kirish yo‘lagi', walkX - path / 2, doorY, path, D - doorY);
  else {
    area('yo‘lak', 'Kirish yo‘lagi', walkX - path / 2, doorY - path / 2, path, D - doorY + path / 2);
    area('yo‘lak', 'Eshik oldi', walkX + path / 2, doorY - path / 2, doorX - walkX - path / 2, path);
  }
  // The blind area keeps rain away from the walls.
  const o = 1000;
  for (const [x, y, w, d] of [
    [home.x - o, home.y - o, home.w + 2 * o, o],
    [home.x - o, home.y, o, home.d],
    [home.x + home.w, home.y, o, home.d],
    [home.x - o, home.y + home.d, home.w + 2 * o, o],
  ] as const)
    area('yo‘lak', 'Otmostka', Math.max(200, x), y, Math.min(w, W - 200 - Math.max(200, x)), d);

  const back = p.back;
  // The seat under the vine, near the kitchen side.
  const seat = { w: 3400, d: 4200 };
  const seatSpace = side - o - (beside ? DRIVE + 1000 : 0);
  if (beside && seatSpace >= seat.w + 300) {
    const x = onRight ? home.x + home.w + o + (seatSpace - seat.w) / 2 : home.x - o - (seatSpace + seat.w) / 2;
    const y = driveTop + 200;
    sheds.push({ kind: 'ayvoncha', name: 'Ishkom, tok ostida', x: Math.round(x), y, ...seat, h: 2600 });
    sheds.push({ kind: 'so‘ri', name: 'So‘ri', x: Math.round(x + (seat.w - 2200) / 2), y: y + 1000, w: 2200, d: 2200, h: 450 });
    area('maydon', 'Ishkom osti', x, y, seat.w, seat.d);
  } else if (back >= 8000) {
    const x = Math.max(1500, Math.min(W - 1500 - seat.w, home.x + home.w / 2 - seat.w / 2));
    const y = home.y - o - seat.d - 300;
    sheds.push({ kind: 'ayvoncha', name: 'Ishkom, tok ostida', x: Math.round(x), y: Math.round(y), ...seat, h: 2600 });
    sheds.push({ kind: 'so‘ri', name: 'So‘ri', x: Math.round(x + (seat.w - 2200) / 2), y: Math.round(y + 1000), w: 2200, d: 2200, h: 450 });
    area('maydon', 'Ishkom osti', x, y, seat.w, seat.d);
  }
  // The boiler stands in a room of its own, away from the bedrooms: at least 5 m² of clear floor.
  const boiler = { w: 3400, d: 2700 };
  const boilerX = onRight ? W - YARD_NORM.shed - boiler.w : YARD_NORM.shed;
  const boilerY = beside ? driveTop - 1200 - boiler.d : YARD_NORM.shed;
  const boilerRect = { x: boilerX, y: Math.max(YARD_NORM.shed, Math.round(boilerY)), ...boiler };
  const hasBoiler = !hits(boilerRect, home, 2000) && !sheds.some((s) => hits(boilerRect, s, 300));
  if (hasBoiler) sheds.push({ kind: 'qozonxona', name: 'Qozonxona', ...boilerRect, h: 2700 });

  // Pipes. Bathrooms stand by the back wall, one above the other.
  const bath = house.floors[0]?.rooms.find((r) => r.use === 'bathroom');
  const bathX = bath ? bath.x + bath.w - 500 : house.w / 2;
  const out = (away: number): [number, number] => put(bathX, -WALL.outer - away);
  const [ex, ey] = put(bathX, -WALL.outer);
  const kitchen = house.floors[0]?.rooms.find((r) => r.use === 'kitchen');
  const septicFits = !house.sideways && back - YARD_NORM.dirt >= 2600;
  const sewer: [number, number][] = [[ex, ey]];
  if (septicFits) {
    const y = Math.min(back - YARD_NORM.dirt - 700, back - YARD_NORM.dirt);
    sewer.push([ex, y]);
    points.push({ kind: 'kuzatuv', name: 'Kuzatuv qudug‘i', x: ex, y: ey - 3000, r: 350 });
    points.push({ kind: 'septik', name: 'Septik, 1-kamera', x: ex, y: y - 0, r: 650 });
    points.push({ kind: 'septik', name: 'Septik, 2-kamera', x: ex - 1700, y: y - 0, r: 650 });
  } else {
    // Around the house on its free side, out to the street.
    const [bx, by] = out(Math.min(1500, (house.sideways ? right : p.back) / 2));
    const away = Math.min(1500, (side * 3) / 4);
    const lane = onRight ? home.x + home.w + away : home.x - away;
    if (house.sideways) sewer.push([bx, by], [bx, D + street.garden + street.walk / 2]);
    else sewer.push([bx, by], [lane, by], [lane, D + street.garden + street.walk / 2]);
    points.push({ kind: 'kuzatuv', name: 'Kuzatuv qudug‘i', x: sewer[1]?.[0] ?? ex, y: sewer[1]?.[1] ?? ey, r: 350 });
    const last = sewer.at(-1) as [number, number];
    points.push({ kind: 'kuzatuv', name: 'Chiqish qudug‘i', x: last[0], y: D - 1200, r: 350 });
  }
  pipes.push({ kind: 'kanalizatsiya', name: 'Kanalizatsiya', points: sewer, size: 'Ø110 mm, nishab 2 sm/m' });
  // Water comes in along the other side of the entrance, to the bathroom.
  const edge = Math.min(500, side / 3);
  const lane = onRight ? home.x + home.w + edge : home.x - edge;
  const meterY = D - 1500;
  const supply: [number, number][] = [[lane, D + street.garden + street.walk / 2], [lane, meterY]];
  if (house.sideways) supply.push([lane, put(bathX - 900, 0)[1]], put(bathX - 900, house.d + WALL.outer));
  else supply.push([lane, home.y - 500], [ex - 900, home.y - 500], [ex - 900, home.y]);
  points.push({ kind: 'suv-hisoblagich', name: 'Suv qudug‘i, hisoblagich', x: lane, y: meterY, r: 500 });
  pipes.push({ kind: 'suv', name: 'Ichimlik suvi', points: supply, size: 'PE Ø32 mm' });
  points.push({ kind: 'jo‘mrak', name: 'Bog‘ jo‘mragi', x: lane, y: home.y + home.d + 1500, r: 120 });
  if (back >= 6000 && !house.sideways) {
    points.push({ kind: 'jo‘mrak', name: 'Orqa bog‘ jo‘mragi', x: lane, y: home.y - 2500, r: 120 });
    pipes.push({ kind: 'suv', name: 'Bog‘ suvi', points: [[lane, home.y - 500], [lane, home.y - 2500]], size: 'PE Ø25 mm' });
  }
  if (hasBoiler) {
    const from: [number, number] = [onRight ? boilerRect.x : boilerRect.x + boiler.w, boilerRect.y + boiler.d / 2];
    const wall = onRight ? home.x + home.w : home.x;
    const toY = Math.max(home.y + 600, Math.min(home.y + home.d - 600, from[1]));
    const bend = (from[0] + wall) / 2;
    pipes.push({ kind: 'isitish', name: 'Isitish, borish va qaytish', points: toY === from[1] ? [from, [wall, toY]] : [from, [bend, from[1]], [bend, toY], [wall, toY]], size: '2 × Ø32 mm, issiq qatlam bilan' });
  }
  // Electricity: from the post at the gate to the hall.
  const boardX = gateX + (gateX > W / 2 ? -1 : 1) * 1300;
  points.push({ kind: 'elektr', name: 'Elektr hisoblagich', x: boardX, y: D - 300, r: 200 });
  const nearDoor: [number, number] = straight ? [boardX, home.y + home.d] : [home.x, doorY + 1200];
  pipes.push({ kind: 'elektr', name: 'Elektr kabeli', points: straight ? [[boardX, D - 300], nearDoor] : [[boardX, D - 300], [boardX, nearDoor[1]], nearDoor], size: 'kabel himoya quvurida, 0,7 m chuqurda' });
  // Lights along the way in.
  const lit = Math.max(1, Math.round((D - doorY) / 3500));
  for (let i = 0; i < lit; i++) points.push({ kind: 'chiroq', name: 'Yo‘lak chirog‘i', x: walkX - path / 2 - 350, y: Math.round(doorY + ((D - doorY) * (i + 0.5)) / lit), r: 90 });

  // What is left is green: a lawn in front, vegetables and fruit trees behind.
  const busy = () => [home, ...sheds, ...areas.filter((a) => a.y < D && !['maysa', 'bog‘', 'gulzor', 'ekin'].includes(a.kind))];
  const frontTop = home.y + home.d + o;
  const strips: [number, number][] = [];
  {
    const cuts = areas.filter((a) => a.y + a.d >= D - 10 && a.y < D && (a.kind === 'maydon' || a.kind === 'yo‘lak')).sort((a, b) => a.x - b.x);
    let at = 300;
    for (const c of cuts) {
      if (c.x - at > 600) strips.push([at, c.x]);
      at = Math.max(at, c.x + c.w);
    }
    if (W - 300 - at > 600) strips.push([at, W - 300]);
  }
  for (const [a, b] of strips) {
    const depth = D - 300 - frontTop;
    if (depth < 700) continue;
    // Flowers along the fence and along the path, grass in the middle.
    const bed = depth > 3000 ? 800 : 0;
    if (bed) area('gulzor', 'Gulzor', a, D - 300 - bed, b - a, bed);
    area('maysa', 'Maysa', a, frontTop, b - a, depth - bed);
  }
  const gardenD = home.y - o - 300;
  if (gardenD > 1500) area('bog‘', 'Mevali bog‘', 300, 300, W - 600, gardenD);
  // Beds for vegetables on the sunny edge of the garden.
  const bedsX = onRight ? 1200 : W - 1200 - 4200;
  if (gardenD > 9000)
    for (let i = 0; i < 3; i++) area('ekin', 'Sabzavot egati', bedsX, home.y - o - 2200 - i * 1700, 4200, 1200);

  const trees: YardTree[] = [];
  const allows = (x: number, y: number, r: number, kind: TreeKind) => {
    const bush = kind === 'atirgul';
    if (inside(home, x, y, bush ? 1500 : YARD_NORM.treeFromHouse)) return false;
    if (busy().some((b) => inside(b, x, y, bush ? 350 : YARD_NORM.treeFromPath + 200))) return false;
    if (!bush && sheds.some((s) => inside(s, x, y, r + 200))) return false;
    if (areas.some((a) => a.kind === 'ekin' && inside(a, x, y, bush ? 200 : 1300))) return false;
    if (bush) return true;
    if (pipes.some((q) => near(q.points, x, y) < (q.kind === 'suv' || q.kind === 'isitish' || q.kind === 'elektr' ? YARD_NORM.treeFromWater : YARD_NORM.treeFromSewer))) return false;
    if (points.some((q) => q.kind !== 'chiroq' && Math.hypot(q.x - x, q.y - y) < q.r + YARD_NORM.treeFromWater)) return false;
    return trees.every((t) => t.kind === 'atirgul' || Math.hypot(t.x - x, t.y - y) > (t.r + r) * 0.95);
  };
  const plant = (kind: TreeKind, x: number, y: number): boolean => {
    const [r, h] = TREES[kind];
    if (!allows(x, y, r, kind)) return false;
    trees.push({ kind, x: Math.round(x), y: Math.round(y), r, h });
    return true;
  };
  const fruit: TreeKind[] = ['o‘rik', 'gilos', 'olma', 'nok', 'shaftoli', 'anor'];
  let n = 0;
  const grid = (x0: number, x1: number, y0: number, y1: number, step: number) => {
    const [nx, ny] = [Math.floor((x1 - x0) / step), Math.floor((y1 - y0) / step)];
    if (nx < 0 || ny < 0) return;
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++) {
        const [x, y] = [nx ? x0 + ((x1 - x0) * i) / nx : (x0 + x1) / 2, ny ? y0 + ((y1 - y0) * j) / ny : (y0 + y1) / 2];
        if (plant(fruit[n % fruit.length] as TreeKind, x, y)) n++;
      }
  };
  if (gardenD > 1500) grid(2000, W - 2000, 2000, home.y - YARD_NORM.treeFromHouse, 3700);
  // Two trees in the front court, far from the house.
  for (const x of [1900, W - 1900, W / 2]) if (n < 40 && plant(fruit[n % fruit.length] as TreeKind, x, D - 2300)) n++;
  // Roses in the beds and in the street garden.
  for (const a of areas.filter((k) => k.kind === 'gulzor' || k.kind === 'ko‘cha-bog‘')) {
    const count = Math.floor(a.w / 1100);
    for (let i = 0; i < count; i++) {
      const x = a.x + ((i + 0.5) * a.w) / count;
      const y = a.kind === 'gulzor' ? a.y + a.d / 2 : a.y + 550;
      if (areas.every((k) => (k.kind !== 'maydon' && k.kind !== 'yo‘lak') || !inside(k, x, y, 400))) plant('atirgul', x, y);
    }
  }
  // Shade over the walk: trees at the ditch side of the street garden.
  for (let x = 2200; x < W - 1500; x += 4600)
    if (areas.every((k) => (k.kind !== 'maydon' && k.kind !== 'yo‘lak') || !inside(k, x, D + street.garden - 750, 1200)) && pipes.every((q) => near(q.points, x, D + street.garden - 750) > 1500))
      trees.push({ kind: 'chinor', x, y: D + street.garden - 750, r: TREES.chinor[0], h: TREES.chinor[1] });

  void kitchen;
  return {
    W,
    D,
    house: home,
    street,
    fence: { height: 2000, frontHeight: 2200, thick: 250 },
    gates,
    areas,
    sheds,
    trees,
    pipes,
    points,
    sewage: septicFits ? 'septik' : 'ko‘cha',
  };
}

const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
const mm2 = (list: { w: number; d: number }[]) => sum(list.map((a) => (a.w * a.d) / 1e6));
export const pipeLength = (p: YardPipe): number => sum(p.points.slice(1).map(([x, y], i) => Math.hypot(x - (p.points[i]?.[0] ?? 0), y - (p.points[i]?.[1] ?? 0)))) / 1000;

export interface YardAreas {
  plot: number;
  house: number;
  paved: number;
  /** The boiler house. */
  sheds: number;
  green: number;
  /** Part of the plot that is green. */
  share: number;
}
export function yardAreas(yard: Yard): YardAreas {
  const plot = (yard.W * yard.D) / 1e6;
  const house = (yard.house.w * yard.house.d) / 1e6;
  const own = yard.areas.filter((a) => a.y < yard.D);
  // The path crosses the blind area, that part counts once.
  const paths = own.filter((a) => a.kind === 'maydon' || a.kind === 'yo‘lak');
  const twice = sum(
    paths.flatMap((a, i) =>
      paths.slice(i + 1).map((b) => {
        const [w, d] = [Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), Math.min(a.y + a.d, b.y + b.d) - Math.max(a.y, b.y)];
        return w > 0 && d > 0 ? (w * d) / 1e6 : 0;
      }),
    ),
  );
  const paved = mm2(paths) - twice;
  const sheds = mm2(yard.sheds.filter((x) => x.kind === 'qozonxona'));
  const green = Math.max(0, plot - house - paved - sheds);
  return { plot, house, paved, sheds, green, share: green / plot };
}

export interface YardLine {
  name: string;
  value: string;
  how: string;
}
/** What the yard needs. Amounts come from the drawing; layers of the paving are usual ones. */
export function yardList(yard: Yard): YardLine[] {
  const f = (x: number, digits = 1) => formatNumber(x, digits);
  const areas = yardAreas(yard);
  const [car, foot] = [yard.areas.filter((a) => a.kind === 'maydon'), yard.areas.filter((a) => a.kind === 'yo‘lak')].map(mm2) as [number, number];
  const gateW = sum(yard.gates.map((g) => g.w)) / 1000;
  const fence = (2 * (yard.W + yard.D)) / 1000 - gateW;
  const wall = ((2 * yard.D + yard.W) / 1000) * (yard.fence.height / 1000) + (yard.W / 1000 - gateW) * (yard.fence.frontHeight / 1000);
  const pipe = (kind: PipeKind) => sum(yard.pipes.filter((p) => p.kind === kind).map(pipeLength));
  const trees = yard.trees.filter((t) => t.kind !== 'atirgul' && t.kind !== 'chinor');
  const dug = sum(yard.pipes.filter((p) => p.kind !== 'elektr').map((p) => pipeLength(p) * 0.6 * 1));
  return [
    { name: 'Unumdor tuproqni olib qo‘yish, 20 sm', value: `${f((areas.house + areas.paved) * 0.2)} m³`, how: 'Uy va yo‘laklar ostidan, keyin bog‘ga qaytadi' },
    { name: 'Avto yo‘l va maydon plitkasi', value: `${f(car)} m²`, how: 'Shag‘al 20 sm, qum 5 sm, plitka 6 sm' },
    { name: 'Yo‘lak va otmostka plitkasi', value: `${f(foot)} m²`, how: 'Shag‘al 10 sm, qum 5 sm, plitka 6 sm' },
    { name: 'Shag‘al', value: `${f(car * 0.2 + foot * 0.1)} m³`, how: 'Zichlangan holda' },
    { name: 'Devor (hovli atrofi)', value: `${f(fence)} m`, how: `Balandligi ${f(yard.fence.height / 1000)} m, ko‘cha tomonda ${f(yard.fence.frontHeight / 1000)} m` },
    { name: 'Devor yuzi, bir tomoni', value: `${f(wall)} m²`, how: 'Uzunligi × balandligi' },
    ...yard.gates.map((g) => ({ name: g.kind === 'darvoza' ? 'Darvoza' : 'Kichik eshik', value: `${f(g.w / 1000)} × 2,2 m`, how: '1 dona' })),
    { name: 'Suv quvuri', value: `${f(pipe('suv'))} m`, how: 'Ko‘chadan uygacha va bog‘ jo‘mraklarigacha' },
    { name: 'Kanalizatsiya quvuri Ø110', value: `${f(pipe('kanalizatsiya'))} m`, how: yard.sewage === 'septik' ? 'Hammomdan septikkacha' : 'Hammomdan ko‘cha tarmog‘igacha' },
    ...(pipe('isitish') ? [{ name: 'Isitish quvuri', value: `${f(pipe('isitish') * 2)} m`, how: 'Borish va qaytish, qozonxonadan uygacha' }] : []),
    { name: 'Elektr kabeli', value: `${f(pipe('elektr'))} m`, how: 'Hisoblagichdan uygacha' },
    { name: 'Quvur xandag‘i', value: `${f(dug)} m³`, how: 'Eni 0,6 m, chuqurligi 1 m deb' },
    { name: 'Mevali daraxt', value: `${trees.length} dona`, how: [...new Set(trees.map((t) => t.kind))].map((k) => `${k} ${trees.filter((t) => t.kind === k).length}`).join(', ') },
    { name: 'Ko‘cha daraxti va atirgul', value: `${yard.trees.filter((t) => t.kind === 'chinor').length} va ${yard.trees.filter((t) => t.kind === 'atirgul').length} dona`, how: 'Ko‘cha bog‘i va gulzorlar' },
    { name: 'Maysa', value: `${f(mm2(yard.areas.filter((a) => a.kind === 'maysa')))} m²`, how: 'Uy oldida' },
  ];
}

export interface YardRule {
  rule: string;
  norm: string;
  here: string;
  clause: string;
  fits: boolean;
}
export function yardRules(house: House, yard: Yard): YardRule[] {
  const f = (mm: number) => `${formatNumber(mm / 1000, 1)} m`;
  const h = yard.house;
  const border = Math.min(h.x, h.y, yard.W - h.x - h.w);
  const boiler = yard.sheds.find((s) => s.kind === 'qozonxona');
  const own = yard.trees.filter((t) => t.y < yard.D && t.kind !== 'atirgul');
  const toHouse = (x: number, y: number) => Math.hypot(Math.max(h.x - x, 0, x - h.x - h.w), Math.max(h.y - y, 0, y - h.y - h.d));
  const share = yardAreas(yard).share;
  const septic = yard.points.filter((p) => p.kind === 'septik');
  const list: YardRule[] = [
    { rule: 'Uy devoridan qo‘shni chegarasigacha', norm: 'kamida 3,0 m', here: f(border), clause: '100-band', fits: border >= YARD_NORM.house },
    { rule: 'Ko‘kalam joy', norm: 'yerning kamida 30 foizi', here: `${formatNumber(share * 100, 0)} foiz`, clause: '96-band', fits: share >= YARD_NORM.green },
  ];
  if (boiler) {
    const d = Math.min(boiler.x, yard.W - boiler.x - boiler.w, boiler.y);
    list.push({ rule: 'Qozonxonadan qo‘shni chegarasigacha', norm: 'kamida 1,0 m', here: f(d), clause: '100-band', fits: d >= YARD_NORM.shed });
  }
  if (own.length) {
    const d = Math.min(...own.map((t) => toHouse(t.x, t.y)));
    const n = Math.min(...own.map((t) => Math.min(t.x, t.y, yard.W - t.x)));
    list.push({ rule: 'Daraxtdan uy devorigacha', norm: 'kamida 5,0 m', here: f(d), clause: '485-band', fits: d >= YARD_NORM.treeFromHouse });
    list.push({ rule: 'Daraxtdan qo‘shni chegarasigacha', norm: '1,0 dan 3,0 m gacha', here: `kamida ${f(n)}`, clause: '96-band', fits: n >= YARD_NORM.treeFromNeighbour });
  }
  if (septic.length) {
    const d = Math.min(...septic.map((s) => toHouse(s.x, s.y) - s.r));
    list.push({ rule: 'Septikdan uygacha', norm: 'hovli hojatxonasi uchun 10 m', here: f(d), clause: '80-band', fits: d >= YARD_NORM.dirt });
  }
  void house;
  return list;
}
