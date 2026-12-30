/** What finishes a room: lamps, mirrors, plants, clocks, a piano, a fireplace. */
import { across, at, ball, both, disc, four, legs, lying, slanted, turned, type Block, type Paint } from './piece-blocks.js';

function lamp(w: number, _d: number, model: string): Block[] {
  if (model === 'klassik') return [...turned('wood', 0, 0, 0, [[30, 300, 280], [40, 200, 90], [60, 90, 60], [500, 50, 50], [50, 80, 80], [560, 44, 40]]), at('light', 0, 1240, 0, w, 280, w, 0, { round: true, top: w * 0.55 }), ball('brass', 0, 1512, 0, 40)];
  if (model === 'loft') return [...[0, 1, 2].map((k) => at('wood', Math.sin(k * 2.094) * 85, 0, Math.cos(k * 2.094) * 85, 24, 1220, 24, 0, { round: true, roll: Math.sin(k * 2.094) * 0.13, lean: -Math.cos(k * 2.094) * 0.13 })), at('metal', 0, 1190, 0, 70, 50, 70, 0, { round: true }), at('metal', 0, 1240, 0, w - 20, 250, w - 20, 0, { round: true, top: w * 0.5 }), ball('light', 0, 1225, 0, 120)];
  if (model === 'skandinav') return [at('wood', 0, 0, 0, 260, 26, 260, 0, { round: true }), // One bent rod: short pieces of a circle.
    ...Array.from({ length: 14 }, (_, k) => {
      const a = -0.75 + (1.5 * (k + 0.5)) / 14;
      return at('wood', 150 - 240 * Math.cos(a) + 40, 760 + 1000 * Math.sin(a) - 58, 0, 26, 116, 26, 0, { round: true, roll: -Math.atan2(240 * Math.sin(a), 1000 * Math.cos(a)) });
    }), at('light', 40, 1230, 0, 270, 230, 270, 0, { round: true, top: 220 }), at('metal', 40, 1455, 0, 230, 12, 230, 0, { round: true })];
  if (model === 'shar') return [at('metal', 0, 0, 0, 280, 22, 280, 0, { round: true }), at('brass', 0, 20, 0, 20, 1480, 20, 0, { round: true }), ...[[-1, 760], [1, 1060], [-1, 1360]].flatMap(([s = 1, up = 0]) => [lying('brass', s * 50, up + 60, 0, 12, 100, 'x'), ball('light', s * 110, up, 0, 150)])];
  return [at('metal', 0, 0, 0, 280, 18, 280, 0, { round: true }), at('brass', 0, 16, 0, 20, 1320, 20, 0, { round: true }), at('light', 0, 1300, 0, w - 20, 290, w - 20, 0, { round: true, top: w * 0.76 })];
}
/** Empty for shapes that both programs have as ready models. */
function plant(w: number, _d: number, model: string): Block[] {
  if (model === 'loft') {
    // A cactus with two arms.
    return [at('clay', 0, 0, 0, 200, 230, 200, 0, { round: true, top: 270 }), at('clay', 0, 215, 0, 290, 36, 290, 0, { round: true }), at('leaf', 0, 240, 0, 130, 640, 130, 62), ball('leaf', 0, 820, 0, 130, 120), ...[[-1, 420, 200], [1, 540, 240]].flatMap(([s = 1, up = 0, h = 0]) => [lying('leaf', s * 90, up + 40, 0, 80, 130, 'x'), at('leaf', s * 145, up, 0, 82, h, 82, 38), ball('red', s * 145, up + h - 12, 0, 40, 30)]), ball('red', 0, 925, 0, 60, 40)];
  }
  if (model === 'klassik') {
    // A tall one: thin trunks, long leaves in whorls.
    const leaves = (x: number, up: number, z: number, n: number, long: number) =>
      Array.from({ length: n }, (_, k) => {
        const a = (k * 2 * Math.PI) / n + up;
        return at('leaf', x + Math.sin(a) * long * 0.42, up, z + Math.cos(a) * long * 0.42, 74, long, 9, 0, { ball: true, spin: 0, lean: Math.cos(a) * 1.05, roll: -Math.sin(a) * 1.05 });
      });
    return [at('ceramic', 0, 0, 0, w * 0.52, 330, w * 0.52, 0, { round: true, top: w * 0.66 }), at('metal', 0, 326, 0, w * 0.62, 8, w * 0.62, 0, { round: true }), ...[[0, 0, 1180], [46, 30, 880], [-40, 34, 660]].flatMap(([x = 0, z = 0, h = 0]) => [at('wood', x, 320, z, 26, h - 300, 26, 0, { round: true, top: 18 }), ...leaves(x, h - 180, z, 7, 240), ...leaves(x, h - 60, z, 5, 190)])];
  }
  if (model === 'skandinav') {
    // A lemon tree: a trunk and a round crown.
    const crown = [[0, 860, 0, 330], [-90, 800, 60, 240], [95, 810, 40, 240], [0, 790, -90, 240], [-60, 960, -40, 230], [70, 970, 20, 220]];
    return [at('straw', 0, 0, 0, w - 200, 280, w - 200, 0, { round: true, top: w - 140 }), at('wood', 0, 250, 0, 40, 640, 40, 0, { round: true, top: 28 }), ...crown.map(([x = 0, up = 0, z = 0, s = 0]) => ball('leaf', x, up, z, s, s * 0.9)), ...[[-120, 850, 150], [90, 900, 130], [150, 850, -20], [-10, 1010, 140], [-150, 940, -20]].map(([x = 0, up = 0, z = 0]) => ball('sand', x, up, z, 50, 58))];
  }

  return [];
}
function mirror(w: number, d: number, model: string): Block[] {
  const lean = -0.09;
  if (model === 'klassik') {
    // Turns between two posts.
    return [
      ...both((s) => [at('wood', s * (w / 2 - 30), 0, 0, 50, 40, d, 16), ...turned('wood', s * (w / 2 - 30), 0, 40, [[60, 60, 44], [1000, 38, 38], [40, 60, 60]]), ball('wood', s * (w / 2 - 30), 1135, 0, 60)]),
      lying('wood', 0, 200, 0, 34, w - 60, 'x'),
      at('wood', 0, 300, 0, w - 120, 1380, 36, 16, { lean }),
      at('mirror', 0, 350, 20, w - 210, 1280, 6, 0, { lean }),
    ];
  }
  if (model === 'loft') return [at('metal', 0, 20, -20, w, 1780, 30, 6, { lean }), at('mirror', 0, 40, -1, w - 40, 1740, 6, 0, { lean }), ...[0.33, 0.66].map((k) => at('metal', 0, 20 + 1780 * k, 6 - (k - 0.5) * 160, w - 30, 14, 12, 1, { lean })), at('metal', 0, 0, -d / 2 + 30, w * 0.6, 40, 40, 4)];
  // An arch.
  const half = w / 2;
  return [
    at('brass', 0, 0, -10, w, 1500, 26, 4), disc('brass', 0, 1500, -10, w, 26),
    at('mirror', 0, 24, 6, w - 44, 1476, 8, 0), disc('mirror', 0, 1500, 6, w - 44, 8),
    ...both((s) => at('metal', s * (half - 70), 0, -d / 4 - 10, 24, 1180, 20, 4, { lean: 0.13 })),
  ];
}
function dressing(w: number, d: number, model: string): Block[] {
  const z = d / 2 - 14;
  const bottles = (up: number) => [at('red', -w * 0.34, up, 20, 50, 90, 50, 0, { round: true, top: 36 }), ball('brass', -w * 0.34, up + 84, 20, 34), at('ceramic', -w * 0.25, up, 50, 60, 50, 60, 0, { round: true }), at('blue', w * 0.33, up, 10, 60, 120, 40, 12)];
  const drawers = (up: number, h: number, paint: Paint) => across(3, w - 40, (x, one) => [at(paint, x, up, z - 2, one - 8, h, 18, 4), ball('brass', x, up + h / 2 - 12, z + 4, 24)]);
  if (model === 'klassik')
    return [
      ...four(w, d, 50, (x, zz) => turned('wood', x, zz, 0, [[60, 30, 50], [30, 64, 64], [480, 40, 66]])),
      at('wood', 0, 565, -8, w - 20, 150, d - 24, 6), at('wood', 0, 710, 0, w, 34, d, 12), ...drawers(580, 120, 'wood'), ...bottles(744),
      ...[-1, 0, 1].flatMap((k) => { const s = k ? 0.27 : 0.4; return [at('wood', k * w * 0.32, 760, -d / 2 + (k ? 60 : 30), w * s, k ? 620 : 760, 26, 10, { spin: -k * 0.4 }), at('mirror', k * w * 0.32 - k * 6, 790, -d / 2 + (k ? 75 : 46), w * s - 60, k ? 560 : 700, 5, 0, { spin: -k * 0.4 })]; }),
    ];
  if (model === 'loft') return [...legs('metal', w, d, 700, 26, 20), at('wood', 0, 690, 0, w, 130, d, 4), ...drawers(702, 106, 'wood').slice(0, 6), at('metal', 0, 820, -d / 2 + 24, w * 0.76, 720, 26, 6), at('mirror', 0, 846, -d / 2 + 40, w * 0.76 - 130, 668, 6, 0), ...both((s) => [0, 1, 2, 3].map((k) => ball('light', s * (w * 0.38 - 34), 870 + k * 170, -d / 2 + 30, 56))), ...bottles(820)];
  return [...slanted('wood', w, d, 620, 40, 6), at('wood', 0, 610, -10, w, 130, d - 20, 14), ...drawers(625, 100, 'front').slice(0, 6), at('brass', 0, 730, -d / 2 + 50, 26, 160, 26, 0, { round: true }), disc('brass', 0, 1130, -d / 2 + 40, 560, 22), disc('mirror', 0, 1130, -d / 2 + 54, 520, 8), ...bottles(740)];
}
function consoleTable(w: number, d: number, model: string): Block[] {
  const back = -d / 2;
  if (model === 'klassik') return [...four(w, d, 40, (x, z) => turned('wood', x, z, 0, [[50, 32, 54], [30, 66, 66], [560, 40, 64]])), at('wood', 0, 635, 0, w - 30, 130, d - 24, 6), at('wood', 0, 760, 0, w, 36, d, 12), ...both((s) => ball('brass', s * w * 0.24, 690, d / 2 - 14, 28)), at('wood', 0, 930, back + 14, w * 0.66, 940, 26, 10), at('mirror', 0, 980, back + 28, w * 0.66 - 100, 840, 6, 0)];
  if (model === 'loft') return [...both((s) => [...both((b) => at('metal', s * (w / 2 - 20), 0, b * (d / 2 - 20), 28, 770, 28, 2)), at('metal', s * (w / 2 - 20), 0, 0, 28, 24, d - 40, 2)]), at('wood', 0, 760, 0, w, 40, d, 4), at('wood', 0, 200, 0, w - 70, 26, d - 20, 3), at('straw', -w * 0.24, 226, 0, w * 0.32, 200, d - 90, 20), at('straw', w * 0.2, 226, 0, w * 0.32, 200, d - 90, 20)];
  return [...slanted('wood', w, d, 700, 36, 0, 0.06), at('wood', 0, 690, -10, w, 110, d - 20, 12), ...both((s) => [at('front', s * (w / 4 - 6), 702, d / 2 - 14, w / 2 - 30, 84, 20, 4), ball('wood', s * (w / 4), 732, d / 2 - 14, 26)]), disc('brass', 0, 1380, back + 12, Math.min(w, 720), 22), disc('mirror', 0, 1380, back + 26, Math.min(w, 720) - 40, 8)];
}
function hanger(w: number, d: number, model: string): Block[] {
  if (model === 'loft') {
    const cloth = ['blue', 'sand', 'soft', 'green', 'quiet'] as const;
    return [...both((s) => [at('metal', s * (w / 2 - 20), 0, 0, 30, 30, d, 3), at('metal', s * (w / 2 - 20), 0, 0, 28, 1600, 28, 0, { round: true })]), lying('metal', 0, 1590, 0, 28, w - 20, 'x'), at('wood', 0, 180, 0, w - 60, 26, d - 60, 4), ...across(8, w * 0.8, (x, _o, k) => [at(cloth[k % 5] ?? 'soft', x, 1540 - (760 + (k % 3) * 80), 0, 34, 760 + (k % 3) * 80, d * 0.86, 15), at('steel', x, 1530, 0, 6, 60, 6, 0)]), at('straw', w * 0.2, 206, 0, w * 0.34, 180, d - 120, 20)];
  }
  // A post with hooks, a coat and a hat.
  return [
    ...[0, 1, 2, 3].map((k) => at('wood', Math.sin(k * 1.571 + 0.785) * 110, 45, Math.cos(k * 1.571 + 0.785) * 110, 34, 34, 230, 14, { spin: k * 1.571 + 0.785, lean: 0.24 })),
    ...turned('wood', 0, 0, 40, [[80, 84, 60], [1560, 44, 40]]), ball('wood', 0, 1670, 0, 60),
    ...[1400, 1600].flatMap((up, q) => [0, 1, 2, 3].map((k) => at('wood', Math.sin(k * 1.571 + q * 0.785) * 90, up, Math.cos(k * 1.571 + q * 0.785) * 90, 20, 20, 190, 9, { spin: k * 1.571 + q * 0.785, lean: -0.6 }))),
    at('soft', 40, 560, 130, 330, 850, 120, 58), ...both((s) => at('soft', 40 + s * 165, 740, 125, 90, 640, 90, 44, { roll: -s * 0.06 })),
    at('sand', -110, 1660, -90, 250, 14, 250, 0, { round: true }), at('sand', -110, 1672, -90, 150, 100, 150, 0, { round: true, top: 130 }),
  ];
}
function piano(w: number, d: number, model: string): Block[] {
  const paint: Paint = model === 'klassik' ? 'wood' : 'screen';
  const keys = Math.round((w - 180) / 24);
  return [
    at(paint, 0, 0, -d / 2 + 160, w, 1200, 320, 8), at(paint, 0, 1190, -d / 2 + 170, w, 36, 340, 8),
    at(paint, 0, 600, 20, w, 110, d - 140, 10), ...both((s) => [at(paint, s * (w / 2 - 35), 600, 60, 70, 190, d - 160, 14), at(paint, s * (w / 2 - 60), 60, d / 2 - 160, 70, 545, 70, 10), at(paint, s * (w / 2 - 60), 0, 60, 80, 64, d - 160, 10)]),
    at('front', 0, 708, 120, w - 160, 20, 150, 2),
    ...across(keys, w - 170, (x, one, i) => [at('metal', x + one / 2, 708, 120, 1.6, 21, 150, 0), ...([0, 1, 3, 4, 5].includes(i % 7) && i < keys - 1 ? [at('screen', x + one / 2, 720, 92, 12, 20, 92, 2)] : [])]),
    at(paint, 0, 800, -d / 2 + 340, w - 150, 300, 14, 4, { lean: -0.12 }), at('front', 0, 860, -d / 2 + 368, 420, 280, 6, 0, { lean: -0.16 }),
    ...[-1, 0, 1].map((k) => at('brass', k * 80, 60, -d / 2 + 370, 40, 16, 110, 8)),
  ];
}
function aquarium(w: number, d: number): Block[] {
  const plants = across(7, w - 160, (x, _o, i) => [0, 1, 2].map((k) => at('leaf', x + (k - 1) * 16, 790, ((i * 37) % 5) * 24 - 60, 12, 150 + ((i * 5 + k * 3) % 5) * 45, 8, 4, { roll: (k - 1) * 0.16 })));
  const fish = [[-0.3, 1010, 40, 'red'], [-0.05, 1110, -20, 'sand'], [0.2, 960, 60, 'red'], [0.33, 1080, 10, 'blue'], [0.08, 1180, 50, 'sand']] as const;
  return [
    at('wood', 0, 0, 0, w, 730, d, 6), ...across(2, w - 10, (x, one, i) => [at('wood', x, 60, d / 2 - 8, one - 14, 650, 16, 4), at('brass', x + (i ? -1 : 1) * (one / 2 - 40), 340, d / 2 - 2, 12, 140, 16, 4)]),
    at('metal', 0, 728, 0, w - 6, 24, d - 6, 2), at('stone', 0, 752, 0, w - 34, 44, d - 34, 2),
    at('stone', -w * 0.2, 780, -40, 200, 110, 150, 40), at('stone', w * 0.26, 780, -30, 150, 160, 130, 44), ...plants,
    ...fish.flatMap(([x, up, z, paint]) => [ball(paint, x * w, up, z, 78, 40, 20), at(paint, x * w - 44, up + 6, z, 28, 28, 6, 3, { roll: 0.78 })]),
    at('water', 0, 790, 0, w - 40, 440, d - 40, 0),
    ...both((b) => at('glass', 0, 752, b * (d / 2 - 10), w - 16, 500, 6, 0)), ...both((s) => at('glass', s * (w / 2 - 10), 752, 0, 6, 500, d - 20, 0)),
    at('metal', 0, 1250, 0, w - 6, 50, d - 6, 6), at('light', 0, 1243, 0, w - 200, 6, 60, 0),
  ];
}
function clock(w: number, d: number, model: string): Block[] {
  const paint: Paint = model === 'loft' ? 'metal' : 'wood';
  const face = (y: number, z: number, wide: number): Block[] => [disc('brass', 0, y, z, wide, 14), disc('front', 0, y, z + 6, wide - 24, 10), ...Array.from({ length: 12 }, (_, k) => at('metal', Math.sin((k * Math.PI) / 6) * (wide * 0.38), y + Math.cos((k * Math.PI) / 6) * (wide * 0.38) - 9, z + 12, 5, 18, 3, 0, { roll: (-k * Math.PI) / 6 })), at('metal', 0, y, z + 13, 7, wide * 0.32, 3, 0), at('metal', wide * 0.11, y - 5, z + 15, wide * 0.24, 8, 3, 0), disc('brass', 0, y, z + 16, 16, 6)];
  return [
    at(paint, 0, 0, 0, w, 260, d, 8), at(paint, 0, 255, 0, w - 90, 1180, d - 50, 6), at(paint, 0, 1430, 0, w, 440, d, 8), at(paint, 0, 1865, 0, w, 40, d, 14),
    ...(paint === 'wood' ? [...both((s) => ball('wood', s * (w / 2 - 40), 1900, 0, 60, 80, 60)), disc('wood', 0, 1905, 0, w - 160, 60)] : []),
    at('metal', 0, 330, d / 2 - 28, w - 190, 1020, 12, 0), at('brass', 0, 700, d / 2 - 19, 10, 640, 5, 0), disc('brass', 0, 660, d / 2 - 17, 130, 6), ...both((s) => at('brass', s * 60, 860, d / 2 - 15, 34, 200, 12, 0, { round: true, d: 8 })),
    at('glass', 0, 320, d / 2 - 6, w - 170, 1040, 4, 0), ...both((s) => at(paint, s * (w / 2 - 66), 300, d / 2 - 18, 40, 1080, 22, 5)), ...[290, 1350].map((up) => at(paint, 0, up, d / 2 - 18, w - 92, 40, 22, 5)),
    ...face(1650, d / 2 + 2, w - 110),
  ];
}
function fireplace(w: number, d: number, model: string): Block[] {
  const classic = model === 'klassik';
  const paint: Paint = classic ? 'front' : 'stone';
  const hole = w * 0.52;
  const side = (w - hole) / 2;
  const fire = [
    at('metal', 0, 80, -d / 2 + 20, hole, 560, 20, 0), at('metal', 0, 70, 0, hole, 20, d - 60, 0),
    ...[-1, 0, 1].map((k) => lying('wood', k * hole * 0.14, 118 + (k ? 0 : 50), k * 24, 60, hole * 0.56, 'x')).map((b, k) => ({ ...b, spin: (k - 1) * 0.3 })),
    ...across(7, hole * 0.62, (x, _o, i) => [at('light', x, 150, (i % 3) * 20 - 20, 54, 130 + ((i * 3) % 4) * 44, 34, 0, { round: true, top: 6 }), ball('red', x, 126, (i % 2) * 40 - 10, 50, 34, 44)]),
  ];
  if (!classic) return [at(paint, 0, 0, 0, w, 90, d, 3), ...both((s) => at(paint, s * (hole / 2 + side / 2), 85, -10, side, 560, d - 20, 3)), at(paint, 0, 640, -10, w, 330, d - 20, 3), at('wood', 0, 968, 0, w, 70, d, 5), ...fire];
  return [
    at('stone', 0, 0, 0, w, 60, d, 4),
    ...both((s) => [at(paint, s * (hole / 2 + side / 2), 55, -20, side, 850, d - 60, 6), at(paint, s * (hole / 2 + side / 2), 130, d / 2 - 50, side - 90, 580, 20, 9), at(paint, s * (hole / 2 + side / 2), 55, -12, side + 20, 70, d - 40, 8), at(paint, s * (hole / 2 + side / 2), 760, -12, side + 16, 40, d - 40, 10)]),
    at(paint, 0, 640, -20, w - 20, 265, d - 60, 6), at(paint, 0, 720, d / 2 - 50, hole - 60, 120, 20, 9), at(paint, 0, 900, -8, w - 40, 40, d - 30, 14), at(paint, 0, 936, 0, w, 44, d, 12), ...fire,
  ];
}
function island(w: number, d: number, model: string): Block[] {
  const z = d / 2;
  // Cupboards on one side, place for the knees on the other.
  const deep = d - 250;
  const bodyZ = -d / 2 + deep / 2 + 10;
  const top = (paint: Paint) => at(paint, 0, 880, 0, w, 40, d, paint === 'wood' ? 6 : 4);
  const doors = (paint: Paint, field: boolean, knob: Paint) => across(Math.round(w / 500), w - 80, (x, one) => [at(paint, x, 110, bodyZ - deep / 2 - 2, one - 6, 760, 16, 3), ...(field ? [at(paint, x, 170, bodyZ - deep / 2 - 8, one - 110, 640, 10, 4)] : []), at(knob, x + one / 2 - 40, 640, bodyZ - deep / 2 - 14, 12, 150, 16, 4)]);
  if (model === 'loft') return [...four(w, d, 30, (x, zz) => at('metal', x, 0, zz, 50, 880, 50, 3)), at('metal', 0, 180, 0, w - 60, 30, d - 60, 2), at('metal', 0, 520, bodyZ, w - 60, 30, deep, 2), top('wood'), ...across(3, w - 260, (x, _o, i) => [at('straw', x, 210, bodyZ, 300, 220, deep - 60, 20), at(i % 2 ? 'ceramic' : 'steel', x, 550, bodyZ, 190, 150, 190, 0, { round: true }), ball('metal', x, 690, bodyZ, 40)])];
  const field = model === 'klassik';
  const body: Paint = field ? 'front' : 'wood';
  return [at('metal', 0, 0, bodyZ + 10, w - 120, 104, deep - 60, 2), at(body, 0, 100, bodyZ, w - 60, 780, deep - 10, 4), ...doors(body, field, field ? 'brass' : 'metal'), ...(field ? [...both((s) => turned('front', s * (w / 2 - 70), z - 80, 0, [[60, 60, 90], [40, 100, 100], [560, 70, 96], [40, 110, 110], [180, 90, 90]])), ...across(3, w - 100, (x, one) => [at(body, x, 170, bodyZ + deep / 2, one - 90, 640, 14, 6)])] : [at(body, -w / 2 + 25, 0, 0, 40, 880, d - 10, 3)]), top(field ? 'wood' : 'stone')];
}
export const THINGS = { lamp, plant, oyna: mirror, pardoz: dressing, konsol: consoleTable, ilgich: hanger, pianino: piano, akvarium: aquarium, soat: clock, kamin: fireplace, orol: island };
