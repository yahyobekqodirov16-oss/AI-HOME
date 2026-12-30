/** The rooms for the catalog pictures: walls with their real openings, floors, windows, radiators, doors, lamps and furniture. */
import { CEILING, PLINTH, SLAB, STAIR, WALL, type House, type HouseFloor, type HouseGap, type HouseSpace } from '../../shared/house-maker.js';
import { gapsOf } from '../../shared/house-norms.js';
import { furnish, type Tone } from './furniture.js';
import { looks } from './looks.js';
import { curtainAt, openingParts } from './outside.js';
import { Stage, type Camera, type SceneFile } from './stage.js';

export type SideId = 'yuqori' | 'quyi' | 'chap' | 'ong';
const TONES: Record<string, Tone & { wall: string }> = {
  a: { wall: 'innerBlue', cloth: 'linenBlue', cloth2: 'wool', wood: 'oak' },
  b: { wall: 'innerGreen', cloth: 'woolGreen', cloth2: 'linenBeige', wood: 'walnut' },
  c: { wall: 'innerWarm', cloth: 'velvet', cloth2: 'wool', wood: 'walnut' },
  d: { wall: 'inner', cloth: 'woolGreen', cloth2: 'wool', wood: 'oak' },
};
export function toneOf(house: House, room: HouseSpace): Tone & { wall: string } {
  const beds = house.floors.flatMap((f) => f.rooms.filter((r) => r.use === 'bedroom'));
  const key = room.use === 'bedroom' ? 'abca'[beds.findIndex((r) => r.id === room.id) % 4] : room.use === 'living' ? 'b' : 'd';
  return TONES[key ?? 'd'] as Tone & { wall: string };
}
const floorOf = (room: HouseSpace): string => (room.use === 'bedroom' || room.use === 'living' || room.use === 'office' ? (room.use === 'living' ? 'parquet' : 'laminate') : room.use === 'bathroom' ? 'marble' : 'tile');

/** Which side of the room an opening is on. */
export function sideOf(room: HouseSpace, g: HouseGap): SideId {
  if (g.vertical) return g.x < room.x + room.w / 2 ? 'chap' : 'ong';
  return g.y < room.y + room.d / 2 ? 'yuqori' : 'quyi';
}
interface Side {
  id: SideId;
  /** From here to there along the wall. */
  from: number;
  to: number;
  gaps: HouseGap[];
  /** A thin box on the wall: along, up, length, height, how far into the room it begins and its thickness. */
  put: (material: string, along: number, up: number, len: number, h: number, out: number, thick: number, round?: number) => void;
}
export function sidesOf(st: Stage, room: HouseSpace, gaps: HouseGap[]): Side[] {
  const { x, y, w, d } = room;
  const own = (id: SideId) => gaps.filter((g) => sideOf(room, g) === id);
  return [
    { id: 'yuqori', from: x, to: x + w, gaps: own('yuqori'), put: (m, a, u, l, h, o, t, r) => st.box(m, a, u, y + o, l, h, t, r) },
    { id: 'quyi', from: x, to: x + w, gaps: own('quyi'), put: (m, a, u, l, h, o, t, r) => st.box(m, a, u, y + d - o - t, l, h, t, r) },
    { id: 'chap', from: y, to: y + d, gaps: own('chap'), put: (m, a, u, l, h, o, t, r) => st.box(m, x + o, u, a, t, h, l, r) },
    { id: 'ong', from: y, to: y + d, gaps: own('ong'), put: (m, a, u, l, h, o, t, r) => st.box(m, x + w - o - t, u, a, t, h, l, r) },
  ];
}
const along = (g: HouseGap): number => (g.vertical ? g.y : g.x);
/** The parts of a wall without openings, from the floor to the height. */
function around(side: Side, high: number, put: (a: number, up: number, len: number, h: number) => void, low = 0): void {
  let at = side.from;
  for (const g of [...side.gaps].sort((p, q) => along(p) - along(q))) {
    const start = along(g) - g.width / 2;
    if (start > at) put(at, low, start - at, high - low);
    const top = Math.min(high, g.sill + g.height);
    if (Math.min(high, g.sill) > low) put(start, low, g.width, Math.min(high, g.sill) - low);
    if (high > Math.max(low, top)) put(start, Math.max(low, top), g.width, high - Math.max(low, top));
    at = start + g.width;
  }
  if (side.to > at) put(at, low, side.to - at, high - low);
}

/** A steel panel radiator under a window. */
export function radiator(side: Side, g: HouseGap): void {
  const len = Math.min(Math.max(600, g.width - 200), 1800);
  const from = along(g) - len / 2;
  side.put('white', from, 150, len, 500, 40, 70, 8);
  for (let i = 0; i < len / 50 - 1; i++) side.put('white', from + 22 + i * 50, 170, 20, 460, 106, 10, 4);
  side.put('skirting', from - 6, 646, len + 12, 14, 34, 82, 4);
  for (const a of [from + len - 50, from + len - 110]) side.put('steel', a, 0, 16, 160, 66, 16, 6);
}

/** Doors stand slightly open in the plan from above and closed in the pictures of rooms. */
function doorAt(st: Stage, g: HouseGap, thickness: number, high: number): void {
  if (g.kind !== 'door') return;
  if (high < CEILING) {
    // Seen from above: the leaf stands open, on the side that the plan shows.
    const [t, h, leaf] = [thickness, Math.min(high, g.height), g.width - 70];
    const way = g.into === 'up' ? -1 : 1;
    if (g.vertical) return;
    for (const a of [-g.width / 2, g.width / 2 - 35]) st.box('white', g.x + a, 0, g.y - t / 2 - 12, 35, h, t + 24);
    st.box('oak', g.x - g.width / 2 + 35, 8, way > 0 ? g.y + t / 2 : g.y - t / 2 - leaf, 42, h - 8, leaf, 3);
    return st.box('brass', g.x - g.width / 2 + 77, 1000, way > 0 ? g.y + t / 2 + leaf - 130 : g.y - t / 2 - leaf + 20, 45, 20, 110, 6);
  }
  const half = g.width / 2;
  const t = thickness + 24;
  const put = (m: string, a: number, up: number, across: number, len: number, h: number, deep: number, r = 0) =>
    g.vertical ? st.box(m, g.x - t / 2 + across, up, g.y + a, deep, h, len, r) : st.box(m, g.x + a, up, g.y - t / 2 + across, len, h, deep, r);
  for (const a of [-half, half - 35]) put('white', a, 0, 0, 35, g.height, t);
  put('white', -half, g.height - 35, 0, g.width, 35, t);
  for (const s of [0, 1]) {
    const across = s ? t : -14;
    for (const a of [-half - 60, half - 10]) put('white', a, 0, across, 70, g.height + 60, 14, 4);
    put('white', -half - 60, g.height - 10, across, g.width + 120, 70, 14, 4);
  }
  const leaf = g.width - 76;
  put('white', -half + 38, 8, t / 2 - 20, leaf, g.height - 46, 40, 3);
  for (const s of [0, 1]) {
    const across = s ? t / 2 + 20 : t / 2 - 28;
    for (const [up, h] of [[180, 700], [1030, 880]] as const) put('white', -half + 38 + 110, up, across, leaf - 220, h, 8, 4);
    put('brass', half - 130, 985, s ? t / 2 + 20 : t / 2 - 26, 46, 46, 6, 8);
    put('brass', half - 230, 1000, s ? t / 2 + 55 : t / 2 - 71, 125, 16, 16, 6);
    put('brass', half - 116, 1000, s ? t / 2 + 20 : t / 2 - 60, 16, 16, 40, 6);
  }
}

/** The finish of one room: thin sheets on the walls, floor, skirting, cornice, sockets, radiators, curtains and all furniture. */
function finish(st: Stage, house: House, floor: HouseFloor, room: HouseSpace, high: number, skip?: SideId): void {
  const tone = toneOf(house, room);
  const bath = room.use === 'bathroom';
  const sides = sidesOf(st, room, gapsOf(floor, room));
  const top = Math.min(high, CEILING);
  const below = room.use === 'stairs' ? house.floors[house.floors.indexOf(floor) - 1]?.items.find((t) => t.type === 'stair-u') : undefined;
  if (below) {
    // Upstairs the floor begins where the stairs end, and one looks down on them.
    const from = below.y + below.d / 2;
    st.box(floorOf(room), room.x, -SLAB, from, room.w, SLAB, room.y + room.d - from);
    const down = -CEILING - SLAB;
    st.inside(0, down, 0, 0, () => furnish(st, below, { tone, free: [] }));
    st.box(floorOf(room), room.x, down - 30, room.y, room.w, 30, room.d);
    for (const [x, y, w, d] of [[room.x - 10, room.y, 10, room.d], [room.x + room.w, room.y, 10, room.d], [room.x, room.y - 10, room.w, 10]] as const) st.box(tone.wall, x, down, y, w, CEILING + SLAB, d);
    st.box('oak', room.x, STAIR.rail - 46, from + 20, STAIR.width + 80, 46, 60, 8);
    for (let k = 0; k <= 10; k++) st.box('dark', room.x + 40 + k * 100, 0, from + 43, 14, STAIR.rail - 40, 14);
  } else st.box(floorOf(room), room.x, -30, room.y, room.w, 30, room.d);
  if (room.use === 'hallway' && Math.min(room.w, room.d) < 2000) {
    const long = room.w > room.d;
    const [w, d] = long ? [room.w - 1800, 800] : [800, room.d - 1800];
    if (Math.min(w, d) > 0) {
      const [x, y] = [room.x + (room.w - w) / 2, room.y + (room.d - d) / 2];
      st.box('rugEdge', x, 0, y, w, 8, d, 3);
      st.box('runner', x + 60, 2, y + 60, w - 120, 8, d - 120, 3);
    }
  }
  for (const side of sides) {
    if (side.id === skip) continue;
    around(side, top, (a, up, len, h) => side.put(bath ? 'wallTile' : tone.wall, a, up, len, h, -9, 10));
    if (!bath) {
      around({ ...side, gaps: side.gaps.map((g) => ({ ...g, width: g.width + (g.kind === 'window' ? 0 : 120) })) }, 80, (a, up, len, h) => side.put('skirting', a, up, len, h, 1, 14, 3));
      if (high >= CEILING) for (const [k, s] of [90, 60, 32].entries()) side.put('ceiling', side.from, CEILING - 30 * (k + 1), side.to - side.from, 30, 1, s, 5);
    }
    for (const g of side.gaps) {
      if (g.kind === 'window' && g.height > 1000 && !(room.use === 'kitchen' && !g.vertical) && !below) radiator(side, g);
      if (g.kind === 'window' && high >= CEILING && (room.use === 'bedroom' || room.use === 'living')) curtainAt(st, house, g, 0, room.use === 'living' ? 'linenBeige' : tone.cloth === 'velvet' ? 'linenBeige' : 'curtain', false);
      if (g.kind === 'door') side.put('white', along(g) + g.width / 2 + 170, 900, 85, 85, 1, 10, 6);
    }
  }
  const lamp = room.use === 'bedroom' || room.use === 'living' || room.use === 'kitchen';
  const items = floor.items.filter((t) => t.x > room.x && t.x < room.x + room.w && t.y > room.y && t.y < room.y + room.d);
  for (const item of items) {
    // Its back wall, and where that has no window.
    const back = ({ 0: 'yuqori', 90: 'ong', 180: 'quyi', 270: 'chap' } as const)[item.turn];
    const side = sides.find((s) => s.id === back);
    const middle = item.turn % 180 ? item.y : item.x;
    // Along the piece its left is on the left for 0 and 90 degrees, on the right for the others.
    const flip = item.turn === 180 || item.turn === 270 ? -1 : 1;
    let free: [number, number][] = [[-item.w / 2, item.w / 2]];
    for (const g of side?.gaps ?? []) {
      const at = (along(g) - middle) * flip;
      const [a, b] = [at - g.width / 2 - 70, at + g.width / 2 + 70];
      free = free.flatMap(([p, q]) => (b < p || a > q ? [[p, q]] : ([[p, a], [b, q]] as [number, number][]).filter(([m, n]) => n > m)));
    }
    if (high < CEILING && item.type === 'counter') free = [];
    furnish(st, item, { tone, free });
    if (item.type === 'counter' && side) {
      const a = Math.max(side.from, middle - item.w / 2);
      const run: Side = { ...side, from: a, to: Math.min(side.to, middle + item.w / 2 + 700) };
      around(run, Math.min(top, 1450), (p, up, len, h) => side.put('wallTile2', p, up, len, h, 1, 9), 910);
    }
  }
  // A plant and a chair where a corner is free.
  const taken = (x: number, y: number, r: number) =>
    items.some((t) => {
      const [w, d] = t.turn % 180 ? [t.d, t.w] : [t.w, t.d];
      return t.type !== 'rug' && Math.abs(t.x - x) < w / 2 + r && Math.abs(t.y - y) < d / 2 + r;
    }) || gapsOf(floor, room).some((g) => g.kind !== 'window' && Math.hypot(g.x - x, g.y - y) < g.width + r);
  if (room.use === 'living' || room.use === 'bedroom' || room.use === 'hallway') {
    const corners = [
      [room.x + 420, room.y + room.d - 420],
      [room.x + room.w - 420, room.y + room.d - 420],
      [room.x + 420, room.y + 420],
      [room.x + room.w - 420, room.y + 420],
    ] as const;
    const spot = corners.find(([x, y]) => !taken(x, y, 330));
    if (spot) st.model(room.use === 'living' ? 'potted_plant_01' : 'potted_plant_02', spot[0], 0, spot[1], 30);
    if (room.use === 'living') {
      const seat = corners.find(([x, y]) => (x !== spot?.[0] || y !== spot[1]) && !taken(x + (x < room.x + room.w / 2 ? 150 : -150), y + (y < room.y + room.d / 2 ? 150 : -150), 480));
      if (seat) {
        const [x, y] = [seat[0] + (seat[0] < room.x + room.w / 2 ? 200 : -200), seat[1] + (seat[1] < room.y + room.d / 2 ? 200 : -200)];
        st.model('modern_arm_chair_01', x, 0, y, (Math.atan2(-(room.x + room.w / 2 - x), room.y + room.d / 2 - y) * 180) / Math.PI);
      }
    }
  }
  if (high >= CEILING) {
    const [cx, cy] = [room.x + room.w / 2, room.y + room.d / 2];
    if (lamp) {
      const table = items.find((t) => t.type === 'table');
      const [x, y] = room.use === 'kitchen' && table ? [table.x, table.y] : [cx, cy];
      if (room.use === 'living') st.model('Chandelier_02', x, CEILING - 910, y);
      else {
        // A plain round shade on a wire.
        st.rod('dark', [x, CEILING - 420, y], [x, CEILING, y], 4);
        st.lathe('brass', x, CEILING - 24, y, [[0, 0], [58, 0], [58, 24]], 30);
        st.lathe('lampshade', x, CEILING - 640, y, [[250, 0], [230, 220], [40, 226]], 44);
        st.lathe('glowSoft', x, CEILING - 612, y, [[0, 0], [215, 0], [215, 6], [0, 6]], 40);
      }
    } else {
      const long = room.w > room.d;
      const n = Math.max(1, Math.round(Math.max(room.w, room.d) / 1700));
      for (let i = 0; i < n; i++) {
        const k = (i + 0.5) / n;
        const [x, y] = long ? [room.x + room.w * k, cy] : [cx, room.y + room.d * k];
        st.lathe('white', x, CEILING - 14, y, [[62, 14], [64, 0], [50, 0], [50, 10]], 30);
        st.lathe('glow', x, CEILING - 6, y, [[0, 0], [50, 0], [50, 3], [0, 3]], 26);
      }
    }
  }
}

function shell(st: Stage, floor: HouseFloor, high: number, keep: (id: string, x1: number, y1: number, x2: number, y2: number) => boolean): void {
  for (const wall of floor.walls) {
    if (!keep(wall.id, wall.x1, wall.y1, wall.x2, wall.y2)) continue;
    const t = wall.thickness;
    const vertical = wall.x1 === wall.x2;
    const gaps = floor.gaps.filter((g) => g.wall === wall.id);
    // Outer walls meet at the corners.
    const more = wall.outer && !vertical ? WALL.outer / 2 : 0;
    const side: Side = { id: 'chap', from: -more + Math.min(vertical ? wall.y1 : wall.x1, vertical ? wall.y2 : wall.x2), to: more + Math.max(vertical ? wall.y1 : wall.x1, vertical ? wall.y2 : wall.x2), gaps, put: () => undefined };
    const box = (m: string, a: number, up: number, len: number, h: number, thin = 0) =>
      vertical ? st.box(m, wall.x1 - t / 2 + thin, up, a, t - 2 * thin, h, len) : st.box(m, a, up, wall.y1 - t / 2 + thin, len, h, t - 2 * thin);
    around(side, high, (a, up, len, h) => {
      box('ceiling', a, up, len, h, wall.outer ? 0 : 10);
      // The cut of the wall is dark, as on a drawing.
      if (high < CEILING && up + h >= high) box('cut', a, high, len, 6);
    });
    for (const g of gaps) if (g.kind === 'door') doorAt(st, g, t, high);
  }
}

/** Top-down picture of a storey, cut above the doors. The middle of the storey is the zero of the scene. */
export function floorStage(house: House, index: number): Stage {
  const floor = house.floors[index] as HouseFloor;
  const st = new Stage(looks(house));
  st.at.multiply(st.at.clone().identity().makeTranslation(-house.w / 2, 0, -house.d / 2));
  const high = 1980;
  shell(st, floor, high, () => true);
  for (const room of floor.rooms) finish(st, house, floor, room, high);
  for (const g of floor.gaps)
    if (g.kind !== 'door') openingParts(st, house, g, 0, false);
    else st.box('tile', g.x - (g.vertical ? 200 : g.width / 2), -30, g.y - (g.vertical ? g.width / 2 : 200), g.vertical ? 400 : g.width, 29, g.vertical ? g.width : 400);
  if (index === 0 && house.porch) {
    const y = house.d + WALL.outer;
    st.box('marble', -WALL.outer, -40, y, house.outerW, 40, house.porch);
  }
  return st;
}
const OUT = 2600;
/** One room from the side of the wall that is taken away; behind the camera stands a soft white light, as at a photographer's. */
export function roomShot(house: House, index: number, room: HouseSpace, size: { w: number; h: number; spp: number }, sun: [number, number]): SceneFile {
  const floor = house.floors[index] as HouseFloor;
  const gaps = gapsOf(floor, room);
  const st = new Stage(looks(house));
  const { x, y, w, d } = room;
  const window = gaps.find((g) => g.kind === 'window') ?? gaps.find((g) => g.kind === 'entry');
  const facing = window ? sideOf(room, window) : 'yuqori';
  const skip = ({ yuqori: 'quyi', quyi: 'yuqori', chap: 'ong', ong: 'chap' } as const)[facing];
  const edge = { yuqori: y, quyi: y + d, chap: x, ong: x + w }[skip];
  // Only what stands around this room, without the wall that is taken away.
  shell(st, floor, CEILING, (_id, x1, y1, x2, y2) => {
    const lengthwise = skip === 'yuqori' || skip === 'quyi';
    const near = Math.max(x1, x2) > x - 500 && Math.min(x1, x2) < x + w + 500 && Math.max(y1, y2) > y - 500 && Math.min(y1, y2) < y + d + 500;
    const taken = lengthwise ? y1 === y2 && Math.abs(y1 - edge) < 500 : x1 === x2 && Math.abs(x1 - edge) < 500;
    return near && !taken;
  });
  finish(st, house, floor, room, CEILING, skip);
  // Panes and thin cloth would only make the light grainy.
  for (const g of gaps) if (g.kind !== 'door' && sideOf(room, g) !== skip) openingParts(st, house, g, 0, false, false);
  const upstairs = room.use === 'stairs' && index + 1 < house.floors.length;
  if (!upstairs) st.box('ceiling', x - 500, CEILING, y - 500, w + 1000, 60, d + 1000);
  else st.box('ceiling', x - 500, 2 * CEILING + SLAB, y - 500, w + 1000, 60, d + 1000);
  // The place of the camera: the same floor and walls go on, closed behind with light.
  const tone = toneOf(house, room);
  const wall = room.use === 'bathroom' ? 'wallTile' : tone.wall;
  const top = upstairs ? 2 * CEILING + SLAB : CEILING;
  const box = (m: string, a: number, up: number, b: number, len: number, h: number, deep: number) => {
    // a along the taken wall from its start, b outwards from it.
    if (skip === 'quyi') st.box(m, x + a, up, edge + b, len, h, deep);
    if (skip === 'yuqori') st.box(m, x + a, up, edge - b - deep, len, h, deep);
    if (skip === 'ong') st.box(m, edge + b, up, y + a, deep, h, len);
    if (skip === 'chap') st.box(m, edge - b - deep, up, y + a, deep, h, len);
  };
  const span = skip === 'quyi' || skip === 'yuqori' ? w : d;
  const deep = skip === 'quyi' || skip === 'yuqori' ? d : w;
  box(floorOf(room), 0, -30, 0, span, 30, OUT);
  box('ceiling', -100, top, 0, span + 200, 60, OUT);
  for (const a of [-100, span]) box(wall, a, 0, 0, 100, top, OUT);
  box('ceiling', -100, 0, OUT, span + 200, top, 60);
  box('glowFill', span * 0.1, 500, OUT - 30, span * 0.8, 1900, 10);
  if (upstairs) for (const a of [-120, span]) if (skip === 'quyi') st.box(wall, x + a, CEILING, y - 120, 120, CEILING + SLAB, d + 120);
  if (upstairs) st.box(wall, x - 120, CEILING, y - 130, w + 240, CEILING + SLAB, 130);
  st.box('lawn', -40_000, -PLINTH - index * (CEILING + SLAB) - 100, -40_000, 80_000 + house.w, 100, 80_000 + house.d);

  // Something green to look at through the window.
  if (window) {
    const ground = -PLINTH - index * (CEILING + SLAB);
    for (let i = 0; i < 9; i++) {
      const [far, wide] = [7500 + (i % 3) * 2600, (i - 4) * 2600];
      const [px, py] = facing === 'yuqori' ? [window.x + wide, -far] : facing === 'quyi' ? [window.x + wide, house.d + far] : facing === 'chap' ? [-far, window.y + wide] : [house.w + far, window.y + wide];
      st.plant(i % 2 ? 'olma' : 'gilos', px, ground, py, { r: 1.9, h: 4.3, seed: i % 2, turn: i * 67 });
    }
  }

  // Stand back until the width of the room fills the picture; look a little sideways, to the emptier half.
  const items = floor.items.filter((t) => t.x > x && t.x < x + w && t.y > y && t.y < y + d && t.type !== 'rug');
  const heavy = items.reduce((a, t) => a + (skip === 'quyi' || skip === 'yuqori' ? t.x - x - w / 2 : t.y - y - d / 2) * t.w * t.d, 0);
  const side = heavy > 0 ? -1 : 1;
  const narrow = span < 1800;
  const fov = narrow ? 54 : 66;
  const back = narrow ? 0 : Math.min(1750, Math.max(500, (span / 2 / Math.tan((fov * Math.PI) / 360)) * 0.7 - deep * 0.12));
  const place = (a: number, up: number, b: number): [number, number, number] => {
    const [px, py] = skip === 'quyi' ? [x + a, edge + b] : skip === 'yuqori' ? [x + a, edge - b] : skip === 'ong' ? [edge + b, y + a] : [edge - b, y + a];
    return [px / 1000, up / 1000, py / 1000];
  };
  const shift = Math.min(0.24, 0.1 + span / 30_000);
  const camera: Camera = { from: place(span * (0.5 + side * shift), upstairs ? 1650 : 1480, back), to: place(span * (0.5 - side * shift * 0.55), upstairs ? 1500 : 1080, -deep * 0.62), fov };
  return st.shot({ ...size, camera, sun, light: 1.6, depth: 10, least: 0.05, most: 60, contrast: 1.28, key: ['bedroom', 'living', 'kitchen', 'office'].includes(room.use) ? 0.36 : 0.5 });
}
