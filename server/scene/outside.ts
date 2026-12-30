/** The house from outside for the catalog pictures: the same walls, openings, veranda and roof as on the drawings, with the small parts that make it look real. */
import { ExtrudeGeometry, Matrix4, Shape, Vector2 } from 'three';
import { columns, wallTop } from '../../shared/drawing.js';
import { ENTRY_STEPS, PLINTH, SLAB, WALL, leavesOf, type House, type HouseFloor, type HouseGap } from '../../shared/house-maker.js';
import type { Stage } from './stage.js';

const o = WALL.outer;
type Vec = [number, number, number];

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
  const { w, d } = house;
  const outward = g.wall === 'janub' || g.wall === 'sharq' ? 1 : -1;
  const face = g.wall === 'janub' ? d + o : g.wall === 'sharq' ? w + o : -o;
  const half = g.width / 2;
  const bottom = base + g.sill;
  const put = (material: string, along: number, up: number, deep: number, len: number, h: number, thick: number, round = 0) => {
    const across = outward > 0 ? face - deep - thick : face + deep;
    if (g.vertical) st.box(material, across, bottom + up, g.y + along, thick, h, len, round);
    else st.box(material, g.x + along, bottom + up, across, len, h, thick, round);
  };
  const front = house.input.front;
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
    // Sills: metal outside, a white board inside.
    put('paintedSteel', -half - 40, -26, -55, g.width + 80, 26, deep + 55, 5);
    put('white', -half - 40, -30, deep + thick, g.width + 80, 30, o - deep - thick + 90, 8);
    if (curtains) curtainAt(st, house, g, base);
  } else {
    put('frame', -half, 0, 120, 70, g.height, 110, 6);
    put('frame', half - 70, 0, 120, 70, g.height, 110, 6);
    put('frame', -half, g.height - 70, 120, g.width, 70, 110, 6);
    put('steel', -half, 0, 90, g.width, 14, o - 90);
    put('accent', -half + 70, 10, 150, g.width - 140, g.height - 80, 60, 5);
    const inner = g.width - 140;
    for (const [k, h] of [[0.07, 0.38], [0.52, 0.4]] as const)
      for (const [m, more, out] of [['frame', 0, 0], ['accent', 45, 8]] as const)
        put(m, -half + 70 + inner * 0.14 + more, g.height * k + more, 140 - out, inner * 0.72 - 2 * more, g.height * h - 2 * more, 16, 8);
    put('brass', half - 150, g.height / 2 - 160, 118, 34, 320, 12, 5);
    put('brass', half - 142, g.height / 2 - 130, 88, 18, 260, 18, 8);
    if (!house.porch)
      for (let s = 0; s < ENTRY_STEPS.count; s++) {
        const [x, up, wide, deep] = [g.x - half - 250 - s * 150, base - 150 * (s + 1), g.width + 500 + s * 300, 700 + s * 300];
        st.box('concrete', x, up, d + o, wide, 124, deep);
        st.box('marble', x - 15, up + 124, d + o, wide + 30, 26, deep + 15, 6);
      }
    if (front !== 'milliy') {
      // A canopy over the door.
      put(front === 'klassik' ? 'trim' : 'paintedSteel', -half - 500, g.height + 150, -1100, g.width + 1000, 140, 1100, 8);
      put('soffit', -half - 480, g.height + 138, -1080, g.width + 960, 12, 1070);
    }
  }
  if (front === 'klassik' || front === 'gishtli') {
    const f = 130;
    for (const a of [-half - f, half]) put('trim', a, -(g.sill ? 26 : 0), -32, f, g.height + 26, 34, 4);
    put('trim', -half - f - 30, g.height, -50, g.width + 2 * f + 60, f, 52, 8);
    if (front === 'klassik') {
      put('trim', -half - f - 60, g.height + f, -85, g.width + 2 * f + 120, 45, 87, 8);
      put('trim', -90, g.height + 6, -72, 180, f - 6, 40, 8);
    }
    if (g.sill) put('trim', -half - f - 30, -26 - 70, -60, g.width + 2 * f + 60, 70, 62, 8);
  }
  if (front === 'milliy' && g.kind === 'window') {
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
  const inner = g.wall === 'janub' ? house.d - 110 : g.wall === 'sharq' ? house.w - 110 : 110;
  const way = g.wall === 'janub' || g.wall === 'sharq' ? -1 : 1;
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
    for (const [x, y, len, deep] of [
      [-o - 60, -o - 60, outerW + 120, 250],
      [-o - 60, d + o + 60 - 250, outerW + 120, 250],
      [-o - 60, -o + 190, 250, outerD - 380],
      [w + o + 60 - 250, -o + 190, 250, outerD - 380],
    ] as const) {
      st.box('roof', x, top, y, len, r.height - 40, deep);
      st.box('paintedSteel', x - 20, top + r.height - 40, y - 20, len + 40, 40, deep + 40, 6);
    }
    st.box('gravel', -o + 190, top, -o + 190, outerW - 380, 90, outerD - 380);
    return;
  }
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
      st.add(gable(outerD - 2, (r.height * outerD) / (outerD + 2 * e), o), 'wall', new Matrix4().makeRotationY(-Math.PI / 2).setPosition(x + o, top, -o + 1));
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
  const { w, d, outerW, outerD } = house;
  const front = house.input.front;
  st.box('plinth', -o - 40, -PLINTH - 100, -o - 40, outerW + 80, PLINTH + 70, outerD + 80);
  st.box('trim', -o - 70, -40, -o - 70, outerW + 140, 40, outerD + 140, 10);
  house.floors.forEach((floor: HouseFloor, i) => {
    const base = i * (ceiling + SLAB);
    const high = ceiling + SLAB;
    for (const [id, y] of [['shimol', -o], ['janub', d]] as const)
      wallPieces(floor.gaps.filter((g) => g.wall === id), -o, w + o, high, (a, b, len, h) => st.box('wall', a, base + b, y, len, h, o));
    for (const [id, x] of [['garb', -o], ['sharq', w]] as const)
      wallPieces(floor.gaps.filter((g) => g.wall === id), 0, d, high, (a, b, len, h) => st.box('wall', x, base + b, a, o, h, len));
    st.box('ceiling', 0, base + ceiling, 0, w, SLAB, d);
    if (i === 0) st.box('laminate', 0, -40, 0, w, 40, d);
    // Simple inner walls, so that one does not look through the house.
    for (const x of floor.walls.filter((k) => !k.outer)) {
      const t = x.thickness / 2;
      st.box('inner', Math.min(x.x1, x.x2) - (x.x1 === x.x2 ? t : 0), base, Math.min(x.y1, x.y2) - (x.y1 === x.y2 ? t : 0), Math.abs(x.x2 - x.x1) || 2 * t, ceiling, Math.abs(x.y2 - x.y1) || 2 * t);
    }
    for (const g of floor.gaps.filter((x) => x.kind !== 'door')) openingParts(st, house, g, base, true);
    if (i > 0 && front !== 'gishtli') {
      // A belt between the storeys.
      for (const [x, y, len, deep] of [[-o - 45, -o - 45, outerW + 90, 45], [-o - 45, d + o, outerW + 90, 45], [-o - 45, -o, 45, outerD], [w + o, -o, 45, outerD]] as const) st.box('trim', x, base - 170, y, len, 130, deep, 8);
    }
  });
  if (front === 'zamonaviy') {
    // Wooden cladding between the windows of the front.
    const windows = house.floors.flatMap((f, i) => f.gaps.filter((g) => g.wall === 'janub' && g.kind === 'window' && g.height > 1000).map((g) => ({ g, i })));
    const first = windows.at(-1);
    if (first) {
      const right = first.g.x + first.g.width / 2;
      for (let x = right + 60; x < Math.min(w + o - 60, right + 1500); x += 95) st.box('accent', x, first.i * (ceiling + SLAB) + first.g.sill - 20, d + o, 70, first.g.height + 40, 32, 5);
    }
  }
  if (front === 'klassik') {
    const top = wallTop(house);
    for (const x of [-o - 50, w + o - 250])
      for (const [y, deep] of [[d + o, 50], [-o - 50, 50]] as const) {
        st.box('trim', x, 0, y, 300, top - 60, deep, 6);
        st.box('trim', x - 40, top - 260, y - 20, 380, 90, deep + 40, 10);
        st.box('trim', x - 40, 0, y - 20, 380, 220, deep + 40, 10);
      }
    for (const [k, more] of [40, 80, 130].entries()) for (const [x, y, len, deep] of [[-o - more, -o - more, outerW + 2 * more, more], [-o - more, d + o, outerW + 2 * more, more], [-o - more, -o, more, outerD], [w + o, -o, more, outerD]] as const) st.box('trim', x, top - 200 + k * 60, y, len, 60, deep, 6);
  }
  veranda(st, house);
  roof(st, house);
}
