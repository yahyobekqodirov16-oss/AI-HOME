/** The words that the bodies of furniture are written in: rounded blocks, bars, discs and balls, see piece-shapes.ts. */

/**
 * `soft`: the chosen cloth, `quiet`: what lies on it, `wood`: the chosen wood; the others keep their colour. The phone
 * paints them in vendor/openplan3d/src/pieces.ts, the catalog in server/scene/furniture.ts.
 */
export type Paint = 'soft' | 'quiet' | 'wood' | 'metal' | 'front' | 'brass' | 'steel' | 'glass' | 'mirror' | 'ceramic' | 'screen' | 'light' | 'leaf' | 'clay' | 'straw' | 'stone' | 'water' | 'red' | 'blue' | 'green' | 'sand';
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
  /** Turned around its middle, radians: back, to the side, on the spot. */
  lean?: number;
  roll?: number;
  spin?: number;
  /** A round leg or a round top instead of a block. */
  round?: true;
  /** Width of the upper end of a round one, when it is not a plain cylinder. */
  top?: number;
  /** An egg that fills the block. */
  ball?: true;
}
export type More = Partial<Block>;
export const at = (paint: Paint, x: number, up: number, z: number, w: number, h: number, d: number, r = 20, more: More = {}): Block => ({ paint, x, up, z, w, h, d, r, ...more });
export const SIDES = [-1, 1] as const;
export const both = (one: (side: -1 | 1) => Block | Block[]): Block[] => SIDES.flatMap((s) => one(s));
export const four = (w: number, d: number, inset: number, one: (x: number, z: number, a: -1 | 1, b: -1 | 1) => Block | Block[]): Block[] =>
  SIDES.flatMap((a) => SIDES.flatMap((b) => one(a * (w / 2 - inset), b * (d / 2 - inset), a, b)));
export const legs = (paint: Paint, w: number, d: number, h: number, size: number, inset: number, round = false) =>
  four(w, d, inset, (x, z) => at(paint, x, 0, z, size, h, size, 4, round ? { round: true } : {}));
/** Round legs that stand wider below. */
export const slanted = (paint: Paint, w: number, d: number, h: number, size: number, inset: number, k = 0.12) =>
  four(w, d, inset + (h * k) / 2 + size / 2, (x, z, a, b) => at(paint, x, 0, z, size * 0.7, h, size * 0.7, 0, { round: true, top: size, roll: a * k, lean: -b * k }));
/** Turned on a lathe: pieces one on another, each [height, width below, width above]. */
export const turned = (paint: Paint, x: number, z: number, up: number, parts: readonly (readonly [number, number, number?])[]): Block[] => {
  let from = up;
  return parts.map(([h, w, top]) => {
    const one = at(paint, x, from, z, w, h, w, 0, { round: true, ...(top !== undefined && { top }) });
    from += h;
    return one;
  });
};
/** A round bar that lies: along the piece or out of the wall. */
export const lying = (paint: Paint, x: number, y: number, z: number, thick: number, long: number, way: 'x' | 'z'): Block =>
  at(paint, x, y - long / 2, z, thick, long, thick, 0, { round: true, ...(way === 'x' ? { roll: Math.PI / 2 } : { lean: Math.PI / 2 }) });
/** A round plate that stands and looks into the room. */
export const disc = (paint: Paint, x: number, y: number, z: number, wide: number, thick: number, high = wide): Block => at(paint, x, y - thick / 2, z, wide, thick, high, 0, { round: true, lean: Math.PI / 2 });
export const ball = (paint: Paint, x: number, up: number, z: number, w: number, h = w, d = w): Block => at(paint, x, up, z, w, h, d, 0, { ball: true });
export const across = (n: number, w: number, one: (x: number, width: number, i: number) => Block[]) => Array.from({ length: n }, (_, i) => one(-w / 2 + (w * (i + 0.5)) / n, w / n, i)).flat();
/** The same body seen in a mirror: left becomes right. */
export const mirrored = (list: Block[]): Block[] => list.map((b) => ({ ...b, x: -b.x, ...(b.roll && { roll: -b.roll }), ...(b.spin && { spin: -b.spin }) }));

/** The room a block takes, also when it is turned: from and to along the wall, up and out of the wall. */
export function boundsOf(b: Block): { x: [number, number]; up: [number, number]; z: [number, number] } {
  const [ca, sa, cb, sb, cc, sc] = [b.lean ?? 0, b.spin ?? 0, b.roll ?? 0].flatMap((a) => [Math.cos(a), Math.sin(a)]) as [number, number, number, number, number, number];
  // The turn of three.js: around x, then y, then z of the block itself.
  const turn = [
    [cb * cc, -cb * sc, sb],
    [ca * sc + sa * sb * cc, ca * cc - sa * sb * sc, -sa * cb],
    [sa * sc - ca * sb * cc, sa * cc + ca * sb * sc, ca * cb],
  ];
  const wide = Math.max(b.w, b.top ?? 0);
  const half = [wide / 2, b.h / 2, (b.d * (wide / b.w)) / 2];
  const reach = turn.map(([p = 0, q = 0, s = 0]) => {
    const [a, y, c] = [p * (half[0] ?? 0), q * (half[1] ?? 0), s * (half[2] ?? 0)];
    if (b.ball) return Math.hypot(a, y, c);
    return b.round ? Math.hypot(a, c) + Math.abs(y) : Math.abs(a) + Math.abs(y) + Math.abs(c);
  }) as [number, number, number];
  const middle = b.up + b.h / 2;
  return { x: [b.x - reach[0], b.x + reach[0]], up: [middle - reach[1], middle + reach[1]], z: [b.z - reach[2], b.z + reach[2]] };
}
/** How high the top of a piece is here, to stand a vase on it; null: there is nothing below. */
export function topAt(blocks: readonly Block[], x: number, z: number): number | null {
  let top: number | null = null;
  for (const b of blocks) {
    const k = boundsOf(b);
    const inside = b.round && !b.lean && !b.roll ? Math.hypot((x - b.x) / b.w, (z - b.z) / b.d) <= 0.5 : x >= k.x[0] && x <= k.x[1] && z >= k.z[0] && z <= k.z[1];
    if (inside) top = Math.max(top ?? 0, k.up[1]);
  }
  return top;
}
