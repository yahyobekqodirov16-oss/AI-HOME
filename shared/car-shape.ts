/**
 * A car drawn from its own lines: no maker's model, name or badge. Millimetres, the middle of the car on the ground is
 * zero, x to its left, y up, its nose looks to +z. The phone takes few points, the catalog many.
 */
export const CAR_BODIES = ['sedan', 'xetchbek', 'krossover', 'miniven'] as const;
export type CarBody = (typeof CAR_BODIES)[number];
export const CAR_COLOURS = ['oq', 'kumush', 'kulrang', 'qora', 'qizil', 'ko‘k'] as const;
export type CarColour = (typeof CAR_COLOURS)[number];
export const CAR_NAMES: Record<CarBody, string> = { sedan: 'Sedan', xetchbek: 'Xetchbek', krossover: 'Krossover', miniven: 'Miniven' };
export const CAR_PAINT: Record<CarColour, [name: string, color: string]> = {
  oq: ['Oq', '#eceeed'],
  kumush: ['Kumush', '#b4b9bc'],
  kulrang: ['Kulrang', '#5a6066'],
  qora: ['Qora', '#16181a'],
  qizil: ['Qizil', '#8f1d1f'],
  'ko‘k': ['Ko‘k', '#1f3f6d'],
};
export type CarPaint = 'body' | 'window' | 'black' | 'tyre' | 'rim' | 'lamp' | 'red' | 'plate';
export interface CarMesh {
  paint: CarPaint;
  /** Three points for each triangle and the way each of them looks. */
  points: number[];
  normals: number[];
}
type V = [number, number, number];
type Line = readonly (readonly [z: number, y: number])[];
interface Form {
  l: number;
  w: number;
  h: number;
  /** Axles from the middle, the wheel, the free height below. */
  axle: [front: number, rear: number];
  wheel: number;
  sill: number;
  /** The upper line of the body without its cabin, from the nose to the tail. */
  deck: Line;
  /** The line of the roof from the foot of the windscreen to the end of the back window. */
  roof: Line;
  /** Where the windscreen ends above, where the back window begins; pillars between the side windows. */
  screen: number;
  back: number;
  pillars: number[];
  /** Ends of the side windows below the roof. */
  windows: [number, number];
  /** Black strips over the wheels and below the doors. */
  clad?: true;
}
export const CAR_FORMS: Record<CarBody, Form> = {
  sedan: {
    l: 4520, w: 1790, h: 1455, axle: [1370, -1310], wheel: 322, sill: 190,
    deck: [[2260, 640], [2150, 725], [1900, 800], [1500, 868], [1050, 925], [600, 948], [-600, 972], [-1500, 1010], [-2000, 1015], [-2180, 985], [-2260, 890]],
    roof: [[1130, 905], [860, 1075], [560, 1255], [300, 1372], [60, 1428], [-250, 1455], [-650, 1446], [-950, 1405], [-1250, 1310], [-1560, 1155], [-1840, 1000]],
    screen: 250, back: -960, pillars: [-190, -1010], windows: [700, -1330],
  },
  xetchbek: {
    l: 3950, w: 1720, h: 1500, axle: [1230, -1240], wheel: 305, sill: 185,
    deck: [[1975, 650], [1880, 745], [1650, 830], [1300, 905], [950, 960], [500, 985], [-700, 1010], [-1500, 1030], [-1880, 1010], [-1975, 900]],
    roof: [[1080, 930], [820, 1110], [540, 1300], [310, 1418], [80, 1472], [-250, 1500], [-800, 1490], [-1250, 1450], [-1500, 1390], [-1700, 1230], [-1880, 1010]],
    screen: 270, back: -1430, pillars: [-230, -1010], windows: [680, -1400],
  },
  krossover: {
    l: 4460, w: 1850, h: 1660, axle: [1340, -1320], wheel: 358, sill: 235,
    deck: [[2230, 800], [2130, 905], [1900, 975], [1500, 1030], [1080, 1070], [600, 1090], [-700, 1115], [-1700, 1140], [-2130, 1110], [-2230, 960]],
    roof: [[1200, 1040], [940, 1225], [660, 1420], [420, 1560], [180, 1625], [-200, 1660], [-900, 1650], [-1450, 1605], [-1720, 1535], [-1930, 1350], [-2090, 1115]],
    screen: 370, back: -1650, pillars: [-190, -1060], windows: [790, -1640], clad: true,
  },
  miniven: {
    l: 4450, w: 1800, h: 1830, axle: [1420, -1330], wheel: 312, sill: 190,
    deck: [[2225, 700], [2160, 830], [2000, 930], [1780, 985], [1500, 1015], [900, 1035], [-1200, 1050], [-2080, 1050], [-2170, 1000], [-2225, 900]],
    roof: [[1830, 950], [1540, 1240], [1260, 1510], [1030, 1690], [780, 1780], [300, 1825], [-600, 1830], [-1600, 1810], [-1920, 1760], [-2060, 1500], [-2150, 1040]],
    screen: 990, back: -1900, pillars: [480, -560, -1500], windows: [1380, -1900],
  },
};

/** A smooth line through the points, without waves between them. */
function lineOf(points: Line): (z: number) => number {
  const p = [...points].sort((a, b) => a[0] - b[0]);
  const at = (i: number) => p[Math.max(0, Math.min(p.length - 1, i))] as readonly [number, number];
  const slope = (i: number) => {
    const [a, b, c] = [at(i - 1), at(i), at(i + 1)];
    const [k, m] = [(b[1] - a[1]) / (b[0] - a[0] || 1), (c[1] - b[1]) / (c[0] - b[0] || 1)];
    if (i <= 0) return m;
    if (i >= p.length - 1) return k;
    return k * m <= 0 ? 0 : (2 * k * m) / (k + m);
  };
  return (z) => {
    if (z <= at(0)[0]) return at(0)[1];
    if (z >= at(p.length)[0]) return at(p.length)[1];
    const i = p.findIndex((q, k) => z >= q[0] && z <= at(k + 1)[0]);
    const [a, b] = [at(i), at(i + 1)];
    const h = b[0] - a[0];
    const t = (z - a[0]) / h;
    return a[1] * (1 + 2 * t) * (1 - t) ** 2 + slope(i) * h * t * (1 - t) ** 2 + b[1] * t * t * (3 - 2 * t) + slope(i + 1) * h * t * t * (t - 1);
  };
}
const steps = (from: number, to: number, n: number) => Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);
const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const CORNER = 3;
/** Half of the width along the car, rounded at both ends. */
const halfWidth = (c: Form, z: number) => {
  const t = (Math.abs(z) - c.l * 0.4) / (c.l * 0.1);
  return (c.w / 2) * (t <= 0 ? 1 : Math.max(0, 1 - Math.min(1, t) ** CORNER) ** (1 / CORNER)) * (1 - 0.025 * smooth(c.l / 2 - 1300, c.l / 2, Math.abs(z)));
};
/** The car from above for the plan of the yard: its outline, then its glass. */
export function carOutline(kind: CarBody): { body: [number, number][]; glass: [number, number][][] } {
  const c = CAR_FORMS[kind];
  const one = steps(0, Math.PI, 28).map((a) => {
    const z = (Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.7 * c.l) / 2;
    return [halfWidth(c, z), z] as [number, number];
  });
  const pane = (z0: number, z1: number): [number, number][] => [[-c.w * 0.41, z0], [c.w * 0.41, z0], [c.w * 0.35, z1], [-c.w * 0.35, z1]];
  return { body: [...one, ...one.slice(1, -1).reverse().map(([x, z]): [number, number] => [-x, z])], glass: [pane(c.roof[0]![0] - 60, c.screen), pane(c.roof.at(-1)![0] + 40, c.back)] };
}

export function carMeshes(kind: CarBody, fine = 1): CarMesh[] {
  const c = CAR_FORMS[kind];
  const parts = new Map<CarPaint, CarMesh>();
  const n = (count: number) => Math.max(2, Math.round(count * fine));
  const triangle = (paint: CarPaint, p: V[], q: V[]) => {
    const part = parts.get(paint) ?? { paint, points: [], normals: [] };
    parts.set(paint, part);
    part.points.push(...p.flat());
    part.normals.push(...q.flat());
  };
  /** A net of points; `out` turns it so that it looks outwards; the paint may change from field to field. */
  const net = (rows: V[][], paint: CarPaint | ((row: number, col: number) => CarPaint | null), flip = false) => {
    const normals = rows.map((r) => r.map((): V => [0, 0, 0]));
    const cells: [number, number][][] = [];
    for (let i = 0; i + 1 < rows.length; i++)
      for (let j = 0; j + 1 < rows[i]!.length; j++) for (const t of [[[i, j], [i, j + 1], [i + 1, j + 1]], [[i, j], [i + 1, j + 1], [i + 1, j]]] as [number, number][][]) cells.push(flip ? [t[0]!, t[2]!, t[1]!] : t);
    const face = cells.map((t) => {
      const [a, b, d] = t.map(([i, j]) => rows[i]![j]!) as [V, V, V];
      const [u, v] = [b.map((x, k) => x - a[k]!), d.map((x, k) => x - a[k]!)] as [V, V];
      const f: V = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      for (const [i, j] of t) f.forEach((x, k) => (normals[i]![j]![k]! += x));
      return Math.hypot(...f);
    });
    // Points at one place share the way they look: at the nose and in the middle line.
    const same = new Map<string, V>();
    rows.forEach((r, i) => r.forEach((p, j) => {
      const key = p.map((x) => Math.round(x * 2)).join();
      const sum = same.get(key) ?? [0, 0, 0];
      normals[i]![j]!.forEach((x, k) => (sum[k]! += x));
      same.set(key, sum);
    }));
    const look = (i: number, j: number): V => {
      const s = same.get(rows[i]![j]!.map((x) => Math.round(x * 2)).join()) as V;
      const long = Math.hypot(...s) || 1;
      return [s[0] / long, s[1] / long, s[2] / long];
    };
    cells.forEach((t, k) => {
      if (face[k]! < 0.5) return;
      const [i, j] = t.reduce(([a, b], [x, y]) => [Math.min(a, x), Math.min(b, y)], [1e9, 1e9] as [number, number]);
      const p = typeof paint === 'string' ? paint : paint(i, j);
      if (p) triangle(p, t.map(([a, b]) => rows[a]![b]!), t.map(([a, b]) => look(a, b)));
    });
  };
  const box = (paint: CarPaint, x: number, y: number, z: number, w: number, h: number, d: number, turn = 0, middle: [number, number] = [0, 0]) => {
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    // Turned around the axle of a wheel: y and z go round, x stays.
    const place = ([a, b, e]: V): V => {
      const [py, pz] = [y + (b * h) / 2, z + (e * d) / 2];
      return [x + (a * w) / 2, middle[0] + py * cos - pz * sin, middle[1] + py * sin + pz * cos];
    };
    for (const [axis, s] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]] as const) {
      const corner = (a: number, b: number): V => {
        const q: V = [0, 0, 0];
        q[axis] = s;
        q[(axis + 1) % 3] = a * s;
        q[(axis + 2) % 3] = b;
        return place(q);
      };
      net([[corner(-1, -1), corner(-1, 1)], [corner(1, -1), corner(1, 1)]], paint, true);
    }
  };
  const ball = (paint: CarPaint, [x, y, z]: V, [a, b, d]: V) =>
    net(steps(0, Math.PI, n(8)).map((v) => steps(0, 2 * Math.PI, n(14)).map((u): V => [x + a * Math.sin(v) * Math.cos(u), y + b * Math.cos(v), z + d * Math.sin(v) * Math.sin(u)])), paint);

  const half = c.l / 2;
  const deck = lineOf(c.deck);
  const roof = lineOf(c.roof);
  const ROUND = c.l * 0.1;
  /** How far the ends step back above and below the bumper. */
  const back = (y: number) => 26 * smooth(560, 380, y) + 70 * smooth(520, 1050, y);
  const bent = (z: number, y: number) => z - Math.sign(z) * back(y) * smooth(half - 520, half, Math.abs(z));
  const plan = (z: number) => halfWidth(c, z);
  const swell = (y: number, top: number) => {
    const t = (y - c.sill) / (top - c.sill);
    return 0.945 + 0.055 * Math.sin(Math.PI * Math.min(1, Math.max(0, 0.12 + t * 0.72))) ** 0.8 - 0.008 * smooth(0.55, 0.62, t) + 0.006 * smooth(0.68, 0.72, t);
  };
  const SHOULDER = 75;
  const arch = c.wheel + 52;
  const below = (z: number) => {
    const from = Math.min(...c.axle.map((a) => Math.abs(z - a)));
    return from < arch ? c.wheel + Math.sqrt(arch ** 2 - from ** 2) : c.sill + 60 * smooth(half - 600, half, Math.abs(z));
  };
  // Along the car: close together over the wheels and at the rounded ends.
  const stations = [
    ...steps(0, Math.PI / 2, n(9)).flatMap((a) => [1, -1].map((s) => s * (half - ROUND + ROUND * Math.sin(a) ** (2 / CORNER)))),
    ...c.axle.flatMap((a) => [...steps(0, Math.PI, n(16)).map((t) => a + (arch - 0.5) * Math.cos(t)), a - arch - 0.5, a + arch + 0.5]),
    ...steps(c.axle[1] + arch + 2, c.axle[0] - arch - 2, n(12)),
  ].sort((a, b) => a - b).filter((z, i, all) => i === 0 || z - all[i - 1]! > 0.4);
  const section = (z: number): V[] => {
    const [low, top, wide] = [below(z), deck(z), plan(z)];
    const flat = top - SHOULDER;
    const list: [number, number][] = steps(0, 1, n(12)).map((v) => {
      const y = Math.min(low, flat) + (flat - Math.min(low, flat)) * v;
      return [wide * swell(y, top), y];
    });
    const edge = list.at(-1)![0];
    const r = Math.min(SHOULDER * 1.35, edge);
    for (const a of steps(0, Math.PI / 2, n(5)).slice(1)) list.push([edge - r + r * Math.cos(a), flat + SHOULDER * Math.sin(a)]);
    for (const k of steps(1, 0, n(5)).slice(1)) list.push([(edge - r) * k, top + 26 * (1 - k * k) * (edge / (c.w / 2))]);
    return list.map(([x, y]) => [x, y, bent(z, y)]);
  };
  const side = stations.map(section);
  const cladding = (i: number, j: number): CarPaint => {
    const y = side[i]![j]![1];
    const at = (stations[i]! + (stations[i + 1] ?? half)) / 2;
    if (Math.abs(at) > half - 260 && y < 330) return 'black';
    if (!c.clad) return 'body';
    return (Math.min(...c.axle.map((a) => Math.abs(at - a))) < arch && j < 2) || y < c.sill + 110 ? 'black' : 'body';
  };
  net(side, cladding);
  net(side.map((r) => r.map(([x, y, z]): V => [-x, y, z])), cladding, true);

  // The cabin: glass and painted pillars are fields of one skin, so they meet without gaps.
  const [foot, tail] = [c.roof[0]![0], c.roof.at(-1)![0]];
  const PILLAR = 45;
  const cuts = [foot, tail, c.screen, c.back, ...c.windows, ...c.pillars.flatMap((p) => [p - PILLAR, p + PILLAR])];
  const along = [...cuts, ...steps(foot, c.screen, n(9)), ...steps(c.screen, c.back, n(14)), ...steps(c.back, tail, n(9))].sort((a, b) => a - b).filter((z, i, all) => i === 0 || z - all[i - 1]! > 6 || cuts.includes(z));
  const [SIDE, BEND, TOP] = [n(6), n(5), n(6)];
  const cabin = along.map((z): V[] => {
    const base = deck(z) - 45;
    const top = Math.max(base + 1, roof(z));
    const high = top - base;
    const share = high / (c.h - 900);
    const wide = plan(z) * 0.9 - 6;
    const narrow = wide - 150 * Math.min(1.2, share);
    const r = Math.min(120, high * 0.45);
    const list: [number, number][] = steps(0, 1, SIDE).map((v) => [wide + (narrow + r * 0.25 - wide) * v, base + (high - r) * v]);
    const [x0, y0] = list.at(-1)!;
    for (const a of steps(0, Math.PI / 2, BEND).slice(1)) list.push([x0 - r * (1 - Math.cos(a)), y0 + r * 0.8 * Math.sin(a)]);
    const edge = list.at(-1)![0];
    for (const k of steps(1, 0, TOP).slice(1)) list.push([edge * k, y0 + r * 0.8 + r * 0.2 * (1 - k * k)]);
    const bow = 130 * smooth(c.screen - 500, foot, z) - 110 * smooth(c.back + 500, tail, z);
    return list.map(([x, y]) => [x, y, z + bow * (1 - (x / wide) ** 2)]);
  });
  const glazed = (i: number, j: number): CarPaint => {
    const z = (along[i]! + (along[i + 1] ?? foot)) / 2;
    if (j >= SIDE + 1) return z > c.screen || z < c.back ? (j >= SIDE + 2 ? 'window' : 'body') : 'body';
    if (j >= SIDE || z > c.windows[0] || z < c.windows[1]) return 'body';
    return c.pillars.some((p) => Math.abs(z - p) < PILLAR) ? 'black' : 'window';
  };
  net(cabin, glazed);
  net(cabin.map((r) => r.map(([x, y, z]): V => [-x, y, z])), glazed, true);

  /** A thin plate on the rounded nose or tail: `u` goes across from -1 to 1. */
  const onEnd = (s: 1 | -1, paint: CarPaint, [u0, u1]: [number, number], low: (u: number) => number, high: (u: number) => number, out = 7, nu = 10) => {
    const rows = steps(u0, u1, n(nu)).map((u) => {
      const a = (Math.abs(u) * Math.PI) / 2;
      const z0 = half - ROUND + ROUND * Math.cos(a) ** (2 / CORNER);
      return steps(low(u), high(u), n(3)).map((y): V => [Math.sign(u) * ((c.w / 2) * 0.975 * swell(y, deck(s * z0)) * Math.sin(a) ** (2 / CORNER) + out * Math.sin(a)), y, s * (z0 - back(y) * smooth(half - 520, half, z0) + out * Math.cos(a))]);
    });
    net(rows, paint, s < 0);
  };
  /** A narrow strip on the side of the car through the points [z, y]. */
  const onSide = (paint: CarPaint, z0: number, z1: number, y0: number, y1: number, out: number) => {
    for (const s of [1, -1]) {
      const at = (z: number, y: number): V => [s * (plan(z) * swell(y, deck(z)) + out), y, bent(z, y)];
      net(steps(z0, z1, z1 - z0 > 60 ? n(8) : 1).map((z) => steps(y0, y1, y1 - y0 > 60 ? n(8) : 1).map((y) => at(z, y))), paint, s < 0);
    }
  };
  const nose = deck(half - 30);
  const lampY = nose - 95;
  for (const s of [1, -1] as const) {
    const wide = (a: number, b: number): [number, number] => (s > 0 ? [a, b] : [-b, -a]);
    const t = (u: number) => (Math.abs(u) - 0.3) / 0.62;
    onEnd(1, 'black', wide(0.3, 0.93), (u) => lampY - 62 + 34 * t(u), (u) => lampY + 44 + 36 * t(u), 5);
    onEnd(1, 'lamp', wide(0.34, 0.9), (u) => lampY - 46 + 34 * t(u), (u) => lampY + 30 + 36 * t(u), 9);
    onEnd(1, 'lamp', wide(0.52, 0.66), () => 385, () => 425, 7);
    const rear = deck(-half + 60) - 150;
    onEnd(-1, 'red', wide(0.34, 0.94), (u) => rear - 66 + 20 * t(u), (u) => rear + 64 + 22 * t(u), 7);
    onEnd(-1, 'lamp', wide(0.42, 0.6), () => rear - 8, () => rear + 14, 11);
  }
  onEnd(1, 'black', [-0.27, 0.27], () => lampY - 74, () => lampY + 34, 6);
  for (const y of [lampY - 48, lampY - 18, lampY + 12]) onEnd(1, 'rim', [-0.26, 0.26], () => y - 4, () => y + 4, 11);
  onEnd(1, 'black', [-0.4, 0.4], () => 290, () => 420, 5);
  for (const s of [1, -1] as const) onEnd(s, 'plate', [-0.1, 0.1], () => (s > 0 ? 440 : 560), () => (s > 0 ? 552 : 672), 12, 4);

  // Doors, handles, mirrors.
  const seams = [c.windows[0] - 40, ...c.pillars.slice(0, 2)];
  for (const z of seams) onSide('black', z - 4, z + 4, Math.max(below(z), c.sill + 60) + 10, deck(z) - SHOULDER + 5, 1.5);
  for (const z of seams.slice(1)) onSide('rim', z + 40, z + 200, deck(z) - 165, deck(z) - 140, 16);
  // Black lips over the wheels of the high car.
  if (c.clad)
    for (const a of c.axle)
      for (const s of [1, -1])
        net(steps(0, Math.PI, n(24)).map((t) => [arch - 6, arch + 52].map((r): V => {
          const [y, z] = [c.wheel + r * Math.sin(t), a + r * Math.cos(t)];
          return [s * (plan(z) * swell(y, deck(z)) + 9), y, z];
        })), 'black', s < 0);
  const mirrorZ = c.windows[0] - 60;
  for (const s of [1, -1]) {
    ball('body', [s * (c.w / 2 + 75), deck(mirrorZ) + 85, mirrorZ], [105, 72, 60]);
    box('black', s * (c.w / 2 - 20), deck(mirrorZ) + 30, mirrorZ, 130, 26, 60);
  }

  // Wheels in dark wells.
  box('black', 0, c.sill + 60, 0, c.w * 0.62, 150, c.l * 0.86);
  for (const a of c.axle)
    for (const s of [1, -1]) {
      const face = c.w / 2 - 28;
      const ring = (r: number, x: number) => (t: number): V => [s * x, c.wheel + r * Math.sin(t), a + r * Math.cos(t)];
      const turn = (paint: CarPaint, line: [r: number, x: number][], from = 0, to = 2 * Math.PI, flip = false) =>
        net(steps(from, to, n(26)).map((t) => line.map(([r, x]) => ring(r, x)(t))), paint, flip === s < 0);
      turn('black', [[arch - 2, face - 330], [arch - 2, face - 4]], -0.3, Math.PI + 0.3, true);
      turn('black', [[0, face - 330], [arch, face - 330]], -0.6, Math.PI + 0.6);
      const R = c.wheel;
      turn('tyre', [[R * 0.66, face - 14], [R * 0.74, face], [R * 0.93, face - 4], [R * 0.985, face - 22], [R, face - 45], [R, face - 165], [R * 0.95, face - 200]], 0, 2 * Math.PI, true);
      turn('rim', [[R * 0.6, face - 40], [R * 0.655, face - 8], [R * 0.69, face - 12]], 0, 2 * Math.PI, true);
      turn('black', [[0, face - 75], [R * 0.64, face - 75]], 0, 2 * Math.PI, true);
      for (let k = 0; k < 5; k++) for (const more of [-0.13, 0.13]) box('rim', s * (face - 34), R * 0.36, 0, 26, R * 0.56, 34, (k * 2 * Math.PI) / 5 + more, [R, a]);
      turn('rim', [[0, face - 14], [R * 0.13, face - 16], [R * 0.17, face - 40]], 0, 2 * Math.PI, true);
    }
  return [...parts.values()];
}
