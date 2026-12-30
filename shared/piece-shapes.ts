/**
 * Bodies of the furniture that has several shapes. One list of rounded blocks for both pictures: the phone draws it plainly,
 * the computer with real cloth and light, so a sofa is the same sofa in the app and in the catalog.
 */
import type { HouseItem } from './house-maker.js';
import { across, at, ball, both, disc, four, legs, lying, mirrored, slanted, turned, type Block, type Paint } from './piece-blocks.js';
import { bed, bedFrame, bunkBed, cot, kidBed } from './piece-beds.js';
import { STORAGE } from './piece-storage.js';
import { THINGS } from './piece-things.js';
import { WATER } from './piece-water.js';

export { boundsOf, topAt, type Block, type Paint } from './piece-blocks.js';
export { bedFrame };

function seat(w: number, d: number, model: string): Block[] {
  const n = w < 1200 ? 1 : w < 2000 ? 2 : 3;
  const two = w < 1200 ? 1 : 2;
  if (model === 'klassik') {
    // High back with a round top, rolled arms, a skirt down to short turned legs.
    const arm = 210;
    const inner = w - 2 * arm;
    return [
      ...legs('wood', w, d, 120, 60, 80, true),
      at('soft', 0, 110, 10, w - 40, 230, d - 40, 40),
      at('soft', 0, 130, -d / 2 + 110, w - 60, 800, 200, 90),
      ...[-1, 1].flatMap((s) => [at('soft', s * (w / 2 - arm / 2 - 10), 130, 20, arm - 50, 430, d - 60, 60), at('soft', s * (w / 2 - arm / 2), 480, 20, arm, 170, d - 50, 85)]),
      ...across(n, inner, (x, one) => [at('soft', x, 330, 80, one - 10, 160, d - 230, 60), at('soft', x, 480, -d / 2 + 260, one - 16, 420, 150, 70, { lean: -0.16 })]),
      ...(n > 1 ? [-1, 1].map((s) => at('quiet', s * (inner / 2 - 190), 500, -d / 2 + 400, 380, 360, 120, 58, { lean: -0.35 })) : []),
    ];
  }
  if (model === 'loft') {
    // Arms as high as the back, square quilted pads, thin dark legs.
    const arm = 130;
    const inner = w - 2 * arm;
    const pads = Math.max(2, Math.round(inner / 330));
    return [
      ...legs('metal', w, d, 160, 34, 60),
      at('soft', 0, 150, 0, w, 170, d, 26),
      at('soft', 0, 300, -d / 2 + 70, w, 440, 140, 40),
      ...[-1, 1].map((s) => at('soft', s * (w / 2 - arm / 2), 300, 0, arm, 440, d, 40)),
      ...across(pads, inner, (x, one) => [
        ...[0, 1].map((k) => at('soft', x, 315, -d / 2 + 140 + ((d - 160) * (k + 0.5)) / 2, one - 8, 130, (d - 160) / 2 - 8, 42)),
        ...[0, 1].map((k) => at('soft', x, 440 + k * 150, -d / 2 + 175, one - 8, 144, 90, 40)),
      ]),
    ];
  }
  if (model === 'skandinav') {
    // A wooden frame on tall legs, two loose cushions on it.
    const inner = w - 150;
    return [
      ...[-1, 1].flatMap((s) => [
        ...[-1, 1].map((b) => at('wood', s * (w / 2 - 35), 0, b * (d / 2 - 80), 48, b > 0 ? 560 : 620, 48, 14)),
        at('wood', s * (w / 2 - 35), 560, 0, 70, 34, d - 80, 16),
        at('wood', s * (w / 2 - 35), 200, 0, 34, 60, d - 160, 8),
      ]),
      at('wood', 0, 200, 0, w - 90, 60, d - 120, 8),
      ...across(two, inner, (x, one) => [at('soft', x, 255, 40, one - 12, 170, d - 130, 50), at('soft', x, 410, -d / 2 + 180, one - 16, 440, 150, 62, { lean: -0.22 })]),
      ...(n > 1 ? [at('quiet', -inner / 2 + 230, 430, -d / 2 + 340, 400, 370, 120, 58, { lean: -0.38 })] : []),
    ];
  }
  if (model === 'chester') {
    // Rolled arms as high as the back, buttons in rows.
    const arm = 200;
    const inner = w - 2 * arm;
    const buttons = Math.max(3, Math.round(inner / 190));
    return [
      ...legs('wood', w, d, 100, 60, 70, true),
      at('soft', 0, 95, 0, w - 50, 230, d - 50, 24),
      at('soft', 0, 300, -d / 2 + 125, w - 60, 390, 170, 40),
      lying('soft', 0, 690, -d / 2 + 105, 190, w - 60, 'x'),
      ...both((s) => [at('soft', s * (w / 2 - arm / 2), 280, 10, arm - 50, 360, d - 70, 30), lying('soft', s * (w / 2 - arm / 2), 640, 10, arm - 10, d - 50, 'z'), disc('wood', s * (w / 2 - arm / 2), 640, d / 2 - 12, 60, 10)]),
      ...across(n, inner, (x, one) => [at('soft', x, 320, 70, one - 8, 140, d - 200, 50)]),
      ...[0, 1].flatMap((k) => across(buttons - k, inner - k * 190, (x) => [ball('wood', x, 520 + k * 90, -d / 2 + 204, 22, 22, 14)])),
    ];
  }
  if (model === 'modul') {
    // Big loose blocks without arms.
    return [
      at('metal', 0, 0, 0, w - 160, 60, d - 160, 4),
      ...across(n, w, (x, one, i) => [
        at('soft', x, 55, 0, one - 8, 330, d, 60),
        at('soft', x, 370, -d / 2 + 140, one - 20, 360, 260, 90),
        ...(i % 2 ? [] : [at('quiet', x, 400, -d / 2 + 350, 440, 400, 130, 62, { lean: -0.3 })]),
      ]),
    ];
  }
  if (model === 'quloqli') {
    // A high back with ears, for reading.
    return [
      ...slanted('wood', w - 60, d - 60, 190, 44, 20),
      at('soft', 0, 180, 20, w - 60, 130, d - 60, 30),
      at('soft', 0, 300, -d / 2 + 130, w - 120, 760, 130, 50, { lean: -0.1 }),
      ...both((s) => [at('soft', s * (w / 2 - 75), 190, 40, 100, 410, d - 130, 45), at('soft', s * (w / 2 - 80), 580, -d / 2 + 210, 80, 430, 260, 38)]),
      at('soft', 0, 300, 70, w - 250, 150, d - 230, 56),
      at('quiet', 0, 440, -d / 2 + 290, 400, 330, 120, 56, { lean: -0.3 }),
    ];
  }
  if (model === 'bochka') {
    // A round back all around the seat.
    const [n2, r] = [11, Math.min(w, d) / 2 - 65];
    return [
      ...four(w, d, 210, (x, z) => at('wood', x, 0, z, 34, 130, 34, 0, { round: true })),
      at('soft', 0, 120, 0, w - 90, 190, d - 90, 0, { round: true }),
      at('soft', 0, 305, 40, w - 240, 130, d - 220, 0, { round: true, top: w - 270 }),
      ...Array.from({ length: n2 }, (_, i) => {
        const a = Math.PI * (1.12 * (i / (n2 - 1)) - 0.06);
        return at('soft', -Math.cos(a) * r, 130, -Math.sin(a) * r, 235, 470 + 130 * Math.sin(a), 110, 50, { spin: Math.PI / 2 - a });
      }),
    ];
  }
  // Low and wide, slim arms, large seat cushions.
  const arm = 160;
  const inner = w - 2 * arm;
  return [
    ...legs('metal', w, d, 90, 40, 80),
    at('soft', 0, 80, 0, w, 200, d, 50),
    at('soft', 0, 80, -d / 2 + 110, w, 620, 220, 80),
    ...[-1, 1].map((s) => at('soft', s * (w / 2 - arm / 2), 80, 10, arm, 500, d - 20, 65)),
    ...across(two, inner, (x, one) => [at('soft', x, 270, 90, one - 8, 170, d - 210, 56), at('soft', x, 420, -d / 2 + 270, one - 14, 400, 170, 76, { lean: -0.2 })]),
    ...(n > 1 ? [-1, 1].map((s) => at('quiet', s * (inner / 2 - 220), 440, -d / 2 + 420, 420, 390, 130, 62, { lean: -0.36 })) : []),
  ];
}
function lowTable(w: number, d: number, model: string): Block[] {
  if (model === 'klassik') {
    const r = Math.min(w, 2 * d) * 0.5;
    return [at('wood', 0, 370, 0, Math.max(r * 1.6, d), 36, d, 14, { round: true }), at('wood', 0, 60, 0, 130, 320, 130, 10, { round: true }), at('wood', 0, 0, 0, 420, 60, 420, 10, { round: true })];
  }
  if (model === 'loft') return [at('wood', 0, 360, 0, w, 46, d, 6), ...legs('metal', w, d, 360, 34, 40), ...[-1, 1].map((s) => at('metal', s * (w / 2 - 40), 0, 0, 34, 26, d - 80, 4))];
  if (model === 'juft') {
    // Two round tables, one a little under the other.
    const [big, small] = [Math.min(d, w * 0.6), Math.min(d, w * 0.6) * 0.8];
    const one = (x: number, z: number, wide: number, high: number, top: Paint) => [
      at(top, x, high, z, wide, 24, wide, 0, { round: true }),
      ...[0, 1, 2].map((k) => at('metal', x + Math.sin(k * 2.094) * wide * 0.36, 0, z + Math.cos(k * 2.094) * wide * 0.36, 18, high, 18, 0, { round: true })),
    ];
    return [...one(-w / 2 + big / 2, 0, big, 420, 'wood'), ...one(w / 2 - small / 2, d / 2 - small / 2, small, 330, 'stone')];
  }
  if (model === 'blok') return [at('metal', 0, 0, 0, w - 120, 50, d - 120, 2), at('wood', 0, 45, 0, w - 20, 290, d - 20, 8), at('stone', 0, 335, 0, w, 40, d, 6)];
  return [at('wood', 0, 370, 0, w, 32, d, 14), at('wood', 0, 130, 0, w - 90, 22, d - 90, 6), ...legs('wood', w, d, 370, 46, 50)];
}
function chair(w: number, d: number, model: string): Block[] {
  const back = (paint: Paint, up: number, h: number, thick: number, r: number) => at(paint, 0, up, -d / 2 + 40, w - 30, h, thick, r, { lean: -0.1 });
  if (model === 'klassik') return [...legs('wood', w, d, 440, 42, 40), at('wood', 0, 425, 0, w, 34, d, 14), ...[-1, 1].map((s) => at('wood', s * (w / 2 - 30), 440, -d / 2 + 30, 38, 480, 34, 12)), back('wood', 830, 90, 26, 12), back('wood', 660, 60, 22, 10)];
  if (model === 'loft') return [...legs('metal', w, d, 440, 24, 40), at('wood', 0, 435, 0, w, 28, d, 12), ...[-1, 1].map((s) => at('metal', s * (w / 2 - 50), 440, -d / 2 + 34, 24, 420, 24, 4)), back('wood', 700, 190, 22, 10)];
  if (model === 'skandinav')
    return [
      ...slanted('wood', w, d, 430, 36, 10, 0.1),
      at('soft', 0, 420, 15, w - 20, 60, d - 40, 28),
      ...both((s) => at('wood', s * (w / 2 - 50), 440, -d / 2 + 45, 28, 330, 28, 0, { round: true, lean: -0.1 })),
      ...[-1, 0, 1].map((k) => at('wood', k * (w / 3 - 25), 690 + (k ? 0 : 6), -d / 2 + (k ? 38 : 24), w / 3 + 14, 90, 24, 11, { lean: -0.12, spin: k * -0.24 })),
    ];
  if (model === 'toqima')
    return [
      ...legs('wood', w, d, 430, 34, 30, true),
      at('wood', 0, 415, 0, w - 10, 34, d - 10, 12),
      at('straw', 0, 442, 10, w - 60, 14, d - 60, 6),
      ...both((s) => at('wood', s * (w / 2 - 30), 440, -d / 2 + 32, 32, 440, 32, 0, { round: true, lean: -0.08 })),
      at('straw', 0, 540, -d / 2 + 30, w - 80, 280, 12, 4, { lean: -0.08 }),
      ...[520, 830].map((up) => at('wood', 0, up, -d / 2 + (up > 600 ? 18 : 42), w - 40, 34, 26, 12, { lean: -0.08 })),
    ];
  return [...legs('wood', w, d, 420, 36, 60, true), at('soft', 0, 400, 10, w, 90, d - 20, 40), back('soft', 470, 430, 70, 32)];
}
/** A long back by the wall and a couch at its right end; the back of the couch looks at the wall too. */
function corner(w: number, d: number, model: string): Block[] {
  if (model === 'chap') return mirrored(corner(w, d, 'zamonaviy'));
  const deep = 920;
  const couch = 960;
  const loft = model === 'loft';
  const wooden = model === 'skandinav';
  const arm = wooden ? 60 : loft ? 130 : 160;
  const inner = w - 2 * arm - (couch - arm);
  const [base, seatUp, foot] = wooden ? [170, 230, 'wood' as Paint] : loft ? [150, 300, 'metal' as Paint] : [80, 270, 'metal' as Paint];
  const left = -w / 2;
  const right = w / 2 - couch / 2;
  const z = -d / 2 + deep / 2;
  const back = -d / 2;
  const frame: Paint = wooden ? 'wood' : 'soft';
  const high = wooden ? 60 : 200;
  const cushion = (x: number, one: number): Block[] =>
    loft
      ? [0, 1].map((k) => at('soft', x, 440 + k * 150, back + 175, one - 8, 144, 90, 40))
      : [at('soft', x, seatUp + 150, back + 250, one - 14, 400, 170, 74, { lean: -0.2 })];
  return [
    ...[[left + 80, back + 80], [left + 80, back + deep - 80], [w / 2 - 80, back + 80], [w / 2 - 80, d / 2 - 80], [right - couch / 2 + 80, d / 2 - 80]].map(([x = 0, y = 0]) => at(foot, x, 0, y, 44, base + 10, 44, 4)),
    at(frame, left + (w - couch) / 2, base, z, w - couch, high, deep, wooden ? 8 : 40),
    at(frame, right, base, 0, couch, high, d, wooden ? 8 : 40),
    at(wooden ? 'wood' : 'soft', 0, base, back + (wooden ? 20 : 100), w, wooden ? 420 : 560, wooden ? 40 : 200, wooden ? 10 : 70),
    at(wooden ? 'wood' : 'soft', left + arm / 2, base, z, arm, loft ? 590 : wooden ? 400 : 500, deep, wooden ? 12 : 60),
    ...across(2, inner, (x, one) => [at('soft', left + arm + inner / 2 + x, seatUp, back + deep / 2 + 90, one - 8, 170, deep - 190, 56), ...cushion(left + arm + inner / 2 + x, one)]),
    at('soft', right - arm / 4, seatUp, 90, couch - arm / 2 - 8, 170, d - 190, 56),
    ...cushion(right - arm / 4, couch - arm / 2),
    at('quiet', left + arm + 250, 440, back + 400, 420, 390, 130, 62, { lean: -0.36 }),
    at('quiet', right + 120, 440, back + 400, 420, 390, 130, 62, { lean: -0.36 }),
  ];
}
function rocker(w: number, d: number, model: string): Block[] {
  // The runners: short pieces of a large circle.
  const [R, n] = [d * 0.95, 9];
  const reach = 0.5;
  const runner = (s: number) =>
    Array.from({ length: n }, (_, i) => {
      const a = -reach + (2 * reach * i) / (n - 1);
      return at('wood', s * (w / 2 - 50), R * (1 - Math.cos(a)), Math.sin(a) * R, 36, 36, (2 * reach * R) / (n - 1) + 8, 8, { lean: -a });
    });
  const slats = model === 'klassik';
  return [
    ...both((s) => [
      ...runner(s),
      at('wood', s * (w / 2 - 50), 30, 190, 34, 560, 34, 10),
      at('wood', s * (w / 2 - 50), 30, -170, 34, 560, 34, 10),
      at('wood', s * (w / 2 - 50), 585, 20, 64, 30, d * 0.62, 14),
    ]),
    at('wood', 0, 340, 30, w - 90, 40, d * 0.55, 8),
    ...(slats
      ? [...across(6, w - 150, (x) => [at('wood', x, 360, -290, 40, 700, 18, 8, { lean: -0.28 })]), at('wood', 0, 985, -385, w - 110, 90, 30, 14, { lean: -0.28 }), at('soft', 0, 378, 40, w - 130, 60, d * 0.5, 28)]
      : [at('soft', 0, 375, 40, w - 120, 130, d * 0.54, 56), at('soft', 0, 440, -270, w - 130, 640, 130, 58, { lean: -0.28 }), at('quiet', 0, 520, -170, 380, 300, 110, 52, { lean: -0.34 })]),
  ];
}
function daybed(w: number, d: number, model: string): Block[] {
  // One lies along it: the head is at the left.
  if (model === 'klassik')
    return [
      ...four(w, d, 90, (x, z) => turned('wood', x, z, 0, [[60, 40, 70], [90, 70, 50]])),
      at('wood', 0, 145, 0, w - 40, 70, d - 40, 10),
      at('soft', 0, 210, 0, w - 60, 200, d - 60, 60),
      at('soft', -w / 2 + 130, 330, 0, 180, 480, d - 60, 80, { roll: 0.22 }),
      lying('quiet', -w / 2 + 330, 480, 0, 170, d - 160, 'z'),
    ];
  return [
    ...legs('metal', w, d, 200, 30, 70),
    at('metal', 0, 195, 0, w - 60, 24, d - 60, 4),
    at('soft', 0, 215, 0, w, 170, d, 50),
    ...across(4, w - 40, (x) => [at('soft', x, 372, 0, (w - 40) / 4 - 8, 30, d - 30, 14)]),
    lying('quiet', -w / 2 + 150, 490, 0, 190, d - 80, 'z'),
  ];
}
function pouf(w: number, d: number, model: string): Block[] {
  if (model === 'loft') return [...legs('metal', w, d, 130, 26, 40), at('soft', 0, 125, 0, w, 290, d, 40)];
  if (model === 'milliy') return [at('soft', 0, 0, 0, w, 200, d, 0, { ball: true }), at('soft', 0, 60, 0, w - 20, 200, d - 20, 0, { round: true }), at('quiet', 0, 255, 0, w - 90, 40, d - 90, 0, { round: true, top: w - 160 }), ball('brass', 0, 280, 0, 40, 26, 40)];
  return [at('wood', 0, 0, 0, w - 90, 50, d - 90, 0, { round: true }), at('soft', 0, 45, 0, w, 330, d, 0, { round: true }), at('soft', 0, 370, 0, w, 40, d, 0, { round: true, top: w - 70 })];
}
function bench(w: number, d: number, model: string): Block[] {
  if (model === 'klassik') return [...four(w, d, 60, (x, z) => turned('wood', x, z, 0, [[60, 36, 60], [40, 70, 70], [250, 50, 66]])), at('wood', 0, 340, 0, w, 60, d, 8), at('soft', 0, 395, 0, w - 20, 90, d - 20, 40)];
  if (model === 'loft') return [...both((s) => [at('metal', s * (w / 2 - 90), 0, 0, 40, 30, d - 30, 2), ...both((b) => at('metal', s * (w / 2 - 90), 0, b * (d / 2 - 35), 40, 420, 30, 2))]), at('wood', 0, 415, 0, w, 50, d, 6)];
  return [...slanted('wood', w - 60, d, 300, 40, 0), at('wood', 0, 295, 0, w - 60, 30, d - 60, 8), at('soft', 0, 320, 0, w, 130, d, 52)];
}
function table(w: number, d: number, model: string): Block[] {
  if (model === 'klassik')
    return [
      at('wood', 0, 715, 0, w, 36, d, 14),
      at('wood', 0, 620, 0, w - 130, 100, d - 130, 6),
      ...four(w, d, 95, (x, z) => [...turned('wood', x, z, 0, [[50, 44, 64], [30, 84, 84], [330, 50, 92], [30, 100, 100], [80, 62, 78]]), at('wood', x, 520, z, 86, 200, 86, 6)]),
    ];
  if (model === 'loft') return [at('wood', 0, 700, 0, w, 56, d, 5), ...both((s) => [...both((b) => at('metal', s * (w / 2 - 150), 0, b * (d / 2 - 90), 60, 700, 40, 2)), at('metal', s * (w / 2 - 150), 0, 0, 60, 30, d - 140, 2), at('metal', s * (w / 2 - 150), 670, 0, 60, 30, d - 140, 2)]), at('metal', 0, 150, 0, w - 340, 30, 30, 2)];
  if (model === 'skandinav') return [at('front', 0, 720, 0, w, 30, d, 14), at('wood', 0, 660, 0, w - 220, 60, d - 220, 6), ...slanted('wood', w, d, 720, 58, 20, 0.1)];
  if (model === 'dumaloq') return [at('wood', 0, 718, 0, w, 32, d, 0, { round: true }), at('wood', 0, 690, 0, w - 130, 30, d - 130, 0, { round: true }), ...turned('wood', 0, 0, 0, [[34, 480, 440], [40, 420, 170], [400, 120, 120], [220, 120, 260]])];
  return [at('wood', 0, 715, 0, w, 35, d, 14), at('wood', 0, 640, 0, w - 180, 76, d - 180, 4), ...slanted('wood', w, d, 716, 64, 40, 0.04)];
}
function desk(w: number, d: number, model: string): Block[] {
  const drawer = (x: number, up: number, wide: number, h: number, paint: Paint, knob: Paint): Block[] => [at(paint, x, up, d / 2 - 14, wide, h, 20, 4), at(knob, x, up + h - 46, d / 2 - 2, 120, 10, 14, 3)];
  // Lamp, notebook: a table that somebody works at.
  const things = [at('blue', -w / 2 + 170, 748, 40, 200, 24, 150, 3), at('sand', -w / 2 + 176, 772, 34, 180, 18, 136, 3)];
  const screen = [at('screen', 90, 860, -d / 2 + 140, 560, 330, 24, 6), at('metal', 90, 748, -d / 2 + 115, 50, 140, 20, 4), at('metal', 90, 747, -d / 2 + 125, 230, 10, 170, 5), at('front', 90, 747, 60, 380, 14, 130, 5)];
  if (model === 'klassik')
    return [
      at('wood', 0, 712, 0, w, 36, d, 10),
      at('wood', 0, 600, -10, w - 40, 112, d - 50, 4),
      ...both((s) => [at('wood', s * (w / 2 - 190), 70, -10, 330, 540, d - 60, 4), at('wood', s * (w / 2 - 190), 0, -10, 346, 74, d - 46, 6), ...[100, 270, 440].flatMap((up) => drawer(s * (w / 2 - 190), up, 300, 156, 'wood', 'brass'))]),
      ...drawer(0, 612, w - 780, 90, 'wood', 'brass'),
      ...screen, ...things,
    ];
  if (model === 'loft') return [at('wood', 0, 705, 0, w, 44, d, 5), ...both((s) => [...both((b) => at('metal', s * (w / 2 - 40), 0, b * (d / 2 - 40), 36, 705, 36, 2)), at('metal', s * (w / 2 - 40), 90, 0, 30, 30, d - 80, 2)]), at('metal', 0, 560, -d / 2 + 30, w - 80, 30, 26, 2), at('metal', w / 2 - 230, 590, 0, 330, 110, d - 100, 4), ...screen, ...things];
  if (model === 'skandinav') return [at('wood', 0, 640, -10, w - 20, 108, d - 20, 12), ...across(3, w - 60, (x, one) => [at('front', x, 654, d / 2 - 18, one - 10, 80, 18, 4), ball('wood', x, 682, d / 2 - 14, 24, 24, 20)]), ...slanted('wood', w - 20, d - 20, 645, 50, 10, 0.1), at('wood', 0, 748, -d / 2 + 90, w - 40, 150, 14, 4), ...screen, ...things];
  return [
    at('wood', 0, 715, 0, w, 32, d, 6),
    at('wood', w / 2 - 220, 60, -10, 400, 655, d - 50, 4),
    ...[90, 300, 510].flatMap((up) => drawer(w / 2 - 220, up, 384, 196, 'front', 'brass')),
    ...both((b) => at('wood', -w / 2 + 50, 0, b * (d / 2 - 50), 46, 716, 46, 0, { round: true })),
    ...screen.map((b) => ({ ...b, x: b.x - 60 })), ...things,
  ];
}
function officeChair(w: number, d: number, model: string): Block[] {
  const star = [...Array.from({ length: 5 }, (_, k) => at('metal', Math.sin((k * Math.PI) / 2.5) * 135, 50, Math.cos((k * Math.PI) / 2.5) * 135, 32, 26, 270, 8, { spin: (k * Math.PI) / 2.5 })), ...Array.from({ length: 5 }, (_, k) => ball('screen', Math.sin((k * Math.PI) / 2.5) * 265, 0, Math.cos((k * Math.PI) / 2.5) * 265, 54)), at('steel', 0, 60, 0, 48, 380, 48, 0, { round: true })];
  const arms = (up: number) => both((s) => [at('metal', s * (w / 2 - 60), 440, 30, 26, up - 440, 40, 6), at('metal', s * (w / 2 - 60), up, 20, 60, 28, 260, 12)]);
  if (model === 'klassik') return [...star, at('soft', 0, 425, 20, w - 130, 130, d - 140, 54), ...across(3, w - 160, (x, one) => [at('soft', x, 540, -d / 2 + 110, one + 4, 660, 120, 48, { lean: -0.14 })]), at('soft', 0, 1130, -d / 2 + 70, w - 220, 170, 130, 56, { lean: -0.14 }), ...arms(680)];
  if (model === 'loft') return [...star, at('soft', 0, 430, 20, w - 150, 80, d - 160, 36), at('metal', 0, 440, -d / 2 + 90, 60, 330, 20, 4, { lean: -0.12 }), at('soft', 0, 660, -d / 2 + 85, w - 200, 230, 60, 28, { lean: -0.12 })];
  return [...star, at('soft', 0, 430, 20, w - 140, 90, d - 150, 36), at('soft', 0, 510, -d / 2 + 90, w - 170, 560, 75, 34, { lean: -0.12 }), ...arms(660)];
}
function sideTable(w: number, d: number, model: string): Block[] {
  if (model === 'klassik') return [at('wood', 0, 560, 0, w, 30, d, 0, { round: true }), ...turned('wood', 0, 0, 130, [[40, 90, 70], [240, 60, 90], [40, 110, 110], [110, 70, 150]]), ...[0, 1, 2].map((k) => at('wood', Math.sin(k * 2.094) * w * 0.2, 60, Math.cos(k * 2.094) * w * 0.2, 36, 40, w * 0.44, 14, { spin: k * 2.094, lean: 0.42 }))];
  if (model === 'loft') return [at('wood', 0, 550, 0, w, 36, d, 4), ...legs('metal', w, d, 552, 22, 11), at('wood', 0, 160, 0, w - 24, 24, d - 24, 2)];
  return [at('wood', 0, 540, 0, w, 24, d, 0, { round: true }), at('metal', 0, 14, 0, 34, 530, 34, 0, { round: true }), at('metal', 0, 0, 0, w * 0.7, 16, d * 0.7, 0, { round: true })];
}
/** Low table that is sat at on mats. */
function low(w: number, d: number, model: string): Block[] {
  if (model === 'klassik')
    return [
      at('wood', 0, 300, 0, w, 40, d, 12),
      at('wood', 0, 200, 0, w - 110, 104, d - 110, 4),
      ...across(Math.round(w / 200), w - 240, (x) => both((s) => ball('brass', x, 236, s * (d / 2 - 55), 34, 34, 8))),
      ...four(w, d, 90, (x, z) => turned('wood', x, z, 0, [[50, 60, 80], [30, 100, 100], [140, 70, 96]])),
    ];
  if (model === 'dumaloq') return [at('wood', 0, 300, 0, w, 40, d, 0, { round: true }), at('wood', 0, 250, 0, w - 220, 56, d - 220, 0, { round: true }), ...four(w, d, 210, (x, z) => turned('wood', x, z, 0, [[60, 50, 74], [200, 74, 60]]))];
  return [at('wood', 0, 300, 0, w, 45, d, 16), at('wood', 0, 235, 0, w - 180, 66, d - 180, 4), ...four(w, d, 100, (x, z) => turned('wood', x, z, 0, [[60, 60, 88], [50, 88, 60], [90, 60, 96], [40, 96, 96]]))];
}
function barStool(w: number, _d: number, model: string): Block[] {
  if (model === 'loft') return [at('wood', 0, 690, 0, w - 60, 36, w - 60, 0, { round: true }), ...slanted('metal', w, w, 700, 26, 0, 0.1), ...both((s) => [lying('metal', 0, 240, s * (w / 2 - 38), 16, w - 80, 'x'), lying('metal', s * (w / 2 - 38), 240, 0, 16, w - 80, 'z')])];
  if (model === 'klassik') return [...slanted('wood', w, w, 660, 40, 0, 0.08), ...both((s) => lying('wood', 0, 230, s * (w / 2 - 40), 24, w - 90, 'x')), at('wood', 0, 650, 0, w - 30, 34, w - 30, 10), at('soft', 0, 680, 0, w - 40, 60, w - 40, 28), at('wood', 0, 880, -w / 2 + 25, w - 60, 90, 24, 10), ...both((s) => at('wood', s * (w / 2 - 50), 680, -w / 2 + 28, 28, 220, 24, 8))];
  return [at('steel', 0, 0, 0, w, 20, w, 0, { round: true, top: w - 30 }), at('steel', 0, 15, 0, 56, 640, 56, 0, { round: true }), at('soft', 0, 650, 0, w - 20, 90, w - 20, 40), at('soft', 0, 720, -w / 2 + 50, w - 40, 190, 60, 28, { lean: -0.1 }), lying('steel', 0, 260, 90, 18, 220, 'x')];
}

type Body = (w: number, d: number, model: string) => Block[];
const BODIES: Record<string, Body> = {
  sofa: seat, armchair: seat, coffeetable: lowTable, chair, cornersofa: corner, rocker, daybed, pouf, bench, table, desk, officechair: officeChair, xontaxta: low, barstool: barStool, yonstol: sideTable, bed, kidbed: kidBed, bunkbed: bunkBed, cot,
  ...STORAGE, ...THINGS, ...WATER,
};
/** Null: this kind, or this shape of it, is drawn by each program in its own way. */
export function blocksOf(item: Pick<HouseItem, 'type' | 'w' | 'd' | 'model' | 'ready'>): Block[] | null {
  if (item.ready) return null;
  const list = BODIES[item.type]?.(item.w, item.d, item.model ?? 'zamonaviy');
  return list?.length ? list : null;
}
