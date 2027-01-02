/** The house from outside for the catalog pictures: the same walls, openings, veranda and roof as on the drawings, with the small parts that make it look real. */
import { ExtrudeGeometry, Matrix4, Shape, Vector2 } from 'three';
import { chimneyTop, columns, hasCanopy, wallLook, wallTop } from '../../shared/drawing.js';
import { bodies, entryFace, faceOf, faces, outline, parapet, ring, sideOf, solids, wings } from '../../shared/house-shape.js';
import { pitchedRoof, roofFaces } from '../../shared/house-stages.js';
import { archPoints, archRise, frontOf, ENTRY_STEPS, PLINTH, SLAB, WALL, leavesOf, type House, type HouseFloor, type HouseGap } from '../../shared/house-maker.js';
import { coverOf, wallWish, type CoverId, type RoofSide } from '../../shared/outside-look.js';
import { eavesBoards, lowEdges, roofEdges, roofShape, slopesOf } from '../../shared/roof-shape.js';
import { finishLook } from './looks.js';
import type { Stage } from './stage.js';

const o = WALL.outer;
type Vec = [number, number, number];

/** The material of one side of one storey. */
function wallOf(st: Stage, house: House, storey: number, side: RoofSide): string {
  const own = wallWish(house.input.outside, storey, side);
  if (!own.finish && !own.colour) return 'wall';
  const { finish, colour } = wallLook(house, storey, side);
  return finishLook(st, finish, colour);
}

/** Pieces of a wall around its openings. */
export function wallPieces(gaps: HouseGap[], from: number, to: number, high: number, put: (a: number, b: number, len: number, h: number) => void): void {
  let at = from;
  for (const g of [...gaps].sort((p, q) => (p.vertical ? p.y - q.y : p.x - q.x))) {
    const start = (g.vertical ? g.y : g.x) - g.width / 2;
    put(at, 0, start - at, high);
    if (g.sill) put(start, 0, g.width, g.sill);
    put(start, g.sill + g.height, g.width, high - g.sill - g.height);
    at = start + g.width;
  }
  put(at, 0, to - at, high);
}

/** A window or a door seen from outside and from inside: `along` from its middle, `deep` from the outer face inwards. */
export function openingParts(st: Stage, house: House, g: HouseGap, base: number, curtains: boolean, glass = true): void {
  const { at: face, out: outward } = faceOf(house, g.wall);
  const half = g.width / 2;
  const bottom = base + g.sill;
  const put = (material: string, along: number, up: number, deep: number, len: number, h: number, thick: number, round = 0) => {
    const across = outward > 0 ? face - deep - thick : face + deep;
    if (g.vertical) st.box(material, across, bottom + up, g.y + along, thick, h, len, round);
    else st.box(material, g.x + along, bottom + up, across, len, h, thick, round);
  };
  const { frames, porch } = frontOf(house);
  const rich = frames === 'boy';
  if (g.kind === 'window') {
    const [bar, thick, deep] = [62, 74, 130];
    const n = leavesOf(g.width);
    put('frame', -half, 0, deep, g.width, bar, thick, 6);
    put('frame', -half, g.height - bar, deep, g.width, bar, thick, 6);
    for (const a of [-half, half - bar]) put('frame', a, 0, deep, bar, g.height, thick, 6);
    for (let i = 1; i < n; i++) put('frame', -half + (g.width * i) / n - bar / 2, 0, deep, bar, g.height, thick, 6);
    for (let i = 0; i < n; i++) {
      // Each part has a sash of its own around the glass.
      const [a, b] = [-half + (g.width * i) / n + (i ? bar / 2 : bar), -half + (g.width * (i + 1)) / n - (i === n - 1 ? bar : bar / 2)];
      const s = 46;
      put('frame', a, bar, deep + 14, b - a, s, thick - 8, 5);
      put('frame', a, g.height - bar - s, deep + 14, b - a, s, thick - 8, 5);
      put('frame', a, bar, deep + 14, s, g.height - 2 * bar, thick - 8, 5);
      put('frame', b - s, bar, deep + 14, s, g.height - 2 * bar, thick - 8, 5);
      if (glass) put('glass', a + s, bar + s, deep + 40, b - a - 2 * s, g.height - 2 * bar - 2 * s, 4);
    }
    if (g.arch) {
      // The opening stays straight for the lintel: its upper corners are laid with brick and plastered.
      const rise = archRise(g);
      const arc = archPoints(g, 24).map(([a, up]): [number, number] => [a, g.height - rise + up]);
      const mid = arc.length >> 1;
      const lay = (points: [number, number][], material: string, deep: number, thick: number) => {
        const across = outward > 0 ? face - deep : face + deep;
        // Depth goes inwards: the drawn shape is pushed from its outer side.
        const turn = g.vertical ? new Matrix4().makeRotationY(-Math.PI / 2) : new Matrix4();
        st.profile(material, points, thick, new Matrix4().makeTranslation(g.vertical ? (outward > 0 ? across : across + thick) : g.x, bottom, g.vertical ? g.y : outward > 0 ? across - thick : across).multiply(turn));
      };
      for (const [corner, side] of [[[-half, g.height], arc.slice(0, mid + 1)], [[half, g.height], arc.slice(mid)]] as [[number, number], [number, number][]][]) {
        lay([corner, ...side], wallOf(st, house, base > 0 ? 1 : 0, sideOf(g.wall)), 0, o - 20);
        lay([corner, ...side], 'inner', o - 20, 20);
      }
      // The frame follows the arch.
      for (let i = 1; i < arc.length; i++) {
        const [[a1, u1], [a2, u2]] = [arc[i - 1]!, arc[i]!];
        const k = (u: number) => (u - (g.height - rise)) / rise;
        lay([[a1, u1], [a2, u2], [a2 * 0.92, u2 - bar * (0.4 + 0.6 * k(u2))], [a1 * 0.92, u1 - bar * (0.4 + 0.6 * k(u1))]], 'frame', deep, thick);
      }
    }
    // Sills: metal outside, a white board inside.
    put('paintedSteel', -half - 40, -26, -55, g.width + 80, 26, deep + 55, 5);
    put('white', -half - 40, -30, deep + thick, g.width + 80, 30, o - deep - thick + 90, 8);
    if (curtains) curtainAt(st, house, g, base);
  } else {
    put('frame', -half, 0, 120, 70, g.height, 110, 6);
    put('frame', half - 70, 0, 120, 70, g.height, 110, 6);
    put('frame', -half, g.height - 70, 120, g.width, 70, 110, 6);
    put('steel', -half, 0, 90, g.width, 14, o - 90);
    put('door', -half + 70, 10, 150, g.width - 140, g.height - 80, 60, 5);
    const inner = g.width - 140;
    for (const [k, h] of [[0.07, 0.38], [0.52, 0.4]] as const)
      for (const [m, more, out] of [['frame', 0, 0], ['door', 45, 8]] as const)
        put(m, -half + 70 + inner * 0.14 + more, g.height * k + more, 140 - out, inner * 0.72 - 2 * more, g.height * h - 2 * more, 16, 8);
    put('brass', half - 150, g.height / 2 - 160, 118, 34, 320, 12, 5);
    put('brass', half - 142, g.height / 2 - 130, 88, 18, 260, 18, 8);
    if (!house.porch)
      for (let s = 0; s < ENTRY_STEPS.count; s++) {
        const [x, up, wide, deep] = [g.x - half - 250 - s * 150, base - 150 * (s + 1), g.width + 500 + s * 300, 700 + s * 300];
        st.box('concrete', x, up, entryFace(house), wide, 124, deep);
        st.box('marble', x - 15, up + 124, entryFace(house), wide + 30, 26, deep + 15, 6);
      }
    if (hasCanopy(house)) {
      // A canopy over the door.
      put(rich ? 'trim' : 'paintedSteel', -half - 500, g.height + 150, -1100, g.width + 1000, 140, 1100, 8);
      put('soffit', -half - 480, g.height + 138, -1080, g.width + 960, 12, 1070);
    }
  }
  if (frames !== 'yoq') {
    const f = 130;
    for (const a of [-half - f, half]) put('trim', a, -(g.sill ? 26 : 0), -32, f, g.height + 26, 34, 4);
    put('trim', -half - f - 30, g.height, -50, g.width + 2 * f + 60, f, 52, 8);
    if (rich) {
      put('trim', -half - f - 60, g.height + f, -85, g.width + 2 * f + 120, 45, 87, 8);
      put('trim', -90, g.height + 6, -72, 180, f - 6, 40, 8);
    }
    if (g.sill) put('trim', -half - f - 30, -26 - 70, -60, g.width + 2 * f + 60, 70, 62, 8);
  }
  if (porch && frames === 'yoq' && g.kind === 'window') {
    // A narrow carved frame around the window.
    const f = 95;
    for (const a of [-half - f, half]) put('trim', a, -20, -22, f, g.height + 20 + f, 24, 6);
    put('trim', -half - f, g.height, -22, g.width + 2 * f, f, 24, 6);
    put('trim', -half - f - 40, g.height + f, -60, g.width + 2 * f + 80, 40, 62, 8);
  }
}

/** Cloth with folds on both sides of a window and a thin one across it, on the side of the room. */
export function curtainAt(st: Stage, house: House, g: HouseGap, base: number, cloth = 'curtain', sheer = true): void {
  if (g.height < 1000) return;
  const face = faceOf(house, g.wall);
  const inner = face.at - face.out * (o + 110);
  const way = -face.out;
  const [top, wide] = [base + g.sill + g.height + 190, g.width / 2 + 260];
  const put = (along: number, up: number, out: number): Vec => (g.vertical ? [inner + way * out, up, g.y + along] : [g.x + along, up, inner + way * out]);
  st.rod('brass', put(-wide - 60, top, 0), put(wide + 60, top, 0), 13);
  for (const s of [-1, 1]) {
    st.ball('brass', put(s * (wide + 70), top, 0), 24);
    const folds = 7;
    st.sheet(cloth, folds * 8, 10, (u, v) => {
      const narrow = 420 - 60 * Math.sin(v * Math.PI);
      const from = s * wide;
      return put(from - s * u * narrow, top - 12 - v * (top - base - 25), 42 * Math.sin(u * folds * 2 * Math.PI) * (0.55 + 0.45 * v) + 10 * Math.sin(u * 9 + v * 3));
    });
  }
  if (sheer) st.sheet('sheer', 90, 4, (u, v) => put(-wide + 330 + u * (2 * wide - 660), top - 12 - v * (top - base - 40), -45 + 13 * Math.sin(u * 26 * Math.PI)));
}

/** Metal tiles as they are: waves of 185 mm, a step every 350 mm. */
function roofFace(st: Stage, low: [Vec, Vec], high: [Vec, Vec]): void {
  const lerp = (a: Vec, b: Vec, t: number): Vec => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const long = (a: Vec) => Math.hypot(...a);
  const eave = sub(low[1], low[0]);
  const wide = long(eave);
  const along = eave.map((x) => x / wide) as Vec;
  const up = sub(lerp(high[0], high[1], 0.5), lerp(low[0], low[1], 0.5));
  const slope = long(up);
  const rise = up.map((x) => x / slope) as Vec;
  const normal: Vec = [along[1] * rise[2] - along[2] * rise[1], along[2] * rise[0] - along[0] * rise[2], along[0] * rise[1] - along[1] * rise[0]];
  const out = normal[1] < 0 ? -1 : 1;
  const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const [l0, l1] = [dot(sub(high[0], low[0]), along), dot(sub(high[1], low[0]), along)];
  const rows = Math.round(slope / 350);
  const step = 185 / 6;
  const n = Math.ceil(wide / step);
  const point = (i: number, t: number, lift: number): Vec => {
    const [a, b] = [l0 * t, wide + (l1 - wide) * t];
    const u = Math.min(b, Math.max(a, i * step));
    const h = 24 * Math.pow(0.5 + 0.5 * Math.cos((u / 185) * 2 * Math.PI), 1.4) + lift;
    return [0, 1, 2].map((k) => (low[0][k] ?? 0) + (along[k] ?? 0) * u + (rise[k] ?? 0) * slope * t + (normal[k] ?? 0) * out * h) as Vec;
  };
  for (let r = 0; r < rows; r++) {
    const [t0, t1] = [r / rows, (r + 1) / rows];
    // Each row lies over the one below it.
    st.sheet('roof', n, 1, (u, v) => point(Math.round(u * n), v ? t1 : t0, v ? 2 : 20));
    st.sheet('roof', n, 1, (u, v) => point(Math.round(u * n), t0, v ? 20 : 0));
  }
}

function roof(st: Stage, house: House): void {
  const { outerW, outerD, w, d, roof: r } = house;
  const top = wallTop(house);
  if (r.kind === 'flat') {
    // A parapet with a metal cap, the roof itself lies behind it.
    for (const { x, y, w: len, d: deep } of parapet(house, 250, 60)) {
      st.box('roof', x, top, y, len, r.height - 40, deep);
      st.box('paintedSteel', x - 20, top + r.height - 40, y - 20, len + 40, 40, deep + 40, 6);
    }
    for (const q of bodies(house, -190)) st.box('gravel', q.x, top, q.y, q.w, 90, q.d);
    return;
  }
  if (r.free || house.input.outside?.roof || (r.kind !== 'hip' && r.kind !== 'gable')) return freeRoof(st, house);
  if (house.notches.length) return valleyRoof(st, house);
  const e = r.eaves;
  const [cx, cy] = [w / 2, d / 2];
  const [x0, x1, z0, z1] = [cx - outerW / 2 - e, cx + outerW / 2 + e, cy - outerD / 2 - e, cy + outerD / 2 + e];
  const lean = r.kind === 'hip' ? Math.min(outerW, outerD) / 2 + e : 0;
  const [low, high] = [top + 30, top + r.height + 30];
  const a: Vec = [x0, low, z0];
  const b: Vec = [x1, low, z0];
  const c: Vec = [x1, low, z1];
  const f: Vec = [x0, low, z1];
  const l: Vec = [x0 + lean, high, cy];
  const m: Vec = [x1 - lean, high, cy];
  roofFace(st, [f, c], [l, m]);
  roofFace(st, [b, a], [m, l]);
  const cap = (p: Vec, q: Vec) => st.rod('roof', [p[0], p[1] + 18, p[2]], [q[0], q[1] + 18, q[2]], 95, 95, 10);
  if (r.kind === 'hip') {
    roofFace(st, [c, b], [m, m]);
    roofFace(st, [a, f], [l, l]);
    for (const [p, q] of [[a, l], [f, l], [b, m], [c, m]] as const) cap(p, q);
  } else
    for (const x of [-o, w]) {
      // The gable stands on the side wall.
      const flat = high - 60;
      const t = (flat - top) / (high - low);
      st.add(gable(outerD - 2, (r.height * outerD) / (outerD + 2 * e), o), wallOf(st, house, house.floors.length - 1, x < 0 ? 'chap' : 'ong'), new Matrix4().makeRotationY(-Math.PI / 2).setPosition(x + o, top, -o + 1));
      void t;
      const side = x < 0 ? x0 : x1 - 40;
      for (const z of [z0, z1]) st.bar('trim', [side + 20, low - 90, z], [side + 20, high - 90, cy], 40, 200);
    }
  cap(l, m);
  // Boards under the overhang, a front board and a gutter with pipes at the corners.
  st.box('soffit', x0 + 20, top - 20, z0 + 20, x1 - x0 - 40, 20, z1 - z0 - 40);
  const g = 62;
  const edges: [Vec, Vec][] = [[f, c], [a, b], ...(r.kind === 'hip' ? ([[a, f], [b, c]] as [Vec, Vec][]) : [])];
  for (const [p, q] of edges) {
    st.bar('trim', [p[0], top - 10 - 60 + 30, p[2]], [q[0], top - 10 - 60 + 30, q[2]], 30, 160);
    const out: Vec = [p[0] === q[0] ? Math.sign(p[0] - cx) * (g + 14) : 0, 0, p[2] === q[2] ? Math.sign(p[2] - cy) * (g + 14) : 0];
    st.rod('paintedSteel', [p[0] + out[0], low - 42, p[2] + out[2]], [q[0] + out[0], low - 42, q[2] + out[2]], g, g, 12);
  }
  for (const [x, z] of [[-o + 120, d + o + 60], [w + o - 120, d + o + 60], [-o + 120, -o - 60], [w + o - 120, -o - 60]] as const) {
    const way = z > cy ? 1 : -1;
    st.rod('paintedSteel', [x, low - 60, z + way * (e - 20)], [x, low - 420, z], 42);
    st.rod('paintedSteel', [x, low - 420, z], [x, -PLINTH + 200 + (house.porch && way > 0 ? PLINTH : 0), z], 42);
  }
  // Chimney of the ventilation shafts.
  const bath = house.floors[0]?.rooms.find((k) => k.use === 'bathroom');
  if (bath) {
    const [vx, vy] = [bath.x + bath.w / 2, cy - outerD * 0.18];
    st.box('wall', vx - 260, top + r.height * 0.35, vy - 260, 520, r.height * 0.65 + 500, 520);
    st.box('paintedSteel', vx - 330, top + r.height + 500, vy - 330, 660, 50, 660, 8);
  }
}
/** A roof with valleys, over a house with a notch: every slope is cut exactly where the next one comes over it. */
function valleyRoof(st: Stage, house: House): void {
  const made = pitchedRoof(house);
  if (!made) return;
  const top = wallTop(house);
  const [low, e] = [top + 30, house.roof.eaves];
  const k = Math.hypot(1, made.slope);
  for (const f of roofFaces(made)) {
    const long = f.seen.at(-1)!.at;
    const step = 185 / 6;
    // Places along the eave: every sixth of a wave, and where the cut turns.
    const places = [...new Set([...Array.from({ length: Math.ceil(long / step) + 1 }, (_, i) => Math.min(long, i * step)), ...f.seen.map((q) => q.at)])].sort((a, b) => a - b);
    let part = 0;
    const cut = places.map((u) => {
      while (part < f.seen.length - 2 && u > f.seen[part + 1]!.at) part++;
      const [a, b] = [f.seen[part]!, f.seen[part + 1]!];
      const t = (u - a.at) / (b.at - a.at || 1);
      return [a.from + (b.from - a.from) * t, a.to + (b.to - a.to) * t] as const;
    });
    const deep = Math.max(...f.seen.map((q) => q.to));
    const rows = Math.max(1, Math.round((deep * k) / 350));
    const point = (i: number, s: number, lift: number): Vec => {
      const own = Math.max(cut[i]![0], Math.min(cut[i]![1], s));
      const u = places[i]!;
      const h = 24 * Math.pow(0.5 + 0.5 * Math.cos((u / 185) * 2 * Math.PI), 1.4) + lift;
      const back = (h * made.slope) / k;
      return [f.low[0] + f.along[0] * u + f.up[0] * (own - back), low + own * made.slope + h / k, f.low[1] + f.along[1] * u + f.up[1] * (own - back)];
    };
    const n = places.length - 1;
    for (let q = 0; q < rows; q++) {
      const [s0, s1] = [(deep * q) / rows, (deep * (q + 1)) / rows];
      if (cut.every(([from, to]) => to - from < 1 || s1 <= from || s0 >= to)) continue;
      st.sheet('roof', n, 1, (u, v) => point(Math.round(u * n), v ? s1 : s0, v ? 2 : 20));
      st.sheet('roof', n, 1, (u, v) => point(Math.round(u * n), s0, v ? 20 : 0));
    }
  }
  for (const l of made.lines) {
    const lift = l.kind === 'yondova' ? 6 : 18;
    const wide = l.kind === 'yondova' ? 60 : 95;
    st.rod(l.kind === 'yondova' ? 'paintedSteel' : 'roof', [l.a[0], low + l.a[2] + lift, l.a[1]], [l.b[0], low + l.b[2] + lift, l.b[1]], wide, wide, 10);
  }
  for (const q of bodies(house, e - 20)) st.box('soffit', q.x, top - 20, q.y, q.w, 20, q.d);
  const g = 62;
  const edge = outline(house, e);
  edge.forEach(([x, y], i) => {
    const [nx, ny] = edge[(i + 1) % edge.length]!;
    const long = Math.hypot(nx - x, ny - y);
    const [ox, oy] = [((ny - y) / long) * (g + 14), (-(nx - x) / long) * (g + 14)];
    st.bar('trim', [x, top - 40, y], [nx, top - 40, ny], 30, 160);
    st.rod('paintedSteel', [x + ox, low - 42, y + oy], [nx + ox, low - 42, ny + oy], g, g, 12);
  });
  const row = wings(house);
  for (const [x, z, way] of [[-o + 120, house.d + o + 60, 1], [house.w + o - 120, house.d + o + 60, 1], [row[0]![0] + 120, -o - 60, -1], [row.at(-1)![1] - 120, -o - 60, -1]] as const) {
    st.rod('paintedSteel', [x, low - 60, z + way * (e - 20)], [x, low - 420, z], 42);
    st.rod('paintedSteel', [x, low - 420, z], [x, -PLINTH + 200 + (house.porch && way > 0 ? PLINTH : 0), z], 42);
  }
  const bath = house.floors[0]?.rooms.find((q) => q.use === 'bathroom');
  if (bath) {
    const [vx, vy] = [bath.x + bath.w / 2, bath.y + bath.d / 2];
    const foot = top + made.rise(vx, vy) - 300;
    const head = top + house.roof.height + 500;
    st.box('wall', vx - 260, foot, vy - 260, 520, head - foot, 520);
    st.box('paintedSteel', vx - 330, head, vy - 330, 660, 50, 660, 8);
  }
}
/** The side view of a covering over a wave: its length, the height at `u` and the rows that lie on each other. Usual sizes, millimetres. */
const COVER_SHAPE: Record<CoverId, { wave: number; places: readonly number[]; high: (u: number) => number; row: number; step: number }> = {
  cherepitsa: { wave: 185, places: [0, 31, 62, 93, 123, 154], high: (u) => 24 * Math.pow(0.5 + 0.5 * Math.cos((u / 185) * 2 * Math.PI), 1.4), row: 350, step: 18 },
  profnastil: { wave: 200, places: [0, 70, 90, 180], high: (u) => (u < 80 ? 0 : 21), row: Infinity, step: 0 },
  falts: { wave: 430, places: [0, 412, 413, 424, 425], high: (u) => (u > 412.5 && u < 424.5 ? 25 : 0), row: Infinity, step: 0 },
  sopol: { wave: 300, places: [0, 30, 75, 120, 150, 190, 225, 260], high: (u) => (u < 150 ? 45 * Math.sin((u / 150) * Math.PI) : -12 * Math.sin(((u - 150) / 150) * Math.PI)), row: 340, step: 22 },
  bitum: { wave: 1000, places: [0], high: () => 0, row: 145, step: 6 },
  shifer: { wave: 150, places: [0, 25, 50, 75, 100, 125], high: (u) => 20 + 20 * Math.cos((u / 150) * 2 * Math.PI), row: 1600, step: 8 },
};
/** Any roof from its exact pieces, the same ones as on the drawings and on the phone. */
function freeRoof(st: Stage, house: House): void {
  const made = roofShape(house);
  if (!made) return;
  const top = wallTop(house);
  const low = top + 30;
  const shape = COVER_SHAPE[coverOf(house).id];
  const slopes = [...slopesOf(made), ...slopesOf({ ...made, pieces: made.under })];
  [...made.pieces, ...made.under].forEach((piece, i) => {
    const f = slopes[i]!;
    const k = Math.hypot(1, f.slope);
    const [first, last] = [f.seen[0]!.at, f.seen.at(-1)!.at];
    const waves = Array.from({ length: Math.ceil(last / shape.wave) + 1 }, (_, n) => shape.places.map((q) => n * shape.wave + q)).flat();
    const places = [...new Set([...waves.filter((u) => u > first && u < last), ...f.seen.map((q) => q.at)])].sort((a, b) => a - b);
    let part = 0;
    const cut = places.map((u) => {
      while (part < f.seen.length - 2 && u > f.seen[part + 1]!.at) part++;
      const [a, b] = [f.seen[part]!, f.seen[Math.min(part + 1, f.seen.length - 1)]!];
      const t = (u - a.at) / (b.at - a.at || 1);
      return [a.from + (b.from - a.from) * t, a.to + (b.to - a.to) * t] as const;
    });
    const [s0, s1] = [Math.min(...cut.map((q) => q[0])), Math.max(...cut.map((q) => q[1]))];
    const row = shape.row / k;
    const point = (n: number, s: number, lift: number): Vec => {
      const own = Math.max(cut[n]![0], Math.min(cut[n]![1], s));
      const u = places[n]!;
      const h = shape.high(u % shape.wave) + lift;
      const back = (h * f.slope) / k;
      return [f.low[0] + f.along[0] * u + f.up[0] * (own - back), low + f.base + own * f.slope + h / k, f.low[1] + f.along[1] * u + f.up[1] * (own - back)];
    };
    const n = places.length - 1;
    for (let q = Math.floor(s0 / row) || 0; q * (Number.isFinite(row) ? row : 0) < s1; q++) {
      const [a, b] = Number.isFinite(row) ? [q * row, (q + 1) * row] : [s0, s1];
      if (!cut.every(([from, to]) => to - from < 1 || b <= from || a >= to)) {
        st.sheet('roof', n, 1, (u, v) => point(Math.round(u * n), v ? b : a, v ? 2 : 2 + shape.step));
        st.sheet('roof', n, 1, (u, v) => point(Math.round(u * n), a, v ? 2 + shape.step : 0));
      }
      if (!Number.isFinite(row)) break;
    }
    // A board where nothing goes on beside the piece.
    for (const [a, b] of i < made.pieces.length ? roofEdges(made, piece) : lowEdges(piece)) st.bar('trim', [a[0], low + a[2] - 72, a[1]], [b[0], low + b[2] - 72, b[1]], 34, 160);
  });
  for (const l of made.lines) {
    if (l.kind === 'siniq') continue;
    const valley = l.kind === 'yondova';
    const wide = valley ? 90 : 95;
    const lift = valley ? 30 : 18;
    st.rod(valley ? 'paintedSteel' : 'roof', [l.a[0], low + l.a[2] + lift, l.a[1]], [l.b[0], low + l.b[2] + lift, l.b[1]], wide, wide, 10);
  }
  const storey = house.floors.length - 1;
  for (const w of made.walls) {
    const way: Vec = { old: [0, 0, 1], orqa: [0, 0, -1], ong: [1, 0, 0], chap: [-1, 0, 0] }[w.side] as Vec;
    const p = w.points.map(([x, y, up]): Vec => [x, top + Math.max(Math.min(up, 0), up - 5), y]);
    const [a, b, c] = p as [Vec, Vec, Vec];
    const turn = ((b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1])) * way[0] + ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) * way[2];
    if (turn < 0) p.reverse();
    st.faces(w.of === 'dormer' ? 'trim' : wallOf(st, house, storey, w.side), p.slice(2).flatMap((q, n) => [p[0]!, p[n + 1]!, q]));
  }
  const e = made.eaves;
  for (const q of eavesBoards(made)) st.box('soffit', q.x, top - 20, q.y, q.w, 20, q.d);
  // Gutters where the water runs off, and a pipe near both ends of each long one at the walls.
  const g = 62;
  for (const [a, b] of made.gutters) {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const mid: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    let out: [number, number] = [(b[1] - a[1]) / long, -(b[0] - a[0]) / long];
    if (made.rise(mid[0] + out[0] * 60, mid[1] + out[1] * 60) > made.rise(mid[0] - out[0] * 60, mid[1] - out[1] * 60)) out = [-out[0], -out[1]];
    const off = g + 14;
    st.rod('paintedSteel', [a[0] + out[0] * off, low + a[2] - 42, a[1] + out[1] * off], [b[0] + out[0] * off, low + b[2] - 42, b[1] + out[1] * off], g, g, 12);
    if (long < 4000) continue;
    // A pipe goes down beside a window, never over it.
    const holes = house.floors.flatMap((f) => f.gaps).filter((h) => h.kind !== 'door' && Math.abs((h.x - mid[0]) * out[0] + (h.y - mid[1]) * out[1] + e) < o + 60)
      .map((h) => [((h.x - a[0]) * (b[0] - a[0]) + (h.y - a[1]) * (b[1] - a[1])) / long, h.width / 2 + 170] as const);
    const clear = (at: number) => holes.find(([h, half]) => Math.abs(h - at) < half);
    for (const first of [e + 120, long - e - 120]) {
      const hit = clear(first);
      const t = (hit ? [hit[0] - hit[1], hit[0] + hit[1]].filter((q) => q > 100 && q < long - 100 && !clear(q)).sort((p, q) => Math.abs(p - first) - Math.abs(q - first))[0] ?? first : first) / long;
      const [x, y] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      const up = low + a[2];
      const wall: [number, number] = [x - out[0] * (e - 60), y - out[1] * (e - 60)];
      const porch = house.porch > 0 && out[1] > 0.5;
      st.rod('paintedSteel', [x + out[0] * off, up - 60, y + out[1] * off], [wall[0], up - 420, wall[1]], 42);
      st.rod('paintedSteel', [wall[0], up - 420, wall[1]], [wall[0], porch ? 200 : -PLINTH + 200, wall[1]], 42);
    }
  }
  for (const t of made.things) {
    if (t.left) continue;
    if (t.kind === 'mori') {
      const head = chimneyTop(house, t);
      const foot = t.z - t.w * t.rise - 50;
      st.box(finishLook(st, 'gisht', '#b4694a'), t.x - t.w / 2, top + foot, t.y - t.w / 2, t.w, head - foot, t.w);
      st.box('paintedSteel', t.x - t.w / 2 - 70, top + head, t.y - t.w / 2 - 70, t.w + 140, 50, t.w + 140, 8);
      continue;
    }
    if (!t.glass) continue;
    const k = Math.hypot(1, t.rise);
    const way: Vec = t.kind === 'oyna' ? [(-t.up_[0] * t.rise) / k, 1 / k, (-t.up_[1] * t.rise) / k] : [-t.up_[0], 0, -t.up_[1]];
    const over = t.kind === 'oyna' ? 62 : 0;
    const at = (q: readonly number[], by: number): Vec => [q[0]! + way[0] * by, top + q[2]! + way[1] * by, q[1]! + way[2] * by];
    const glass = t.glass;
    glass.forEach((q, i) => st.bar('frame', at(q, over + 30), at(glass[(i + 1) % glass.length]!, over + 30), 80, 80));
    const mid = (i: number) => at([0, 1, 2].map((n) => (glass[i]![n]! + glass[(i + 1) % glass.length]![n]!) / 2), over + 30);
    if (glass.length === 4) st.bar('frame', mid(0), mid(2), 50, 60);
    const pane = glass.map((q) => at(q, over + 25));
    st.faces('glass', [pane[0]!, pane[1]!, pane[2]!, pane[0]!, pane[2]!, pane[3]!]);
    // It is dark behind the glass: the roof goes on under a window that lies in it.
    const back = glass.map((q) => at(q, over + 4));
    st.faces('dark', [back[0]!, back[1]!, back[2]!, back[0]!, back[2]!, back[3]!]);
  }
  const bath = house.floors[0]?.rooms.find((q) => q.use === 'bathroom');
  if (bath) {
    const [vx, vy] = [bath.x + bath.w / 2, bath.y + bath.d / 2];
    const head = top + made.rise(vx, vy) + 900;
    const foot = top + made.rise(vx, vy) - 260 * made.slope - 100;
    st.box(finishLook(st, 'boyoq', '#e9e7e2'), vx - 260, Math.max(top, foot), vy - 260, 520, head - Math.max(top, foot), 520);
    st.box('paintedSteel', vx - 330, head, vy - 330, 660, 50, 660, 8);
  }
}
const gable = (wide: number, high: number, thick: number) => new ExtrudeGeometry(new Shape([new Vector2(0, 0), new Vector2(wide, 0), new Vector2(wide / 2, high)]), { depth: thick, bevelEnabled: false });

/** The carved veranda of the "milliy" front: turned columns on stone feet, brackets, a beam and a low railing. */
function veranda(st: Stage, house: House): void {
  const { d, outerW, porch } = house;
  if (!porch) return;
  const y0 = d + o;
  const entry = house.floors[0]?.gaps.find((g) => g.kind === 'entry');
  st.box('plinth', -o, -PLINTH, y0, outerW, PLINTH - 40, porch);
  st.box('marble', -o - 25, -40, y0, outerW + 50, 40, porch + 25, 8);
  const line = y0 + porch - 175;
  const posts = columns(house);
  const top = 2500;
  for (const x of posts) {
    st.box('plinth', x - 150, 0, line - 150, 300, 260, 300, 10);
    st.lathe('trim', x, 260, line, [[0, 0], [118, 0], [122, 30], [104, 60], [92, 95], [112, 190], [124, 270], [108, 350], [84, 410], [96, 440], [80, 470], [88, 520], [83, 1200], [72, 1750], [88, 1775], [74, 1805], [104, 1840], [104, 1870], [0, 1870]]);
    for (const [k, [wide, h]] of ([[230, 60], [330, 60], [460, 60]] as const).entries()) st.box('trim', x - wide / 2, 2130 + k * 60 + 60, line - 115 - k * 15, wide, h, 230 + k * 30, 10);
    // Brackets under the beam.
    for (const s of [-1, 1])
      st.profile('trim', [[0, 0], [s * 520, 0], [s * 500, -50], [s * 330, -90], [s * 200, -170], [s * 120, -290], [0, -330]], 90, new Matrix4().makeTranslation(x, top - 20, line - 45));
  }
  st.box('trim', -o - 150, top - 20, line - 110, outerW + 300, 200, 220, 8);
  st.box('accent', -o - 170, top + 180, line - 140, outerW + 340, 60, 280, 10);
  // Small teeth along the beam.
  for (let x = -o - 100; x < house.w + o + 100; x += 170) st.box('accent', x, top + 20, line + 110, 80, 90, 26, 5);
  // Rafters and boards of the veranda roof.
  for (let x = -o; x <= house.w + o - 80; x += 640) st.box('trim', x, top + 240, y0, 80, 120, porch + 330, 6);
  st.box('soffit', -o - 200, top + 360, y0, outerW + 400, 24, porch + 380);
  const pitch = 330;
  roofFace(st, [[-o - 230, top + 390, y0 + porch + 430], [house.w + o + 230, top + 390, y0 + porch + 430]], [[-o - 230, top + 390 + pitch * 0.25, y0], [house.w + o + 230, top + 390 + pitch * 0.25, y0]]);
  // A railing between the columns, open at the steps.
  for (let i = 1; i < posts.length; i++) {
    const [a, b] = [(posts[i - 1] ?? 0) + 110, (posts[i] ?? 0) - 110];
    if (entry && a < entry.x && b > entry.x) continue;
    st.box('trim', a, 760, line - 45, b - a, 70, 90, 12);
    st.box('trim', a, 120, line - 35, b - a, 60, 70, 8);
    const n = Math.max(2, Math.round((b - a) / 150));
    for (let k = 0; k < n; k++) st.lathe('accent', a + ((b - a) * (k + 0.5)) / n, 180, line, [[20, 0], [30, 30], [22, 90], [36, 200], [22, 330], [18, 440], [30, 540], [20, 580]], 12);
  }
  for (const x of [-o + 60, house.w + o - 60]) {
    st.box('trim', x - 45, 760, y0, 90, 70, porch - 240, 12);
    st.box('trim', x - 35, 120, y0, 70, 60, porch - 240, 8);
    for (let k = 0; k < 9; k++) st.lathe('accent', x, 180, y0 + 90 + k * 160, [[20, 0], [30, 30], [22, 90], [36, 200], [22, 330], [18, 440], [30, 540], [20, 580]], 12);
  }
  if (entry)
    for (let s = 0; s < 2; s++) {
      const [x, up, wide, deep] = [entry.x - 750 - s * 150, -150 * (s + 2), 1500 + s * 300, 300 + s * 300];
      st.box('concrete', x, up, y0 + porch, wide, 124, deep);
      st.box('marble', x - 15, up + 124, y0 + porch, wide + 30, 26, deep + 15, 6);
    }
}

/** Zero is the floor of the ground storey: put the stage at PLINTH before. */
export function outside(st: Stage, house: House): void {
  const { ceiling } = house.tall;
  const { w, d } = house;
  const front = house.input.front;
  const { facade, frames } = frontOf(house);
  const rows = wings(house);
  for (const q of bodies(house, 40)) st.box('plinth', q.x, -PLINTH - 100, q.y, q.w, PLINTH + 70, q.d);
  for (const q of bodies(house, 70)) st.box('trim', q.x, -40, q.y, q.w, 40, q.d, 10);
  house.floors.forEach((floor: HouseFloor, i) => {
    const base = i * (ceiling + SLAB);
    const high = ceiling + SLAB;
    for (const x of solids(house)) {
      const gaps = floor.gaps.filter((g) => g.wall === x.id);
      const wall = wallOf(st, house, i, sideOf(x.id));
      if (x.vertical) wallPieces(gaps, x.y, x.y + x.d, high, (a, b, len, h) => st.box(wall, x.x, base + b, a, o, h, len));
      else wallPieces(gaps, x.x, x.x + x.w, high, (a, b, len, h) => st.box(wall, a, base + b, x.y, len, h, o));
    }
    for (const q of bodies(house, -o)) {
      st.box('ceiling', q.x, base + ceiling, q.y, q.w, SLAB, q.d);
      if (i === 0) st.box('laminate', q.x, -40, q.y, q.w, 40, q.d);
    }
    // Simple inner walls, so that one does not look through the house.
    for (const x of floor.walls.filter((k) => !k.outer)) {
      const t = x.thickness / 2;
      st.box('inner', Math.min(x.x1, x.x2) - (x.x1 === x.x2 ? t : 0), base, Math.min(x.y1, x.y2) - (x.y1 === x.y2 ? t : 0), Math.abs(x.x2 - x.x1) || 2 * t, ceiling, Math.abs(x.y2 - x.y1) || 2 * t);
    }
    for (const g of floor.gaps.filter((x) => x.kind !== 'door')) openingParts(st, house, g, base, true);
    if (i > 0 && (facade === 'boyoq' || facade === 'tosh')) {
      // A belt between the storeys.
      for (const q of ring(house, 45)) st.box('trim', q.x, base - 170, q.y, q.w, 130, q.d, 8);
    }
  });
  if (!house.input.outside?.walls && (front === 'zamonaviy' || front === 'hitek' || front === 'skandinav')) {
    // Wooden cladding between the windows of the front.
    const windows = house.floors.flatMap((f, i) => f.gaps.filter((g) => g.wall === (house.ring ? 'old1' : 'janub') && g.kind === 'window' && g.height > 1000).map((g) => ({ g, i })));
    const first = windows.at(-1);
    if (first) {
      const right = first.g.x + first.g.width / 2;
      for (let x = right + 60; x < Math.min(faceOf(house, house.ring ? 'old1' : 'janub').to - 60, right + 1500); x += 95) st.box('accent', x, first.i * (ceiling + SLAB) + first.g.sill - 20, d + o, 70, first.g.height + 40, 32, 5);
    }
  }
  if (frames === 'boy') {
    const top = wallTop(house);
    const ends = (side: 'old' | 'orqa', at: number) => faces(house).filter((f) => f.side === side && f.at === at).flatMap((f) => [f.from - 50, f.to - 250]);
    for (const [k, y] of [d + o, -o - 50].entries())
      for (const x of house.ring ? ends(k ? 'orqa' : 'old', k ? -o : d + o) : k ? [rows[0]![0] - 50, rows.at(-1)![1] - 250] : [-o - 50, w + o - 250]) {
        const deep = 50;
        st.box('trim', x, 0, y, 300, top - 60, deep, 6);
        st.box('trim', x - 40, top - 260, y - 20, 380, 90, deep + 40, 10);
        st.box('trim', x - 40, 0, y - 20, 380, 220, deep + 40, 10);
      }
    for (const [k, more] of [40, 80, 130].entries()) for (const q of ring(house, more)) st.box('trim', q.x, top - 200 + k * 60, q.y, q.w, 60, q.d, 6);
  }
  veranda(st, house);
  roof(st, house);
}
