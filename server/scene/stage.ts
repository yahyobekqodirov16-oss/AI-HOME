/**
 * A scene for the renderer (render/draw.py): triangles by material, ready models, plants, the sun and a camera.
 * Everything is given in millimetres of the drawing; `at` turns them into metres of the plot.
 */
import {
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  Euler,
  ExtrudeGeometry,
  Float32BufferAttribute,
  LatheGeometry,
  Matrix3,
  Matrix4,
  Path,
  Shape,
  SphereGeometry,
  Vector2,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export interface Look {
  /** A photo from render/assets/tex; with a colour only its grain is used. */
  map?: string;
  color?: string;
  /** Metres that one repeat of the photo covers. */
  size?: number;
  turn?: boolean;
  rough?: number;
  metal?: number;
  shine?: number;
  roughK?: number;
  grain?: number;
  bump?: 0 | 1;
  /** false: the photo keeps its colours and only its middle becomes `color`. */
  plain?: boolean;
  kind?: 'glass' | 'mirror' | 'water' | 'sheer' | 'glow';
  power?: number;
}
export interface Model {
  name: string;
  node?: string;
  x: number;
  y: number;
  z: number;
  turn?: number;
  s?: number | [number, number, number];
}
export interface Plant {
  kind: string;
  x: number;
  y: number;
  z: number;
  turn?: number;
  seed?: number;
  s?: number;
  r?: number;
  h?: number;
  w?: number;
  d?: number;
  fine?: number;
}
export interface Camera {
  from: [number, number, number];
  to: [number, number, number];
  /** Degrees across the picture. */
  fov: number;
}
export interface SceneFile {
  w: number;
  h: number;
  spp: number;
  camera: Camera;
  materials: Record<string, Look>;
  meshes: { material: string; points: string; normals?: string; uv?: string }[];
  models: Model[];
  plants: Plant[];
  /** Lawns: x, z, width, depth in metres. */
  grass?: [number, number, number, number][];
  blades?: number;
  /** Towards the sun on the ground; without it the light is even. */
  sun?: [number, number];
  back?: string;
  light?: number;
  lamps?: { from: [number, number, number]; to: [number, number, number]; w: number; h: number; power: number; color?: string }[];
  exposure?: number;
  /** How bright the middle of the picture should be. */
  key?: number;
  /** White paper where nothing stands. */
  clear?: boolean;
  least?: number;
  most?: number;
  contrast?: number;
  colour?: number;
  depth?: number;
}
type Vec = [number, number, number];
/** Tenths of a millimetre as whole numbers, equal bytes side by side: it packs four times better than plain floats. */
function packed(list: number[], step: number): string {
  const whole = new Uint8Array(new Int32Array(list.map((x) => Math.round(x * step))).buffer);
  const n = list.length;
  const out = Buffer.alloc(n * 4);
  for (let b = 0; b < 4; b++) for (let i = 0; i < n; i++) out[b * n + i] = whole[i * 4 + b] ?? 0;
  return out.toString('base64');
}

export class Stage {
  private readonly parts = new Map<string, { points: number[]; normals: number[] | null }>();
  readonly models: Model[] = [];
  readonly plants: Plant[] = [];
  readonly grass: [number, number, number, number][] = [];
  /** From drawing millimetres to metres. */
  at = new Matrix4().makeScale(0.001, 0.001, 0.001);
  /** The turn that `at` holds, in degrees, for ready models. */
  turned = 0;
  constructor(readonly looks: Record<string, Look>) {}

  /** The same stage seen from a corner of its own: a room, a piece of furniture. */
  inside(x: number, up: number, y: number, turn: number, make: () => void): void {
    const [at, turned] = [this.at, this.turned];
    this.at = at
      .clone()
      .multiply(new Matrix4().makeTranslation(x, up, y))
      .multiply(new Matrix4().makeRotationY((-turn * Math.PI) / 180));
    this.turned = turned - turn;
    try {
      make();
    } finally {
      [this.at, this.turned] = [at, turned];
    }
  }
  world(x: number, up: number, y: number): Vec {
    const p = new Vector3(x, up, y).applyMatrix4(this.at);
    return [p.x, p.y, p.z];
  }
  add(geometry: BufferGeometry, material: string, own?: Matrix4, smooth = false): void {
    if (!this.looks[material]) throw new Error(`No material: ${material}`);
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    const m = own ? this.at.clone().multiply(own) : this.at;
    const pos = flat.getAttribute('position');
    const nor = smooth ? flat.getAttribute('normal') : null;
    const key = smooth ? `${material}~` : material;
    let part = this.parts.get(key);
    if (!part) this.parts.set(key, (part = { points: [], normals: smooth ? [] : null }));
    const v = new Vector3();
    const turn = new Matrix3().getNormalMatrix(m);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m);
      part.points.push(v.x, v.y, v.z);
      if (nor && part.normals) {
        v.fromBufferAttribute(nor, i).applyMatrix3(turn).normalize();
        part.normals.push(v.x, v.y, v.z);
      }
    }
    geometry.dispose();
  }
  /** A box by its corner on the plan and its size. */
  box(material: string, x: number, up: number, y: number, w: number, h: number, d: number, round = 0): void {
    if (w <= 0 || h <= 0 || d <= 0) return;
    // The grain of a standing board runs up.
    const look = this.looks[material];
    if (look?.turn && look.map?.startsWith('oak') && h > w && h > d) this.looks[(material = `${material}Up`)] = { ...look, turn: false };
    const r = Math.min(round, Math.min(w, h, d) * 0.49);
    const own = new Matrix4().makeTranslation(x + w / 2, up + h / 2, y + d / 2);
    if (r > 0.5) this.add(new RoundedBoxGeometry(w, h, d, 3, r), material, own, true);
    else this.add(new BoxGeometry(w, h, d), material, own);
  }
  /** A box by its middle, turned (radians). */
  tilted(material: string, middle: Vec, size: Vec, turn: Vec, round = 0): void {
    const own = new Matrix4().makeRotationFromEuler(new Euler(...turn)).setPosition(...middle);
    const r = Math.min(round, Math.min(...size) * 0.49);
    if (r > 0.5) this.add(new RoundedBoxGeometry(...size, 3, r), material, own, true);
    else this.add(new BoxGeometry(...size), material, own);
  }
  /** A round bar between two points. */
  rod(material: string, a: Vec, b: Vec, radius: number, end = radius, sides = 14): void {
    const [p, q] = [new Vector3(...a), new Vector3(...b)];
    const way = q.clone().sub(p);
    const long = way.length();
    const own = new Matrix4().lookAt(new Vector3(), way, Math.abs(way.y) > long * 0.99 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0));
    own.multiply(new Matrix4().makeRotationX(-Math.PI / 2)).setPosition(p.add(q).multiplyScalar(0.5));
    this.add(new CylinderGeometry(end, radius, long, sides), material, own, true);
  }
  /** A square bar between two points. */
  bar(material: string, a: Vec, b: Vec, w: number, h: number): void {
    const [p, q] = [new Vector3(...a), new Vector3(...b)];
    const way = q.clone().sub(p);
    const own = new Matrix4().lookAt(new Vector3(), way, Math.abs(way.y) > way.length() * 0.99 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0)).setPosition(p.clone().add(q).multiplyScalar(0.5));
    this.add(new BoxGeometry(w, h, way.length()), material, own);
  }
  ball(material: string, middle: Vec, size: Vec | number): void {
    const s = typeof size === 'number' ? ([size, size, size] as Vec) : size;
    this.add(new SphereGeometry(1, 24, 16), material, new Matrix4().makeScale(...s).setPosition(...middle), true);
  }
  /** Turned on a lathe: [radius, height] from the bottom up. */
  lathe(material: string, x: number, up: number, y: number, points: [number, number][], sides = 28, stretch: [number, number] = [1, 1]): void {
    const own = new Matrix4().makeScale(stretch[0], 1, stretch[1]).setPosition(x, up, y);
    this.add(new LatheGeometry(points.map(([r, h]) => new Vector2(r, h)), sides), material, own, true);
  }
  /** A flat outline pulled up from the ground: [x, y] of the plan. */
  slab(material: string, outline: readonly [number, number][], up: number, h: number, holes: readonly [number, number][][] = []): void {
    const flat = (list: readonly [number, number][]) => list.map(([x, y]) => new Vector2(x, -y));
    const shape = new Shape(flat(outline));
    for (const q of holes) shape.holes.push(new Path(flat(q)));
    const own = new Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, up, 0);
    this.add(new ExtrudeGeometry(shape, { depth: h, bevelEnabled: false }), material, own);
  }
  /** A side view [along, up] pulled out across; `own` puts it in place. */
  profile(material: string, points: [number, number][], wide: number, own?: Matrix4): void {
    this.add(new ExtrudeGeometry(new Shape(points.map(([x, y]) => new Vector2(x, y))), { depth: wide, bevelEnabled: false }), material, own);
  }
  /** Loose triangles: three points for each. */
  faces(material: string, points: Vec[], normals?: Vec[]): void {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(points.flat(), 3));
    if (normals) g.setAttribute('normal', new Float32BufferAttribute(normals.flat(), 3));
    this.add(g, material, undefined, Boolean(normals));
  }
  /** A sheet that waves: `height(u, v)` out of its plane. Used for curtains, cloth and water. */
  sheet(material: string, nu: number, nv: number, point: (u: number, v: number) => Vec): void {
    const g = new BufferGeometry();
    const pos: number[] = [];
    const index: number[] = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) pos.push(...point(i / nu, j / nv));
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const a = j * (nu + 1) + i;
        index.push(a, a + 1, a + nu + 2, a, a + nu + 2, a + nu + 1);
      }
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    this.add(g, material, undefined, true);
  }
  model(name: string, x: number, up: number, y: number, turn = 0, s: number | Vec = 1, node = ''): void {
    const [wx, wy, wz] = this.world(x, up, y);
    this.models.push({ name, ...(node && { node }), x: wx, y: wy, z: wz, turn: this.turned - turn, s });
  }
  plant(kind: string, x: number, up: number, y: number, more: Omit<Plant, 'kind' | 'x' | 'y' | 'z'> = {}): void {
    const [wx, wy, wz] = this.world(x, up, y);
    this.plants.push({ kind, x: wx, y: wy, z: wz, ...more, turn: this.turned + (more.turn ?? 0) });
  }
  /** The farthest points of everything that stands here, in metres: what a camera has to keep in the picture. */
  outline(): Vector3[] {
    const ways = [-1, 0, 1].flatMap((x) => [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((z) => new Vector3(x, y, z)))).filter((w) => w.lengthSq() > 0);
    const best = ways.map((w) => ({ x: w.x, y: w.y, z: w.z, far: -Infinity, at: [0, 0, 0] as Vec }));
    for (const { points } of this.parts.values())
      for (let i = 0; i < points.length; i += 3) {
        const [x, y, z] = [points[i] as number, points[i + 1] as number, points[i + 2] as number];
        for (const b of best) {
          const far = x * b.x + y * b.y + z * b.z;
          if (far > b.far) {
            b.far = far;
            b.at = [x, y, z];
          }
        }
      }
    return best.map((b) => new Vector3(...b.at));
  }
  lawn(x: number, y: number, w: number, d: number): void {
    const [a, b] = [this.world(x, 0, y), this.world(x + w, 0, y + d)];
    this.grass.push([Math.min(a[0], b[0]), Math.min(a[2], b[2]), Math.abs(b[0] - a[0]), Math.abs(b[2] - a[2])]);
  }
  shot(view: { w: number; h: number; spp: number; camera: Camera } & Partial<SceneFile>): SceneFile {
    const used = new Set([...this.parts.keys()].map((k) => k.replace('~', '')));
    return {
      materials: Object.fromEntries(Object.entries(this.looks).filter(([k]) => used.has(k))),
      meshes: [...this.parts].map(([key, p]) => ({ material: key.replace('~', ''), points: packed(p.points, 10_000), ...(p.normals && { normals: packed(p.normals, 1000) }) })),
      models: this.models,
      plants: this.plants,
      ...(this.grass.length && { grass: this.grass }),
      ...view,
    };
  }
}

/** Where a point of the scene lands in the picture, in shares of its width and height: numbers are written there. */
export function project(camera: Camera, w: number, h: number): (p: Vec) => [number, number] {
  const [from, to] = [new Vector3(...camera.from), new Vector3(...camera.to)];
  const way = to.clone().sub(from).normalize();
  const up = Math.abs(way.y) > 0.999 ? new Vector3(0, 0, -1) : new Vector3(0, 1, 0);
  const right = way.clone().cross(up).normalize();
  const top = right.clone().cross(way);
  const k = 1 / Math.tan((camera.fov * Math.PI) / 360);
  return (p) => {
    const q = new Vector3(...p).sub(from);
    const deep = q.dot(way);
    return [0.5 + (q.dot(right) / deep) * k * 0.5, 0.5 - (q.dot(top) / deep) * k * 0.5 * (w / h)];
  };
}
