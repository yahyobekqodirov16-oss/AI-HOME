/** Furniture for the catalog pictures. Every piece stands in the middle of its place with its back at -d/2, as on the plan. */
import { Matrix4 } from 'three';
import { CEILING, RISE, STAIR, FLIGHT, type HouseItem } from '../../shared/house-maker.js';
import type { Stage } from './stage.js';

type Vec = [number, number, number];
/** What goes with the colour of the room. */
export interface Tone {
  cloth: string;
  cloth2: string;
  wood: string;
}
export interface Around {
  tone: Tone;
  /** Free pieces of the wall behind the piece, along its width from its middle: nothing hangs before a window. */
  free: [number, number][];
}

/** A soft cushion: thick in the middle, thin at the edges. */
function pillow(st: Stage, material: string, x: number, up: number, z: number, w: number, d: number, h: number, lean = 0, turn = 0): void {
  const own = new Matrix4().makeTranslation(x, up, z).multiply(new Matrix4().makeRotationY(turn)).multiply(new Matrix4().makeRotationX(lean));
  const point = (u: number, v: number, s: number): Vec => {
    const [a, b] = [Math.sin((u - 0.5) * Math.PI), Math.sin((v - 0.5) * Math.PI)];
    const k = Math.pow(Math.max(0, (1 - a ** 4) * (1 - b ** 4)), 0.42);
    const pinch = 1 - 0.07 * (1 - Math.abs(a)) * Math.abs(b) - 0.07 * (1 - Math.abs(b)) * Math.abs(a);
    return [(a * w * pinch) / 2, (s * h * k) / 2 + (s > 0 ? 6 * Math.sin(u * 9 + v * 5) * k : 0), (b * d * pinch) / 2];
  };
  const at = st.at;
  st.at = at.clone().multiply(own);
  st.sheet(material, 18, 14, (u, v) => point(u, 1 - v, 1));
  st.sheet(material, 18, 14, (u, v) => point(u, v, -1));
  st.at = at;
}

function bed(st: Stage, w: number, d: number, tone: Tone): void {
  // A soft headboard of upright pads, a base, a mattress.
  const n = Math.max(4, Math.round(w / 260));
  for (let i = 0; i < n; i++) st.box(tone.cloth2, -w / 2 - 60 + ((w + 120) * i) / n + 4, 120, -d / 2, (w + 120) / n - 8, 1000, 90, 30);
  st.box(tone.wood, -w / 2 - 80, 60, -d / 2 - 0, w + 160, 1090, 30, 8);
  st.box(tone.cloth2, -w / 2, 80, -d / 2 + 90, w, 230, d - 90, 40);
  for (const a of [-w / 2 + 120, w / 2 - 180]) st.box(tone.wood, a, 0, d / 2 - 180, 60, 90, 60, 8);
  st.box('linen', -w / 2 + 15, 300, -d / 2 + 95, w - 30, 210, d - 110, 60);
  // The blanket hangs over three sides with folds.
  const [half, from, to, top] = [w / 2 + 25, -d / 2 + 760, d / 2 + 15, 545];
  const reach = half + 300;
  const long = to - from + 300;
  st.sheet('linen', 72, 60, (u, v) => {
    const [a, b] = [(u - 0.5) * 2 * reach, v * long];
    const over = Math.max(0, Math.abs(a) - half + 60);
    const beyond = Math.max(0, b - (to - from) + 60);
    const bend = (t: number) => (t < 90 ? [t * 0.72, (t * t) / 300] : [65 + 4 * Math.sin(t), t - 63]);
    const [ox = 0, oy = 0] = bend(over);
    const [bx = 0, by = 0] = bend(beyond);
    const wave = 11 * Math.sin(b / 95 + a / 400) * Math.min(1, over / 200) + 11 * Math.sin(a / 90) * Math.min(1, beyond / 200);
    const soft = 9 * Math.sin(a / 170 + b / 260) * Math.cos(b / 210) + 6 * Math.sin(a / 60 + b / 330);
    return [Math.sign(a) * (Math.min(Math.abs(a), half - 60) + ox + (over ? wave : 0)), top - Math.max(oy, by) + (over || beyond ? 0 : soft), from + Math.min(b, to - from - 60) + bx + (beyond ? wave : 0)];
  });
  st.box('linen', -half + 10, 515, from - 60, 2 * half - 20, 62, 210, 28);
  // A throw across the foot.
  st.sheet(tone.cloth, 60, 14, (u, v) => {
    const a = (u - 0.5) * 2 * (half + 200);
    const over = Math.max(0, Math.abs(a) - half - 12);
    return [Math.sign(a) * Math.min(Math.abs(a), half + 16) + 3 * Math.sin(v * 9), top + 20 - over + 7 * Math.sin(a / 130 + v * 4) * (over ? 0 : 1), d / 2 - 620 + v * 430 + 12 * Math.sin(a / 300)];
  });
  for (const s of [-1, 1]) {
    pillow(st, 'linen', (s * w) / 4, 660, -d / 2 + 250, w / 2 - 70, 480, 190, 0.95);
    pillow(st, 'linenBeige', (s * w) / 4, 640, -d / 2 + 400, w / 2 - 130, 440, 170, 0.85);
  }
  pillow(st, tone.cloth, 0, 640, -d / 2 + 560, 520, 330, 150, 0.8);
}

function sofa(st: Stage, w: number, d: number, tone: Tone): void {
  const arm = 190;
  st.box(tone.cloth2, -w / 2, 110, -d / 2 + 20, w, 200, d - 40, 50);
  st.box(tone.cloth2, -w / 2, 110, -d / 2, w, 640, 210, 70);
  for (const x of [-w / 2, w / 2 - arm]) st.box(tone.cloth2, x, 110, -d / 2 + 10, arm, 480, d - 20, 65);
  const n = 2;
  const seat = (w - 2 * arm) / n;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + arm + i * seat;
    st.box(tone.cloth2, x + 4, 290, -d / 2 + 190, seat - 8, 170, d - 200, 55);
    st.tilted(tone.cloth2, [x + seat / 2, 640, -d / 2 + 270], [seat - 14, 430, 190], [-0.2, 0, 0], 80);
  }
  for (const x of [-w / 2 + 80, w / 2 - 80]) for (const z of [-d / 2 + 80, d / 2 - 80]) st.rod('walnut', [x, 0, z], [x, 115, z], 16, 22);
  pillow(st, tone.cloth, -w / 2 + arm + 220, 640, -d / 2 + 430, 440, 440, 160, 1.15, 0.35);
  pillow(st, 'linen', -w / 2 + arm + 520, 620, -d / 2 + 440, 400, 400, 150, 1.1, 0.05);
  pillow(st, tone.cloth, w / 2 - arm - 230, 640, -d / 2 + 430, 440, 440, 160, 1.15, -0.35);
}

function cupboard(st: Stage, w: number, d: number, tone: Tone): void {
  const h = 2350;
  const n = Math.max(2, Math.round(w / 500));
  st.box('dark', -w / 2 + 10, 0, -d / 2, w - 20, 80, d - 60);
  st.box('front', -w / 2, 70, -d / 2, w, h - 70, d - 26, 3);
  for (let i = 0; i < n; i++) {
    const [x, one] = [-w / 2 + (w * i) / n + 2, w / n - 4];
    const mirror = n > 2 && i === Math.floor(n / 2);
    st.box(mirror ? 'mirror' : i % 2 ? tone.wood : 'front', x, 82, d / 2 - 24, one, h - 90, 22, mirror ? 0 : 3);
    if (!mirror && !(i % 2)) for (const [up, high] of [[180, 900], [1160, h - 1270]] as const) st.box('front', x + 60, up, d / 2 - 4, one - 120, high, 8, 4);
    const side = i % 2 ? x + 24 : x + one - 36;
    st.box('brass', side, 1000, d / 2, 12, 420, 24, 5);
  }
}

function shelves(st: Stage, w: number, d: number, tone: Tone): void {
  const h = 2100;
  for (const x of [-w / 2, 0 - 11, w / 2 - 22]) st.box(tone.wood, x, 0, -d / 2, 22, h, d, 2);
  for (let i = 0; i < 6; i++) st.box(tone.wood, -w / 2, i ? (h * i) / 5 - 22 : 60, -d / 2, w, 22, d, 2);
  const boxes = ['oak', 'linenBeige', 'front', 'linenBlue'] as const;
  for (let i = 0; i < 5; i++)
    for (const s of [0, 1]) {
      const [x, up] = [-w / 2 + 40 + (s * w) / 2, (i ? (h * i) / 5 : 82) + 1];
      if ((i + s) % 3 === 0) st.box(boxes[(i * 2 + s) % 4] ?? 'oak', x + 20, up, -d / 2 + 20, w / 2 - 110, 240, d - 50, 14);
      else if ((i + s) % 3 === 1)
        for (let k = 0; k < 4; k++) {
          const cx = x + 70 + k * 120;
          if (cx < x + w / 2 - 90) {
            st.lathe('glass', cx, up, 0, [[0, 0], [46, 2], [48, 10], [48, 130], [38, 155], [38, 170]], 18);
            st.lathe(['book1', 'book3', 'book4'][k % 3] ?? 'book1', cx, up + 4, 0, [[0, 0], [42, 0], [42, 110], [0, 112]], 16);
            st.lathe('steel', cx, up + 170, 0, [[40, 0], [40, 16], [0, 18]], 18);
          }
        }
      else for (let k = 0; k < 3; k++) st.box('linen', x + 30, up + k * 62, -d / 2 + 25, w / 2 - 130, 58, d - 60, 22);
    }
}

function nightstand(st: Stage, w: number, d: number, tone: Tone): void {
  st.box(tone.wood, -w / 2, 130, -d / 2, w, 370, d - 20, 6);
  for (const up of [142, 324]) {
    st.box('front', -w / 2 + 12, up, d / 2 - 24, w - 24, 172, 20, 4);
    st.rod('brass', [-50, up + 88, d / 2 + 10], [50, up + 88, d / 2 + 10], 5);
  }
  for (const x of [-w / 2 + 40, w / 2 - 40]) for (const z of [-d / 2 + 40, d / 2 - 60]) st.rod('brass', [x, 0, z], [x, 130, z], 9, 12);
  // The lamp.
  st.lathe('ceramic', -40, 500, -20, [[0, 0], [62, 0], [66, 14], [40, 40], [78, 120], [70, 190], [26, 235], [18, 260], [0, 262]]);
  st.lathe('glowSoft', -40, 745, -20, [[128, 0], [104, 190]], 32);
  st.box('book2', 60, 500, 40, 130, 22, 170, 2);
  st.box('book3', 66, 522, 46, 120, 18, 160, 2);
}

function kitchen(st: Stage, w: number, d: number, free: [number, number][]): void {
  const n = Math.round(w / 600);
  const one = w / n;
  st.box('dark', -w / 2, 0, -d / 2, w, 100, d - 60);
  st.box('front', -w / 2, 100, -d / 2, w, 770, d - 24);
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + i * one + 2;
    if (i === n - 1) {
      // The oven under the hob.
      st.box('black', x, 240, d / 2 - 24, one - 4, 590, 24, 4);
      st.box('screen', x + 60, 300, d / 2, one - 124, 340, 3);
      st.rod('steel', [x + 60, 700, d / 2 + 34], [x + one - 64, 700, d / 2 + 34], 9);
      st.box('frontDark', x, 104, d / 2 - 24, one - 4, 132, 22, 3);
    } else if (i % 2) for (const [up, h] of [[104, 300], [408, 250], [662, 200]] as const) {
      st.box('frontDark', x, up, d / 2 - 24, one - 4, h - 4, 22, 3);
      st.box('brass', x + one / 2 - 90, up + h - 40, d / 2, 180, 12, 18, 4);
    }
    else {
      st.box('frontDark', x, 104, d / 2 - 24, one - 4, 758, 22, 3);
      st.box('brass', x + one - 50, 620, d / 2, 12, 180, 18, 4);
    }
  }
  st.box('worktop', -w / 2 - 5, 870, -d / 2, w + 10, 40, d + 15, 4);
  // Sink with a tap, hob on the other side.
  const sink = -w / 2 + one * 1.5;
  st.box('steel', sink - 270, 905, -200, 540, 8, 400, 3);
  st.box('dark', sink - 235, 906, -165, 470, 8.5, 330, 2);
  st.rod('steel', [sink, 910, -235], [sink, 1210, -235], 13);
  for (let k = 0; k < 8; k++) {
    const p = (t: number): Vec => [sink, 1210 + 80 * Math.sin((t * Math.PI) / 8), -155 - 80 * Math.cos((t * Math.PI) / 8)];
    st.rod('steel', p(k), p(k + 1), 12);
  }
  const hob = w / 2 - one / 2;
  st.box('screen', hob - 285, 911, -255, 570, 7, 510, 2);
  for (const [x, z, r] of [[-130, -110, 90], [140, -110, 75], [-130, 120, 75], [140, 120, 100]] as const) st.lathe('dark', hob + x, 918, z, [[r, 0], [r, 1.5], [r - 6, 1.5], [r - 6, 0]], 30);
  st.lathe('steel', hob + 140, 920, 120, [[0, 0], [98, 0], [102, 8], [102, 120], [106, 124], [0, 132], [14, 140], [14, 160], [0, 164]], 34);
  // On the worktop.
  st.box('oak', -w / 2 + 60, 910, -d / 2 + 40, 30, 340, 240, 6);
  st.model('wooden_bowl_01', w / 2 - one * 1.6, 910, 40, 0, 0.9);
  for (const [x, z] of [[-40, 10], [40, -20], [5, 45]] as const) st.model('food_apple_01', w / 2 - one * 1.6 + x, 945, 40 + z, x * 3, 0.85);
  for (const [k, h] of [190, 160, 130].entries()) st.lathe('ceramic', -w / 2 + 200 + k * 115, 910, -d / 2 + 110, [[0, 0], [46, 0], [48, 8], [48, h - 24], [40, h - 14], [44, h], [0, h + 6]], 22);
  // Upper cupboards only where there is no window; tiles between them.
  for (const [a, b] of free) {
    if (b - a < 280) continue;
    const m = Math.max(1, Math.round((b - a) / 550));
    st.box('front', a, 1450, -d / 2, b - a, 800, 320);
    for (let i = 0; i < m; i++) {
      const [x, o] = [a + ((b - a) * i) / m + 2, (b - a) / m - 4];
      st.box('front', x, 1450, -d / 2 + 320, o, 800, 20, 3);
      st.box('brass', i % 2 ? x + 24 : x + o - 36, 1490, -d / 2 + 340, 12, 180, 16, 4);
    }
    st.box('glow', a + 40, 1444, -d / 2 + 60, b - a - 80, 6, 16);
  }
}

function toilet(st: Stage, w: number, d: number): void {
  // Hung on the wall, the cistern is inside a tiled box.
  st.box('wallTile2', -w / 2 - 120, 0, -d / 2, w + 240, 1150, 190);
  st.box('worktop', -w / 2 - 125, 1150, -d / 2, w + 250, 24, 200, 3);
  st.box('steel', -115, 960, -d / 2 + 190, 230, 150, 8, 6);
  const z = -d / 2 + 190;
  const long = d - 190;
  const own: [number, number] = [1, 1.35];
  st.lathe('ceramic', 0, 90, z + long * 0.55, [[0, 0], [70, 0], [120, 60], [165, 190], [182, 300], [182, 320], [0, 322]], 40, own);
  st.box('ceramic', -165, 130, z, 330, 285, long * 0.42, 50);
  st.lathe('white', 0, 412, z + long * 0.55, [[0, 0], [186, 0], [190, 10], [188, 30], [176, 40], [0, 44]], 40, own);
  st.box('white', -130, 412, z + 10, 260, 40, 120, 16);
}

function basin(st: Stage, w: number, d: number, tone: Tone): void {
  st.box(tone.wood, -w / 2, 330, -d / 2, w, 480, d - 20, 6);
  st.box('dark', -w / 2, 566, d / 2 - 22, w, 8, 6);
  for (const up of [450, 690]) st.box('brass', -70, up, d / 2 - 20, 140, 12, 18, 4);
  st.box('ceramic', -w / 2 - 8, 810, -d / 2, w + 16, 36, d + 6, 8);
  st.lathe('ceramic', 0, 846, 10, [[0, 8], [120, 10], [175, 80], [186, 118], [194, 118], [196, 100], [170, 20], [150, 0]], 44, [1.1, 0.85]);
  st.rod('steel', [0, 846, -d / 2 + 50], [0, 1090, -d / 2 + 50], 15);
  st.rod('steel', [0, 1080, -d / 2 + 50], [0, 1060, -d / 2 + 190], 11);
  st.box('mirror', -w / 2, 1150, -d / 2 + 22, w, 850, 5);
  st.box('glow', -w / 2 - 12, 1138, -d / 2 + 8, w + 24, 874, 8);
  st.lathe('glass', w / 2 - 70, 848, -40, [[0, 0], [32, 0], [32, 110], [10, 130], [10, 160], [0, 160]], 18);
}

function shower(st: Stage, w: number, d: number): void {
  st.box('white', -w / 2, 0, -d / 2, w, 60, d, 12);
  st.lathe('steel', 0, 60, 0, [[55, 0], [55, 4], [0, 4]], 26);
  const h = 2000;
  for (const [x, z, a, b] of [[-w / 2, d / 2 - 8, w * 0.52, 8], [-w / 2, -d / 2, 8, d]] as const) st.box('glass', x, 60, z, a, h, b);
  st.box('steel', -w / 2 - 6, h + 55, d / 2 - 16, w + 6, 24, 24, 5);
  st.box('steel', -w / 2 - 6, h + 55, -d / 2, 24, 24, d, 5);
  for (const [x, z] of [[-w / 2, d / 2 - 4], [w / 2 - 14, d / 2 - 4]] as const) st.box('steel', x - 6, 60, z - 10, 20, h, 20, 3);
  // Pipe, wide head, mixer.
  st.rod('steel', [w / 2 - 60, 900, -d / 2 + 60], [w / 2 - 60, 2150, -d / 2 + 60], 12);
  st.rod('steel', [w / 2 - 60, 2150, -d / 2 + 60], [w / 2 - 300, 2150, -d / 2 + 300], 12);
  st.lathe('steel', w / 2 - 300, 2105, -d / 2 + 300, [[0, 0], [130, 0], [130, 14], [20, 40], [0, 44]], 34);
  st.rod('steel', [w / 2 - 190, 1050, -d / 2 + 60], [w / 2 - 10, 1050, -d / 2 + 60], 24);
}

function washer(st: Stage, w: number, d: number): void {
  st.box('white', -w / 2 + 5, 10, -d / 2, w - 10, 840, d - 20, 14);
  const own = new Matrix4().makeRotationX(Math.PI / 2).setPosition(0, 430, d / 2 - 20);
  const at = st.at;
  st.at = at.clone().multiply(own);
  st.lathe('steel', 0, 0, 0, [[205, 0], [205, 18], [180, 34], [165, 34], [165, 0]], 44);
  st.lathe('screen', 0, 0, 0, [[165, 10], [120, 34], [0, 44]], 40);
  st.at = at;
  st.box('dark', 20, 740, d / 2 - 22, 180, 60, 4, 2);
  for (const k of [0, 1, 2]) st.box('linen', -210, 850 + k * 46, -160, 400, 44, 300, 18);
}

/** Two flights with a landing by the outer wall: the sizes are those of the drawings. */
export function stairs(st: Stage, w: number, d: number): void {
  const [land, steps, going] = [STAIR.landing, FLIGHT - 1, STAIR.going];
  const front = -d / 2 + land + steps * going;
  // One piece of concrete with a straight underside, wooden boards on the steps.
  const flight = (x: number, base: number, way: 1 | -1) => {
    const start = way > 0 ? front : -d / 2 + land;
    const top = Array.from({ length: steps }, (_, k): [number, number][] => [[k * going, RISE * (k + 1) - 34], [(k + 1) * going, RISE * (k + 1) - 34]]).flat();
    const [end, under] = [steps * going, 175];
    const foot: [number, number][] = base ? [[0, -under]] : [[(under * going) / RISE, 0], [0, 0]];
    const own = new Matrix4().makeRotationY((way * Math.PI) / 2).setPosition(way > 0 ? x : x + STAIR.width, base, start);
    st.profile('white', [...top, [end, RISE * steps - under], ...foot], STAIR.width, own);
    for (let k = 0; k < steps; k++) st.box('oak', x - 12, base + RISE * (k + 1) - 34, way > 0 ? front - (k + 1) * going : -d / 2 + land + k * going - 25, STAIR.width + 24, 34, going + 25, 6);
  };
  const left = -w / 2;
  const right = w / 2 - STAIR.width;
  flight(left, 0, 1);
  const half = RISE * FLIGHT;
  st.box('white', -w / 2, half - 180, -d / 2, w, 146, land);
  st.box('oak', -w / 2, half - 34, -d / 2, w, 34, land + 25, 6);
  flight(right, half, -1);
  // Rails along the gap between the flights.
  const rail = (x: number, z0: number, z1: number, u0: number, u1: number) => {
    st.bar('oak', [x, u0 + STAIR.rail, z0], [x, u1 + STAIR.rail, z1], 60, 46);
    st.bar('dark', [x, u0 + 110, z0], [x, u1 + 110, z1], 24, 14);
    const n = Math.round(Math.abs(z1 - z0) / 110);
    for (let k = 0; k <= n; k++) {
      const [z, u] = [z0 + ((z1 - z0) * k) / n, u0 + ((u1 - u0) * k) / n];
      const post = k === 0 || k === n;
      st.box(post ? 'oak' : 'dark', x - (post ? 32 : 7), u - (post ? 30 : -110), z - (post ? 32 : 7), post ? 64 : 14, STAIR.rail + (post ? 70 : -110), post ? 64 : 14, post ? 8 : 0);
    }
  };
  rail(left + STAIR.width + 18, front - 40, -d / 2 + land + 30, RISE, half);
  rail(right - 18, -d / 2 + land + 30, front - 40, half, 2 * half - RISE);
}

const FRAMES = [[420, 560], [420, 560], [560, 420]] as const;
export function picture(st: Stage, x: number, up: number, z: number, w: number, h: number, colours: [string, string, string]): void {
  st.box('oak', x - w / 2, up, z, w, h, 24, 3);
  st.box('paper', x - w / 2 + 16, up + 16, z + 20, w - 32, h - 32, 6);
  // Plain shapes of our own, not somebody's painting.
  const [a, b, c] = colours;
  st.box(a, x - w * 0.26, up + h * 0.2, z + 26, w * 0.52, h * 0.24, 1.5);
  const at = st.at;
  st.at = at.clone().multiply(new Matrix4().makeRotationX(Math.PI / 2).setPosition(x + w * 0.06, up + h * 0.6, z + 27));
  st.lathe(b, 0, 0, 0, [[w * 0.2, 0], [w * 0.2, 1.4], [0, 1.4]], 40);
  st.at = at;
  st.box(c, x - w * 0.26, up + h * 0.46, z + 26, w * 0.3, h * 0.05, 1.8);
}

/** One piece of the plan. Pieces that are not known stay a plain box, so that nothing is left out silently. */
export function furnish(st: Stage, item: HouseItem, around: Around): void {
  const { w, d, type } = item;
  const { tone, free } = around;
  st.inside(item.x, 0, item.y, item.turn, () => {
    const pictures = (n: number, up: number) => {
      for (let i = 0; i < n; i++) {
        const [pw, ph] = FRAMES[i % 3] ?? [400, 500];
        const x = (i - (n - 1) / 2) * 560;
        if (free.some(([a, b]) => x - pw / 2 > a && x + pw / 2 < b)) picture(st, x, up, -d / 2 + 4, pw, ph, [['book2', 'book1', 'brass'], ['book3', 'book4', 'book1'], ['book4', 'book3', 'book2']][i % 3] as [string, string, string]);
      }
    };
    switch (type) {
      case 'bed':
        bed(st, w, d - 30, tone);
        return pictures(2, 1450);
      case 'sofa':
        sofa(st, w, d, tone);
        return pictures(3, 1350);
      case 'nightstand':
        return nightstand(st, w, d, tone);
      case 'wardrobe':
        return cupboard(st, w, d, tone);
      case 'bookshelf':
        return shelves(st, w, d, tone);
      case 'counter':
        return kitchen(st, w, d, free);
      case 'fridge':
        st.box('steel', -w / 2 + 20, 30, -d / 2, w - 40, 1960, d - 60, 12);
        st.box('dark', -w / 2 + 20, 760, d / 2 - 64, w - 40, 6, 6);
        for (const [up, h] of [[460, 260], [820, 420]] as const) st.box('dark', -w / 2 + 60, up, d / 2 - 60, 18, h, 30, 6);
        return;
      case 'table':
        st.box(tone.wood, -w / 2, 715, -d / 2, w, 35, d, 14);
        st.box(tone.wood, -w / 2 + 90, 640, -d / 2 + 90, w - 180, 75, d - 180, 4);
        for (const x of [-w / 2 + 100, w / 2 - 100]) for (const z of [-d / 2 + 100, d / 2 - 100]) st.rod(tone.wood, [x, 0, z], [x * 0.96, 700, z * 0.96], 22, 34);
        st.model('ceramic_vase_01', 0, 750, 0, 0, 0.7);
        st.model('tea_set_01', w * 0.22, 750, 30, 20, 0.6);
        return;
      case 'chair':
        return st.model('dining_chair_02', 0, 0, 0);
      case 'coffeetable':
        st.model('modern_coffee_table_01', 0, 0, 0, 90, [d / 600, 1, w / 1200]);
        st.model('wooden_bowl_01', -w * 0.2, 392, 0);
        st.box('book2', w * 0.12, 392, -90, 230, 26, 170, 2);
        return st.box('book3', w * 0.14, 418, -80, 200, 20, 150, 2);
      case 'tvstand':
        st.model('modern_wooden_cabinet', 0, 0, -d / 2 + 255 * (d / 520), 0, [w / 2440, 0.75, d / 520]);
        st.model('ceramic_vase_03', w / 2 - 130, 510, 0);
        return st.model('potted_plant_04', -w / 2 + 130, 510, 0);
      case 'tv':
        st.box('black', -w / 2, 820, -d / 2, w, w * 0.57, 40, 5);
        return st.box('screen', -w / 2 + 8, 830, -d / 2 + 40, w - 16, w * 0.57 - 18, 2);
      case 'rug':
        st.box('rugEdge', -w / 2, 0, -d / 2, w, 9, d, 4);
        return st.box('rug', -w / 2 + 70, 2, -d / 2 + 70, w - 140, 10, d - 140, 4);
      case 'shoecab':
        st.box(tone.wood, -w / 2, 120, -d / 2, w, 560, d - 20, 8);
        for (const s of [0, 1]) st.box('front', -w / 2 + 14 + (s * w) / 2, 134, d / 2 - 22, w / 2 - 28, 532, 18, 5);
        st.box('linenBeige', -w / 2 + 20, 680, -d / 2 + 20, w - 40, 60, d - 60, 26);
        st.box('brass', -w / 2 + 60, 980, -d / 2, w - 120, 1000, 12, 6);
        return st.box('mirror', -w / 2 + 72, 992, -d / 2 + 12, w - 144, 976, 3);
      case 'shower':
        return shower(st, w, d);
      case 'toilet':
        return toilet(st, w, d);
      case 'vanity':
        return basin(st, w, d, tone);
      case 'washer':
        return washer(st, w, d);
      case 'stair-u':
        return stairs(st, w, d);
      default:
        st.box(tone.wood, -w / 2, 0, -d / 2, w, 750, d, 10);
    }
  });
  void CEILING;
}
