/** Furniture for the catalog pictures. Every piece stands in the middle of its place with its back at -d/2, as on the plan. */
import { Euler, Matrix4 } from 'three';
import { carpet } from '../../shared/carpet.js';
import { bedFrame, blocksOf, topAt, type Block, type Paint } from '../../shared/piece-shapes.js';
import { readyAsset } from '../../shared/ready-models.js';
import { STAIR, type HouseItem, type Tall } from '../../shared/house-maker.js';
import type { Stage } from './stage.js';

type Vec = [number, number, number];
/** What goes with the colour of the room. */
export interface Tone {
  cloth: string;
  cloth2: string;
  wood: string;
  /** Colours of the carpet, see shared/carpet.ts. */
  rug: readonly [string, string, string | null, string | null] | null;
}
export interface Around {
  tone: Tone;
  /** Heights of the storey, for the stairs. */
  tall: Tall;
  /** Free pieces of the wall behind the piece, along its width from its middle: nothing hangs before a window. */
  free: [number, number][];
}

/** The bigger cloth is the chosen one; what lies on it is quiet, or light where the chosen one is quiet itself. */
export const clothOf = (soft: string): Pick<Tone, 'cloth' | 'cloth2'> => ({ cloth: soft === 'bej' || soft === 'kulrang' ? 'linen' : 'linenBeige', cloth2: `mato-${soft}` });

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

/** The bed by its shape, and real cloth on it. */
function bed(st: Stage, w: number, d: number, model: string, tone: Tone): void {
  body(st, bedFrame(w, d, model), tone);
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

const PAINTS: Record<Exclude<Paint, 'soft' | 'quiet' | 'wood'>, string> = {
  metal: 'dark', front: 'front', brass: 'brass', steel: 'steel', glass: 'glass', mirror: 'mirror', ceramic: 'ceramic', screen: 'black', light: 'glowSoft',
  leaf: 'leaf', clay: 'clay', straw: 'straw', stone: 'stone', water: 'tank', red: 'book1', blue: 'book2', sand: 'book3', green: 'book4',
};
/** The same bodies as on the phone, in real cloth and wood. */
export function body(st: Stage, blocks: Block[], tone: Tone, own: Partial<Record<Paint, string>> = {}): void {
  const paint: Record<Paint, string> = { ...PAINTS, soft: tone.cloth2, quiet: tone.cloth, wood: tone.wood, ...own };
  for (const b of blocks) {
    const material = paint[b.paint];
    const [lean, spin, roll] = [b.lean ?? 0, b.spin ?? 0, b.roll ?? 0];
    if (b.ball || b.round) {
      const at = st.at;
      st.at = at.clone().multiply(new Matrix4().makeRotationFromEuler(new Euler(lean, spin, roll)).setPosition(b.x, b.up + b.h / 2, b.z));
      if (b.ball) st.ball(material, [0, 0, 0], [b.w / 2, b.h / 2, b.d / 2]);
      else {
        const [foot, top, h] = [b.w / 2, (b.top ?? b.w) / 2, b.h / 2];
        const edge = Math.min(3, h / 2, top / 3);
        st.lathe(material, 0, 0, 0, [[0, -h], [foot, -h], [top, h - edge], [top - edge, h], [0, h]], foot > 60 ? 44 : 18, [1, b.d / b.w]);
      }
      st.at = at;
    } else if (b.paint === 'quiet' && b.r > 45 && !roll) pillow(st, material, b.x, b.up + b.h / 2, b.z, b.w, Math.max(b.h, b.d), Math.min(b.h, b.d) * 1.25, b.h > b.d ? Math.PI / 2 + lean : lean, spin);
    else if (lean || spin || roll) st.tilted(material, [b.x, b.up + b.h / 2, b.z], [b.w, b.h, b.d], [lean, spin, roll], b.r);
    else st.box(material, b.x - b.w / 2, b.up, b.z - b.d / 2, b.w, b.h, b.d, b.r);
  }
}

function rug(st: Stage, w: number, d: number, tone: Tone): void {
  if (!tone.rug) return;
  const wool = (color: string) => `gilam-${color.slice(1)}`;
  st.box(wool(tone.rug[1]), -w / 2, 0, -d / 2, w, 9, d, 4);
  // Thin pieces, each above those it lies on: nearer than half a millimetre the renderer mixes them up.
  const laid: { box: [number, number, number, number]; level: number }[] = [];
  carpet(w, d, tone.rug).slice(1).forEach(({ color, points }) => {
    const [xs, zs] = [points.map((p) => p[0]), points.map((p) => p[1])];
    const own: [number, number, number, number] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    const level = 1 + Math.max(0, ...laid.filter(({ box: b }) => own[0] < b[1] && own[1] > b[0] && own[2] < b[3] && own[3] > b[2]).map((x) => x.level));
    laid.push({ box: own, level });
    const up = 9 + level * 0.7;
    const [first, ...rest] = points.map(([x, z]): Vec => [x, up, z]);
    for (let k = 0; k + 1 < rest.length; k++) st.faces(wool(color), [first as Vec, rest[k + 1] as Vec, rest[k] as Vec]);
  });
}

/** Mats to sit on along the wall with a row of pillows behind, as guests are received. */
function mats(st: Stage, w: number, d: number, tone: Tone): void {
  st.box(tone.cloth2, -w / 2, 0, -d / 2, w, 150, d, 55);
  st.box('linenBeige', -w / 2 + 30, 60, d / 2 - 14, w - 60, 26, 18, 8);
  const n = Math.max(1, Math.round(w / 700));
  for (let i = 0; i < n; i++) pillow(st, i % 2 ? 'linenBeige' : tone.cloth2, -w / 2 + (w * (i + 0.5)) / n, 330, -d / 2 + 130, w / n - 60, 420, 170, 1.25);
}

function bathtub(st: Stage, w: number, d: number): void {
  const wall = 60;
  st.box('ceramic', -w / 2, 0, -d / 2, w, 150, d, 30);
  for (const z of [-d / 2, d / 2 - wall]) st.box('ceramic', -w / 2, 60, z, w, 520, wall, 26);
  for (const x of [-w / 2, w / 2 - wall]) st.box('ceramic', x, 60, -d / 2, wall, 520, d, 26);
  // The hollow slopes at the head.
  st.tilted('ceramic', [-w / 2 + 210, 330, 0], [60, 520, d - 110], [0, 0, 0.42], 20);
  st.lathe('steel', w / 2 - 260, 151, 0, [[0, 0], [34, 0], [34, 4], [0, 4]], 24);
  st.rod('steel', [w / 2 - 30, 580, 0], [w / 2 - 30, 740, 0], 15);
  st.rod('steel', [w / 2 - 30, 730, 0], [w / 2 - 190, 715, 0], 13);
  for (const z of [-90, 90]) st.lathe('steel', w / 2 - 30, 580, z, [[0, 0], [20, 0], [24, 50], [0, 54]], 20);
  st.box('linen', -120, 570, d / 2 - 75, 320, 24, 90, 10);
}

function kitchen(st: Stage, w: number, d: number, free: [number, number][], tone: Tone): void {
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
      st.box(tone.wood, x, 104, d / 2 - 24, one - 4, 132, 22, 3);
    } else if (i % 2) for (const [up, h] of [[104, 300], [408, 250], [662, 200]] as const) {
      st.box(tone.wood, x, up, d / 2 - 24, one - 4, h - 4, 22, 3);
      st.box('brass', x + one / 2 - 90, up + h - 40, d / 2, 180, 12, 18, 4);
    }
    else {
      st.box(tone.wood, x, 104, d / 2 - 24, one - 4, 758, 22, 3);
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
export function stairs(st: Stage, w: number, d: number, { perFlight, riser }: Tall): void {
  const [land, steps, going] = [STAIR.landing, perFlight - 1, STAIR.going];
  const front = -d / 2 + land + steps * going;
  // One piece of concrete with a straight underside, wooden boards on the steps.
  const flight = (x: number, base: number, way: 1 | -1) => {
    const start = way > 0 ? front : -d / 2 + land;
    const top = Array.from({ length: steps }, (_, k): [number, number][] => [[k * going, riser * (k + 1) - 34], [(k + 1) * going, riser * (k + 1) - 34]]).flat();
    const [end, under] = [steps * going, 175];
    const foot: [number, number][] = base ? [[0, -under]] : [[(under * going) / riser, 0], [0, 0]];
    const own = new Matrix4().makeRotationY((way * Math.PI) / 2).setPosition(way > 0 ? x : x + STAIR.width, base, start);
    st.profile('white', [...top, [end, riser * steps - under], ...foot], STAIR.width, own);
    for (let k = 0; k < steps; k++) st.box('oak', x - 12, base + riser * (k + 1) - 34, way > 0 ? front - (k + 1) * going : -d / 2 + land + k * going - 25, STAIR.width + 24, 34, going + 25, 6);
  };
  const left = -w / 2;
  const right = w / 2 - STAIR.width;
  flight(left, 0, 1);
  const half = riser * perFlight;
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
  rail(left + STAIR.width + 18, front - 40, -d / 2 + land + 30, riser, half);
  rail(right - 18, -d / 2 + land + 30, front - 40, half, 2 * half - riser);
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

/** What stands on it, wherever its shape has a top: a tea set, a vase, books. */
function dress(st: Stage, { type, w }: HouseItem, blocks: Block[]): void {
  const stand = (name: string, x: number, z: number, turn = 0, s = 1) => {
    const up = topAt(blocks, x, z);
    if (up !== null) st.model(name, x, up, z, turn, s);
  };
  const books = (x: number, z: number) => {
    const up = topAt(blocks, x, z);
    if (up === null) return;
    st.box('book2', x - 115, up, z - 85, 230, 26, 170, 2);
    st.box('book3', x - 100, up + 26, z - 75, 200, 20, 150, 2);
  };
  if (type === 'table') {
    stand('ceramic_vase_01', 0, 0, 0, 0.7);
    stand('tea_set_01', w * 0.22, 30, 20, 0.6);
  } else if (type === 'coffeetable') {
    stand('wooden_bowl_01', -w * 0.2, 0);
    books(w * 0.24, 0);
  } else if (type === 'xontaxta') {
    stand('tea_set_01', -w * 0.18, 20, 20, 0.7);
    stand('wooden_bowl_01', w * 0.2, 0, 0, 1.1);
  } else if (type === 'dresser') stand('ceramic_vase_03', w / 2 - 160, 0);
  else if (type === 'tvstand') {
    stand('ceramic_vase_03', w / 2 - 130, 0);
    stand('potted_plant_04', -w / 2 + 130, 0);
  } else if (type === 'orol') stand('wooden_bowl_01', -w * 0.2, 60, 0, 1.2);
  else if (type === 'konsol') stand('ceramic_vase_01', -w * 0.3, 30, 0, 0.7);
}
/** One piece of the plan. Pieces that are not known stay a plain box, so that nothing is left out silently. */
export function furnish(st: Stage, item: HouseItem, around: Around): void {
  const { w, d, type } = item;
  const { free } = around;
  // What was chosen for this one thing goes before the colours of its room.
  const tone: Tone = { ...around.tone, ...(item.soft && clothOf(item.soft)), ...(item.wood && { wood: `yogoch-${item.wood}` }) };
  const blocks = blocksOf(item);
  st.inside(item.x, 0, item.y, item.turn, () => {
    const pictures = (n: number, up: number) => {
      for (let i = 0; i < n; i++) {
        const [pw, ph] = FRAMES[i % 3] ?? [400, 500];
        const x = (i - (n - 1) / 2) * 560;
        if (free.some(([a, b]) => x - pw / 2 > a && x + pw / 2 < b)) picture(st, x, up, -d / 2 + 4, pw, ph, [['book2', 'book1', 'brass'], ['book3', 'book4', 'book1'], ['book4', 'book3', 'book2']][i % 3] as [string, string, string]);
      }
    };
    if (item.ready) {
      st.model(readyAsset(item.ready), 0, 0, 0);
      if (type === 'sofa') pictures(3, 1350);
      return;
    }
    if (type === 'bed') {
      bed(st, w, d - 30, item.model ?? 'zamonaviy', tone);
      return pictures(2, 1450);
    }
    if (blocks) {
      body(st, blocks, tone);
      dress(st, item, blocks);
      if (type === 'sofa' || type === 'cornersofa') pictures(3, 1350);
      return;
    }
    switch (type) {
      case 'counter':
        return kitchen(st, w, d, free, tone);
      case 'fridge':
        st.box('steel', -w / 2 + 20, 30, -d / 2, w - 40, 1960, d - 60, 12);
        st.box('dark', -w / 2 + 20, 760, d / 2 - 64, w - 40, 6, 6);
        for (const [up, h] of [[460, 260], [820, 420]] as const) st.box('dark', -w / 2 + 60, up, d / 2 - 60, 18, h, 30, 6);
        return;
      case 'plant':
        return st.model('potted_plant_01', 0, 0, 0, 30);
      case 'tv':
        st.box('black', -w / 2, 820, -d / 2, w, w * 0.57, 40, 5);
        return st.box('screen', -w / 2 + 8, 830, -d / 2 + 40, w - 16, w * 0.57 - 18, 2);
      case 'rug':
        return rug(st, w, d, tone);
      case 'korpacha':
        return mats(st, w, d, tone);
      case 'bathtub':
        return bathtub(st, w, d);
      case 'shower':
        return shower(st, w, d);
      case 'toilet':
        return toilet(st, w, d);
      case 'vanity':
        return basin(st, w, d, tone);
      case 'washer':
        return washer(st, w, d);
      case 'stair-u':
        return stairs(st, w, d, around.tall);
      default:
        st.box(tone.wood, -w / 2, 0, -d / 2, w, 750, d, 10);
    }
  });
}
