/**
 * The yard around the house, from the street to the far end: gate, drive, paths, trees, garden, boiler room, water and
 * sewage. Millimetres on the plot: (0, 0) is the far left corner, y grows towards the street. The drawings, the 3D
 * pictures and the list of materials all read this one model.
 */
import { entryFace, footprint } from './house-shape.js';
import { formatNumber } from './format.js';
import { WALL, type House } from './house-maker.js';
import type { CarBody, CarColour } from './car-shape.js';
import { APRON, THINGS, YARD_EXTRAS, isBuilding, isExtra, sized, type Building, type ThingKind, type YardExtra } from './yard-things.js';
import { placeOnPlot, plotOutline, toPlot } from './drawing.js';
import { FENCES, GATES, fenceWish, gateWish, isMasonry, POST_STEP, type FenceId, type GateId } from './fence-look.js';
import { cornersOf, edgesOf, groundOf, isOwnShape, onPlotPart, rectInside, streetEdge, type Corner, type PlotEdge } from './plot-shape.js';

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
  /** Clause 657: a house for one or two animals or birds, from the nearest home. */
  animals: 15_000,
} as const;

export type AreaKind = 'yo‘l' | 'trotuar' | 'ariq' | 'ko‘cha-bog‘' | 'maydon' | 'yo‘lak' | 'maysa' | 'gulzor' | 'ekin' | 'bog‘';
export interface YardArea {
  kind: AreaKind;
  name: string;
  x: number;
  y: number;
  w: number;
  d: number;
  /** What of it lies on the plot, where the plot is not a rectangle. */
  poly?: Corner[];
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
  h: number;
  style: GateId;
  colour: string;
  roof: boolean;
  lamps: boolean;
}
/** The fence along one side of the plot. */
export interface FenceRun extends PlotEdge {
  kind: FenceId;
  height: number;
  colour: string;
  thick: number;
}
export interface YardShed {
  kind: 'qozonxona' | 'ayvoncha' | 'so‘ri' | 'avto' | Building;
  name: string;
  x: number;
  y: number;
  w: number;
  d: number;
  h: number;
}
/** A smaller thing on the ground; w and d are its place as it stands, turned already. */
export interface YardPiece {
  kind: YardExtra;
  name: string;
  x: number;
  y: number;
  w: number;
  d: number;
  h: number;
  /** Degrees on the plan; at 0 it looks to the street. */
  turn: number;
}
/** A car by its middle, its nose to the street. */
export interface YardCar {
  body: CarBody;
  colour: CarColour;
  x: number;
  y: number;
  place: 'garaj' | 'soyabon' | 'ochiq joy' | 'avto yo‘l';
}
export interface Yard {
  W: number;
  D: number;
  house: { x: number; y: number; w: number; d: number };
  /** The house with its veranda, corner after corner. */
  outline: [number, number][];
  /** Ground under the house and its veranda, mm²: less than its rectangle where there is a notch. */
  built: number;
  /** Depths of the strips outside the fence, from the fence outwards. */
  street: { garden: number; walk: number; ditch: number; road: number };
  fence: { height: number; frontHeight: number; thick: number; runs: FenceRun[]; /** Width of the pillars beside a gate. */ pillar: number };
  /** The plot, corner after corner. */
  corners: Corner[];
  /** From where to where it touches the street. */
  front: [number, number];
  gates: YardGate[];
  areas: YardArea[];
  sheds: YardShed[];
  extras: YardPiece[];
  cars: YardCar[];
  /** Cars that have no place inside the plot. */
  carsOut: number;
  trees: YardTree[];
  pipes: YardPipe[];
  points: YardPoint[];
  /** Sewage goes to a tank in the yard, or to the street when the plot has no place for a tank. */
  sewage: 'septik' | 'ko‘cha';
  /** What was asked for and has no place on this plot. */
  left: ThingKind[];
  /** What can be moved, where it stands now. */
  spots: { kind: ThingKind; x: number; y: number; w: number; d: number }[];
}

export const PAVING = 60;
export const DRIVE = 3500;
/** The canopy over one car. */
const CANOPY = 5600;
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
const apart = (a: Rect, b: Rect) => Math.hypot(Math.max(a.x - b.x - b.w, b.x - a.x - a.w, 0), Math.max(a.y - b.y - b.d, b.y - a.y - a.d, 0));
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
  const corners = cornersOf(house.input);
  const own = isOwnShape(house.input);
  const [s0, s1] = streetEdge(corners);
  const onPlot = (r: Rect, away = 0) => !own || rectInside(corners, r, away);
  const put = toPlot(house);
  const home = { x: p.x, y: p.y, w: p.w, d: p.d };
  const [left, right] = [p.x, W - p.x - p.w];
  /** The wide free side of the house: the car and the shaded seat go there. */
  const wish = house.input.yard;
  const asked = (kind: ThingKind) => wish?.things?.[kind];
  /** Wanted: said so, or usual and not refused. */
  const wants = (kind: ThingKind) => (asked(kind) === undefined ? THINGS[kind].auto : asked(kind) !== false);
  const placeOf = (kind: ThingKind) => {
    const a = asked(kind);
    return a && a.x !== undefined && a.y !== undefined ? { x: a.x, y: a.y } : null;
  };
  const leftOut: ThingKind[] = [];
  const spots: Yard['spots'] = [];
  // A house across the plot has its entrance on the left: the car comes from there too.
  const entrance = wish?.entrance;
  const look = gateWish(entrance);
  const runs = edgesOf(corners).map((e): FenceRun => {
    const f = fenceWish(wish?.fence, e.street ? 'old' : e.side);
    return { ...e, ...f, thick: FENCES.find((x) => x.id === f.kind)!.thick };
  });
  const frontRun = runs.find((r) => r.street) ?? runs[0]!;
  const pillar = isMasonry(frontRun.kind) ? 420 : 200;
  const gateW = look.w;
  const edgeOfGate = gateW / 2 + pillar;
  /** Where the customer has put the gate; the drive goes straight in from it. */
  const gateAt = entrance?.at === undefined ? null : Math.round(Math.max(s0 + edgeOfGate, Math.min(s1 - edgeOfGate, entrance.at)));
  const onRight = gateAt !== null ? gateAt > home.x + home.w / 2 : house.sideways ? false : wish?.gate ? wish.gate === 'ong' : right >= left;
  const entry = house.floors[0]?.gaps.find((g) => g.kind === 'entry');
  const [doorX, doorY] = put(entry?.x ?? house.w / 2, entryFace(house) + house.porch);
  const areas: YardArea[] = [];
  const sheds: YardShed[] = [];
  const extras: YardPiece[] = [];
  const gates: YardGate[] = [];
  const points: YardPoint[] = [];
  const pipes: YardPipe[] = [];
  const area = (kind: AreaKind, name: string, x: number, y: number, w: number, d: number) => {
    if (w > 200 && d > 200) areas.push({ kind, name, x: Math.round(x), y: Math.round(y), w: Math.round(w), d: Math.round(d) });
  };
  const street = { garden: 2000, walk: 1500, ditch: 600, road: 6000 };
  area('ko‘cha-bog‘', 'Ko‘cha bog‘i', s0, D, s1 - s0, street.garden);
  area('trotuar', 'Piyoda yo‘lagi', s0, D + street.garden, s1 - s0, street.walk);
  area('ariq', 'Ariq', s0, D + street.garden + street.walk, s1 - s0, street.ditch);
  area('yo‘l', 'Ko‘cha', s0, D + street.garden + street.walk + street.ditch, s1 - s0, street.road);

  // The car: beside the house, or on a deep front court.
  const driveX = gateAt !== null ? gateAt - DRIVE / 2 : onRight ? s1 - DRIVE - 1000 : s0 + 1000;
  const beside = onRight ? driveX >= home.x + home.w + 600 : driveX + DRIVE + 600 <= home.x;
  /** How far into the plot a straight way from the gate can go. */
  let reach = 0;
  if (own) while (reach < D - 500 && !onPlot({ x: driveX, y: reach, w: DRIVE, d: D - reach })) reach += 250;
  const parks = (beside || p.front >= 7000 || (gateAt !== null && p.front >= 1500)) && D - reach >= 1500;
  const straight = !house.sideways;
  const path = 1400;
  // The garage stands at the end of the drive, so it can only be moved along it.
  let garage: (Rect & { h: number }) | null = null;
  if (wants('garaj')) {
    const { w, d } = sized('garaj', asked('garaj') || undefined);
    const x = onRight ? driveX + DRIVE - w : driveX;
    const wanted = placeOf('garaj')?.y ?? (beside ? home.y + Math.max(0, home.d - d) : home.y + home.d + 1200);
    const ok = (y: number) => {
      const r = { x, y, w, d };
      if (y < YARD_NORM.shed || y + d > D - 1000 || hits(r, home, straight ? 0 : 3000) || !onPlot(r)) return false;
      if (!beside && y < home.y + home.d) return false;
      return !straight || !hits(r, { x: doorX - path / 2, y: doorY, w: path, d: D - doorY }, 200);
    };
    let best: number | null = null;
    if (parks) for (let y = 1000; y <= D - d; y += 250) if (ok(y) && (best === null || Math.abs(y - wanted) < Math.abs(best - wanted))) best = y;
    if (parks && ok(wanted)) best = wanted;
    if (best === null) leftOut.push('garaj');
    else garage = { x, y: Math.round(best), w, d, h: THINGS.garaj.h };
  }
  const carW = garage ? garage.w : DRIVE;
  const canopyY = Math.max(1000, Math.min(D - CANOPY - 1000, placeOf('avto')?.y ?? home.y + Math.max(0, home.d - 7000)));
  const covered = !garage && beside && wants('avto') && onPlot({ x: driveX, y: canopyY, w: DRIVE, d: D - canopyY });
  const driveTop = garage ? garage.y + garage.d : Math.max(reach ? reach + 500 : 0, beside ? (covered ? canopyY : home.y + Math.max(0, home.d - 7000)) : Math.min(D - 300, home.y + home.d + 1200));
  if (parks) {
    area('maydon', 'Avto yo‘l', driveX, driveTop, DRIVE, D - driveTop);
    gates.push({ kind: 'darvoza', x: driveX + DRIVE / 2, w: gateW, h: look.h, style: look.style, colour: look.colour, roof: look.roof, lamps: look.lamps });
    area('maydon', 'Darvoza oldi', driveX, D, DRIVE, street.garden + street.walk + street.ditch);
    if (garage) sheds.push({ kind: 'garaj', name: 'Garaj', ...garage });
    else if (covered) sheds.push({ kind: 'avto', name: 'Avto soyaboni', x: driveX, y: driveTop, w: DRIVE, d: CANOPY, h: 2700 });
  }
  if (!garage && asked('avto') && !(parks && covered)) leftOut.push('avto');
  if (asked('avtojoy')) {
    // An open place for one more car, beside the drive at the gate.
    const { w, d } = THINGS.avtojoy;
    const r = { x: onRight ? driveX - w : driveX + DRIVE, y: D - d, w, d };
    const foot = straight ? { x: doorX - path / 2, y: doorY, w: path, d: D - doorY } : { x: driveX + DRIVE, y: 0, w: path + 900, d: D };
    if (parks && onPlot(r) && !hits(r, home, 1000) && !hits(r, foot, 200) && !sheds.some((s) => hits(r, s, 300))) area('maydon', 'Mashina joyi', r.x, r.y, r.w, r.d);
    else leftOut.push('avtojoy');
  }
  // On foot: from the small gate to the entrance.
  const walkX = straight ? doorX : parks ? driveX + (garage && garage.y + garage.d > doorY - path ? carW : DRIVE) + 900 : Math.max(1200, left / 2);
  // The small gate stands before the door, or where the customer has put it, and never in the large one.
  const half = look.wicketW / 2 + pillar;
  const gateX = (() => {
    const want = Math.max(s0 + half, Math.min(s1 - half, entrance?.wicketAt ?? walkX));
    const gate = gates[0];
    if (!gate) return Math.round(want);
    const least = gateW / 2 + pillar + look.wicketW / 2;
    const away = want - gate.x;
    // One pillar between them, or two with a wall in the middle.
    if (Math.abs(away) >= least + pillar) return Math.round(want);
    const sides = (away < 0 ? [-1, 1] : [1, -1]).map((k) => gate.x + k * least).filter((x) => x >= s0 + half - 1 && x <= s1 - half + 1);
    return Math.round(sides[0] ?? want);
  })();
  gates.push({ kind: 'eshikcha', x: gateX, w: look.wicketW, h: Math.min(look.h, 2400), style: look.style === 'surma' ? 'temir' : look.style, colour: look.colour, roof: false, lamps: look.lamps });
  area('yo‘lak', 'Ko‘chadan yo‘lak', gateX - path / 2, D, path, street.garden);
  const bent = Math.abs(gateX - walkX) > 50;
  if (straight && !bent) area('yo‘lak', 'Kirish yo‘lagi', walkX - path / 2, doorY, path, D - doorY);
  else if (bent) {
    // Out of the gate, across the front court and to the door.
    const turn = straight ? Math.min(doorY + 900, D - path - 300) : doorY - path / 2;
    area('yo‘lak', 'Kirish yo‘lagi', gateX - path / 2, turn, path, D - turn);
    const to = straight ? walkX : doorX;
    const [a, b] = [Math.min(gateX + path / 2, to - path / 2), Math.max(gateX - path / 2, to + path / 2)];
    area('yo‘lak', 'Eshik oldi', gateX < to ? gateX + path / 2 : a, turn, gateX < to ? b - gateX - path / 2 : gateX - path / 2 - a, path);
    if (straight) area('yo‘lak', 'Eshik oldi', walkX - path / 2, doorY, path, turn - doorY);
  } else {
    area('yo‘lak', 'Kirish yo‘lagi', walkX - path / 2, doorY - path / 2, path, D - doorY + path / 2);
    area('yo‘lak', 'Eshik oldi', walkX + path / 2, doorY - path / 2, doorX - walkX - path / 2, path);
  }
  // The blind area keeps rain away from the walls.
  const o = APRON.width;
  for (const [x, y, w, d] of [
    [home.x - o, home.y - o, home.w + 2 * o, o],
    [home.x - o, home.y, o, home.d],
    [home.x + home.w, home.y, o, home.d],
    [home.x - o, home.y + home.d, home.w + 2 * o, o],
  ] as const) {
    // On a narrow plot it ends at the fence.
    const [x0, y0] = [Math.max(200, x), Math.max(200, y)];
    area('yo‘lak', 'Otmostka', x0, y0, Math.min(x + w, W - 200) - x0, Math.min(y + d, D) - y0);
  }

  // The free place inside the outline of the house is a small paved court.
  for (const n of house.notches) {
    const [[ax, ay], [bx, by]] = [put(n.x1, n.y1 ?? -WALL.outer), put(n.x2, n.y2)];
    area('maydon', 'Ichki hovlicha', Math.min(ax, bx), Math.min(ay, by), Math.abs(bx - ax), Math.abs(by - ay));
  }
  const back = p.back;
  // The seat under the vine, near the kitchen side.
  const seat = { w: THINGS.ishkom.w, d: THINGS.ishkom.d };
  const putSeat = (x: number, y: number) => {
    sheds.push({ kind: 'ayvoncha', name: 'Ishkom, tok ostida', x: Math.round(x), y: Math.round(y), ...seat, h: 2600 });
    sheds.push({ kind: 'so‘ri', name: 'So‘ri', x: Math.round(x + (seat.w - 2200) / 2), y: Math.round(y + 1000), w: 2200, d: 2200, h: 450 });
    area('maydon', 'Ishkom osti', x, y, seat.w, seat.d);
  };
  const side = onRight ? right : left;
  const seatSpace = side - o - (beside ? carW + 1000 : 0);
  if (wants('ishkom') && !placeOf('ishkom')) {
    const at = { x: onRight ? home.x + home.w + o + (seatSpace - seat.w) / 2 : home.x - o - (seatSpace + seat.w) / 2, y: Math.min(driveTop + 200, D - seat.d - 1500) };
    const deep = { x: Math.max(1500, Math.min(W - 1500 - seat.w, home.x + home.w / 2 - seat.w / 2)), y: home.y - o - seat.d - 300 };
    const clear = (q: { x: number; y: number }) => (gateAt === null && !own) || !areas.some((a) => a.y < D && a.name !== 'Otmostka' && hits({ ...q, ...seat }, a, 100));
    if (own || !clear(at)) {
      const q = [at, deep].find((k) => onPlot({ ...k, ...seat }, 500) && clear(k) && !hits({ ...k, ...seat }, home, o));
      if (q) putSeat(q.x, q.y);
      else if (asked('ishkom')) leftOut.push('ishkom');
    } else if (beside && seatSpace >= seat.w + 300) putSeat(onRight ? home.x + home.w + o + (seatSpace - seat.w) / 2 : home.x - o - (seatSpace + seat.w) / 2, Math.min(driveTop + 200, D - seat.d - 1500));
    else if (back >= 8000) putSeat(Math.max(1500, Math.min(W - 1500 - seat.w, home.x + home.w / 2 - seat.w / 2)), home.y - o - seat.d - 300);
    else if (asked('ishkom')) leftOut.push('ishkom');
  }

  /** A pipe along the house goes straight to the street, or on a plot of another shape round its corner first. */
  const toStreet = (x: number): { x: number; turn: number | null } => {
    const low = home.y + home.d;
    if (onPlot({ x: x - 100, y: low, w: 200, d: D - low })) return { x, turn: null };
    for (let turn = low + 600; turn < D - 600; turn += 400) {
      if (!onPlot({ x: x - 100, y: low, w: 200, d: turn - low + 100 })) break;
      let best: number | null = null;
      for (let k = s0 + 700; k <= s1 - 700; k += 200)
        if ((best === null || Math.abs(k - x) < Math.abs(best - x)) && onPlot({ x: Math.min(k, x) - 100, y: turn - 100, w: Math.abs(k - x) + 200, d: 200 }) && onPlot({ x: k - 100, y: turn - 100, w: 200, d: D - turn + 100 })) best = k;
      if (best !== null) return { x: best, turn };
    }
    return { x: gateX, turn: low + 600 };
  };
  // Nothing lies under a garage: with one the pipes go along the other side of the house.
  const pipeRight = garage && straight ? !onRight : onRight;
  const pipeSide = pipeRight ? right : left;
  // Pipes. Bathrooms stand by the back wall, one above the other.
  const bath = house.floors[0]?.rooms.find((r) => r.use === 'bathroom');
  const bathX = bath ? bath.x + bath.w - 500 : house.w / 2;
  const out = (away: number): [number, number] => put(bathX, -WALL.outer - away);
  const [ex, ey] = put(bathX, -WALL.outer);
  const septicFits = !house.sideways && back - YARD_NORM.dirt >= 2600 && onPlot({ x: ex - 2700, y: back - YARD_NORM.dirt - 1700, w: 3700, d: YARD_NORM.dirt + 1700 });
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
    const away = Math.min(1500, (pipeSide * 3) / 4);
    const lane = pipeRight ? home.x + home.w + away : home.x - away;
    if (house.sideways) sewer.push([bx, by], [bx, D + street.garden + street.walk / 2]);
    else {
      const way = toStreet(lane);
      sewer.push([bx, by], [lane, by], ...(way.turn === null ? [] : ([[lane, way.turn], [way.x, way.turn]] as [number, number][])), [way.x, D + street.garden + street.walk / 2]);
    }
    points.push({ kind: 'kuzatuv', name: 'Kuzatuv qudug‘i', x: sewer[1]?.[0] ?? ex, y: sewer[1]?.[1] ?? ey, r: 350 });
    const last = sewer.at(-1) as [number, number];
    points.push({ kind: 'kuzatuv', name: 'Chiqish qudug‘i', x: last[0], y: D - 1200, r: 350 });
  }
  pipes.push({ kind: 'kanalizatsiya', name: 'Kanalizatsiya', points: sewer, size: 'Ø110 mm, nishab 2 sm/m' });
  // Water comes in along the other side of the entrance, to the bathroom.
  const edge = Math.min(500, pipeSide / 3);
  const lane = pipeRight ? home.x + home.w + edge : home.x - edge;
  const meterY = D - 1500;
  const way = toStreet(lane);
  const supply: [number, number][] = [[way.x, D + street.garden + street.walk / 2], [way.x, meterY], ...(way.turn === null ? [] : ([[way.x, way.turn + 300], [lane, way.turn + 300]] as [number, number][]))];
  if (house.sideways) supply.push([lane, put(bathX - 900, 0)[1]], put(bathX - 900, house.d + WALL.outer));
  else supply.push([lane, home.y - 500], [ex - 900, home.y - 500], [ex - 900, home.y]);
  points.push({ kind: 'suv-hisoblagich', name: 'Suv qudug‘i, hisoblagich', x: way.x, y: meterY, r: 500 });
  pipes.push({ kind: 'suv', name: 'Ichimlik suvi', points: supply, size: 'PE Ø32 mm' });
  points.push({ kind: 'jo‘mrak', name: 'Bog‘ jo‘mragi', x: lane, y: home.y + home.d + 1500, r: 120 });
  if (back >= 6000 && !house.sideways) {
    points.push({ kind: 'jo‘mrak', name: 'Orqa bog‘ jo‘mragi', x: lane, y: home.y - 2500, r: 120 });
    pipes.push({ kind: 'suv', name: 'Bog‘ suvi', points: [[lane, home.y - 500], [lane, home.y - 2500]], size: 'PE Ø25 mm' });
  }
  /** Whether a thing can stand there: on the plot, off the house, other things, ways and pipes. */
  const free = (r: Rect, away: number): boolean => {
    if (!onPlot(r, YARD_NORM.shed)) return false;
    if (r.x < YARD_NORM.shed || r.y < YARD_NORM.shed || r.x + r.w > W - YARD_NORM.shed || r.y + r.d > D - YARD_NORM.shed) return false;
    if (hits(r, home, away) || sheds.some((s) => hits(r, s, 700)) || extras.some((s) => hits(r, s, 400))) return false;
    if (areas.some((a) => a.y < D && hits(r, a, a.kind === 'ekin' ? 500 : 100))) return false;
    if (points.some((q) => inside(r, q.x, q.y, q.r + 300))) return false;
    return pipes.every((q) =>
      q.points.slice(1).every(([x2, y2], i) => {
        const [x1, y1] = q.points[i] as [number, number];
        return !hits(r, { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), d: Math.abs(y2 - y1) }, 400);
      }),
    );
  };
  const turnOf = (kind: ThingKind) => (isExtra(kind) && (asked(kind) || {}).turn) || 0;
  /** Its size as it stands: turned by a quarter its sides change. */
  const placed = (kind: ThingKind) => {
    const { w, d } = sized(kind, asked(kind) || undefined);
    return turnOf(kind) % 180 ? { w: d, d: w } : { w, d };
  };
  /** The free place nearest to the wanted one. Houses for animals look for the distance of the norm first. */
  const settle = (kind: ThingKind, wanted: { x: number; y: number }, exact: boolean): Rect | null => {
    const { w, d } = placed(kind);
    const { away } = THINGS[kind];
    const animals = kind === 'molxona' || kind === 'tovuqxona';
    const first = { x: Math.round(wanted.x), y: Math.round(wanted.y), w, d };
    if (exact && free(first, away)) return first;
    const step = Math.max(500, Math.round(Math.max(W, D) / 60 / 250) * 250);
    let best: { r: Rect; cost: number } | null = null;
    for (let y = YARD_NORM.shed; y + d <= D - YARD_NORM.shed; y += step)
      for (let x = YARD_NORM.shed; x + w <= W - YARD_NORM.shed; x += step) {
        const r = { x, y, w, d };
        const cost = Math.hypot(x - first.x, y - first.y) + (animals && !exact ? Math.max(0, YARD_NORM.animals - apart(r, home)) * 4 : 0);
        if ((!best || cost < best.cost) && free(r, away)) best = { r, cost };
      }
    return best?.r ?? null;
  };
  // The boiler stands in a room of its own, away from the bedrooms: at least 5 m² of clear floor.
  const boiler = { w: THINGS.qozonxona.w, d: THINGS.qozonxona.d };
  if (wants('qozonxona')) {
    const at = placeOf('qozonxona');
    let r: Rect | null;
    if (at) r = settle('qozonxona', at, true);
    else {
      r = { x: onRight ? W - YARD_NORM.shed - boiler.w : YARD_NORM.shed, y: Math.max(YARD_NORM.shed, Math.round(garage ? Math.min(garage.y, home.y) - 1200 - boiler.d : beside ? driveTop - 1200 - boiler.d : YARD_NORM.shed)), ...boiler };
      const spot = r;
      if (!onPlot(spot, 500) || hits(spot, home, 2000) || sheds.some((s) => hits(spot, s, 300))) r = null;
    }
    if (r) {
      sheds.push({ kind: 'qozonxona', name: 'Qozonxona', ...r, h: 2700 });
      const size = '2 × Ø32 mm, issiq qatlam bilan';
      const name = 'Isitish, borish va qaytish';
      const [cx, cy] = [r.x + r.w / 2, r.y + r.d / 2];
      if (cx > home.x + 600 && cx < home.x + home.w - 600) pipes.push({ kind: 'isitish', name, points: r.y < home.y ? [[cx, r.y + r.d], [cx, home.y]] : [[cx, r.y], [cx, home.y + home.d]], size });
      else {
        const toRight = cx > home.x + home.w / 2;
        const from: [number, number] = [toRight ? r.x : r.x + r.w, cy];
        const wall = toRight ? home.x + home.w : home.x;
        const toY = Math.max(home.y + 600, Math.min(home.y + home.d - 600, cy));
        // From behind the house the pipe comes round the corner, not under the wall.
        const bend = toRight ? Math.max(wall + 300, (from[0] + wall) / 2) : Math.min(wall - 300, (from[0] + wall) / 2);
        pipes.push({ kind: 'isitish', name, points: toY === cy ? [from, [wall, toY]] : [from, [bend, cy], [bend, toY], [wall, toY]], size });
      }
    } else if (asked('qozonxona')) leftOut.push('qozonxona');
  }
  // Where the rest goes when the customer has not said: the kitchen by the house, animals in the far corner.
  const far = onRight ? 1000 : W - 1000;
  const from = (x: number, w: number) => (onRight ? x : x - w);
  const usual = (kind: ThingKind): { x: number; y: number } => {
    const { w, d } = placed(kind);
    if (kind === 'oshxona') return { x: from(far, w), y: home.y - o - 1700 - d };
    if (kind === 'tandir') return { x: from(far + (onRight ? 6500 : -6500), w), y: home.y - o - 2500 - d };
    if (kind === 'hovuz') return { x: W / 2 - w / 2, y: home.y - 5000 - d };
    if (kind === 'molxona') return { x: from(far, w), y: 1000 };
    const front = home.y + home.d + o + 500;
    if (kind === 'chiqindi') return { x: onRight ? driveX - w - 300 : driveX + DRIVE + 300, y: D - 1100 - d };
    if (kind === 'velosiped' || kind === 'skameyka') return { x: doorX + (onRight ? -1100 - w : 1100), y: front };
    if (kind === 'favvora') return { x: doorX + (onRight ? -2200 - w : 2200), y: (front + D - 1500 - d) / 2 };
    if (kind === 'stol' || kind === 'belanchak' || kind === 'gamak') return { x: from(far + (onRight ? 200 : -200), w), y: front + 300 };
    if (kind === 'itxona') return { x: from(far, w), y: D - 1500 - d };
    if (kind === 'suvbak' || kind === 'issiqxona') return { x: onRight ? 1000 : W - 1000 - w, y: 1000 };
    if (isExtra(kind)) return { x: W / 2 - w / 2, y: home.y - o - 1500 - d };
    if (kind === 'tovuqxona') return { x: from(far + (onRight ? 6000 : -6000), w), y: 1000 };
    return { x: onRight ? 1200 : W - 1200 - w, y: home.y - o - 1000 - d };
  };
  const bed = (r: { x: number; y: number }) => {
    for (let i = 0; i < 3; i++) area('ekin', 'Sabzavot egati', r.x, r.y + 3400 - i * 1700, 4200, 1200);
  };
  const rest = (['ishkom', 'hovuz', 'oshxona', 'tandir', 'molxona', 'tovuqxona', 'ekin', ...YARD_EXTRAS] as const).filter((k) => (k === 'ishkom' ? placeOf(k) : k === 'ekin' ? asked(k) : wants(k)));
  for (const kind of [...rest].sort((a, b) => Number(!placeOf(a)) - Number(!placeOf(b)))) {
    const at = placeOf(kind);
    const r = settle(kind, at ?? usual(kind), at !== null);
    if (!r) {
      leftOut.push(kind);
      continue;
    }
    if (kind === 'ishkom') putSeat(r.x, r.y);
    else if (kind === 'ekin') bed(r);
    else if (isExtra(kind)) extras.push({ kind, name: THINGS[kind].name, ...r, h: THINGS[kind].h, turn: turnOf(kind) });
    else sheds.push({ kind, name: THINGS[kind].name, ...r, h: THINGS[kind].h });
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
  const busy = () => [home, ...sheds, ...extras, ...areas.filter((a) => a.y < D && !['maysa', 'bog‘', 'gulzor', 'ekin'].includes(a.kind))];
  const frontTop = home.y + home.d + o;
  // Paving before the doors and around the pool.
  for (const s of [...sheds]) {
    if (s.kind === 'hovuz') for (const [x, y, w, d] of [[s.x - 700, s.y - 700, s.w + 1400, 700], [s.x - 700, s.y + s.d, s.w + 1400, 700], [s.x - 700, s.y, 700, s.d], [s.x + s.w, s.y, 700, s.d]] as const) area('yo‘lak', 'Hovuz cheti', x, y, w, d);
    else if (isBuilding(s.kind) && s.kind !== 'garaj') {
      const r = { x: s.x, y: s.y + s.d, w: s.w, d: 1200 };
      if (r.y + r.d < D - 300 && onPlot(r) && !hits(r, home) && !sheds.some((k) => k !== s && hits(r, k)) && !areas.some((a) => a.y < D && hits(r, a))) area('yo‘lak', `${s.name} oldi`, r.x, r.y, r.w, r.d);
    }
  }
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
    const flowers = depth > 3000 && wants('gul') ? 800 : 0;
    if (flowers) area('gulzor', 'Gulzor', a, D - 300 - flowers, b - a, flowers);
    area('maysa', 'Maysa', a, frontTop, b - a, depth - flowers);
  }
  const gardenD = home.y - o - 300;
  if (gardenD > 1500) area(wants('bog') ? 'bog‘' : 'maysa', wants('bog') ? 'Mevali bog‘' : 'Orqa hovli maysasi', 300, 300, W - 600, gardenD);
  // Beds for vegetables on the sunny edge of the garden.
  if (gardenD > 9000 && asked('ekin') === undefined) {
    const block = { ...usual('ekin'), w: THINGS.ekin.w, d: THINGS.ekin.d };
    if (onPlot(block, 500) && ![...sheds, ...extras].some((s) => hits(block, s, 500)) && !areas.some((a) => a.y < D && a.kind === 'yo‘lak' && hits(block, a, 100))) bed(block);
  }

  const trees: YardTree[] = [];
  const allows = (x: number, y: number, r: number, kind: TreeKind) => {
    const bush = kind === 'atirgul';
    if (own && y < D && !onPlot({ x: x - 50, y: y - 50, w: 100, d: 100 }, bush ? 300 : Math.max(YARD_NORM.treeFromNeighbour, r + 200))) return false;
    if (inside(home, x, y, bush ? 1500 : YARD_NORM.treeFromHouse)) return false;
    if (busy().some((b) => inside(b, x, y, bush ? 350 : YARD_NORM.treeFromPath + 200))) return false;
    if (!bush && [...sheds, ...extras].some((s) => inside(s, x, y, r + 200))) return false;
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
  if (wants('bog') && gardenD > 1500) grid(2000, W - 2000, 2000, home.y - YARD_NORM.treeFromHouse, 3700);
  // Two trees in the front court, far from the house.
  if (wants('bog')) for (const x of [1900, W - 1900, W / 2]) if (n < 40 && plant(fruit[n % fruit.length] as TreeKind, x, D - 2300)) n++;
  // Roses in the beds and in the street garden.
  for (const a of areas.filter((k) => wants('gul') && (k.kind === 'gulzor' || k.kind === 'ko‘cha-bog‘'))) {
    const count = Math.floor(a.w / 1100);
    for (let i = 0; i < count; i++) {
      const x = a.x + ((i + 0.5) * a.w) / count;
      const y = a.kind === 'gulzor' ? a.y + a.d / 2 : a.y + 550;
      if (areas.every((k) => (k.kind !== 'maydon' && k.kind !== 'yo‘lak') || !inside(k, x, y, 400))) plant('atirgul', x, y);
    }
  }
  // Shade over the walk: trees at the ditch side of the street garden.
  for (let x = s0 + 2200; x < s1 - 1500; x += 4600)
    if (areas.every((k) => (k.kind !== 'maydon' && k.kind !== 'yo‘lak') || !inside(k, x, D + street.garden - 750, 1200)) && pipes.every((q) => near(q.points, x, D + street.garden - 750) > 1500))
      trees.push({ kind: 'chinor', x, y: D + street.garden - 750, r: TREES.chinor[0], h: TREES.chinor[1] });

  for (const s of sheds) if (s.kind !== 'so‘ri') spots.push({ kind: s.kind === 'ayvoncha' ? 'ishkom' : s.kind, x: s.x, y: s.y, w: s.w, d: s.d });
  for (const s of extras) spots.push({ kind: s.kind, x: s.x, y: s.y, w: s.w, d: s.d });
  // The cars: where they are seen first, then behind the doors of the garage, then one behind another on the drive.
  const slots: Pick<YardCar, 'x' | 'y' | 'place'>[] = [];
  if (parks) {
    const middle = driveX + DRIVE / 2;
    const canopy = sheds.find((s) => s.kind === 'avto');
    const open = areas.find((a) => a.name === 'Mashina joyi');
    const top = canopy ? canopy.y + canopy.d + 300 : driveTop + 400;
    const queue = Array.from({ length: Math.max(0, Math.floor((D - 500 - top) / 4900)) }, (_, i) => ({ x: middle, y: Math.round(top + 2350 + i * 4900), place: 'avto yo‘l' as const }));
    if (canopy) slots.push({ x: middle, y: canopy.y + canopy.d / 2, place: 'soyabon' });
    if (open) slots.push({ x: open.x + open.w / 2, y: open.y + 2900, place: 'ochiq joy' });
    if (garage && queue[0]) slots.push(queue.shift()!);
    if (garage) for (const k of garage.w >= 6000 ? [-1250, 1250] : [0]) slots.push({ x: garage.x + garage.w / 2 + k, y: garage.y + garage.d - 2700, place: 'garaj' });
    slots.push(...queue);
  }
  // What nobody has asked for is grass too: beside the house, behind the drive and along the fence.
  for (const [x, y, w, d] of cutOut([0, 0, W, D], [home, ...areas.filter((a) => a.y < D)].map((a): Rect4 => [a.x, a.y, a.w, a.d]))) if (w > 20 && d > 20) areas.push({ kind: 'maysa', name: 'Uy atrofi maysasi', x, y, w, d });
  const wanted = wish?.cars ?? [{ body: 'sedan', colour: 'oq' } as const];
  if (own)
    // Nothing is paved or sown beyond the fence.
    for (const a of areas.splice(0)) {
      const part = a.y >= D ? null : onPlotPart(corners, a);
      if (a.y >= D) areas.push(a);
      else if (part) {
        const [xs, ys] = [part.map((q) => q[0]), part.map((q) => q[1])];
        const r = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), d: Math.max(...ys) - Math.min(...ys) };
        areas.push({ ...a, ...r, ...(groundOf(part) < r.w * r.d * 0.999 && { poly: part }) });
      }
    }
  const cars = wanted.slice(0, slots.length).map((c, i): YardCar => ({ ...c, ...slots[i]! }));
  const beds = areas.filter((a) => a.kind === 'ekin');
  if (beds.length) spots.push({ kind: 'ekin', x: beds[0]!.x, y: Math.min(...beds.map((b) => b.y)), w: THINGS.ekin.w, d: THINGS.ekin.d });
  return {
    W,
    D,
    house: home,
    outline: plotOutline(house),
    built: footprint(house) + house.outerW * house.porch,
    street,
    fence: { height: Math.max(0, ...runs.filter((r) => r !== frontRun && r.kind !== 'yoq').map((r) => r.height)), frontHeight: frontRun.height, thick: frontRun.thick, runs, pillar },
    corners,
    front: [s0, s1],
    gates,
    areas,
    sheds,
    extras,
    cars,
    carsOut: wanted.length - cars.length,
    trees,
    pipes,
    points,
    sewage: septicFits ? 'septik' : 'ko‘cha',
    left: leftOut,
    spots,
  };
}

const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
/** m²; a part of the plot may be cut by its edge. */
const mm2 = (list: { w: number; d: number; poly?: Corner[] }[]) => sum(list.map((a) => (a.poly ? groundOf(a.poly) : a.w * a.d) / 1e6));
export const pipeLength = (p: YardPipe): number => sum(p.points.slice(1).map(([x, y], i) => Math.hypot(x - (p.points[i]?.[0] ?? 0), y - (p.points[i]?.[1] ?? 0)))) / 1000;

export interface YardAreas {
  plot: number;
  house: number;
  paved: number;
  /** Buildings of the yard and the pool. */
  sheds: number;
  green: number;
  /** Part of the plot that is green. */
  share: number;
}
export function yardAreas(yard: Yard): YardAreas {
  const plot = groundOf(yard.corners) / 1e6;
  const house = yard.built / 1e6;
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
  const sheds = mm2(yard.sheds.filter((x) => x.kind === 'qozonxona' || isBuilding(x.kind)));
  const green = Math.max(0, plot - house - paved - sheds);
  return { plot, house, paved, sheds, green, share: green / plot };
}

export type Rect4 = [number, number, number, number];
/** What is left of a rectangle after others are cut out of it. */
export function cutOut(whole: Rect4, holes: Rect4[]): Rect4[] {
  let left: Rect4[] = [whole];
  for (const [hx, hy, hw, hd] of holes)
    left = left.flatMap(([x, y, w, d]): Rect4[] => {
      const [a, b, c, e] = [Math.max(x, hx), Math.max(y, hy), Math.min(x + w, hx + hw), Math.min(y + d, hy + hd)];
      if (a >= c || b >= e) return [[x, y, w, d]];
      return ([[x, y, w, b - y], [x, e, w, y + d - e], [x, b, a - x, e - b], [c, b, x + w - c, e - b]] as Rect4[]).filter((r) => r[2] > 40 && r[3] > 40);
    });
  return left;
}

/** Grass without what stands on it. */
const lawnArea = (yard: Yard) =>
  sum(
    yard.areas
      .filter((a) => a.kind === 'maysa')
      .map((a) => {
        const on = [...yard.sheds.filter((s) => s.kind !== 'so‘ri'), ...yard.areas.filter((k) => k !== a && (k.kind === 'yo‘lak' || k.kind === 'maydon' || k.kind === 'ekin') && k.name !== 'Ishkom osti')];
        const taken = sum(on.map((b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.d, b.y + b.d) - Math.max(a.y, b.y))));
        return Math.max(0, (a.poly ? groundOf(a.poly) : a.w * a.d) - taken) / 1e6;
      }),
  );

export interface YardLine {
  name: string;
  value: string;
  how: string;
}
/** Length of every kind of fence without the gates, its face, and the posts of a light one. */
function fenceLines(yard: Yard): YardLine[] {
  const f = (x: number) => formatNumber(x, 1);
  const gates = sum(yard.gates.map((g) => g.w));
  return FENCES.flatMap(({ id, name }): YardLine[] => {
    const own = yard.fence.runs.filter((r) => r.kind === id).map((r) => ({ ...r, clear: Math.max(0, r.long - (r.street ? gates : 0)) / 1000 }));
    if (!own.length || id === 'yoq') return [];
    const long = sum(own.map((r) => r.clear));
    const heights = [...new Set(own.map((r) => r.height))].sort((a, b) => b - a);
    return [
      { name: `${name}, uzunligi`, value: `${f(long)} m`, how: `Balandligi ${heights.map((h) => f(h / 1000)).join(' va ')} m, darvoza va eshiksiz` },
      { name: `${name}, yuzi, bir tomoni`, value: `${f(sum(own.map((r) => (r.clear * r.height) / 1000)))} m²`, how: 'Uzunligi × balandligi' },
      ...(isMasonry(id) || id === 'yashil' ? [] : [{ name: `${name}, ustuni`, value: `${sum(own.map((r) => Math.ceil((r.clear * 1000) / POST_STEP) + 1))} dona`, how: 'Har 2,5 metrda, odatiy oraliq' }]),
    ];
  });
}
/** What the yard needs. Amounts come from the drawing; layers of the paving are usual ones. */
export function yardList(yard: Yard): YardLine[] {
  const f = (x: number, digits = 1) => formatNumber(x, digits);
  const areas = yardAreas(yard);
  const [car, foot] = [yard.areas.filter((a) => a.kind === 'maydon'), yard.areas.filter((a) => a.kind === 'yo‘lak')].map(mm2) as [number, number];
  const pipe = (kind: PipeKind) => sum(yard.pipes.filter((p) => p.kind === kind).map(pipeLength));
  const trees = yard.trees.filter((t) => t.kind !== 'atirgul' && t.kind !== 'chinor');
  const dug = sum(yard.pipes.filter((p) => p.kind !== 'elektr').map((p) => pipeLength(p) * 0.6 * 1));
  return [
    { name: 'Unumdor tuproqni olib qo‘yish, 20 sm', value: `${f((areas.house + areas.paved) * 0.2)} m³`, how: 'Uy va yo‘laklar ostidan, keyin bog‘ga qaytadi' },
    { name: 'Avto yo‘l va maydon plitkasi', value: `${f(car)} m²`, how: 'Shag‘al 20 sm, qum 5 sm, plitka 6 sm' },
    { name: 'Yo‘lak va otmostka plitkasi', value: `${f(foot)} m²`, how: 'Shag‘al 10 sm, qum 5 sm, plitka 6 sm' },
    { name: 'Shag‘al', value: `${f(car * 0.2 + foot * 0.1)} m³`, how: 'Zichlangan holda' },
    ...fenceLines(yard),
    ...yard.gates.map((g) => ({ name: g.kind === 'darvoza' ? 'Darvoza' : 'Kichik eshik', value: `${f(g.w / 1000)} × ${f(g.h / 1000)} m`, how: `1 dona, ${GATES.find((x) => x.id === g.style)!.name.toLowerCase()}` })),
    { name: 'Suv quvuri', value: `${f(pipe('suv'))} m`, how: 'Ko‘chadan uygacha va bog‘ jo‘mraklarigacha' },
    { name: 'Kanalizatsiya quvuri Ø110', value: `${f(pipe('kanalizatsiya'))} m`, how: yard.sewage === 'septik' ? 'Hammomdan septikkacha' : 'Hammomdan ko‘cha tarmog‘igacha' },
    ...(pipe('isitish') ? [{ name: 'Isitish quvuri', value: `${f(pipe('isitish') * 2)} m`, how: 'Borish va qaytish, qozonxonadan uygacha' }] : []),
    { name: 'Elektr kabeli', value: `${f(pipe('elektr'))} m`, how: 'Hisoblagichdan uygacha' },
    { name: 'Quvur xandag‘i', value: `${f(dug)} m³`, how: 'Eni 0,6 m, chuqurligi 1 m deb' },
    { name: 'Mevali daraxt', value: `${trees.length} dona`, how: [...new Set(trees.map((t) => t.kind))].map((k) => `${k} ${trees.filter((t) => t.kind === k).length}`).join(', ') },
    { name: 'Ko‘cha daraxti va atirgul', value: `${yard.trees.filter((t) => t.kind === 'chinor').length} va ${yard.trees.filter((t) => t.kind === 'atirgul').length} dona`, how: 'Ko‘cha bog‘i va gulzorlar' },
    { name: 'Maysa', value: `${f(lawnArea(yard))} m²`, how: yard.areas.some((a) => a.name === 'Orqa hovli maysasi') ? 'Uy oldida, yonida va orqasida' : 'Uy oldida va yonida' },
    ...yard.sheds.filter((s) => isBuilding(s.kind)).map((s) => ({ name: s.name, value: `${f(s.w / 1000)} × ${f(s.d / 1000)} m`, how: 'Chizmasi va materiali alohida betda' })),
  ];
}

export interface YardRule {
  rule: string;
  norm: string;
  here: string;
  clause: string;
  fits: boolean;
}
/** Distance of a rectangle from the nearest edge of the plot that is not the street. */
function fromEdges(yard: Yard, r: Rect): number {
  const list: Corner[] = [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.d], [r.x, r.y + r.d]];
  return Math.min(
    ...yard.fence.runs
      .filter((e) => !e.street)
      .flatMap((e) => [
        ...list.map(([x, y]) => near([e.a, e.b], x, y)),
        // A corner of the plot may point at the middle of a wall.
        ...[e.a, e.b].map(([x, y]) => Math.hypot(Math.max(r.x - x, 0, x - r.x - r.w), Math.max(r.y - y, 0, y - r.y - r.d))),
      ]),
  );
}
export function yardRules(house: House, yard: Yard): YardRule[] {
  const f = (mm: number) => `${formatNumber(mm / 1000, 1)} m`;
  const h = yard.house;
  // From the edges that are shared with the neighbours; the street is not one of them.
  const border = fromEdges(yard, h);
  const own = yard.trees.filter((t) => t.y < yard.D && t.kind !== 'atirgul');
  const toHouse = (x: number, y: number) => Math.hypot(Math.max(h.x - x, 0, x - h.x - h.w), Math.max(h.y - y, 0, y - h.y - h.d));
  const share = yardAreas(yard).share;
  const septic = yard.points.filter((p) => p.kind === 'septik');
  const list: YardRule[] = [
    { rule: 'Uy devoridan qo‘shni chegarasigacha', norm: 'kamida 3,0 m', here: f(border), clause: '100-band', fits: border >= YARD_NORM.house },
    { rule: 'Ko‘kalam joy', norm: 'yerning kamida 30 foizi', here: `${formatNumber(share * 100, 0)} foiz`, clause: '96-band', fits: share >= YARD_NORM.green },
  ];
  const built = yard.sheds.filter((s) => s.kind === 'qozonxona' || (isBuilding(s.kind) && s.kind !== 'hovuz'));
  if (built.length) {
    const d = Math.min(...built.map((b) => fromEdges(yard, b)));
    list.push({ rule: 'Xo‘jalik binosidan qo‘shni chegarasigacha', norm: 'kamida 1,0 m', here: f(d), clause: '100-band', fits: d >= YARD_NORM.shed });
  }
  for (const s of yard.sheds.filter((x) => x.kind === 'molxona' || x.kind === 'tovuqxona')) {
    const d = apart(s, h);
    list.push({ rule: `${s.name}dan uygacha`, norm: 'kamida 15 m', here: f(d), clause: '657-band', fits: d >= YARD_NORM.animals });
  }
  if (own.length) {
    const d = Math.min(...own.map((t) => toHouse(t.x, t.y)));
    const n = Math.min(...own.map((t) => fromEdges(yard, { x: t.x, y: t.y, w: 0, d: 0 })));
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
