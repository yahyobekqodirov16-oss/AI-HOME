/** Shapes of what stands on pipes. The first shape of each kind has a body of its own in both programs, so it is empty here. */
import { across, at, ball, both, disc, four, legs, lying, turned, type Block, type Paint } from './piece-blocks.js';

const tap = (x: number, up: number, z: number, reach: number, paint: Paint = 'steel'): Block[] => [at(paint, x, up, z, 30, 210, 30, 0, { round: true }), lying(paint, x, up + 205, z + reach / 2, 22, reach, 'z'), at(paint, x, up + 180, z + reach, 20, 26, 20, 0, { round: true })];

function fridge(w: number, d: number, model: string): Block[] {
  const z = d / 2 - 40;
  if (model === 'oynali') return [at('metal', 0, 0, -20, w - 60, 40, d - 120, 0), at('metal', 0, 30, -40, w - 20, 1870, d - 90, 8), ...both((s) => [at('screen', (s * (w - 20)) / 4, 640, z, (w - 20) / 2 - 5, 1256, 50, 10), at('screen', (s * (w - 20)) / 4, 40, z, (w - 20) / 2 - 5, 594, 50, 10), at('steel', s * 26, 760, z + 28, 12, 1000, 14, 4)]), at('steel', 0, 590, z + 28, w - 90, 10, 14, 3)];
  if (model === 'klassik') return [...legs('steel', w, d - 40, 90, 50, 80, true), at('red', 0, 80, -30, w - 20, 1620, d - 110, 90), at('red', 0, 90, z - 10, w - 24, 1090, 70, 34), at('red', 0, 1190, z - 10, w - 24, 500, 70, 34), ...[960, 1260].map((up) => lying('steel', -w / 2 + 170, up, z + 34, 26, 190, 'x')), at('steel', 0, 1420, z + 24, 220, 30, 8, 4)];
  return [];
}
function washer(w: number, d: number, model: string): Block[] {
  if (model !== 'loft') return [];
  const z = d / 2 - 20;
  return [at('metal', 0, 8, -10, w - 10, 842, d - 20, 14), disc('steel', 0, 430, z, 420, 30), disc('screen', 0, 430, z + 10, 350, 30), ball('screen', 0, 270, z - 30, 320, 320, 100), at('screen', 0, 730, z, w - 50, 90, 8, 4), disc('steel', -w * 0.24, 775, z + 10, 64, 26), at('light', w * 0.18, 760, z + 4, 130, 34, 4, 0)];
}
function vanity(w: number, d: number, model: string): Block[] {
  const back = -d / 2;
  if (model === 'klassik') return [...four(w, d, 45, (x, z) => turned('wood', x, z, 0, [[40, 36, 56], [70, 60, 44]])), at('wood', 0, 105, -6, w - 10, 700, d - 20, 6), ...across(2, w - 30, (x, one, i) => [at('wood', x, 120, d / 2 - 20, one - 6, 660, 20, 3), at('wood', x, 180, d / 2 - 14, one - 110, 540, 18, 6), ball('brass', x + (i ? -1 : 1) * (one / 2 - 28), 500, d / 2 - 12, 26)]), at('ceramic', 0, 800, 0, w, 40, d, 10), at('ceramic', 0, 836, 20, 360, 26, 280, 0, { round: true, top: 400 }), at('steel', 0, 850, 20, 330, 13, 252, 0, { round: true }), ...tap(0, 838, back + 60, 120, 'brass'), at('wood', 0, 1150, back + 14, w, 850, 26, 12), at('mirror', 0, 1205, back + 28, w - 110, 740, 6, 0)];
  if (model === 'loft') return [...four(w, d, 20, (x, z) => at('metal', x, 0, z, 28, 790, 28, 2)), at('metal', 0, 200, 0, w - 30, 20, d - 30, 2), at('front', -w * 0.18, 220, 0, w * 0.4, 80, d - 140, 30), at('front', -w * 0.18, 300, 0, w * 0.4, 76, d - 140, 30), at('straw', w * 0.24, 220, 0, w * 0.34, 190, d - 130, 20), at('wood', 0, 780, 0, w, 56, d, 4), at('stone', 0, 836, 20, 250, 120, 210, 0, { round: true, top: 400 }), at('metal', 0, 950, 20, 350, 8, 294, 0, { round: true }), ...tap(0, 836, back + 45, 130, 'metal'), at('metal', 0, 1160, back + 12, w, 800, 20, 3), at('mirror', 0, 1176, back + 24, w - 32, 768, 6, 0)];
  return [];
}
function toilet(w: number, d: number, model: string): Block[] {
  if (model !== 'klassik') return [];
  const back = -d / 2;
  // It stands on the floor with its cistern behind.
  return [
    at('ceramic', 0, 0, 30, 220, 60, d * 0.6, 24), at('ceramic', 0, 50, 10, 200, 170, d * 0.5, 0, { round: true, top: 300 }), at('ceramic', 0, 200, 70, 290, 190, d * 0.66, 0, { round: true, top: w - 40 }),
    at('ceramic', 0, 300, back + 110, w - 60, 90, 200, 24), at('front', 0, 388, 70, w - 30, 34, d * 0.72, 0, { round: true, top: w - 44 }),
    at('ceramic', 0, 380, back + 95, w - 20, 380, 180, 30), at('ceramic', 0, 755, back + 95, w - 10, 36, 190, 16), at('steel', 0, 790, back + 95, 50, 10, 50, 0, { round: true }),
  ];
}
function bathtub(w: number, d: number, model: string): Block[] {
  if (model !== 'klassik' && model !== 'skandinav') return [];
  const claw = model === 'klassik';
  const up = claw ? 130 : 0;
  const water = up + (claw ? 400 : 420);
  return [
    ...(claw ? four(w * 0.76, d * 0.72, 30, (x, z) => [ball('brass', x, 0, z, 70, 60, 70), at('brass', x, 40, z, 50, 130, 50, 0, { round: true, top: 90 })]) : []),
    at('ceramic', 0, up, 0, w * 0.72, 120, d * 0.66, 0, { round: true, top: w * 0.86 }), at('ceramic', 0, up + 118, 0, w * 0.86, 340, d * 0.79, 0, { round: true, top: w * 0.97 }),
    at('ceramic', 0, up + 456, 0, w * 0.97, 30, d * 0.89, 0, { round: true, top: w }), at('water', 0, water + 70, 0, w * 0.88, 20, d * 0.76, 0, { round: true }),
    ...both((s) => at(claw ? 'brass' : 'steel', s * 60, 0, -d / 2 + 26, 22, 780, 22, 0, { round: true })), lying(claw ? 'brass' : 'steel', 0, 780, -d / 2 + 26, 26, 160, 'x'), lying(claw ? 'brass' : 'steel', 0, 790, -d / 2 + 110, 24, 170, 'z'), ...both((s) => ball(claw ? 'brass' : 'steel', s * 90, 756, -d / 2 + 26, 48)),
    at('wood', w * 0.2, up + 484, 0, 170, 20, d * 0.95, 4), at('quiet', w * 0.2, up + 502, 60, 140, 50, 200, 20),
  ];
}
function shower(w: number, d: number, model: string): Block[] {
  if (model !== 'loft') return [];
  const [z, x] = [d / 2 - 12, -w / 2 + 12];
  const line = (long: number, vertical: boolean, a: number, b: number, c: number): Block => (vertical ? at('metal', a, b, c, 20, long, 20, 1) : at('metal', a, b, c, long, 16, 16, 1));
  return [
    at('stone', 0, 0, 0, w, 50, d, 6), at('metal', 0, 46, 0, 120, 8, 120, 2),
    at('glass', x + w * 0.27, 50, z, w * 0.54, 1950, 6, 0), at('glass', x, 50, 0, 6, 1950, d - 20, 0),
    ...[x, x + w * 0.54].map((q) => line(1960, true, q, 50, z)), line(1960, true, x, 50, -d / 2 + 12), line(1960, true, w / 2 - 12, 50, z),
    ...[50, 700, 1350, 1994].flatMap((up) => [line(w * 0.54, false, x + w * 0.27, up, z), at('metal', x, up, 0, 16, 16, d - 20, 1)]), line(w - 10, false, 0, 1994, z),
    at('metal', w / 2 - 160, 950, -d / 2 + 30, 22, 1200, 22, 0, { round: true }), lying('metal', w / 2 - 160, 2140, -d / 2 + 170, 22, 300, 'z'), at('metal', w / 2 - 160, 2090, -d / 2 + 320, 260, 20, 260, 0, { round: true }), lying('metal', w / 2 - 210, 1080, -d / 2 + 34, 50, 220, 'x'),
  ];
}
export const WATER = { fridge, washer, vanity, toilet, bathtub, shower };
