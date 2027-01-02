/**
 * The plot in any shape: its corners one after another, millimetres, inside the rectangle of `plotWidth` × `plotLength`.
 * Zero is the far left corner of that rectangle and the street runs along its lower edge. Without corners it is the rectangle.
 */
import { z } from 'zod';

export type Corner = [number, number];
export interface Rect {
  x: number;
  y: number;
  w: number;
  d: number;
}
export const MOST_CORNERS = 12;
/** The gate and the small gate need this much of the street. */
export const LEAST_STREET = 6000;
const LEAST_SIDE = 1000;
const onPlot = z.number().int().min(0).max(100_000);
export const cornersInput = z.array(z.tuple([onPlot, onPlot])).min(3).max(MOST_CORNERS);

interface Sized {
  plotWidth: number;
  plotLength: number;
  yard?: { corners?: Corner[] | undefined } | undefined;
}
export const isOwnShape = (input: Sized): boolean => Boolean(input.yard?.corners);
export function cornersOf(input: Sized): Corner[] {
  const [W, D] = [Math.round(input.plotWidth * 1000), Math.round(input.plotLength * 1000)];
  const own = input.yard?.corners;
  if (!own) return [[0, 0], [W, 0], [W, D], [0, D]];
  // Another length or width stretches the shape with it.
  const [kx, ky] = [W / (Math.max(...own.map((p) => p[0])) || 1), D / (Math.max(...own.map((p) => p[1])) || 1)];
  return own.map(([x, y]): Corner => [Math.round(x * kx), Math.round(y * ky)]);
}
const signed = (points: readonly Corner[]): number => points.reduce((all, [x, y], i) => all + x * points[(i + 1) % points.length]![1] - points[(i + 1) % points.length]![0] * y, 0) / 2;
/** mm² */
export const groundOf = (points: readonly Corner[]): number => Math.abs(signed(points));

export function isInside(points: readonly Corner[], x: number, y: number): boolean {
  let inside = false;
  points.forEach(([ax, ay], i) => {
    const [bx, by] = points[(i + 1) % points.length]!;
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  });
  return inside;
}
/** A point well inside, for a name or a number. */
export function middleOf(points: readonly Corner[]): Corner {
  const [xs, ys] = [points.map((p) => p[0]), points.map((p) => p[1])];
  const [x0, y0, w, d] = [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
  let [best, far]: [Corner, number] = [[x0 + w / 2, y0 + d / 2], -1];
  for (let i = 1; i < 12; i++)
    for (let j = 1; j < 12; j++) {
      const [x, y] = [x0 + (w * i) / 12, y0 + (d * j) / 12];
      if (!isInside(points, x, y)) continue;
      const near = Math.min(...edgesOf(points).map((e) => Math.abs((x - e.a[0]) * e.into[0] + (y - e.a[1]) * e.into[1])));
      if (near > far) [best, far] = [[x, y], near];
    }
  return [Math.round(best[0]), Math.round(best[1])];
}
/** The rectangle lies on the plot as a whole, `away` from its edges; the street edge may be nearer by `street`. */
export function rectInside(points: readonly Corner[], r: Rect, away = 0): boolean {
  const [x0, y0, x1, y1] = [r.x - away + 1, r.y - away + 1, r.x + r.w + away - 1, r.y + r.d + away - 1];
  if (!isInside(points, (x0 + x1) / 2, (y0 + y1) / 2)) return false;
  // No edge of the plot goes through it.
  return points.every(([ax, ay], i) => {
    const [bx, by] = points[(i + 1) % points.length]!;
    let [from, to] = [0, 1];
    for (const [p, q] of [[ax - bx, ax - x0], [bx - ax, x1 - ax], [ay - by, ay - y0], [by - ay, y1 - ay]] as const) {
      if (p === 0) {
        if (q <= 0) return true;
      } else if (p < 0) from = Math.max(from, q / p);
      else to = Math.min(to, q / p);
    }
    return from >= to;
  });
}
/** What of the rectangle lies on the plot; null: nothing. */
export function onPlotPart(points: readonly Corner[], r: Rect): Corner[] | null {
  let left: Corner[] = [...points];
  const cut = (out: (p: Corner) => number) => {
    left = left.flatMap((a, i): Corner[] => {
      const b = left[(i + 1) % left.length]!;
      const [da, db] = [out(a), out(b)];
      const list: Corner[] = da <= 0 ? [a] : [];
      if (da * db < 0) list.push([a[0] + ((b[0] - a[0]) * da) / (da - db), a[1] + ((b[1] - a[1]) * da) / (da - db)]);
      return list;
    });
  };
  cut((p) => r.x - p[0]);
  cut((p) => p[0] - r.x - r.w);
  cut((p) => r.y - p[1]);
  cut((p) => p[1] - r.y - r.d);
  const clean = left.map(([x, y]): Corner => [Math.round(x), Math.round(y)]).filter((p, i, all) => i === 0 || p[0] !== all[i - 1]![0] || p[1] !== all[i - 1]![1]);
  return clean.length > 2 && groundOf(clean) > 40_000 ? clean : null;
}

export const PLOT_SIDES = ['old', 'ong', 'orqa', 'chap'] as const;
export type PlotSide = (typeof PLOT_SIDES)[number];
export interface PlotEdge {
  index: number;
  a: Corner;
  b: Corner;
  long: number;
  /** Of length one, into the plot. */
  into: Corner;
  /** Which side of the plot it closes. */
  side: PlotSide;
  /** The gates are on it. */
  street: boolean;
}
export function edgesOf(points: readonly Corner[]): PlotEdge[] {
  const way = Math.sign(signed(points)) || 1;
  const low = Math.max(...points.map((p) => p[1]));
  const list = points.map((a, index): PlotEdge => {
    const b = points[(index + 1) % points.length]!;
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const into: Corner = [(-way * (b[1] - a[1])) / long, (way * (b[0] - a[0])) / long];
    const side = Math.abs(into[1]) >= Math.abs(into[0]) ? (into[1] < 0 ? 'old' : 'orqa') : into[0] < 0 ? 'ong' : 'chap';
    return { index, a: [...a], b: [...b], long, into, side, street: false };
  });
  const street = list.filter((e) => e.a[1] === low && e.b[1] === low).sort((a, b) => b.long - a.long)[0];
  if (street) street.street = true;
  return list;
}
/** From where to where the plot touches the street. */
export function streetEdge(points: readonly Corner[]): [number, number] {
  const e = edgesOf(points).find((x) => x.street);
  return e ? [Math.min(e.a[0], e.b[0]), Math.max(e.a[0], e.b[0])] : [0, 0];
}

const cross = (a: Corner, b: Corner, c: Corner) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const meet = (a: Corner, b: Corner, c: Corner, d: Corner) => cross(a, b, c) * cross(a, b, d) <= 0 && cross(c, d, a) * cross(c, d, b) <= 0;
/** Why a plot cannot have these corners; null: it can. */
export function cornersProblem(points: readonly Corner[]): string | null {
  const n = points.length;
  if (n < 3) return 'Kamida 3 ta burchak kerak.';
  const edges = edgesOf(points);
  if (edges.some((e) => e.long < LEAST_SIDE)) return 'Yerning bir tomoni 1 metrdan kalta bo‘lib qoldi.';
  for (let i = 0; i < n; i++)
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (meet(points[i]!, points[i + 1]!, points[j]!, points[(j + 1) % n]!)) return 'Yerning chegaralari kesishib qoldi.';
    }
  const [x0, x1] = streetEdge(points);
  if (x1 - x0 < LEAST_STREET) return 'Ko‘cha tomonda kamida 6 metr to‘g‘ri chegara kerak: darvoza va eshik o‘sha yerda turadi.';
  return null;
}
/** The corners brought to zero, and the size of the rectangle around them, millimetres. `by`: how far everything has moved. */
export function settleCorners(points: readonly Corner[]): { corners: Corner[]; w: number; d: number; by: Corner } {
  const [x, y] = [Math.min(...points.map((p) => p[0])), Math.min(...points.map((p) => p[1]))];
  const corners = points.map((p): Corner => [Math.round(p[0] - x), Math.round(p[1] - y)]);
  return { corners, w: Math.max(...corners.map((p) => p[0])), d: Math.max(...corners.map((p) => p[1])), by: [-x, -y] };
}
export const isRect = (points: readonly Corner[]): boolean => points.length === 4 && edgesOf(points).every((e) => e.a[0] === e.b[0] || e.a[1] === e.b[1]);

/** Kept free between the house and the neighbours and the street where there is place. */
export const SETBACK = 3000;
interface Standing {
  input: Sized & { yard?: { home?: { x: number; y: number } | undefined; corners?: Corner[] | undefined } | undefined };
  setback: number;
  sideways: boolean;
  outerW: number;
  outerD: number;
  porch: number;
}
export interface Place {
  W: number;
  D: number;
  w: number;
  d: number;
  x: number;
  y: number;
  front: number;
  back: number;
  right: number;
  /** False: a plot of this shape has no place for a house of this size. */
  fits: boolean;
}
const known = new WeakMap<Standing, Place>();
/** Where the house stands: a front court when the plot is deep, the garden behind the house in one piece. */
export function placeOf(house: Standing): Place {
  const was = known.get(house);
  if (was) return was;
  const made = place(house);
  known.set(house, made);
  return made;
}
function place({ input, setback, sideways, outerW, outerD, porch }: Standing): Place {
  const [W, D] = [input.plotWidth * 1000, input.plotLength * 1000];
  const [w, d] = sideways ? [outerD + porch, outerW] : [outerW, outerD + porch];
  const spare = D - d;
  const front = Math.max(Math.min(SETBACK, spare - setback), Math.min(10_000, Math.round((spare * 0.4) / 500) * 500));
  // The free side is where the entrance looks: on the right of a house along the street, on the left of a house across it.
  const wish = input.yard?.home;
  const least = sideways ? Math.min(W - w - setback, 6500) : setback;
  let x = Math.round(wish ? Math.max(least, Math.min(W - w - setback, wish.x)) : sideways ? W - w - setback : setback);
  // Not nearer to the street than the program itself would put it on a small plot.
  let y = Math.round(wish ? Math.max(setback, Math.min(D - d - Math.min(front, SETBACK), wish.y)) : D - d - front);
  let fits = true;
  if (isOwnShape(input)) {
    const corners = cornersOf(input);
    const [x0, x1] = streetEdge(corners);
    if (!wish) x = Math.round(Math.max(0, Math.min(W - w, sideways ? x1 - w - setback : x0 + setback)));
    const spot = (away: number): [number, number] | null => {
      if (rectInside(corners, { x, y, w, d }, away)) return [x, y];
      const step = Math.max(250, Math.round(Math.max(W, D) / 80 / 50) * 50);
      let best: [number, number] | null = null;
      let far = Infinity;
      for (let b = away; b + d <= D - away; b += step)
        for (let a = away; a + w <= W - away; a += step) {
          const long = Math.hypot(a - x, b - y);
          if (long < far && rectInside(corners, { x: a, y: b, w, d }, away)) [best, far] = [[a, b], long];
        }
      return best;
    };
    // Three metres from the neighbours where the plot has them, as near as one metre where the customer pulls it there.
    const found = (wish ? [1000] : [setback, 2000, 1000]).reduce<[number, number] | null>((had, away) => had ?? spot(away), null);
    if (found) [x, y] = found;
    else fits = false;
  }
  return { W, D, w, d, x, y, front: D - d - y, back: y, right: W - w - x, fits };
}

/** Ready shapes to start from; every corner can be pulled after that. */
export const PLOT_SHAPES = [
  { id: 'togri', name: 'To‘g‘ri to‘rtburchak', make: (w: number, d: number): Corner[] => [[0, 0], [w, 0], [w, d], [0, d]] },
  { id: 'trapetsiya', name: 'Trapetsiya', make: (w, d) => [[w * 0.2, 0], [w, 0], [w, d], [0, d]] },
  { id: 'qiya', name: 'Qiya', make: (w, d) => [[0, 0], [w * 0.8, 0], [w, d], [w * 0.2, d]] },
  { id: 'l', name: 'L shaklida', make: (w, d) => [[0, 0], [w, 0], [w, d], [w * 0.42, d], [w * 0.42, d * 0.55], [0, d * 0.55]] },
  { id: 'kesik', name: 'Burchagi kesik', make: (w, d) => [[0, 0], [w * 0.65, 0], [w, d * 0.3], [w, d], [0, d]] },
  { id: 'besh', name: 'Besh burchak', make: (w, d) => [[w * 0.5, 0], [w, d * 0.3], [w, d], [0, d], [0, d * 0.3]] },
] as const satisfies readonly { id: string; name: string; make: (w: number, d: number) => Corner[] }[];
export const shapedPlot = (id: (typeof PLOT_SHAPES)[number]['id'], w: number, d: number): Corner[] =>
  PLOT_SHAPES.find((s) => s.id === id)!.make(w, d).map(([x, y]): Corner => [Math.round(x / 100) * 100, Math.round(y / 100) * 100]);

/** The size of the plot in words; an own shape has no one length and width. */
export const plotWords = (input: Sized): string => {
  const n = (v: number) => String(Math.round(v * 10) / 10).replace('.', ',');
  return isOwnShape(input) ? `o‘z shakli, ${cornersOf(input).length} burchak, eng uzun joyi ${n(input.plotLength)} × ${n(input.plotWidth)} m` : `${n(input.plotLength)} × ${n(input.plotWidth)} m`;
};
