/** Bodies of the smaller things of the yard, written in the blocks of piece-blocks.ts; the front looks to +z. */
import { across, at, ball, both, disc, four, legs, lying, turned, type Block, type Paint } from './piece-blocks.js';
import type { YardExtra } from './yard-things.js';

type V = [number, number, number];
/** A round bar from point to point. */
const rod = (paint: Paint, a: V, b: V, thick: number): Block => {
  const [x, y, z] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const long = Math.hypot(x, y, z);
  return at(paint, (a[0] + b[0]) / 2, (a[1] + b[1] - long) / 2, (a[2] + b[2]) / 2, thick, long, thick, 0, { round: true, roll: -Math.asin(x / long), lean: Math.atan2(z, y) });
};
/** The same shape elsewhere: moved, not turned. */
const moved = (list: Block[], x: number, up: number, z: number) => list.map((b) => ({ ...b, x: b.x + x, up: b.up + up, z: b.z + z }));
/** Turned around the middle on the spot by quarters. */
const quarter = (list: Block[], n: number): Block[] => {
  let out = list;
  for (let i = 0; i < n; i++) out = out.map((b) => ({ ...b, x: b.z, z: -b.x, spin: (b.spin ?? 0) + Math.PI / 2 }));
  return out;
};
/** A wheel that stands across the thing: seen from its side. */
const wheel = (x: number, r: number, z: number, spokes = 8): Block[] => {
  const n = 18;
  const on = (k: number, q: number): V => [x + q * Math.cos((k * 2 * Math.PI) / n), r + q * Math.sin((k * 2 * Math.PI) / n), z];
  return [
    ...Array.from({ length: n }, (_, k) => rod('screen', on(k, r - 18), on(k + 1, r - 18), 36)),
    ...Array.from({ length: spokes }, (_, k) => rod('steel', on((k * n) / spokes, 12), on((k * n) / spokes, r - 30), 5)),
    disc('steel', x, r, z, 40, 60),
  ];
};
/** Seen from its side: the front wheel is to the right. */
const bicycle = (paint: Paint, z: number): Block[] => {
  const [rear, front, crank, seat, low]: [V, V, V, V, V] = [[-520, 330, z], [540, 330, z], [-60, 300, z], [-210, 800, z], [400, 760, z]];
  return [
    ...wheel(-520, 330, z), ...wheel(540, 330, z),
    rod(paint, crank, seat, 34), rod(paint, crank, low, 36), rod(paint, [-190, 740, z], [375, 830, z], 34),
    ...[-34, 34].flatMap((s) => [rod(paint, [rear[0], 330, z + s], [-60, 300, z + s / 3], 18), rod(paint, [rear[0], 330, z + s], [-190, 740, z + s / 4], 16), rod(paint, [front[0], 330, z + s], [low[0], 760, z + s], 20)]),
    rod(paint, low, [350, 960, z], 34), rod('steel', seat, [-240, 900, z], 26),
    at('screen', -245, 895, z, 260, 55, 140, 26), rod('steel', [350, 960, z - 280], [350, 960, z + 280], 24),
    ...[-1, 1].map((s) => rod('screen', [350, 960, z + s * 290], [300, 955, z + s * 190], 32)),
    disc('steel', -60, 300, z + 40, 170, 8), rod('metal', [-60, 300, z + 50], [30, 160, z + 60], 18), rod('metal', [-60, 300, z - 50], [-150, 440, z - 60], 18),
    at('screen', 40, 150, z + 100, 90, 20, 80, 6), at('screen', -160, 430, z - 100, 90, 20, 80, 6),
  ];
};
const chair = (paint: Paint): Block[] => [
  ...legs('wood', 480, 480, 430, 42, 25), at(paint, 0, 430, 0, 480, 55, 480, 22),
  ...both((s) => at('wood', s * 210, 430, -215, 42, 440, 42, 6, { lean: -0.1 })),
  ...[560, 670, 780].map((y) => at('wood', 0, y, -225 - (y - 560) * 0.1, 400, 70, 22, 8, { lean: -0.1 })),
];
const lounger = (paint: Paint, x: number): Block[] => [
  ...four(640, 1800, 90, (a, z) => at('wood', x + a, 0, z, 60, 290, 60, 6)),
  ...both((s) => at('wood', x + s * 300, 270, 0, 55, 80, 1900, 8)),
  ...Array.from({ length: 13 }, (_, i) => at('wood', x, 325, -120 + i * 85, 560, 24, 66, 6)),
  at(paint, x, 350, 390, 560, 90, 1120, 40),
  at(paint, x, 545, -450, 560, 90, 760, 40, { lean: 0.72 }),
  at('wood', x, 500, -480, 560, 26, 780, 6, { lean: 0.72 }),
  at('quiet', x, 755, -640, 440, 100, 240, 50, { lean: 0.72 }),
];
const bin = (paint: Paint, x: number): Block[] => [
  at(paint, x, 90, 0, 480, 830, 520, 30), at(paint, x, 920, 20, 540, 55, 590, 24), at('screen', x, 925, 320, 300, 34, 40, 12),
  at('screen', x, 860, -300, 380, 40, 50, 14), ...both((s) => ({ ...lying('screen', x + s * 200, 95, -220, 190, 60, 'x') })),
  at('quiet', x, 560, 262, 220, 150, 4, 1),
];

const SHAPES: Record<YardExtra, (w: number, d: number, h: number) => Block[]> = {
  skameyka: (w, d) => [
    ...both((s) => [at('metal', s * (w / 2 - 160), 0, 0, 60, 40, d - 60, 8), at('metal', s * (w / 2 - 160), 0, 190, 55, 430, 55, 8), at('metal', s * (w / 2 - 160), 0, -170, 55, 860, 55, 8, { lean: -0.13 }), at('metal', s * (w / 2 - 160), 390, 20, 55, 45, 430, 8), at('metal', s * (w / 2 - 160), 620, 20, 60, 40, 440, 12)]),
    ...[-140, -30, 80, 190].map((z) => at('wood', 0, 435, z, w, 36, 98, 8)),
    ...[540, 660, 780].map((y) => at('wood', 0, y, -190 - (y - 540) * 0.13, w, 95, 32, 8, { lean: -0.13 })),
  ],
  belanchak: (w, d, h) => [
    ...both((s) => [rod('metal', [s * (w / 2 - 60), 0, d / 2 - 60], [s * (w / 2 - 160), h - 120, 0], 60), rod('metal', [s * (w / 2 - 60), 0, -d / 2 + 60], [s * (w / 2 - 160), h - 120, 0], 60), rod('metal', [s * (w / 2 - 75), 260, -d / 2 + 130], [s * (w / 2 - 75), 260, d / 2 - 130], 34)]),
    lying('metal', 0, h - 120, 0, 70, w - 260, 'x'),
    at('soft', 0, h - 75, 0, w - 60, 34, d - 220, 14), ...both((s) => at('soft', 0, h - 190, s * (d / 2 - 115), w - 60, 130, 14, 5)),
    at('metal', 0, 440, 60, w - 520, 40, 620, 14), at('soft', 0, 475, 70, w - 540, 130, 600, 55), at('soft', 0, 560, -245, w - 540, 520, 130, 55, { lean: -0.22 }),
    ...both((s) => [at('quiet', s * (w / 2 - 480), 600, -120, 420, 380, 130, 60, { lean: -0.4 }), rod('steel', [s * (w / 2 - 270), 470, 330], [s * (w / 2 - 270), h - 130, 0], 16), rod('steel', [s * (w / 2 - 270), 1060, -330], [s * (w / 2 - 270), h - 130, 0], 16), at('metal', s * (w / 2 - 285), 690, 60, 50, 40, 600, 16)]),
  ],
  stol: (_w, _d, h) => [
    at('wood', 0, 715, 0, 1150, 40, 1150, 0, { round: true }), ...turned('metal', 0, 0, 0, [[50, 620, 560], [665, 90]]),
    ...[0, 1, 2, 3].flatMap((k) => quarter(moved(chair('soft'), 0, 0, -760), k)),
    // The parasol through the middle of the table.
    at('wood', 0, 700, 0, 46, h - 720, 46, 0, { round: true }), at('soft', 0, h - 480, 0, 2560, 420, 2560, 0, { round: true, top: 130 }), ball('wood', 0, h - 80, 0, 80),
    at('ceramic', 260, 755, 180, 90, 90, 90, 0, { round: true }), at('ceramic', -240, 755, -160, 230, 40, 230, 0, { round: true, top: 280 }), ...[[-280, -150], [-200, -190], [-230, -120]].map(([x, z]) => ball('red', x!, 785, z!, 75)),
  ],
  mangal: (w, d) => [
    ...legs('metal', w, d - 200, 720, 42, 60), at('metal', 0, 220, 0, w - 160, 22, d - 300, 4),
    at('screen', 0, 700, 0, w, 30, d - 160, 4), ...both((s) => at('screen', 0, 720, s * (d / 2 - 90), w, 170, 16, 3)), ...both((s) => at('screen', s * (w / 2 - 8), 720, 0, 16, 170, d - 180, 3)),
    at('red', 0, 730, 0, w - 60, 45, d - 230, 10), ...across(9, w - 120, (x, _, i) => [ball('metal', x, 740, (i % 3) * 70 - 70, 95, 60, 80)]),
    // Skewers with meat over the coals.
    ...across(7, w - 200, (x) => [lying('steel', x, 905, 40, 9, d - 40, 'z'), ...[-100, -45, 10, 65].map((z) => at('clay', x, 885, z, 50, 42, 44, 14))]),
    ...Array.from({ length: 5 }, (_, i) => lying('wood', -w / 2 + 200 + i * 120, 290, 0, 95, d - 380, 'z')), at('wood', w / 2 + 130, 690, 0, 260, 34, d - 180, 8),
  ],
  maydoncha: (w, d, h) => {
    const [tx, tz, up] = [-w / 2 + 850, -d / 2 + 800, 1250];
    return [
      at('wood', 0, 0, 0, w, 90, 90, 10, {}), ...[-1, 1].flatMap((s) => [at('wood', 0, 0, s * (d / 2 - 45), w, 160, 90, 12), at('wood', s * (w / 2 - 45), 0, 0, 90, 160, d - 180, 12)]), at('sand', 0, 0, 0, w - 180, 95, d - 180, 0),
      // A tower with a roof, a ladder behind and a slide in front.
      ...[-1, 1].flatMap((a) => [-1, 1].map((b) => at('wood', tx + a * 480, 0, tz + b * 480, 90, h - 420, 90, 8))), at('wood', tx, up - 40, tz, 1050, 50, 1050, 6),
      ...both((s) => at('red', tx, h - 340, tz + s * 330, 1260, 30, 800, 6, { lean: s * 0.72 })), ...both((s) => [at('blue', tx + s * 480, up + 120, tz, 26, 480, 880, 6)]), ...[300, 580, 860, 1130].map((y) => lying('wood', tx, y, tz - 560, 55, 760, 'x')), ...both((s) => at('wood', tx + s * 380, 0, tz - 560, 60, 1700, 60, 8)),
      at('green', tx, 640, tz + 1240, 560, 40, 1860, 16, { lean: 0.64 }), ...both((s) => at('green', tx + s * 285, 650, tz + 1240, 34, 160, 1860, 14, { lean: 0.64 })),
      // Two swings on a frame.
      ...both((s) => [rod('metal', [w / 2 - 1150 + s * 950, 90, d / 2 - 1500 + 700], [w / 2 - 1150 + s * 850, 2050, d / 2 - 1500], 70), rod('metal', [w / 2 - 1150 + s * 950, 90, d / 2 - 1500 - 700], [w / 2 - 1150 + s * 850, 2050, d / 2 - 1500], 70)]), lying('metal', w / 2 - 1150, 2050, d / 2 - 1500, 80, 1800, 'x'),
      ...both((s) => [at(s < 0 ? 'red' : 'blue', w / 2 - 1150 + s * 400, 480, d / 2 - 1500, 440, 40, 180, 14), ...[-1, 1].map((a) => rod('steel', [w / 2 - 1150 + s * 400 + a * 200, 510, d / 2 - 1500], [w / 2 - 1150 + s * 400 + a * 200, 2030, d / 2 - 1500], 14))]),
      ball('red', 250, 95, d / 2 - 420, 220), at('blue', 520, 95, d / 2 - 700, 150, 170, 150, 0, { round: true, top: 200 }),
    ];
  },
  velosiped: (w, d) => [
    ...both((s) => [rod('steel', [-w / 2 + 160, 0, s * (d / 2 - 90)], [-w / 2 + 160, 420, s * (d / 2 - 90)], 42), rod('steel', [-w / 2 + 620, 0, s * (d / 2 - 90)], [-w / 2 + 620, 420, s * (d / 2 - 90)], 42)]),
    ...[-w / 2 + 160, -w / 2 + 620].flatMap((x) => [lying('steel', x, 420, 0, 42, d - 180, 'z'), lying('steel', x, 60, 0, 34, d - 180, 'z')]),
    ...bicycle('red', -d / 4), ...bicycle('blue', d / 4),
  ],
  favvora: (w, _d, h) => [
    ...turned('stone', 0, 0, 0, [[60, w, w], [330, w - 160, w - 120], [60, w - 40, w - 40]]), at('water', 0, 400, 0, w - 330, 54, w - 330, 0, { round: true }),
    ...turned('stone', 0, 0, 400, [[120, 420, 300], [320, 180, 150], [70, 200, 1050], [40, 1100, 1100]]), at('water', 0, 945, 0, 980, 10, 980, 0, { round: true }),
    ...turned('stone', 0, 0, 940, [[220, 130, 100], [60, 130, 520], [30, 560, 560]]), at('water', 0, 1246, 0, 470, 8, 470, 0, { round: true }), ...turned('stone', 0, 0, 1240, [[120, 80, 60], [h - 1360, 120, 20]]),
    ...Array.from({ length: 10 }, (_, k) => (k * Math.PI) / 5).flatMap((a) => [rod('water', [530 * Math.cos(a), 950, 530 * Math.sin(a)], [610 * Math.cos(a), 440, 610 * Math.sin(a)], 14)]),
  ],
  shezlong: (w) => [...lounger('soft', -w / 2 + 380), ...lounger('soft', w / 2 - 380), at('wood', 0, 400, -350, 420, 34, 420, 0, { round: true }), at('wood', 0, 0, -350, 60, 400, 60, 0, { round: true }), at('wood', 0, 0, -350, 320, 26, 320, 0, { round: true }), at('glass', 60, 434, -320, 60, 130, 60, 0, { round: true, top: 75 })],
  kir: (w, d, h) => [
    ...both((s) => [at('metal', s * (w / 2 - 60), 0, 0, 60, h, 60, 0, { round: true }), lying('metal', s * (w / 2 - 60), h - 40, 0, 50, d - 60, 'z')]),
    ...[-1, 0, 1].map((k) => lying('steel', 0, h - 20, k * (d / 2 - 120), 8, w - 120, 'x')),
    at('quiet', -w / 5, h - 1130, d / 2 - 120, w * 0.42, 1110, 10, 3), at('blue', w / 4, h - 780, d / 2 - 120, 520, 760, 10, 3), at('soft', w / 8, h - 940, -(d / 2 - 120), w * 0.5, 920, 10, 3), ...[-0.32, -0.2].map((k) => at('red', k * w, h - 640, -(d / 2 - 120), 300, 620, 10, 3)),
  ],
  suvbak: (w, d, h) => [
    ...legs('metal', w, d, h - 1350, 80, 60), ...[500, h - 1430].flatMap((y) => [...both((s) => at('metal', 0, y, s * (d / 2 - 60), w - 120, 60, 40, 4)), ...both((s) => at('metal', s * (w / 2 - 60), y, 0, 40, 60, d - 120, 4))]),
    ...both((s) => [rod('metal', [-w / 2 + 60, 540, s * (d / 2 - 60)], [w / 2 - 60, h - 1420, s * (d / 2 - 60)], 30), rod('metal', [w / 2 - 60, 540, s * (d / 2 - 60)], [-w / 2 + 60, h - 1420, s * (d / 2 - 60)], 30)]),
    at('metal', 0, h - 1360, 0, w, 40, d, 4), ...turned('blue', 0, 0, h - 1320, [[60, 1080, 1140], [250, 1140], [40, 1170], [250, 1140], [40, 1170], [250, 1140], [40, 1170], [120, 1140, 900], [90, 900, 420]]), at('screen', 0, h - 185, 0, 400, 60, 400, 0, { round: true }),
    rod('steel', [w / 2 - 160, 0, d / 2 - 200], [w / 2 - 160, h - 1330, d / 2 - 200], 40), ...both((s) => at('steel', -w / 2 - 20, 0, s * 170, 30, h - 700, 30, 4)), ...Array.from({ length: Math.floor((h - 900) / 300) }, (_, i) => lying('steel', -w / 2 - 20, 300 + i * 300, 0, 24, 340, 'z')),
  ],
  chiqindi: (w) => [at('stone', 0, 0, 0, w, 60, 760, 10), ...moved([...bin('green', -w / 2 + 330), ...bin('metal', w / 2 - 330)], 0, 40, 30)],
  itxona: (w, d, h) => [
    at('wood', 0, 60, 0, w - 200, 60, d - 260, 6), ...four(w - 240, d - 300, 40, (x, z) => at('metal', x, 0, z, 80, 60, 80, 4)),
    ...both((s) => at('wood', s * (w / 2 - 130), 120, 0, 40, h - 520, d - 300, 4)), at('wood', 0, 120, -d / 2 + 170, w - 220, h - 520, 40, 4),
    ...both((s) => at('wood', s * (w / 2 - 230), 120, d / 2 - 170, 240, h - 520, 40, 4)), at('wood', 0, h - 560, d / 2 - 170, w - 220, 170, 40, 4), at('screen', 0, 130, 60, w - 320, h - 600, d - 460, 0),
    ...[0, 1, 2, 3].map((i) => at('wood', 0, h - 400 + i * 75, 0, w - 420 - i * 200, 78, d - 340, 4)),
    ...both((s) => at('red', s * (w / 4 - 10), h - 260, 0, w / 2 + 130, 34, d - 60, 6, { roll: -s * 0.56 })), at('red', 0, h - 80, 0, 110, 40, d - 60, 12),
    at('steel', w / 2 - 20, 0, d / 2 - 60, 190, 60, 190, 0, { round: true, top: 240 }),
  ],
  issiqxona: (w, d, h) => {
    const [wall, n] = [h * 0.66, Math.max(3, Math.round(d / 1000))];
    const slope = Math.atan2(h - wall, w / 2);
    const long = Math.hypot(h - wall, w / 2);
    const z = (i: number) => -d / 2 + 25 + ((d - 50) * i) / n;
    return [
      ...both((s) => [at('stone', s * (w / 2 - 40), 0, 0, 120, 200, d, 6), at('glass', s * (w / 2 - 25), 200, 0, 8, wall - 200, d - 40, 0), at('glass', s * (w / 4), (h + wall) / 2, 0, long, 8, d - 40, 0, { roll: -s * slope }), at('metal', s * (w / 2 - 25), wall - 20, 0, 50, 50, d, 4)]),
      at('metal', 0, h - 30, 0, 60, 60, d, 6), at('stone', 0, 0, -d / 2 + 40, w - 100, 200, 100, 6), ...both((s) => at('stone', s * (w / 4 + 210), 0, d / 2 - 40, w / 2 - 480, 200, 100, 6)),
      ...both((e) => [at('glass', 0, 200, e * (d / 2 - 25), w - 60, wall - 200, 8, 0), ...Array.from({ length: 10 }, (_, i) => at('glass', 0, wall + ((h - wall) * i) / 10, e * (d / 2 - 25), (w - 60) * (0.95 - i / 10), (h - wall) / 10, 8, 0))]),
      ...Array.from({ length: n + 1 }, (_, i) => both((s) => [at('metal', s * (w / 2 - 25), 200, z(i), 44, wall - 200, 44, 4), at('metal', s * (w / 4), (h + wall) / 2 - 20, z(i), long, 40, 40, 4, { roll: -s * slope })])).flat(),
      ...both((s) => at('metal', s * 430, 60, d / 2 - 15, 50, wall + 100, 50, 4)), at('metal', 0, wall + 130, d / 2 - 15, 900, 50, 50, 4), at('steel', 350, 1000, d / 2 + 20, 24, 170, 30, 6),
      // Beds with tomatoes on both sides of the way through.
      ...both((s) => [at('clay', s * (w / 4 + 130), 0, 0, w / 2 - 560, 260, d - 400, 10), ...Array.from({ length: Math.floor((d - 600) / 480) }, (_, i) => i).flatMap((i) => [ball('leaf', s * (w / 4 + 130), 250, -d / 2 + 540 + i * 480, 430, 900, 430), ball('red', s * (w / 4 - 80), 620 + (i % 2) * 180, -d / 2 + 580 + i * 480, 75)])]),
    ];
  },
  gamak: (w, _d, h) => {
    const n = 9;
    const sag = (t: number) => 420 + (h - 640) * (2 * t - 1) ** 2;
    return [
      ...both((s) => [rod('wood', [s * (w / 2 - 520), 60, 0], [s * (w / 2 - 60), h, 0], 90), at('wood', s * (w / 2 - 700), 0, 0, 110, 90, 1100, 14), rod('steel', [s * (w / 2 - 90), h - 70, 0], [s * (w / 2 - 420), sag(0.02), 0], 14)]), at('wood', 0, 60, 0, w - 1000, 90, 110, 14),
      ...Array.from({ length: n }, (_, i) => {
        const [a, b] = [i / n, (i + 1) / n];
        const long = w - 840;
        const [y0, y1] = [sag(a), sag(b)];
        const deep = 900 * (0.35 + 0.65 * Math.sin(Math.PI * (a + b) / 2));
        return at(i % 2 ? 'soft' : 'quiet', -long / 2 + (long * (a + b)) / 2, (y0 + y1) / 2 - 12, 0, Math.hypot(long / n, y1 - y0) + 14, 24, deep, 10, { roll: Math.atan2(y1 - y0, long / n) });
      }),
    ];
  },
  basketbol: (w, d, h) => [
    at('metal', 0, 0, -d / 2 + 260, 900, 160, 500, 40), rod('metal', [0, 150, -d / 2 + 260], [0, h - 700, -d / 2 + 260], 110), rod('metal', [0, h - 900, -d / 2 + 260], [0, h - 550, d / 2 - 560], 80), rod('metal', [0, h - 720, -d / 2 + 260], [0, h - 300, d / 2 - 560], 60),
    at('quiet', 0, h - 900, d / 2 - 520, w, 900, 40, 10), ...[[0, h - 700, 560, 24], [0, h - 360, 560, 24]].map(([x, y, a, b]) => at('red', x!, y!, d / 2 - 497, a!, b!, 8, 0)), ...both((s) => at('red', s * 270, h - 700, d / 2 - 497, 24, 360, 8, 0)),
    ...Array.from({ length: 16 }, (_, k) => (k * Math.PI) / 8).map((a) => rod('red', [225 * Math.cos(a), h - 750, d / 2 - 235 + 225 * Math.sin(a)], [225 * Math.cos(a + Math.PI / 8), h - 750, d / 2 - 235 + 225 * Math.sin(a + Math.PI / 8)], 22)),
    ...Array.from({ length: 12 }, (_, k) => (k * Math.PI) / 6).flatMap((a) => [0.35, -0.35].map((t) => rod('quiet', [220 * Math.cos(a), h - 755, d / 2 - 235 + 220 * Math.sin(a)], [140 * Math.cos(a + t), h - 1150, d / 2 - 235 + 140 * Math.sin(a + t)], 8))),
    ball('clay', 480, 0, d / 2 - 200, 240),
  ],
};
export const blocksOfExtra = (kind: YardExtra, w: number, d: number, h: number): Block[] => SHAPES[kind](w, d, h);
