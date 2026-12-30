/** The plot in 3D: street, fence, gate, paths, garden, sheds. The same model as the drawing of the yard. */
import { Matrix4 } from 'three';
import { PLINTH, WALL, type House } from '../../shared/house-maker.js';
import { faceOf } from '../../shared/house-shape.js';
import { placeOnPlot } from '../../shared/drawing.js';
import { blocksOfBuilding, planOf } from '../../shared/buildings.js';
import { isBuilding, type Building } from '../../shared/yard-things.js';
import { DRIVE, cutOut, makeYard, type Rect4, type Yard, type YardGate, type YardShed } from '../../shared/yard.js';
import { COVERS, car, extra } from './yard-extras.js';
import { looks } from './looks.js';
import { outside } from './outside.js';
import { Stage, type SceneFile } from './stage.js';

const BED = 60;
function street(st: Stage, y: Yard): void {
  const { W, D } = y;
  const s = y.street;
  const far = 30_000;
  const [a, long] = [-far, W + 2 * far];
  st.box('lawn', a, -300, D, long, 300, s.garden);
  st.box('walk', a, -240, D + s.garden, long, 260, s.walk);
  st.box('curb', a, -240, D + s.garden - 80, long, 290, 80, 8);
  const ditch = D + s.garden + s.walk;
  st.box('curb', a, -600, ditch, long, 640, 90, 10);
  st.box('curb', a, -600, ditch + s.ditch - 90, long, 640, 90, 10);
  st.sheet('water', 400, 4, (u, v) => [a + u * long, -230 + 4 * Math.sin(u * 900 + v * 5), ditch + 90 + v * (s.ditch - 180)]);
  st.box('asphalt', a, -330, ditch + s.ditch, long, 290, s.road);
  st.box('curb', a, -330, ditch + s.ditch + s.road, long, 370, 150, 12);
  st.box('lawn', a, -340, ditch + s.ditch + s.road + 150, long, 330, 60_000);
  // A dashed line in the middle of the road.
  for (let x = a; x < a + long; x += 6000) st.box('white', x, -40, ditch + s.ditch + s.road / 2 - 50, 3000, 4, 100);
}

function gate(st: Stage, y: Yard, g: YardGate): void {
  const { D, fence } = y;
  const z = D - fence.thick;
  const h = g.kind === 'darvoza' ? 2250 : 2150;
  const [x0, x1] = [g.x - g.w / 2, g.x + g.w / 2];
  const p = 420;
  for (const x of [x0 - p, x1]) {
    st.box('fenceStone', x, 0, z - 85, p, 2550, p);
    st.box('trim', x - 40, 2550, z - 125, p + 80, 70, p + 80, 14);
    st.box('trim', x + 60, 2620, z - 25, p - 120, 130, p - 120, 20);
    st.ball('lampshade', [x + p / 2, 2840, z + p / 2 - 85], 105);
  }
  const n = g.kind === 'darvoza' ? 2 : 1;
  const leaf = g.w / n;
  for (let i = 0; i < n; i++) {
    const x = x0 + i * leaf + 15;
    const w = leaf - 30;
    const at = z + 80;
    st.box('gate', x, 60, at, w, h, 50, 6);
    // Raised frames, a lattice above and brass studs.
    for (const [up, high] of [[170, h * 0.42], [h * 0.42 + 260, h * 0.24]] as const)
      for (const [m, more, out] of [['trim', 0, 18], ['gate', 60, 26]] as const) st.box(m, x + 110 + more, up + more, at + 45, w - 220 - 2 * more, high - 2 * more, out, 8);
    const top = h * 0.42 + 260 + h * 0.24 + 90;
    const bars = Math.round((w - 220) / 110);
    st.box('dark', x + 110, top, at + 46, w - 220, h - top - 50, 6);
    for (let k = 0; k <= bars; k++) st.rod('brass', [x + 110 + ((w - 220) * k) / bars, top, at + 62], [x + 110 + ((w - 220) * (bars - k)) / bars, h - 50, at + 62], 9, 9, 8);
    const hx = i ? x + 90 : x + w - 110;
    st.box('brass', hx - 14, 980, at + 50, 30, 330, 12, 6);
    st.rod('brass', [hx, 1010, at + 95], [hx, 1280, at + 95], 13);
  }
  if (g.kind === 'darvoza') {
    // A small tiled roof over the gate.
    st.box('trim', x0 - 140, 2560, z - 60, g.w + 280, 160, 380, 10);
  }
}

function fence(st: Stage, y: Yard): void {
  const { W, D, fence: f, gates } = y;
  const run = (from: number, to: number, high: number, put: (a: number, len: number) => [number, number, number, number], front = false) => {
    if (to - from < 50) return;
    const n = Math.max(1, Math.round((to - from) / 3200));
    const step = (to - from) / n;
    for (let i = 0; i < n; i++) {
      const [x, z, w, d] = put(from + i * step, step);
      st.box('fenceStone', x - (front ? 0 : 15), -200, z - 15, w + (front ? 0 : 30), 650, d + 30);
      st.box('fence', x, 450, z, w, high - 450, d);
      if (front) {
        st.box('trim', x + 260, 700, z + d - 4, w - 520, 40, 34, 8);
        st.box('trim', x + 260, high - 330, z + d - 4, w - 520, 40, 34, 8);
        for (const a of [x + 260, x + w - 300]) st.box('trim', a, 700, z + d - 4, 40, high - 1000, 34, 8);
      }
    }
    // Beside the gate there is room for one pillar only: two would stand in each other and be drawn black.
    const posts: [number, number][] = to - from < 700 ? [[from, to - from]] : Array.from({ length: n + 1 }, (_, i) => [from + Math.min(i * step, to - from - 300), 300]);
    for (const [a, long] of posts) {
      const [x, z, w, d] = put(a, long);
      st.box('fenceStone', x - 30, -200, z - 45, front ? w : Math.min(w, 400) + 60, high + 300, front ? d + 90 : Math.min(d, 400));
      st.box('trim', x - 60, high + 100, z - 75, w + 120, 60, (front ? d : 300) + 150, 12);
    }
    const [x, z, w, d] = put(from, to - from);
    st.box('trim', x - 25, high, z - 25, w + 50, 55, d + 50, 10);
  };
  const t = f.thick;
  run(0, D - t, f.height, (a, len) => [0, a, t, len]);
  run(0, D - t, f.height, (a, len) => [W - t, a, t, len]);
  run(t, W - t, f.height, (a, len) => [a, 0, len, t], true);
  let at = 0;
  for (const g of [...gates].sort((a, b) => a.x - b.x)) {
    run(at, g.x - g.w / 2 - 420, f.frontHeight, (a, len) => [a, D - t, len, t], true);
    at = g.x + g.w / 2 + 420;
  }
  run(at, W, f.frontHeight, (a, len) => [a, D - t, len, t], true);
  for (const g of gates) gate(st, y, g);
}

/** A building of the yard: the same blocks as on the phone, with softer edges and real things around it. */
function building(st: Stage, kind: Building, x: number, y: number, w: number, d: number): void {
  for (const b of blocksOfBuilding(planOf(kind, w, d))) st.box(b.look, x + b.x, b.up, y + b.y, b.w, b.h, b.d, b.look === 'wall' || b.look === 'glass' || b.look === 'poolWater' ? 0 : 5);
  if (kind === 'tandir') {
    // The clay oven with its mouth up, in a brick jacket.
    st.lathe('earth', x + w / 2, 60, y + d - 850, [[550, 0], [560, 120], [520, 520], [400, 800], [300, 900], [250, 900], [230, 820], [0, 780]], 48);
    st.model('wooden_bowl_01', x + w * 0.3, 910, y + 340, 0, 1);
  }
  if (kind === 'oshxona') st.model('outdoor_table_chair_set_01', x + w + 1500, BED, y + d + 700, 20, 1);
}
function shed(st: Stage, s: YardShed, side: 'left' | 'right'): void {
  const { x, y, w, d, h } = s;
  if (isBuilding(s.kind)) return building(st, s.kind, x, y, w, d);
  if (s.kind === 'avto') {
    for (const [px, py] of [[x + 60, y + 60], [x + w - 180, y + 60], [x + 60, y + d - 180], [x + w - 180, y + d - 180]] as const) st.box('paintedSteel', px, 0, py, 120, h, 120, 6);
    for (const py of [y + 40, y + d - 160]) st.box('trim', x - 60, h, py, w + 120, 180, 120, 6);
    for (let k = 0; k < 7; k++) st.box('trim', x - 100 + ((w + 120) * k) / 6, h + 180, y - 120, 80, 110, d + 240, 5);
    st.box('soffit', x - 200, h + 290, y - 220, w + 400, 26, d + 440);
    st.box('roof', x - 230, h + 316, y - 250, w + 460, 60, d + 500, 8);
  }
  if (s.kind === 'ayvoncha') {
    for (const px of [x + 60, x + w - 180]) for (const py of [y + 60, y + d / 2 - 60, y + d - 180]) st.box('trim', px, 0, py, 120, h - 150, 120, 10);
    for (const px of [x + 60, x + w - 180]) st.box('trim', px, h - 150, y - 200, 120, 150, d + 400, 8);
    for (let k = 0; k < 9; k++) st.box('accent', x - 200, h, y - 100 + ((d + 120) * k) / 8, w + 400, 90, 60, 5);
    st.plant('tok', x + w / 2, 0, y + d / 2, { w: w / 1000, d: d / 1000, h: (h + 110) / 1000, seed: 3 });
  }
  if (s.kind === 'so‘ri') {
    // The wooden seat with mats, cushions and a low table.
    for (const px of [x + 60, x + w - 160]) for (const py of [y + 60, y + d - 160]) st.lathe('trim', px + 50, BED, py + 50, [[50, 0], [60, 60], [44, 160], [56, 300], [56, h - 130]]);
    st.box('trim', x, h - 120, y, w, 120, d, 8);
    for (let k = 0; k < 14; k++) st.box('accent', x + 40, h, y + 40 + ((d - 80) * k) / 14, w - 80, 24, (d - 80) / 14 - 10, 4);
    for (const [a, b, c, e] of [[x, y, w, 60], [x, y, 60, d], [x + w - 60, y, 60, d]] as const) {
      st.box('trim', a, h + 330, b, c, 50, e, 10);
      const n = Math.round(Math.max(c, e) / 180);
      for (let k = 0; k <= n; k++) st.box('accent', c > e ? a + ((c - 40) * k) / n : a + 10, h, c > e ? b + 10 : b + ((e - 40) * k) / n, 40, 340, 40, 8);
    }
    st.box('velvet', x + 80, h + 24, y + 80, w - 160, 90, 640, 34);
    st.box('ikat', x + 80, h + 24, y + 740, 600, 90, d - 860, 34);
    st.box('ikat', x + w - 680, h + 24, y + 740, 600, 90, d - 860, 34);
    for (const [cx, cy, m] of [[x + 330, y + 160, 'ikat'], [x + w - 330, y + 160, 'velvet'], [x + 160, y + d - 420, 'velvet']] as const) st.tilted(m, [cx, h + 230, cy], [420, 300, 150], [-0.3, m === 'velvet' && cx < x + 200 ? 1.4 : 0, 0], 70);
    const [tx, ty] = [x + w / 2, y + d / 2 + 260];
    st.box('walnut', tx - 330, h + 300, ty - 330, 660, 36, 660, 14);
    for (const a of [-270, 230]) for (const b of [-270, 230]) st.box('walnut', tx + a, h + 24, ty + b, 40, 280, 40, 8);
    st.model('tea_set_01', tx, h + 336, ty, 0, 0.85);
    st.model('wooden_bowl_01', tx + 180, h + 336, ty - 180, 0, 0.8);
  }
  if (s.kind === 'qozonxona') {
    const t = 250;
    const door = side === 'right' ? x : x + w - t;
    st.box('concrete', x - 60, -100, y - 60, w + 120, 160, d + 120);
    st.box('wall', x, 60, y, w, h - 60, t);
    st.box('wall', side === 'right' ? x + w - t : x, 60, y + t, t, h - 60, d - 2 * t);
    // The front with a window looks at the gate, the door looks at the house.
    st.box('wall', x, 60, y + d - t, 900, h - 60, t);
    st.box('wall', x + 1800, 60, y + d - t, w - 1800, h - 60, t);
    st.box('wall', x + 900, 60, y + d - t, 900, 1140, t);
    st.box('wall', x + 900, 2100, y + d - t, 900, h - 2100, t);
    st.box('frame', x + 900, 1200, y + d - 150, 900, 60, 70);
    st.box('frame', x + 900, 2040, y + d - 150, 900, 60, 70);
    for (const a of [x + 900, x + 1320, x + 1740]) st.box('frame', a, 1200, y + d - 150, 60, 900, 70);
    st.box('glass', x + 960, 1260, y + d - 115, 780, 780, 4);
    st.box('wall', door, 60, y + t, t, h - 60, 600);
    st.box('wall', door, 60, y + t + 1500, t, h - 60, d - 2 * t - 1500);
    st.box('wall', door, 2160, y + t + 600, t, h - 2160, 900);
    st.box('gate', door + 90, 60, y + t + 600, 60, 2100, 900, 5);
    st.box('steel', side === 'right' ? door + 40 : door + 160, 1050, y + t + 1380, 40, 160, 24, 6);
    st.box('soffit', x - 200, h, y - 200, w + 400, 30, d + 400);
    st.box('roof', x - 230, h + 30, y - 230, w + 460, 120, d + 460, 10);
    st.rod('steel', [x + w * 0.7, h, y + d * 0.35], [x + w * 0.7, h + 1500, y + d * 0.35], 90);
    st.lathe('steel', x + w * 0.7, h + 1540, y + d * 0.35, [[170, 0], [0, 110]]);
  }
}

/** The neighbours' houses, plain and pale, so that the plot does not lie in an empty field. */
function neighbours(st: Stage, y: Yard): void {
  const { W, D } = y;
  const one = (x: number, z: number, w: number, d: number, h: number) => {
    st.box('around', x, -100, z, w, h + 100, d);
    const [e, r] = [500, Math.min(w, d) * 0.28];
    const [a, b, c, f] = [[x - e, h, z - e], [x + w + e, h, z - e], [x + w + e, h, z + d + e], [x - e, h, z + d + e]] as [number, number, number][];
    const half = Math.min(w, d) / 2 + e;
    const wide = w > d;
    const [p, q] = (wide ? [[x - e + half, h + r, z + d / 2], [x + w + e - half, h + r, z + d / 2]] : [[x + w / 2, h + r, z - e + half], [x + w / 2, h + r, z + d + e - half]]) as [number, number, number][];
    if (!a || !b || !c || !f || !p || !q) return;
    if (wide) st.faces('aroundRoof', [f, c, q, f, q, p, b, a, p, b, p, q, a, f, p, c, b, q]);
    else st.faces('aroundRoof', [a, f, q, a, q, p, c, b, p, c, p, q, b, a, p, f, c, q]);
    st.box('around', x - e, h - 60, z - e, w + 2 * e, 60, d + 2 * e);
  };
  for (const [k, side] of [-1, 1].entries()) {
    const x = (n: number) => (side < 0 ? -W * n : W * (n - 1) + W);
    const at = x(1) + (side < 0 ? 0 : 0);
    one(at + W * 0.28, D * (k ? 0.36 : 0.42), W * 0.42, D * 0.27, k ? 3300 : 6300);
    one(at + W * (side < 0 ? 0.08 : 0.62), D * 0.06, W * 0.3, D * 0.14, 2700);
    one(at + side * W + W * 0.25, D * 0.4, W * 0.45, D * 0.26, k ? 6300 : 3300);
    st.box('around', side < 0 ? -W : W, 0, D - 200, W, 1900, 200);
    st.box('around', side < 0 ? -2 * W : 2 * W, 0, D - 200, W, 1900, 200);
    st.box('around', side < 0 ? -W - 200 : 2 * W, 0, 0, 200, 1900, D);
    for (let t = 0; t < 4; t++) st.plant('olma', at + W * (0.2 + 0.22 * t), 0, D * (t % 2 ? 0.27 : 0.8), { r: 1.9, h: 4.2, seed: 40, turn: t * 80 });
  }
  for (const n of [-1, 0, 1]) {
    one(W * n + W * 0.25, -D * 0.62, W * 0.46, D * 0.27, n ? 3300 : 6300);
    for (let t = 0; t < 3; t++) st.plant('olma', W * (n + 0.2 + 0.3 * t), 0, -D * 0.16, { r: 1.9, h: 4.2, seed: 40, turn: t * 110 + n * 40 });
  }
}

/** The whole plot with the house on it. Zero is the ground, metres from the middle of the plot. */
export function plotStage(house: House, more: { house?: boolean; fence?: boolean } = {}): { st: Stage; yard: Yard; at: (x: number, up: number, y: number) => [number, number, number] } {
  const yard = makeYard(house);
  const { W, D } = yard;
  const st = new Stage(looks(house));
  st.at = new Matrix4().makeScale(0.001, 0.001, 0.001).multiply(new Matrix4().makeTranslation(-W / 2, 0, -D / 2));
  street(st, yard);
  // The ground of the plot and of the neighbours.
  for (const r of cutOut([0, 0, W, D], yard.sheds.filter((s) => s.kind === 'hovuz').map((s): Rect4 => [s.x, s.y, s.w, s.d]))) st.box('orchard', r[0], -400, r[1], r[2], 400, r[3]);
  for (const [x, y, w, d] of [[-60_000, -60_000, 60_000, 60_000 + D], [W, -60_000, 60_000, 60_000 + D], [0, -60_000, W, 60_000]] as const) st.box('lawn', x, -420, y, w, 400, d);
  neighbours(st, yard);
  const hard: Rect4[] = [[0, 0, W, 200], [0, 0, 200, D], [W - 200, 0, 200, D], [0, D - 250, W, 250], [yard.house.x, yard.house.y, yard.house.w, yard.house.d]];
  for (const a of yard.areas) if (a.kind === 'maydon' || a.kind === 'yo‘lak' || a.kind === 'gulzor' || a.kind === 'ekin') hard.push([a.x - 60, a.y - 60, a.w + 120, a.d + 120]);
  for (const s of yard.sheds) if (s.kind === 'qozonxona' || isBuilding(s.kind)) hard.push([s.x - 60, s.y - 60, s.w + 120, s.d + 120]);
  for (const s of yard.extras) if (COVERS.has(s.kind)) hard.push([s.x - 30, s.y - 30, s.w + 60, s.d + 60]);
  for (const r of cutOut([0, 0, W, D], hard)) st.lawn(...r);
  for (const a of yard.areas) {
    if (a.kind === 'maydon') {
      st.box('drive', a.x, -100, a.y, a.w, 100 + BED, a.d);
      for (const x of [a.x - 80, a.x + a.w]) st.box('curb', x, -100, a.y, 80, 100 + BED + 30, a.d, 8);
    }
    if (a.kind === 'yo‘lak') st.box('pavers', a.x, -100, a.y, a.w, 100 + BED - (a.name === 'Otmostka' ? 6 : 0), a.d);
    if (a.kind === 'ko‘cha-bog‘') st.lawn(-20_000, a.y, W + 40_000, a.d - 100);
    if (a.kind === 'gulzor') {
      st.box('earth', a.x, -100, a.y, a.w, 130, a.d);
      st.box('curb', a.x, -100, a.y - 70, a.w, 180, 70, 10);
      for (let i = 0; i < a.w / 420; i++) st.model(i % 2 ? 'periwinkle_plant' : 'flower_gazania', a.x + 200 + i * 420, 20, a.y + (i % 2 ? 200 : a.d - 220), i * 77, i % 2 ? 0.75 : 1.2);
    }
    if (a.kind === 'ekin') {
      st.box('earth', a.x, -100, a.y, a.w, 210, a.d);
      for (const [x, y, w, d] of [[a.x - 50, a.y - 50, a.w + 100, 50], [a.x - 50, a.y + a.d, a.w + 100, 50], [a.x - 50, a.y, 50, a.d], [a.x + a.w, a.y, 50, a.d]] as const) st.box('oak', x, -60, y, w, 230, d, 6);
      st.plant('ekin', a.x + a.w / 2, 110, a.y + a.d / 2, { w: a.w / 1000, d: a.d / 1000, seed: 5 });
    }
  }
  for (const s of yard.sheds) shed(st, s, s.x > yard.house.x ? 'right' : 'left');
  for (const s of yard.extras) extra(st, s);
  // A car behind the doors of a garage is not seen.
  for (const c of yard.cars) if (c.place !== 'garaj') car(st, c.x, BED, c.y, 0, c.body, c.colour);
  yard.trees.forEach((t, i) => {
    const kind = t.kind;
    // Four different trees of each kind are enough, turned they do not look the same.
    st.plant(kind, t.x, 0, t.y, { r: t.r / 1000, h: t.h / 1000, seed: kind === 'atirgul' ? i % 8 : (kind.length * 7) + (i % 2), turn: (i * 73) % 360 });
    if (kind !== 'atirgul') st.lathe('earth', t.x, 0, t.y, [[0, 45], [420, 30], [470, 0]], 20);
  });
  for (const p of yard.points) {
    if (p.kind === 'chiroq') {
      st.rod('dark', [p.x, 0, p.y], [p.x, 700, p.y], 32);
      st.rod('lampshade', [p.x, 700, p.y], [p.x, 860, p.y], 60);
      st.rod('dark', [p.x, 860, p.y], [p.x, 900, p.y], 85);
    }
    if (p.kind === 'kuzatuv' || p.kind === 'septik' || p.kind === 'suv-hisoblagich') {
      st.lathe('concrete', p.x, 0, p.y, [[p.r + 90, 0], [p.r + 90, 70], [p.r * 0.55, 80]], 36);
      st.lathe('dark', p.x, 80, p.y, [[p.r * 0.55, 0], [p.r * 0.55, 22], [0, 26]], 30);
    }
    if (p.kind === 'jo‘mrak') {
      st.rod('steel', [p.x, 0, p.y], [p.x, 750, p.y], 18);
      st.rod('steel', [p.x, 720, p.y], [p.x, 700, p.y + 160], 14);
      st.box('concrete', p.x - 220, 0, p.y - 60, 440, 70, 500, 14);
    }
    if (p.kind === 'elektr') st.box('paintedSteel', p.x - 200, 1300, yard.D - yard.fence.thick - 140, 400, 550, 140, 10);
  }
  if (more.fence !== false) fence(st, yard);
  if (more.house !== false) {
    const p = placeOnPlot(house);
    const place = () => {
      outside(st, house);
      // Pots beside the entrance and an outdoor unit of the air conditioner.
      const entry = house.floors[0]?.gaps.find((g) => g.kind === 'entry');
      const y = house.d + WALL.outer + (house.porch ? 330 : 420);
      if (entry) for (const s of [-1, 1]) st.model('potted_plant_02', entry.x + s * 950, house.porch ? 0 : -PLINTH + BED, y, s * 40, 1);
      airUnit(st, house);
    };
    if (house.sideways) st.inside(p.x + p.w - WALL.outer, PLINTH, p.y + WALL.outer, 90, place);
    else st.inside(p.x + WALL.outer, PLINTH, p.y + WALL.outer, 0, place);
  }
  return { st, yard, at: (x, up, y) => st.world(x, up, y) };
}

/** The outdoor unit hangs on its bracket on the side wall of the ground floor: under the eaves, within reach, away from windows. */
export function airUnitAt(house: House): { y: number; up: number } {
  const half = AIR_UNIT.w / 2 + 300;
  const windows = house.floors[0]?.gaps.filter((g) => g.wall === 'sharq') ?? [];
  // Beside a notch the side wall is shorter.
  const least = Math.max(0, faceOf(house, 'sharq').from + WALL.outer);
  const free = [0.8, 0.86, 0.72, 0.2, 0.14, 0.28].map((k) => house.d * k).find((y) => y > least + half && y < house.d - half && windows.every((g) => Math.abs(g.y - y) > g.width / 2 + half));
  return { y: Math.round(free ?? house.d * 0.8), up: 1500 };
}
/** Body of a usual split unit; it stands 120 mm off the wall so that air gets behind it. Millimetres. */
const AIR_UNIT = { w: 800, h: 550, d: 290, off: 120 } as const;
/** Drawn from plain blocks: the ready model of Poly Haven is a pair with a rusted one. */
function airUnit(st: Stage, house: House): void {
  const { y, up } = airUnitAt(house);
  const { w, h, d, off } = AIR_UNIT;
  // Seen from its front: x along the wall, z out of the wall.
  st.inside(house.w + WALL.outer, 0, y, 270, () => {
    for (const x of [-w / 2 + 130, w / 2 - 170]) {
      st.box('white', x, up - 420, 0, 40, 420, 6);
      st.box('white', x, up - 40, 0, 40, 40, off + d + 30, 2);
      st.bar('white', [x + 20, up - 390, 6], [x + 20, up - 40, off + d - 60], 30, 8);
      st.box('dark', x - 15, up, off + 40, 70, 18, 60, 4);
      st.box('dark', x - 15, up, off + d - 100, 70, 18, 60, 4);
    }
    st.box('white', -w / 2, up + 18, off, w, h, d, 16);
    st.box('white', -w / 2 - 8, up + h + 8, off - 8, w + 16, 22, d + 16, 8);
    // The fan behind its round guard, louvres and the cover of the taps beside it.
    const [cx, cy, face] = [-110, up + 18 + h / 2, off + d];
    st.inside(cx, 0, face, 0, () => {
      const at = st.at;
      st.at = at.clone().multiply(new Matrix4().makeRotationX(Math.PI / 2).setPosition(0, cy, 0));
      st.lathe('dark', 0, 1, 0, [[225, 0], [225, 2], [0, 2]], 48);
      for (const r of [225, 190, 155, 120, 85, 50]) st.lathe('white', 0, 6, 0, [[r + 6, 0], [r + 6, 9], [r - 3, 9], [r - 3, 0]], 48);
      st.lathe('white', 0, 6, 0, [[40, 0], [40, 14], [0, 16]], 30);
      st.at = at;
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4;
        st.rod('white', [36 * Math.cos(a), cy + 36 * Math.sin(a), 12], [226 * Math.cos(a), cy + 226 * Math.sin(a), 12], 4);
      }
    });
    for (let k = 0; k < 9; k++) st.box('dark', w / 2 - 210, up + 130 + k * 42, face, 150, 12, 3);
    st.box('white', w / 2, up + 90, off + 60, 40, 190, 170, 10);
    // The pipes go in a white cover up the wall and into the room; the water runs down in a thin pipe.
    st.box('white', w / 2 + 40, up + 150, 0, 80, h + 190, 60, 10);
    st.box('white', w / 2, up + 150, 0, 120, 80, off + 90, 10);
    st.rod('white', [w / 2 + 145, 100 - PLINTH, 25], [w / 2 + 145, up + 200, 25], 11);
  });
}

/** One building by itself on grass, as it is ordered alone. */
export function buildingStage(house: House, kind: Building, w: number, d: number): Stage {
  const st = new Stage(looks(house));
  st.at = new Matrix4().makeScale(0.001, 0.001, 0.001).multiply(new Matrix4().makeTranslation(-w / 2, 0, -d / 2));
  const own: Rect4 = [0, 0, w, d];
  const wide = 45_000;
  const field: Rect4 = [-wide, -wide, 2 * wide + w, 2 * wide + d];
  for (const r of cutOut(field, kind === 'hovuz' ? [own] : [])) st.box('lawn', r[0], -400, r[1], r[2], 400, r[3]);
  const paved: Rect4[] = kind === 'hovuz' ? cutOut([-900, -900, w + 1800, d + 1800], [own]) : kind === 'garaj' ? [[(w - DRIVE) / 2, d, DRIVE, 9000]] : [[0, d, w, 1500]];
  for (const [x, y, a, b] of paved) st.box(kind === 'garaj' ? 'drive' : 'pavers', x, -100, y, a, 100 + BED, b);
  for (const r of cutOut([-9000, -9000, w + 18_000, d + 18_000], [[-100, -100, w + 200, d + 200], ...paved])) st.lawn(...r);
  building(st, kind, 0, 0, w, d);
  for (const [i, [x, y, k]] of ([[-5200, -4200, 'olma'], [w + 5400, -5200, 'o‘rik'], [w / 2, -8200, 'gilos']] as const).entries()) st.plant(k, x, 0, y, { r: 1.7, h: 4, seed: 40 + i, turn: i * 120 });
  return st;
}

/** Where the sun stands on the ground of the scene. `street`: the side of the world that the street is on. */
export function sunWay(street: 'janub' | 'shimol' | 'sharq' | 'garb', hour: 'tong' | 'peshin' | 'oqshom' = 'peshin'): [number, number] {
  // On the drawing the street is down (+z). East and west follow from it.
  const turn = { janub: 0, sharq: 90, shimol: 180, garb: 270 }[street];
  const own = { tong: 125, peshin: 150, oqshom: 235 }[hour];
  // Azimuth from north clockwise: north is -z when the street is in the south.
  const a = ((own + turn) * Math.PI) / 180;
  return [Math.sin(a), -Math.cos(a)];
}
export type { SceneFile };
