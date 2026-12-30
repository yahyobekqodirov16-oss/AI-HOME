/** Beds: for grown-ups, for children, one above another, and cradles. */
import { across, at, ball, both, four, lying, slanted, turned, type Block, type Paint } from './piece-blocks.js';

/** What the bed itself is made of; the catalog lays real folded cloth on it. */
export function bedFrame(w: number, d: number, model: string): Block[] {
  const back = -d / 2;
  const rails = (paint: Paint, up: number, h: number) => at(paint, 0, up, 45, w, h, d - 90, paint === 'soft' ? 40 : 8);
  if (model === 'klassik')
    return [
      rails('wood', 90, 220),
      ...both((s) => [...turned('wood', s * (w / 2 - 45), back + 45, 0, [[60, 60, 84], [1120, 84, 84], [30, 110, 110]]), ball('wood', s * (w / 2 - 45), 1205, back + 45, 90), ...turned('wood', s * (w / 2 - 60), d / 2 - 60, 0, [[95, 50, 80]])]),
      at('wood', 0, 300, back + 45, w - 150, 780, 34, 6),
      ...across(3, w - 230, (x, one) => [at('wood', x, 560, back + 66, one - 40, 430, 16, 7)]),
      at('wood', 0, 1070, back + 45, w - 120, 90, 60, 20),
    ];
  if (model === 'loft')
    return [
      rails('metal', 230, 60),
      ...both((s) => [at('metal', s * (w / 2 - 25), 0, back + 25, 40, 1050, 40, 4), at('metal', s * (w / 2 - 25), 0, d / 2 - 60, 40, 240, 40, 4)]),
      at('metal', 0, 1020, back + 25, w - 40, 36, 36, 4),
      at('metal', 0, 560, back + 25, w - 40, 26, 26, 4),
      ...across(9, w - 80, (x) => [at('metal', x, 570, back + 25, 16, 460, 16, 0, { round: true })]),
    ];
  if (model === 'skandinav')
    return [
      rails('wood', 200, 90),
      ...slanted('wood', w - 80, d - 80, 210, 60, 20),
      ...both((s) => at('wood', s * (w / 2 - 60), 280, back + 30, 50, 640, 34, 10)),
      ...[520, 670, 820].map((up) => at('wood', 0, up, back + 50, w, 100, 24, 11)),
    ];
  if (model === 'baxmal') {
    const n = Math.round(w / 270);
    return [
      rails('soft', 60, 250),
      at('soft', 0, 60, back + 25, w, 1290, 50, 20),
      ...[0, 1, 2, 3].flatMap((k) => across(n, w, (x, one) => [at('soft', x, 380 + k * 240, back + 74, one - 6, 234, 60, 28)])),
      ...[1, 2, 3].flatMap((k) => across(n - 1, w - w / n, (x) => [ball('brass', x, 366 + k * 240, back + 88, 24, 24, 16)])),
    ];
  }
  const n = Math.max(4, Math.round(w / 260));
  return [at('wood', 0, 60, back + 15, w, 1090, 30, 8), ...across(n, w, (x, one) => [at('soft', x, 120, back + 60, one - 8, 1000, 90, 30)]), rails('soft', 80, 230), ...both((s) => at('wood', s * (w / 2 - 150), 0, d / 2 - 150, 60, 90, 60, 8))];
}
/** Mattress, blanket and pillows in plain blocks. */
const bedding = (w: number, d: number): Block[] => [
  at('front', 0, 300, 45, w - 30, 210, d - 110, 60),
  at('quiet', 0, 330, 380, w + 20, 215, d - 780, 60),
  at('soft', 0, 520, d / 2 - 400, w + 30, 36, 430, 16),
  ...both((s) => at('front', (s * w) / 4, 500, -d / 2 + 330, w / 2 - 80, 150, 400, 70, { lean: 0.35 })),
];
export const bed = (w: number, d: number, model: string): Block[] => [...bedFrame(w, d, model), ...bedding(w, d)];

const small = (w: number, d: number, up: number, x = 0): Block[] => [
  at('front', x, up, 0, w, 140, d, 46),
  at('soft', x, up + 60, d * 0.14, w + 6, 105, d * 0.7, 44),
  at('quiet', x, up + 130, -d / 2 + 210, w - 180, 110, 300, 50, { lean: 0.2 }),
];
export function kidBed(w: number, d: number, model: string): Block[] {
  if (model === 'mashina') {
    // A car: the bonnet at the feet, wheels on the sides.
    return [
      ...both((s) => [
        at('red', s * (w / 2 - 55), 110, 0, 60, 330, d - 20, 28),
        at('red', s * (w / 2 - 55), 400, -d / 2 + 330, 60, 150, 560, 50),
        ...[-0.3, 0.3].flatMap((k) => [lying('screen', s * (w / 2 - 25), 160, k * d, 310, 46, 'x'), lying('steel', s * (w / 2 - 14), 160, k * d, 170, 26, 'x')]),
      ]),
      at('red', 0, 110, d / 2 - 50, w - 130, 280, 90, 40),
      at('red', 0, 110, -d / 2 + 40, w - 130, 560, 60, 28),
      ...both((s) => ball('light', s * (w / 2 - 190), 230, d / 2 - 22, 110, 90, 40)),
      at('steel', 0, 150, d / 2 - 14, w - 460, 60, 24, 8),
      ...small(w - 180, d - 170, 240),
    ];
  }
  if (model === 'uycha') {
    // A little house of beams.
    const high = 1180;
    const k = Math.atan2(420, w / 2 - 40);
    const long = Math.hypot(420, w / 2 - 40) + 40;
    return [
      ...four(w, d, 30, (x, z) => at('wood', x, 0, z, 56, high, 56, 6)),
      ...both((b) => [at('wood', 0, high - 40, b * (d / 2 - 30), w - 8, 44, 44, 6), ...both((s) => at('wood', s * (w / 4 - 10), high + 200 - 22, b * (d / 2 - 30), long, 44, 44, 6, { roll: -s * k }))]),
      lying('wood', 0, high + 412, 0, 44, d - 20, 'z'),
      ...both((s) => [at('wood', s * (w / 2 - 30), 150, 0, 26, 140, d - 60, 6), at('wood', s * (w / 2 - 30), high - 40, 0, 40, 44, d - 60, 6)]),
      at('wood', 0, 330, -d / 2 + 30, w - 60, 340, 22, 6),
      ...small(w - 110, d - 120, 200),
    ];
  }
  return [
    ...slanted('wood', w, d, 180, 48, 10),
    at('wood', 0, 170, 0, w, 90, d, 14),
    at('wood', 0, 240, -d / 2 + 20, w, 520, 36, 17),
    ...both((s) => at('wood', s * (w / 2 - 16), 250, -d * 0.12, 26, 260, d * 0.55, 12)),
    ...small(w - 80, d - 70, 240),
  ];
}
export function bunkBed(w: number, d: number, model: string): Block[] {
  const paint: Paint = model === 'loft' ? 'metal' : 'wood';
  const size = model === 'loft' ? 44 : 74;
  const inner = w - 2 * size;
  const upper = 1420;
  // The ladder is on the open side, near the foot.
  return [
    ...four(w, d, size / 2, (x, z) => at(paint, x, 0, z, size, 1780, size, 6)),
    ...[260, upper].flatMap((up) => [
      ...both((s) => at(paint, s * (w / 2 - size / 2), up - 90, 0, size * 0.6, 130, d - 2 * size, 6)),
      ...both((b) => [at(paint, 0, up - 90, b * (d / 2 - size / 2), inner, 130, size * 0.6, 6), at(paint, 0, up + 220, b * (d / 2 - size / 2), inner, 70, size * 0.5, 6)]),
      at(paint, 0, up - 30, 0, inner, 24, d - 2 * size, 2),
      ...small(inner - 20, d - 2 * size - 20, up),
    ]),
    at(paint, -w / 2 + size / 2, upper + 220, 0, size * 0.5, 70, d - 2 * size, 6),
    at(paint, w / 2 - size / 2, upper + 220, -d * 0.16, size * 0.5, 70, d * 0.62, 6),
    ...[0.2, 0.42].map((k) => at(paint, w / 2 - 18, 0, d * k, 34, 1690, 44, 6)),
    ...[300, 580, 860, 1140, 1420].map((up) => lying(paint, w / 2 - 18, up, d * 0.31, 30, d * 0.22, 'z')),
  ];
}
export function cot(w: number, d: number, model: string): Block[] {
  if (model === 'milliy') {
    // Beshik: two arched ends on runners, a long bar above to hold it by, the cloth over the bar.
    const end = (s: number) => [
      ...both((b) => at('wood', s * (w / 2 - 60), 50, b * 150, 40, 500, 40, 0, { round: true, lean: -b * 0.16 })),
      ...[-2, -1, 0, 1, 2].map((k) => at('wood', s * (w / 2 - 60), 14 + k * k * 9, k * 98, 44, 40, 108, 14, { lean: -k * 0.18 })),
      at('wood', s * (w / 2 - 60), 520, 0, 44, 60, 210, 24),
      at('red', s * (w / 2 - 60), 250, 0, 26, 90, 300, 10),
      ball('brass', s * (w / 2 - 22), 545, 0, 44),
    ];
    return [
      ...both((s) => end(s)),
      lying('wood', 0, 575, 0, 48, w - 40, 'x'),
      at('wood', 0, 200, 0, w - 130, 36, 330, 8),
      at('soft', 0, 230, 0, w - 170, 120, 330, 52),
      ...both((b) => [at('red', 0, 300, b * 172, w - 180, 60, 26, 10), at('wood', 0, 255, b * 172, w - 130, 40, 24, 8)]),
      ...both((b) => at('red', 0, 330, b * 88, w * 0.44, 262, 12, 5, { lean: -b * 0.62 })),
      ...across(5, w - 260, (x, _one, i) => [ball(i % 2 ? 'blue' : 'brass', x, 505, 34, 30)]),
    ];
  }
  const n = Math.round(w / 95);
  return [
    ...four(w, d, 25, (x, z) => at('wood', x, 0, z, 44, 900, 44, 10)),
    ...both((b) => [at('wood', 0, 860, b * (d / 2 - 25), w - 60, 40, 36, 14), at('wood', 0, 230, b * (d / 2 - 25), w - 60, 40, 30, 6), ...across(n, w - 90, (x) => [at('wood', x, 265, b * (d / 2 - 25), 18, 600, 18, 0, { round: true })])]),
    ...both((s) => at('wood', s * (w / 2 - 25), 230, 0, 26, 670, d - 80, 10)),
    at('front', 0, 260, 0, w - 90, 130, d - 80, 40),
    at('soft', w * 0.1, 340, 0, w * 0.68, 80, d - 74, 34),
    at('quiet', -w / 2 + 190, 385, 0, 230, 80, d - 170, 36),
  ];
}
