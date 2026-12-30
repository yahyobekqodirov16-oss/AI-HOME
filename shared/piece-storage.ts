/** Furniture that keeps things: cupboards, chests, shelves, show-cases. */
import { across, at, ball, both, disc, four, legs, lying, slanted, turned, type Block, type Paint } from './piece-blocks.js';

/** A leaf with a raised field, or a plain one. */
const leaf = (paint: Paint, x: number, up: number, z: number, w: number, h: number, field = true): Block[] => [
  at(paint, x, up, z - 11, w - 5, h - 5, 22, 3),
  ...(field ? [at(paint, x, up + 55, z + 2, w - 115, h - 115, 10, 4)] : []),
];
const bar = (x: number, up: number, z: number, long: number, paint: Paint = 'brass'): Block => at(paint, x, up, z + 8, 12, long, 22, 5);
const pull = (x: number, up: number, z: number, long = 120, paint: Paint = 'brass'): Block => at(paint, x, up, z + 6, long, 10, 16, 4);
const books = (x: number, up: number, z: number, wide: number, deep: number, from = 0): Block[] => {
  const list: Block[] = [];
  let left = x - wide / 2;
  for (let k = from; left < x + wide / 2 - 45; k++) {
    const thick = 26 + ((k * 7) % 4) * 7;
    list.push(at((['red', 'blue', 'sand', 'green'] as const)[(k * 3 + (k >> 2)) % 4] ?? 'red', left + thick / 2, up, z, thick - 2, 190 + ((k * 5) % 4) * 18, deep, 2));
    left += thick;
  }
  return list;
};
const vase = (x: number, up: number, z: number, paint: Paint = 'ceramic', k = 1): Block[] => [
  at(paint, x, up, z, 60 * k, 60 * k, 60 * k, 0, { round: true, top: 110 * k }),
  at(paint, x, up + 60 * k, z, 110 * k, 80 * k, 110 * k, 0, { round: true, top: 44 * k }),
  at(paint, x, up + 140 * k, z, 44 * k, 40 * k, 44 * k, 0, { round: true, top: 60 * k }),
];
const bowls = (x: number, up: number, z: number, n = 3): Block[] => Array.from({ length: n }, (_, i) => at(i % 2 ? 'blue' : 'ceramic', x, up + i * 26, z, 66, 40, 66, 0, { round: true, top: 130 }));
const box = (x: number, up: number, z: number, w: number, h: number, d: number, paint: Paint): Block => at(paint, x, up, z, w, h, d, 12);

function wardrobe(w: number, d: number, model: string): Block[] {
  const h = 2350;
  const z = d / 2 - 14;
  const n = Math.max(2, Math.round(w / 500));
  const carcass = (paint: Paint): Block[] => [at('metal', 0, 0, -20, w - 20, 74, d - 60, 2), at(paint, 0, 70, -13, w, h - 70, d - 26, 3)];
  if (model === 'klassik') {
    const pairs = Math.max(2, Math.round(w / 450));
    return [
      at('wood', 0, 0, -8, w, 110, d - 16, 6),
      at('wood', 0, 100, -20, w - 40, h - 190, d - 60, 3),
      ...across(pairs, w - 50, (x, one, i) => [
        ...leaf('wood', x, 460, z - 18, one, h - 640),
        ...leaf('wood', x, 124, z - 18, one, 320),
        ball('brass', x + (i % 2 ? -1 : 1) * (one / 2 - 34), 1080, z - 6, 34),
        ball('brass', x, 270, z - 6, 30),
      ]),
      at('wood', 0, h - 90, -12, w - 24, 40, d - 40, 8),
      at('wood', 0, h - 52, -2, w, 52, d - 6, 14),
    ];
  }
  if (model === 'loft')
    return [
      ...carcass('metal'),
      ...across(n, w, (x, one, i) => [at('wood', x, 82, z - 11, one - 6, h - 100, 22, 2), ...across(Math.round(one / 90), one - 30, (p) => [at('wood', x + p, 90, z + 3, 34, h - 116, 10, 3)]), at('metal', x + (i % 2 ? -1 : 1) * (one / 2 - 14), 760, z + 8, 16, 900, 22, 2)]),
    ];
  if (model === 'skandinav' || model === 'oynali') {
    // Two or three wide leaves that slide past each other.
    const m = w > 2100 ? 3 : 2;
    const glass = model === 'oynali';
    return [
      ...carcass('wood'),
      at('metal', 0, 80, z - 14, w - 12, 20, 40, 2),
      at('metal', 0, h - 26, z - 14, w - 12, 20, 40, 2),
      ...across(m, w - 12, (x, one, i) => {
        const out = i % 2 ? z - 24 : z - 4;
        const wide = one + 16 > one * 1.04 ? one : one + 16;
        if (glass) return [at('mirror', x, 104, out, wide - 30, h - 136, 8, 0), ...both((s) => at('steel', x + s * (wide / 2 - 8), 102, out + 2, 16, h - 130, 18, 3)), at('steel', x, 1180, out + 3, wide - 20, 14, 14, 2)];
        return [at('front', x, 102, out, wide, h - 130, 18, 4), ...[0.25, 0.5, 0.75].map((k) => at('wood', x, 102 + (h - 130) * k, out + 6, wide - 6, 12, 10, 1)), at('wood', x + (i % 2 ? 1 : -1) * (wide / 2 - 50), 980, out + 8, 26, 260, 12, 6)];
      }),
    ];
  }
  if (model === 'ochiq') {
    // Without doors: rails with clothes, boxes, drawers below.
    const cloth = ['blue', 'sand', 'soft', 'green', 'quiet', 'red'] as const;
    return [
      ...Array.from({ length: n + 1 }, (_, i) => at('wood', -w / 2 + 11 + ((w - 22) * i) / n, 0, 0, 22, 2150, d, 2)),
      at('wood', 0, 0, -d / 2 + 6, w - 30, 2150, 10, 1),
      ...[60, 480, 1790, 2128].map((up) => at('wood', 0, up, 0, w, 22, d, 2)),
      ...across(n, w - 22, (x, one, i) => {
        const inner = one - 40;
        return [
          ...[0, 1].flatMap((k) => [at('front', x, 90 + k * 192, d / 2 - 22, inner + 10, 184, 20, 4), pull(x, 215 + k * 192, d / 2 - 12)]),
          ...(i % 3 === 2
            ? [900, 1330].flatMap((up, k) => [at('wood', x, up, 0, inner + 20, 22, d - 20, 2), ...[0, 1, 2].map((q) => box(x - inner / 4 + (q % 2) * 10, up + 22 + q * 58, 0, inner * 0.42, 54, d - 160, cloth[(q + k) % 6] ?? 'quiet')), box(x + inner / 4, up + 22, 0, inner * 0.4, 200, d - 140, 'straw')])
            : [lying('steel', x, 1690, 0, 24, inner + 10, 'x'), ...across(Math.round(inner / 62), inner - 30, (p, _o, k) => [at(cloth[(k * 2 + i) % 6] ?? 'soft', x + p, 1660 - (780 + ((k * 5) % 3) * 90), 0, 40, 780 + ((k * 5) % 3) * 90, d * 0.7, 18), at('steel', x + p, 1650, 0, 6, 54, 6, 0)])]),
          box(x, 1814, 0, inner * 0.8, 260, d - 160, 'straw'),
        ];
      }),
    ];
  }
  return [
    ...carcass('front'),
    ...across(n, w, (x, one, i) => {
      if (n > 2 && i === Math.floor(n / 2)) return [at('mirror', x, 82, z - 10, one - 4, h - 92, 18, 0), bar(x + one / 2 - 26, 1000, z, 420)];
      return [...(i % 2 ? leaf('wood', x, 82, z, one, h - 90, false) : [...leaf('front', x, 82, z, one, h - 90, false), at('front', x, 180, z + 2, one - 120, 900, 10, 4), at('front', x, 1160, z + 2, one - 120, h - 1270, 10, 4)]), bar(x + (i % 2 ? -1 : 1) * (one / 2 - 28), 1000, z, 420)];
    }),
  ];
}
function dresser(w: number, d: number, model: string): Block[] {
  const z = d / 2 - 14;
  if (model === 'klassik')
    return [
      ...four(w, d, 60, (x, zz) => turned('wood', x, zz, 0, [[30, 50, 74], [70, 80, 64]])),
      at('wood', 0, 98, -8, w - 20, 690, d - 30, 6),
      at('wood', 0, 780, 0, w, 36, d, 12),
      ...[0, 1, 2].flatMap((i) => [...leaf('wood', 0, 116 + i * 222, z - 4, w - 60, 214), ...both((s) => [ball('brass', s * w * 0.24, 206 + i * 222, z + 2, 34, 34, 22), at('brass', s * w * 0.24, 186 + i * 222, z + 8, 70, 8, 8, 3)])]),
    ];
  if (model === 'loft') return [...legs('metal', w, d, 800, 34, 17), at('metal', 0, 140, 0, w - 30, 30, d - 20, 2), at('metal', 0, 790, 0, w, 26, d, 3), at('wood', 0, 168, -12, w - 74, 620, d - 40, 2), ...[0, 1, 2].flatMap((i) => across(2, w - 80, (x, one) => [at('wood', x, 174 + i * 205, z - 11, one - 8, 198, 20, 2), at('metal', x, 270 + i * 205, z + 4, 90, 14, 16, 3)]))];
  if (model === 'skandinav') return [...slanted('wood', w, d, 190, 44, 20), at('wood', 0, 180, -12, w, 630, d - 24, 12), ...[0, 1].flatMap((i) => across(i ? 3 : 2, w - 40, (x, one) => [at('front', x, 200 + i * 340, z - 6, one - 8, i ? 240 : 332, 22, 4), at('metal', x, (i ? 730 : 480) - 10, z + 6, 80, 22, 6, 3)]))];
  return [...legs('metal', w, d, 122, 30, 50, true), at('wood', 0, 120, -10, w, 700, d - 20, 6), ...[0, 1, 2].flatMap((i) => across(2, w - 20, (x, one) => [at('wood', x, 134 + i * 228, z - 2, one - 10, 216, 20, 4), pull(x, 284 + i * 228, z + 4)]))];
}
function bookshelf(w: number, d: number, model: string): Block[] {
  const h = 2050;
  const n = Math.max(1, Math.round(w / 600));
  /** What stands on the shelves: books, boxes, vases by turns. */
  const fill = (x: number, up: number, one: number, k: number): Block[] => {
    const deep = d - 70;
    if (k % 4 === 0) return books(x - one * 0.08, up, 0, one * 0.72, deep * 0.75, k);
    if (k % 4 === 1) return [...vase(x - one * 0.22, up, 0, k % 8 === 1 ? 'ceramic' : 'blue'), ...books(x + one * 0.18, up, 0, one * 0.4, deep * 0.75, k)];
    if (k % 4 === 2) return [box(x, up, 0, one * 0.76, 210, deep, 'straw')];
    return [...books(x - one * 0.2, up, 0, one * 0.36, deep * 0.75, k), ...bowls(x + one * 0.22, up, 0)];
  };
  const filled = (ups: number[], from = 0) => ups.flatMap((up, i) => across(n, w - 44, (x, one, j) => fill(x, up, one - 30, from + i * 3 + j * 2)));
  if (model === 'klassik') {
    const ups = [860, 1200, 1540];
    return [
      at('wood', 0, 0, 0, w, 90, d, 6),
      at('wood', 0, 80, -d / 2 + 8, w - 20, h - 110, 14, 2),
      ...both((s) => at('wood', s * (w / 2 - 20), 85, -4, 36, h - 140, d - 14, 4)),
      ...across(n, w - 60, (x, one, i) => [...leaf('wood', x, 110, d / 2 - 16, one, 640), ball('brass', x + (i % 2 ? -1 : 1) * (one / 2 - 30), 460, d / 2 - 14, 28)]),
      at('wood', 0, 90, -14, w - 60, 700, d - 50, 2),
      ...[756, ...ups.slice(1).map((u) => u - 24), 1860].map((up) => at('wood', 0, up + (up === 756 ? 78 : 0), 0, w - 24, 24, d - 10, 4)),
      ...(n > 1 ? [at('wood', 0, 850, -4, 24, 1010, d - 20, 2)] : []),
      at('wood', 0, h - 110, 0, w - 16, 60, d - 8, 8),
      at('wood', 0, h - 56, 0, w, 56, d, 18),
      ...filled(ups),
    ];
  }
  if (model === 'loft') {
    const ups = [220, 620, 1020, 1420, 1820];
    return [...both((s) => both((b) => at('metal', s * (w / 2 - 14), 0, b * (d / 2 - 14), 28, h - 40, 28, 2))), ...ups.map((up) => at('wood', 0, up - 34, 0, w - 10, 34, d - 8, 3)), ...both((s) => ups.map((up) => at('metal', s * (w / 2 - 14), up - 40, 0, 20, 16, d - 40, 1))), ...filled(ups.slice(0, 4), 1)];
  }
  if (model === 'skandinav') {
    // A ladder: every board is narrower than the one below.
    const boards = [180, 560, 940, 1320, 1700];
    return [
      ...both((s) => [at('wood', s * (w / 2 - 18), 0, d / 2 - 145, 34, h - 60, 40, 8, { lean: -0.115 }), at('wood', s * (w / 2 - 18), 0, -d / 2 + 24, 34, h - 60, 34, 8)]),
      ...boards.map((up, i) => at('wood', 0, up, -d / 2 + (d - 10 - i * 42) / 2, w - 80, 26, d - 10 - i * 42, 6)),
      ...boards.slice(0, 4).flatMap((up, i) => {
        const deep = (d - 10 - i * 42) * 0.7;
        const z = -d / 2 + (d - 10 - i * 42) / 2;
        return i % 2 ? [...vase(-w * 0.25, up + 26, z, 'ceramic', 0.9), ...books(w * 0.12, up + 26, z, w * 0.4, deep, i)] : [...books(-w * 0.18, up + 26, z, w * 0.38, deep, i), box(w * 0.24, up + 26, z, w * 0.3, 170, deep, 'straw')];
      }),
    ];
  }
  if (model === 'pogona') {
    // Cubes that go up like stairs.
    const m = Math.max(3, Math.round(w / 400));
    const one = w / m;
    return Array.from({ length: m }, (_, i) => Array.from({ length: i + 2 }, (_, k) => {
      const x = -w / 2 + one * (i + 0.5);
      const up = k * one;
      return [
        at('wood', x, up, 0, one, 20, d, 2), at('wood', x, up + one - 20, 0, one, 20, d, 2),
        ...both((s) => at('wood', x + s * (one / 2 - 10), up, 0, 20, one, d, 2)),
        at('wood', x, up, -d / 2 + 5, one - 20, one, 8, 1),
        ...((i + k) % 3 === 1 ? [at('front', x, up + 22, d / 2 - 12, one - 46, one - 44, 16, 3), ball('wood', x, up + one / 2, d / 2 - 10, 28, 28, 20)] : fill(x, up + 20, one - 50, i + k * 2)),
      ];
    }).flat()).flat();
  }
  const ups = [82, 505, 928, 1351, 1774];
  return [
    ...Array.from({ length: n + 1 }, (_, i) => at('wood', -w / 2 + 11 + ((w - 22) * i) / n, 0, 0, 22, 2100, d, 2)),
    at('wood', 0, 60, -d / 2 + 5, w - 30, 2030, 8, 1),
    ...[...ups.map((u) => u - 22), 2078].map((up) => at('wood', 0, up, 0, w, 22, d, 2)),
    ...filled(ups),
  ];
}
function nightstand(w: number, d: number, model: string): Block[] {
  const z = d / 2 - 14;
  const lamp = (up: number, paint: Paint): Block[] => [at(paint, 0, up, -40, 110, 16, 110, 0, { round: true }), ball(paint, 0, up + 12, -40, 120, 150, 120), at('brass', 0, up + 150, -40, 20, 70, 20, 0, { round: true }), at('light', 0, up + 200, -40, 230, 170, 230, 0, { round: true, top: 170 })];
  if (model === 'klassik') return [...four(w, d, 45, (x, zz) => turned('wood', x, zz, 0, [[50, 34, 54], [60, 60, 44]])), at('wood', 0, 105, -8, w - 16, 400, d - 30, 6), at('wood', 0, 498, 0, w, 32, d, 12), ...[0, 1].flatMap((i) => [...leaf('wood', 0, 116 + i * 192, z - 6, w - 40, 186), ball('brass', 0, 192 + i * 192, z, 30, 30, 26)]), ...lamp(530, 'ceramic')];
  if (model === 'loft') return [...legs('metal', w, d, 480, 26, 14), at('wood', 0, 470, 0, w, 36, d, 3), at('wood', 0, 130, 0, w - 10, 26, d - 10, 2), ...books(0, 156, -20, w * 0.6, d * 0.5, 2), at('metal', 0, 506, -40, 130, 14, 130, 0, { round: true }), at('metal', 0, 518, -40, 16, 230, 16, 0, { round: true }), at('metal', 0, 730, -40, 210, 110, 210, 0, { round: true, top: 90 }), ball('light', 0, 700, -40, 80)];
  if (model === 'skandinav') return [...slanted('wood', w, d, 260, 38, 6), at('wood', 0, 250, -10, w, 230, d - 20, 16), at('front', 0, 268, z - 4, w - 40, 170, 20, 6), ball('wood', 0, 340, z + 2, 28, 28, 22), at('wood', 0, 480, -40, 100, 24, 100, 0, { round: true }), ball('light', 0, 500, -40, 190)];
  return [...four(w, d, 45, (x, zz) => at('brass', x, 0, zz, 20, 132, 20, 0, { round: true })), at('wood', 0, 130, -10, w, 370, d - 20, 6), ...[142, 324].flatMap((up) => [at('front', 0, up, z, w - 24, 172, 20, 4), pull(0, up + 86, z + 6, 110)]), ...lamp(500, 'ceramic')];
}
function tvStand(w: number, d: number, model: string): Block[] {
  const z = d / 2 - 14;
  if (model === 'klassik') return [at('wood', 0, 0, -6, w, 80, d - 12, 8), at('wood', 0, 75, -12, w - 30, 395, d - 34, 4), at('wood', 0, 465, 0, w, 34, d, 12), ...across(4, w - 60, (x, one, i) => [...leaf('wood', x, 90, z - 8, one, 368), ball('brass', x + (i % 2 ? -1 : 1) * (one / 2 - 30), 270, z, 28)])];
  if (model === 'loft') return [...four(w, d, 20, (x, zz) => at('metal', x, 0, zz, 34, 450, 34, 2)), ...[120, 430].map((up) => at('wood', 0, up, 0, w, 40, d, 4)), ...both((s) => [at('metal', s * w * 0.32, 160, -8, w * 0.28, 270, d - 40, 2), at('metal', s * w * 0.32, 290, z - 4, 130, 10, 14, 2)]), box(0, 160, 0, w * 0.2, 60, d * 0.6, 'screen')];
  if (model === 'skandinav') return [...slanted('wood', w - 120, d, 190, 46, 10), at('wood', 0, 180, -10, w, 300, d - 20, 14), ...both((s) => [at('front', s * w * 0.33, 200, z - 2, w * 0.28, 260, 18, 5), at('metal', s * w * 0.33, 436, z + 2, 90, 20, 16, 8)]), at('metal', 0, 202, z - 4, w * 0.3, 256, 10, 2), at('wood', 0, 320, z + 2, w * 0.3, 18, 10, 1)];
  return [at('metal', 0, 0, -20, w - 160, 90, d - 120, 2), at('wood', 0, 85, -10, w, 400, d - 20, 6), ...across(3, w - 24, (x, one, i) => [at(i === 1 ? 'metal' : 'front', x, 100, z + 2, one - 8, 370, 18, 4), pull(x, 430, z + 6, 160)])];
}
function shoes(w: number, d: number, model: string): Block[] {
  const z = d / 2 - 14;
  const mirror = [at('brass', 0, 980, -d / 2 + 8, w - 120, 1000, 14, 5), at('mirror', 0, 994, -d / 2 + 16, w - 148, 972, 4, 0)];
  if (model === 'loft') return [...legs('metal', w, d, 460, 26, 13), at('wood', 0, 450, 0, w, 36, d, 4), at('soft', 0, 486, 0, w - 20, 60, d - 20, 26), ...[110, 280].flatMap((up, k) => [...both((b) => lying('metal', 0, up, b * (d / 2 - 40), 14, w - 30, 'x')), lying('metal', 0, up, 0, 14, w - 30, 'x'), ...across(4, w - 80, (x, _o, i) => both((s) => at((['screen', 'red', 'sand', 'blue'] as const)[(i + k) % 4] ?? 'screen', x + s * 46, up + 8, 10, 76, 84, d - 90, 34)))])];
  if (model === 'klassik') return [at('wood', 0, 0, -8, w, 90, d - 16, 8), at('wood', 0, 80, -14, w - 30, 840, d - 40, 4), at('wood', 0, 912, 0, w, 36, d, 14), ...across(2, w - 50, (x, one) => [0, 1].flatMap((k) => [...leaf('wood', x, 100 + k * 404, z - 10, one, 396), ball('brass', x, 420 + k * 404, z, 30, 30, 24)])), ...vase(-w * 0.3, 948, 0)];
  return [...legs('metal', w, d, 122, 28, 50, true), at('wood', 0, 120, -10, w, 560, d - 20, 8), ...across(2, w - 10, (x, one) => [at('front', x, 134, z - 4, one - 20, 532, 18, 5), pull(x, 600, z + 4)]), at('soft', 0, 680, 0, w - 40, 60, d - 60, 26), ...mirror];
}
function sideboard(w: number, d: number, model: string): Block[] {
  const z = d / 2 - 14;
  if (model === 'klassik')
    // Doors below, a glazed part with the good china above.
    return [
      at('wood', 0, 0, -4, w, 90, d - 8, 8),
      at('wood', 0, 85, -12, w - 30, 770, d - 36, 4),
      at('wood', 0, 850, 0, w, 40, d, 12),
      ...across(3, w - 60, (x, one) => [...leaf('wood', x, 100, z - 8, one, 540), ...leaf('wood', x, 650, z - 8, one, 190, false), ball('brass', x, 740, z, 28), ball('brass', x + one / 2 - 30, 400, z, 28)]),
      at('wood', 0, 890, -d / 2 + 10, w - 60, 1100, 16, 2),
      ...both((s) => at('wood', s * (w / 2 - 45), 890, -d / 2 + 150, 34, 1100, 290, 4)),
      ...[1230, 1570].map((up) => at('wood', 0, up, -d / 2 + 145, w - 100, 20, 260, 2)),
      ...[890, 1250, 1590].flatMap((up, k) => across(4, w - 180, (x, _o, i) => ((i + k) % 2 ? bowls(x, up, -d / 2 + 150) : vase(x, up, -d / 2 + 150, k % 2 ? 'blue' : 'ceramic', 0.9)))),
      ...across(3, w - 90, (x, one) => [at('glass', x, 940, -d / 2 + 296, one - 80, 1000, 5, 0), ...both((s) => at('wood', x + s * (one / 2 - 22), 895, -d / 2 + 296, 40, 1090, 22, 4)), ...[895, 1945].map((up) => at('wood', x, up, -d / 2 + 296, one, 44, 22, 4))]),
      at('wood', 0, 1985, -d / 2 + 165, w - 30, 70, 330, 18),
    ];
  if (model === 'loft') return [...four(w, d, 24, (x, zz) => at('metal', x, 0, zz, 36, 860, 36, 2)), at('metal', 0, 200, 0, w - 20, 26, d - 20, 2), at('metal', 0, 850, 0, w, 30, d, 3), at('wood', 0, 226, -10, w - 80, 624, d - 40, 2), ...across(4, w - 84, (x, one, i) => [at('wood', x, 230, z - 12, one - 8, 612, 20, 2), at('metal', x + (i % 2 ? -1 : 1) * (one / 2 - 34), 460, z + 2, 14, 160, 16, 3)])];
  return [...slanted('wood', w - 100, d, 200, 48, 10), at('wood', 0, 190, -10, w, 660, d - 20, 14), ...across(3, w - 40, (x, one, i) => (i === 1 ? [0, 1, 2].flatMap((k) => [at('front', x, 210 + k * 208, z - 2, one - 8, 200, 18, 4), pull(x, 360 + k * 208, z + 4, 140)]) : [at('wood', x, 210, z - 2, one - 8, 616, 18, 4), bar(x + (i ? -1 : 1) * (one / 2 - 40), 470, z + 2, 160)]))];
}
function showcase(w: number, d: number, model: string): Block[] {
  const wood = model === 'klassik';
  const [paint, h]: [Paint, number] = [wood ? 'wood' : 'metal', 1950];
  const low = wood ? 420 : 60;
  const ups = wood ? [440, 800, 1160, 1520] : [80, 460, 840, 1220, 1580];
  const post = wood ? 50 : 26;
  return [
    ...(wood ? [at('wood', 0, 0, 0, w, 80, d, 8), at('wood', 0, 75, -8, w - 24, 345, d - 30, 3), ...across(2, w - 40, (x, one) => leaf('wood', x, 90, d / 2 - 20, one, 320))] : [at('metal', 0, 0, 0, w, 60, d, 3)]),
    ...four(w, d, post / 2, (x, z) => at(paint, x, low, z, post, h - low - 40, post, 3)),
    at('mirror', 0, low, -d / 2 + 6, w - 60, h - low - 60, 5, 0),
    ...ups.map((up, i) => at(i ? 'glass' : paint, 0, up - 14, 0, w - 50, i ? 8 : 14, d - 40, 0)),
    ...ups.flatMap((up, k) => across(3, w - 160, (x, _o, i) => ((i + k) % 3 === 0 ? vase(x, up, 0, 'blue', 0.95) : (i + k) % 3 === 1 ? bowls(x, up, 0, 4) : vase(x, up, 0, 'ceramic', 0.8)))),
    ...both((s) => at('glass', s * (w / 2 - post / 2), low + 10, 0, 5, h - low - 60, d - 2 * post, 0)),
    at('glass', 0, low + 10, d / 2 - post / 2, w - 2 * post, h - low - 60, 5, 0),
    at(paint, 0, low + 10, d / 2 - post / 2 + 4, wood ? 44 : 14, h - low - 60, wood ? 26 : 14, 3),
    ...both((s) => ball('brass', s * 34, 1000, d / 2 - 14, 22)),
    at(paint, 0, h - 60, 0, w, wood ? 80 : 40, d, wood ? 20 : 3),
  ];
}
function chest(w: number, d: number, model: string): Block[] {
  // The dowry chest: tin bands, coloured fields; the bedding is piled on it.
  const lid = 430;
  const plain = model === 'klassik';
  const fields: Paint[] = ['red', 'blue', 'green', 'red'];
  return [
    at('wood', 0, 0, 0, w, 60, d, 6),
    at('wood', 0, 55, 0, w - 30, lid - 55, d - 30, 4),
    at('wood', 0, lid, 0, w, 60, d, 14),
    ...(plain
      ? [...across(3, w - 60, (x, one) => [at('wood', x, 100, d / 2 - 15, one - 40, 280, 16, 7)]), ...both((s) => at('brass', s * w * 0.3, lid - 60, d / 2 - 10, 50, 110, 14, 4))]
      : [
          ...across(4, w - 70, (x, one, i) => [at(fields[i] ?? 'red', x, 100, d / 2 - 16, one - 26, 280, 10, 2), at('brass', x, 150, d / 2 - 12, one * 0.46, one * 0.46, 8, 0, { roll: Math.PI / 4 }), ball('sand', x, 150 + one * 0.23 - 20, d / 2 - 8, 40, 40, 8)]),
          ...[78, lid - 34].map((up) => at('brass', 0, up, d / 2 - 14, w - 36, 14, 10, 1)),
          ...Array.from({ length: 5 }, (_, i) => at('brass', -(w - 50) / 2 + ((w - 50) * i) / 4, 78, d / 2 - 14, 14, lid - 100, 10, 1)),
        ]),
    disc('brass', 0, lid - 30, d / 2 - 6, 80, 12, 110),
    ...both((s) => lying('brass', s * (w / 2 - 8), 270, 0, 16, 150, 'z')),
    ...(plain ? [] : (['red', 'soft', 'blue', 'quiet', 'green'] as const).map((paint, k) => at(paint, 0, 488 + k * 82, -10, w - 110 - k * 14, 84, d - 90, 36))),
  ];
}
function toys(w: number, d: number, model: string): Block[] {
  const paints = ['red', 'blue', 'sand', 'green'] as const;
  const [cols, rows] = model === 'past' ? [4, 1] : [3, 3];
  const [cw, ch] = [(w - 24) / cols, model === 'past' ? 360 : 300];
  const h = rows * ch + 60;
  return [
    at('front', 0, 0, 0, w, 40, d, 4),
    ...Array.from({ length: cols + 1 }, (_, i) => at('front', -w / 2 + 12 + cw * i, 38, 0, 20, h - 60, d, 3)),
    ...Array.from({ length: rows + 1 }, (_, k) => at('front', 0, 34 + ch * k, 0, w, 20, d, 3)),
    at('front', 0, 40, -d / 2 + 5, w - 20, h - 60, 8, 1),
    ...Array.from({ length: rows }, (_, k) =>
      across(cols, w - 24, (x, one, i) =>
        (i + k) % 3 === 2 && rows > 1
          ? books(x, 54 + ch * k, 0, one * 0.7, d * 0.6, i + k)
          : [at(paints[(i + k * 2) % 4] ?? 'red', x, 54 + ch * k, 6, one - 50, ch - 90, d - 40, 18), at('front', x, 54 + ch * k + ch - 150, d / 2 - 14, 90, 24, 8, 10)],
      ),
    ).flat(),
    // On the top: a ball, a ring tower, a bear.
    ball('red', -w * 0.32, h - 6, 0, 150),
    ...[0, 1, 2, 3].map((k) => at(paints[k] ?? 'red', 0, h - 6 + k * 34, 0, 150 - k * 28, 32, 150 - k * 28, 0, { round: true })),
    ball('sand', w * 0.3, h - 6, 0, 150, 180, 130), ball('sand', w * 0.3, h + 150, 6, 120), ...both((s) => [ball('sand', w * 0.3 + s * 46, h + 238, 0, 44, 44, 24), ball('sand', w * 0.3 + s * 74, h + 40, 30, 60, 110, 60), ball('sand', w * 0.3 + s * 50, h - 6, 80, 66, 60, 110)]), ball('screen', w * 0.3, h + 196, 64, 26, 20, 16),
  ];
}
function files(w: number, d: number, model: string): Block[] {
  const z = d / 2 - 14;
  if (model === 'loft') return [at('steel', 0, 0, 0, w, 1320, d - 16, 6), ...across(2, w, (x, one) => [0, 1, 2, 3].flatMap((k) => [at('steel', x, 20 + k * 324, z - 2, one - 12, 314, 18, 5), at('metal', x, 230 + k * 324, z + 6, 120, 16, 16, 4), at('front', x, 262 + k * 324, z + 6, 90, 34, 4, 0)]))];
  return [
    at('wood', 0, 0, 0, w, 1900, 22, 2, { z: -d / 2 + 11 } as Partial<Block>),
    ...both((s) => at('wood', s * (w / 2 - 11), 0, 0, 22, 1900, d, 2)),
    ...[0, 700, 1090, 1480, 1880].map((up) => at('wood', 0, up, 0, w, 22, d, 2)),
    ...across(2, w - 40, (x, one, i) => [at('front', x, 30, z, one - 6, 664, 18, 4), bar(x + (i ? -1 : 1) * (one / 2 - 34), 320, z + 2, 160)]),
    ...[722, 1112, 1502].flatMap((up, k) => across(Math.floor((w - 60) / 74), w - 60, (x, _o, i) => ((i + k) % 7 === 6 ? [] : [at((['blue', 'screen', 'green', 'red'] as const)[(k + (i >> 2)) % 4] ?? 'blue', x, up, 0, 68, 310, d - 130, 3), at('front', x, up + 170, d / 2 - 66, 40, 90, 4, 0)]))),
  ];
}
export const STORAGE = { wardrobe, dresser, bookshelf, nightstand, tvstand: tvStand, shoecab: shoes, sideboard, vitrina: showcase, sandiq: chest, toybox: toys, filecab: files };
