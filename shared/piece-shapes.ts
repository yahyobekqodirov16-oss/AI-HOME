/**
 * Bodies of the furniture that has several shapes. One list of rounded blocks for both pictures: the phone draws it plainly,
 * the computer with real cloth and light, so a sofa is the same sofa in the app and in the catalog.
 */
import type { HouseItem } from './house-maker.js';

/** `soft`: the chosen cloth, `quiet`: what lies on it, `wood`: the chosen wood, `metal`: dark legs. */
export type Paint = 'soft' | 'quiet' | 'wood' | 'metal';
export interface Block {
  paint: Paint;
  /** Millimetres: the middle of its foot, y up; the back of the piece is at -d/2. */
  x: number;
  up: number;
  z: number;
  w: number;
  h: number;
  d: number;
  /** How round its edges are. */
  r: number;
  /** Lies back by this angle. */
  lean?: number;
  /** A round leg or a round top instead of a block. */
  round?: true;
}
const at = (paint: Paint, x: number, up: number, z: number, w: number, h: number, d: number, r = 20, more: Partial<Block> = {}): Block => ({ paint, x, up, z, w, h, d, r, ...more });
const legs = (paint: Paint, w: number, d: number, h: number, size: number, inset: number, round = false) =>
  [-1, 1].flatMap((a) => [-1, 1].map((b) => at(paint, a * (w / 2 - inset), 0, b * (d / 2 - inset), size, h, size, 4, round ? { round: true } : {})));
const across = (n: number, w: number, one: (x: number, width: number, i: number) => Block[]) => Array.from({ length: n }, (_, i) => one(-w / 2 + (w * (i + 0.5)) / n, w / n, i)).flat();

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
  return [at('wood', 0, 370, 0, w, 32, d, 14), at('wood', 0, 130, 0, w - 90, 22, d - 90, 6), ...legs('wood', w, d, 370, 46, 50)];
}
function chair(w: number, d: number, model: string): Block[] {
  const back = (paint: Paint, up: number, h: number, thick: number, r: number) => at(paint, 0, up, -d / 2 + 40, w - 30, h, thick, r, { lean: -0.1 });
  if (model === 'klassik') return [...legs('wood', w, d, 440, 42, 40), at('wood', 0, 425, 0, w, 34, d, 14), ...[-1, 1].map((s) => at('wood', s * (w / 2 - 30), 440, -d / 2 + 30, 38, 480, 34, 12)), back('wood', 830, 90, 26, 12), back('wood', 660, 60, 22, 10)];
  if (model === 'loft') return [...legs('metal', w, d, 440, 24, 40), at('wood', 0, 435, 0, w, 28, d, 12), ...[-1, 1].map((s) => at('metal', s * (w / 2 - 50), 440, -d / 2 + 34, 24, 420, 24, 4)), back('wood', 700, 190, 22, 10)];
  return [...legs('wood', w, d, 420, 36, 60, true), at('soft', 0, 400, 10, w, 90, d - 20, 40), back('soft', 470, 430, 70, 32)];
}
/** Null: this kind has one body only. */
export function blocksOf(item: Pick<HouseItem, 'type' | 'w' | 'd' | 'model'>): Block[] | null {
  const model = item.model ?? 'zamonaviy';
  if (item.type === 'sofa' || item.type === 'armchair') return seat(item.w, item.d, model);
  if (item.type === 'coffeetable') return lowTable(item.w, item.d, model);
  if (item.type === 'chair') return chair(item.w, item.d, model);
  return null;
}
