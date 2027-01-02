/** Changes of the plot's outline: what stands on it moves with it, and the house has to stay on it. */
import { makeHouse, type House, type YardWish } from './house-maker.js';
import { cornersProblem, edgesOf, isRect, settleCorners, type Corner } from './plot-shape.js';

export type PlotEdit = { yard: YardWish; plotWidth: number; plotLength: number };
const LEAST = 8000;
const MOST = 100_000;

/** The same house on a plot with these corners; words instead: why it cannot be. */
export function reshapePlot(house: House, points: readonly Corner[]): PlotEdit | string {
  const { corners, w, d, by } = settleCorners(points);
  const wrong = cornersProblem(corners);
  if (wrong) return wrong;
  if (w < LEAST || d < LEAST) return 'Yerning eni va bo‘yi 8 metrdan kichik bo‘lmasin.';
  if (w > MOST || d > MOST) return 'Yerning eni va bo‘yi 100 metrdan katta bo‘lmasin.';
  const was = house.input.yard ?? {};
  const to = (v: number, k: 0 | 1) => Math.max(0, Math.round(v + by[k]));
  const { corners: _old, ...rest } = was;
  const yard: YardWish = {
    ...rest,
    ...(was.home && { home: { x: to(was.home.x, 0), y: to(was.home.y, 1) } }),
    ...(was.things && {
      things: Object.fromEntries(Object.entries(was.things).map(([k, v]) => [k, v && v.x !== undefined && v.y !== undefined ? { ...v, x: to(v.x, 0), y: to(v.y, 1) } : v])),
    }),
    ...(was.entrance && {
      entrance: { ...was.entrance, ...(was.entrance.at !== undefined && { at: to(was.entrance.at, 0) }), ...(was.entrance.wicketAt !== undefined && { wicketAt: to(was.entrance.wicketAt, 0) }) },
    }),
    ...(!isRect(corners) && { corners }),
  };
  const edit = { yard, plotWidth: w / 1000, plotLength: d / 1000 };
  return makeHouse({ ...house.input, ...edit }) ? edit : 'Uy bunday yerga sig‘maydi. Uyni kichraytiring yoki burchakni boshqacha qo‘ying.';
}
/** One side made longer or shorter. Where its far corners are square the next side goes with it, so that a rectangle stays one. */
export function withSide(points: readonly Corner[], index: number, long: number): Corner[] {
  const n = points.length;
  const at = (i: number) => (index + i + n) % n;
  const edges = edgesOf(points);
  const own = edges[index]!;
  const square = (p: number, q: number) => Math.abs(edges[p]!.into[0] * edges[q]!.into[0] + edges[p]!.into[1] * edges[q]!.into[1]) < 0.02;
  const by = long - own.long;
  const way: Corner = [(own.b[0] - own.a[0]) / own.long, (own.b[1] - own.a[1]) / own.long];
  const moved = new Set([at(1), ...(n > 3 && square(index, at(1)) && square(at(1), at(2)) ? [at(2)] : [])]);
  return points.map((p, i): Corner => (moved.has(i) ? [Math.round(p[0] + way[0] * by), Math.round(p[1] + way[1] * by)] : [...p]));
}
