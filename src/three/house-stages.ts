/** The building site in 3D, stage by stage, from the same house and the same sizes as the drawings, with the main numbers on it. */
import {
  BoxGeometry,
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  type MeshStandardMaterial,
  Quaternion,
  type Texture,
  Vector3,
} from 'three';
import { columns, metres, placeOnPlot, sizeText } from '../../shared/drawing.js';
import { PLINTH, SLAB, WALL, type House, type HouseFloor, type HouseGap } from '../../shared/house-maker.js';
import { bodies, faces as outerFaces, outerWalls, parapet, wings } from '../../shared/house-shape.js';
import {
  BASE,
  FLAT,
  LINTEL,
  PLATE,
  TIMBER,
  carriers,
  cores,
  battenOf,
  battenWords,
  flatRoof,
  padWidth,
  pitchedRoof,
  trenchWidth,
} from '../../shared/house-stages.js';
import { cutOut, type Rect4 } from '../../shared/yard.js';
import { type StagePicture } from '../../shared/stage-pictures.js';
import { brickTexture, grainTexture, matte, realSize } from './surfaces.js';

type Point = [x: number, up: number, y: number];
interface Mark {
  text: string;
  from: Point;
  /** With an end it is a size line, without one a name at a point. */
  to?: Point;
  /** What the size line measures. */
  near?: [Point, Point];
  /** Where the words stand, when not on the place itself. */
  at?: Point;
}
interface Site {
  group: Group;
  /** Sizes for the picture from straight above: only there they are not slanted. */
  marks: Mark[];
  way: [number, number, number];
}
const m = (mm: number) => mm / 1000;
const o = WALL.outer;
/** A label of two lines. */
const LINE = '\n';
const PAINT = {
  concrete: '#bdb9ae',
  fresh: '#a5a199',
  steel: '#a8402f',
  soil: '#a98c63',
  dug: '#8b6f49',
  sand: '#d9c78f',
  grass: '#a9b68a',
  wood: '#cf9f5f',
  floor: '#d6d2c8',
  dark: '#3b3d3f',
  wool: '#e9dc93',
  brick: '#c98468',
} as const;
type Paint = keyof typeof PAINT;

class Builder {
  readonly group = new Group();
  private readonly paints = new Map<Paint, MeshStandardMaterial>();
  constructor(
    private readonly house: House,
    private readonly maps: Record<'brick' | 'fine' | 'rough' | 'grass', Texture>,
  ) {}
  /** From the plan to the scene: metres, the yard at zero, the street towards the camera. */
  at([x, up, y]: Point): Vector3 {
    return new Vector3(m(x - this.house.w / 2), m(up), m(y - this.house.d / 2));
  }
  paint(name: Paint): MeshStandardMaterial {
    const known = this.paints.get(name);
    if (known) return known;
    const map = name === 'brick' ? this.maps.brick : name === 'grass' ? this.maps.grass : ['soil', 'dug', 'sand', 'wool'].includes(name) ? this.maps.rough : ['concrete', 'fresh', 'floor'].includes(name) ? this.maps.fine : undefined;
    const made = matte(name === 'brick' ? '#ffffff' : PAINT[name], map, 0.92);
    this.paints.set(name, made);
    return made;
  }
  /** A box by its corner and size on the plan; `up` is above the yard. */
  box(x: number, up: number, y: number, w: number, h: number, d: number, paint: Paint): void {
    if (w <= 0 || h <= 0 || d <= 0) return;
    const geometry = new BoxGeometry(m(w), m(h), m(d));
    const mesh = new Mesh(geometry, this.paint(paint));
    mesh.position.copy(this.at([x + w / 2, up + h / 2, y + d / 2]));
    // Bricks and grain keep their real size on every wall.
    if (paint === 'brick') realSize(geometry, mesh.position, 0.52, 0.3, m(PLINTH));
    else realSize(geometry, mesh.position, paint === 'grass' ? 2.2 : 1.4);
    mesh.castShadow = mesh.receiveShadow = true;
    this.group.add(mesh);
  }
  /** Straight pieces of timber or steel between points. */
  bars(list: [Point, Point][], w: number, h: number, paint: Paint): void {
    if (!list.length) return;
    const mesh = new InstancedMesh(new BoxGeometry(1, 1, 1), this.paint(paint), list.length);
    const matrix = new Matrix4();
    list.forEach(([a, b], i) => {
      const [p, q] = [this.at(a), this.at(b)];
      const way = q.clone().sub(p);
      const length = way.length();
      way.normalize();
      // The high side of the piece stays upright.
      const side = Math.abs(way.y) > 0.999 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0).cross(way).normalize();
      const top = way.clone().cross(side).normalize();
      const turn = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(side, top, way));
      matrix.compose(p.add(q).multiplyScalar(0.5), turn, new Vector3(m(w), m(h), length));
      mesh.setMatrixAt(i, matrix);
    });
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    this.group.add(mesh);
  }
  faces(points: Point[], paint: Paint): void {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(points.flatMap((p) => this.at(p).toArray()), 3));
    geometry.computeVertexNormals();
    this.group.add(new Mesh(geometry, this.paint(paint)));
  }
}

const range = (from: number, to: number, step: number) => {
  const count = Math.max(1, Math.round((to - from) / step));
  return Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count);
};
/** Strips along the walls that carry, as boxes: [x, y, w, d]. */
function strips(house: House, outer: number, middle: number): [number, number, number, number][] {
  const h = outer / 2;
  const all = outerWalls(house);
  const front = house.ring ? 'old1' : 'janub';
  const street = all.filter((x) => x.id === front);
  const flat = all.filter((x) => x.y1 === x.y2 && x.id !== front);
  const upright = all.filter((x) => x.x1 === x.x2);
  return [
    // The strip along the street is always the second one: a part of it is shown open.
    ...[...flat.slice(0, 1), ...street, ...flat.slice(1)].map((x): [number, number, number, number] => [x.x1 - h, x.y1 - h, x.x2 - x.x1 + outer, outer]),
    ...upright.map((x): [number, number, number, number] => [x.x1 - h, x.y1 + h, outer, x.y2 - x.y1 - outer]),
    ...carriers(house).uprights.map((x): [number, number, number, number] => [x.x - middle / 2, x.y1 + h, middle, x.y2 - x.y1 - outer]),
    ...carriers(house).spans.map((x): [number, number, number, number] => [x.x1 + h, x.y - middle / 2, x.x2 - x.x1 - outer, middle]),
  ];
}
/** The ground between strips of this width: [x, y, w, d]. */
function between(house: House, outer: number, middle: number): [number, number, number, number][] {
  const h = outer / 2;
  const { lines, spans, uprights } = carriers(house);
  if (house.ring) {
    const walls: Rect4[] = [...spans.map((s): Rect4 => [s.x1, s.y - middle / 2, s.x2 - s.x1, middle]), ...uprights.map((s): Rect4 => [s.x - middle / 2, s.y1, middle, s.y2 - s.y1])];
    return bodies(house, -(o + outer) / 2).flatMap((q) => cutOut([q.x, q.y, q.w, q.d], walls)).map(([x, y, w, d]): [number, number, number, number] => [x, y, w, d]);
  }
  const edges = [-o / 2 + h, ...lines.flatMap((y) => [y - middle / 2, y + middle / 2]), house.d + o / 2 - h];
  return Array.from({ length: edges.length / 2 }, (_, i) => [edges[2 * i]!, edges[2 * i + 1]!] as const).flatMap(([a, z], i) =>
    (i === 0 ? wings(house) : [[-o, house.w + o] as const]).map(([x1, x2]): [number, number, number, number] => [x1 + o / 2 + h, a, x2 - x1 - o - outer, z - a]),
  );
}
const HOLE = 900;
/** Ground left around the pit in the picture. */
const ROUND = 1500;
/** The earth around a pit and between trenches. */
function earth(b: Builder, house: House, edge: number, level: number, around = ROUND): void {
  const [x0, x1, y0, y1] = [-o / 2 - edge / 2, house.w + o / 2 + edge / 2, -o / 2 - edge / 2, house.d + o / 2 + edge / 2];
  const deep = BASE.depth;
  const below = house.porch;
  // Under every column of the veranda a hole of its own.
  const holes = columns(house).map((x): Rect4 => [x - HOLE / 2, house.d + o + house.porch - 200 - HOLE / 2, HOLE, HOLE]);
  for (const [x, y, w, d] of holes) b.box(x, -deep - 300, y, w, 300, d, 'dug');
  for (const [x, y, w, d] of [
    [x0 - around, y0 - around, x1 - x0 + 2 * around, around],
    ...cutOut([x0 - around, y1, x1 - x0 + 2 * around, around + below], holes),
    [x0 - around, y0, around, y1 - y0],
    [x1, y0, around, y1 - y0],
  ] as const)
    b.box(x, -deep - 300, y, w, deep + 300 + level, d, 'soil');
  // The free place of the notch was not dug either.
  const g = (edge - o) / 2;
  if (house.ring) for (const [x, y, w, d] of cutOut([x0, y0, x1 - x0, y1 - y0], bodies(house, g).map((q): Rect4 => [q.x, q.y, q.w, q.d]))) b.box(x, -deep - 300, y, w, deep + 300 + level, d, 'soil');
  else for (const n of house.notches) {
    const [a, z] = [n.x1 > -o ? n.x1 + g : x0, n.x2 < house.w + o ? n.x2 - g : x1];
    b.box(a, -deep - 300, y0, z - a, deep + 300 + level, n.y2 - g - y0, 'soil');
  }
}

function walls(b: Builder, house: House, index: number): void {
  const { ceiling } = house.tall;
  const floor = house.floors[index] as HouseFloor;
  const base = PLINTH + index * (ceiling + SLAB);
  for (const w of floor.walls) {
    const upright = w.x1 === w.x2;
    const t = w.thickness;
    // The side walls stand between the front and the back wall.
    const [from, to] = upright ? [Math.min(w.y1, w.y2) + (w.outer ? o / 2 : 0), Math.max(w.y1, w.y2) - (w.outer ? o / 2 : 0)] : [w.x1 - (w.outer ? o / 2 : 0), w.x2 + (w.outer ? o / 2 : 0)];
    const middle = upright ? w.x1 : w.y1;
    const put = (a: number, up: number, len: number, h: number, paint: Paint, more = 0) =>
      upright ? b.box(middle - t / 2 - more, base + up, a, t + 2 * more, h, len, paint) : b.box(a, base + up, middle - t / 2 - more, len, h, t + 2 * more, paint);
    let at = from;
    const gaps = floor.gaps.filter((g) => g.wall === w.id).sort((p, q) => (upright ? p.y - q.y : p.x - q.x));
    for (const g of gaps) {
      const start = (upright ? g.y : g.x) - g.width / 2;
      const head = g.sill + g.height;
      put(at, 0, start - at, ceiling, 'brick');
      put(start, 0, g.width, g.sill, 'brick');
      put(start, head + LINTEL.height, g.width, ceiling - head - LINTEL.height, 'brick');
      const embed = g.width > 1500 ? 350 : 250;
      put(start - embed, head, g.width + 2 * embed, LINTEL.height, 'concrete', 6);
      at = start + g.width;
    }
    put(at, 0, to - at, ceiling, 'brick');
  }
  for (const c of cores(house)) b.box(c.x - c.w / 2 - 8, base, c.y - c.d / 2 - 8, c.w + 16, ceiling + 4, c.d + 16, 'concrete');
}
function base(b: Builder, house: House): void {
  for (const q of bodies(house)) b.box(q.x, 0, q.y, q.w, PLINTH, q.d, 'concrete');
  for (const q of bodies(house, -o)) b.box(q.x, PLINTH, q.y, q.w, 4, q.d, 'floor');
  if (house.porch) b.box(-o, 0, house.d + o, house.outerW, PLINTH, house.porch, 'concrete');
}
/** What lies between the walls that carry, in a house of a free outline; first the largest by the street. */
const fields = (house: House) => between(house, o, WALL.middle).sort((p, q) => Number(q[1] + q[3] > house.d - 1) - Number(p[1] + p[3] > house.d - 1) || q[2] * q[3] - p[2] * p[3]);
/** Belt and slab over a storey. `open`: the front part still shows its steel. */
function plate(b: Builder, house: House, index: number, open = false): void {
  const { ceiling } = house.tall;
  const up = PLINTH + index * (ceiling + SLAB) + ceiling;
  for (const [x, y, w, d] of strips(house, o, WALL.middle)) b.box(x, up, y, w, SLAB, d, 'fresh');
  const { lines } = carriers(house);
  const edges = [0, ...lines.flatMap((y) => [y - WALL.middle / 2, y + WALL.middle / 2]), house.d];
  const stairs = index + 1 < house.floors.length ? (house.floors[index] as HouseFloor).rooms.find((r) => r.use === 'stairs') : undefined;
  if (house.ring) {
    const hole = stairs ? [[stairs.x, stairs.y, stairs.w, stairs.d] as Rect4] : [];
    for (const [i, q] of fields(house).entries()) {
      const [a, z] = [q[1], q[1] + q[3]];
      if (open && i === 0) b.bars([...range(q[0] + 60, q[0] + q[2] - 60, 200).map((x): [Point, Point] => [[x, up + 30, a], [x, up + 30, z]]), ...range(a + 60, z - 60, 200).map((y): [Point, Point] => [[q[0], up + 40, y], [q[0] + q[2], up + 40, y]])], 22, 22, 'steel');
      else for (const [x, y, w, d] of cutOut(q, hole)) b.box(x, up, y, w, PLATE.thickness, d, 'concrete');
    }
    return;
  }
  for (let i = 0; i < edges.length; i += 2) {
    const [a, z] = [edges[i] as number, edges[i + 1] as number];
    if (open && i === edges.length - 2) {
      b.bars([...range(60, house.w - 60, 200).map((x): [Point, Point] => [[x, up + 30, a], [x, up + 30, z]]), ...range(a + 60, z - 60, 200).map((y): [Point, Point] => [[0, up + 40, y], [house.w, up + 40, y]])], 22, 22, 'steel');
      continue;
    }
    for (const [from, to] of i === 0 ? wings(house).map(([p, q]) => [p + o, q - o] as const) : [[0, house.w] as const])
      if (stairs && stairs.y >= a && stairs.y < z && stairs.x >= from && stairs.x < to) {
        b.box(from, up, a, stairs.x - from, PLATE.thickness, z - a, 'concrete');
        b.box(stairs.x + stairs.w, up, a, to - stairs.x - stairs.w, PLATE.thickness, z - a, 'concrete');
      } else b.box(from, up, a, to - from, PLATE.thickness, z - a, 'concrete');
  }
}

/** Distances one after another along the front (`x`) or along a side (`y`), written on a line `off` away from the house. */
function chain(way: 'x' | 'y', points: number[], line: number, up: number, near: number): Mark[] {
  const list = [...new Set(points.map(Math.round))].sort((p, q) => p - q);
  const at = (p: number, q: number): Point => (way === 'x' ? [p, up, q] : [q, up, p]);
  return list.slice(1).map((p, i): Mark => {
    const from = list[i] as number;
    const long = p - from;
    return { text: long < 1000 ? `${long} mm` : `${metres(long)} m`, from: at(from, line), to: at(p, line), near: [at(from, near), at(p, near)] };
  });
}
/** The house outside: its width along the street, its depth and the veranda, and both together. */
function outside(house: House, up: number, off = 0): Mark[] {
  const [left, right, back, front] = [-o, house.w + o, -o, house.d + o];
  const end = front + house.porch;
  return [
    ...chain('x', [left, right], end + 900 + off, up, end),
    ...chain('y', [back, front, end], right + 900 + off, up, right),
    ...(house.porch ? chain('y', [back, end], right + 3100 + off, up, right) : []),
  ];
}

function make(b: Builder, house: House, id: StagePicture): Site {
  const { ceiling } = house.tall;
  const { group } = b;
  const { Lx, Ly, lines, diagonal } = carriers(house);
  const [x0, x1, y0, y1] = [-o / 2, house.w + o / 2, -o / 2, house.d + o / 2];
  const site = (marks: Mark[], way: Site['way']): Site => ({ group, marks, way });
  const last = house.floors.length - 1;
  const top = PLINTH + house.floors.length * (ceiling + SLAB);

  if (id === 'yer') {
    const p = placeOnPlot(house);
    // The house stands sideways on some plots; the site is shown from the side of its front.
    const [W, D, x, y] = house.sideways ? [p.D, p.W, p.back, p.right] : [p.W, p.D, p.x, p.back];
    const [left, back] = [-o - x, -o - y];
    b.box(left, -400, back, W, 400, D, 'grass');
    b.box(-o - 1000, 0, -o - 1000, house.outerW + 2000, 12, house.outerD + house.porch + 2000, 'soil');
    const rope = 500;
    const ends: [Point, Point][] = [
      ...[y0, y1, ...lines].map((yy): [Point, Point] => [[x0 - 700, rope, yy], [x1 + 700, rope, yy]]),
      ...[x0, x1, ...carriers(house).uprights.map((s) => s.x)].map((xx): [Point, Point] => [[xx, rope, y0 - 700], [xx, rope, y1 + 700]]),
      ...outerWalls(house).filter((l) => (house.ring ? l.x1 === l.x2 && l.x1 !== x0 && l.x1 !== x1 : /-(chap|ong)$/.test(l.id))).map((l): [Point, Point] => [[l.x1, rope, y0 - 700], [l.x1, rope, l.y2 + 700]]),
    ];
    b.bars(ends, 40, 40, 'steel');
    b.bars([[[x0, rope, y0], [x1, rope, y1]], [[x1, rope, y0], [x0, rope, y1]]], 24, 24, 'dark');
    b.bars(ends.flat().map(([px, , py]): [Point, Point] => [[px, 0, py], [px, 700, py]]), 90, 90, 'wood');
    const [near, wide] = [back + D, left + W];
    return site(
      [
        ...chain('x', [left, -o, house.w + o, wide], near + 900, 0, near),
        ...chain('x', [left, wide], near + 2900, 0, near),
        ...chain('y', [back, -o, house.d + o, house.d + o + house.porch, near], wide + 900, 0, wide),
        ...chain('y', [back, near], wide + 5200, 0, wide),
        { text: `O‘q ${metres(Lx)} m`, from: [(x0 + x1) / 2, rope, y1] },
        { text: `O‘q ${metres(Ly)} m`, from: [x1, rope, (y0 + y1) / 2] },
        { text: `Ikkala diagonal ${metres(diagonal, 3)} m`, from: [(x0 + x1) / 2, rope, (y0 + y1) / 2] },
        ...(house.porch ? [{ text: 'Ayvon', from: [house.w * 0.5, 12, house.d + o + house.porch / 2] as Point }] : []),
      ],
      [0.4, 0.95, 1],
    );
  }
  if (id === 'qazish' || id === 'poydevor') {
    const tw = trenchWidth(house);
    const pw = padWidth(house);
    earth(b, house, tw, -BASE.topsoil);
    b.box(x0 - tw / 2, -BASE.depth - 300, y0 - tw / 2, Lx + tw, 300, Ly + tw, 'dug');
    const holes = columns(house).map((x) => [x, house.d + o + house.porch - 200] as const);
    // The ground between the trenches stays.
    for (const [x, y, w, d] of between(house, tw, tw)) b.box(x, -BASE.depth, y, w, BASE.depth - BASE.topsoil, d, 'soil');
    if (id === 'qazish') {
      for (const [x, y, w, d] of strips(house, tw, tw)) b.box(x, -BASE.depth, y, w, BASE.bedding, d, 'sand');
      const h = tw / 2;
      const [front, right] = [y1 + tw / 2 + ROUND + house.porch, x1 + tw / 2 + ROUND];
      return site(
        [
          ...chain('x', [x0 - h, x0 + h, x1 - h, x1 + h], front + 500, -BASE.topsoil, y1 + h),
          ...chain('x', [x0 - h, x1 + h], front + 1900, -BASE.topsoil, y1 + h),
          ...chain('y', [y0 - h, y0 + h, ...lines.flatMap((y) => [y - h, y + h]), y1 - h, y1 + h], right + 500, -BASE.topsoil, x1 + h),
          ...chain('y', [y0 - h, y1 + h], right + 2900, -BASE.topsoil, x1 + h),
          ...between(house, tw, tw).map(([x, y, w, d]): Mark => ({ text: 'Qazilmaydi', from: [x + w / 2, -BASE.topsoil, y + d / 2] })),
        ],
        [0.35, 1.05, 1],
      );
    }
    const padTop = -BASE.depth + BASE.bedding + BASE.padHeight;
    const stem = PLINTH - padTop;
    b.box(x0 - tw / 2, -BASE.depth, y0 - tw / 2, Lx + tw, 40, Ly + tw, 'sand');
    for (const [x, y, w, d] of strips(house, pw, pw)) b.box(x, padTop - BASE.padHeight, y, w, BASE.padHeight, d, 'concrete');
    // The right half of the front strip is shown before concrete, with its steel.
    const street = house.ring ? outerWalls(house).find((l) => l.id === 'old1') : undefined;
    const [s0, s1] = street ? [street.x1, street.x2] : [x0, x1];
    const cut = street ? s0 + (s1 - s0) * 0.55 : house.w * 0.55;
    strips(house, BASE.stemOuter, BASE.stemMiddle).forEach(([x, y, w, d], i) => b.box(x, padTop, y, i === 1 ? cut - x : w, stem, d, 'fresh'));
    const inner = BASE.stemOuter / 2 - 50;
    const [low, high] = [padTop + 60, PLINTH - 60];
    b.bars([-inner, inner].flatMap((s) => [low, high].map((up): [Point, Point] => [[cut - 300, up, y1 + s], [s1 + 100, up, y1 + s]])), 34, 34, 'steel');
    b.bars(
      range(cut + 100, s1, 300).flatMap((x): [Point, Point][] => [
        [[x, low, y1 - inner], [x, high, y1 - inner]],
        [[x, low, y1 + inner], [x, high, y1 + inner]],
        [[x, low, y1 - inner], [x, low, y1 + inner]],
        [[x, high, y1 - inner], [x, high, y1 + inner]],
      ]),
      24,
      24,
      'steel',
    );
    for (const [x, y] of holes) {
      b.box(x - 300, padTop - BASE.padHeight, y - 300, 600, BASE.padHeight, 600, 'concrete');
      b.box(x - 150, padTop, y - 150, 300, stem, 300, 'fresh');
    }
    const [h, k] = [BASE.stemOuter / 2, BASE.stemMiddle / 2];
    const [front, right] = [y1 + tw / 2 + ROUND + house.porch, x1 + tw / 2 + ROUND];
    return site(
      [
        ...chain('x', [x0 - h, x0 + h, x1 - h, x1 + h], front + 500, PLINTH, y1 + h),
        ...chain('x', [x0 - h, x1 + h], front + 1900, PLINTH, y1 + h),
        ...chain('y', [y0 - h, y0 + h, ...lines.flatMap((y) => [y - k, y + k]), y1 - h, y1 + h], right + 500, PLINTH, x1 + h),
        ...chain('y', [y0 - h, y1 + h], right + 2900, PLINTH, x1 + h),
        { text: 'Bu yerda temir ko‘rinib turibdi', from: [(cut + s1) / 2, PLINTH, y1], at: [(cut + s1) / 2 - 1800, PLINTH, y1 - 2000] },
      ],
      [0.35, 0.85, 1],
    );
  }
  // From here the ground is level again.
  b.box(-o - 1300, -300, -o - 1300, house.outerW + 2600, 300, house.outerD + house.porch + 2600, 'grass');
  base(b, house);
  if (id === 'devor1' || id === 'devor2') {
    const index = id === 'devor1' ? 0 : 1;
    for (let i = 0; i <= index; i++) walls(b, house, i);
    for (let i = 0; i < index; i++) plate(b, house, i);
    const low = PLINTH + index * (ceiling + SLAB);
    const floor = house.floors[index] as HouseFloor;
    const high = low + ceiling;
    const [front, right] = [house.d + o + house.porch, house.w + o];
    const holes = (wall: string) => floor.gaps.filter((x: HouseGap) => x.wall === wall).flatMap((x: HouseGap) => (x.vertical ? [x.y - x.width / 2, x.y + x.width / 2] : [x.x - x.width / 2, x.x + x.width / 2]));
    const wallsOn = (side: string) => outerFaces(house).filter((f) => f.side === side && f.at === house.d + o);
    return site(
      [
        ...chain('x', [-o, ...(house.ring ? wallsOn('old').flatMap((f) => [f.from, ...holes(f.id), f.to]) : holes('janub')), right], front + 1900, high, house.d + o),
        ...chain('x', [-o, right], front + 3700, high, house.d + o),
        ...chain('y', [-o, house.d + o, ...(index ? [] : [front])], right + 1900, high, right),
        ...floor.rooms.map((r): Mark => ({ text: r.name + LINE + sizeText(r.w, r.d), from: [r.x + r.w / 2, low, r.y + r.d / 2] })),
      ],
      [0.5, 0.8, 1],
    );
  }
  for (let i = 0; i <= last; i++) {
    walls(b, house, i);
    if (i < last) plate(b, house, i);
  }
  const roof = pitchedRoof(house);
  if (id === 'yopma') {
    plate(b, house, last, true);
    const edges = [0, ...lines.flatMap((y) => [y - WALL.middle / 2, y + WALL.middle / 2]), house.d];
    const right = house.w + o;
    // The corridor runs through every outline; behind it there may be a notch.
    const calm = lines.length > 1 ? ((lines[0] as number) + (lines[1] as number)) / 2 : house.d * 0.6;
    const first = house.ring ? fields(house) : [];
    const edge = outerFaces(house).find((f) => f.id === 'ong1');
    const beltAt: Point = edge ? [edge.at - o / 2, top, (edge.from + edge.to) / 2] : [right - o / 2, top, calm];
    const middleOf = (q: Rect4 | undefined): Point => [q ? q[0] + q[2] / 2 : 0, top, q ? q[1] + q[3] / 2 : 0];
    return site(
      [
        ...outside(house, top, 1000),
        ...chain('y', [-o, ...edges, house.d + o], -o - 1900, top, -o),
        { text: `Plita ${PLATE.thickness} mm`, from: house.ring ? middleOf(first[1] ?? first[0]) : [house.w * 0.5, top, calm] },
        { text: `Bu yerda to‘r ko‘rinib turibdi: Ø${PLATE.bar}, har ${PLATE.step} mm`, from: house.ring ? middleOf(first[0]) : [house.w * 0.5, top, ((lines.at(-1) ?? 0) + house.d) / 2] },
        { text: 'Belbog‘', from: house.ring ? beltAt : [right - o / 2, top, calm] },
      ],
      [0.5, 0.95, 1],
    );
  }
  plate(b, house, last);
  if (!roof) {
    const r = flatRoof(house);
    const p = FLAT.parapetWidth;
    const high = house.roof.height - 60;
    for (const { x, y, w, d } of parapet(house, p, 0)) {
      b.box(x, top, y, w, high, d, 'brick');
      b.box(x - 30, top + high, y - 30, w + 60, 60, d + 60, 'dark');
    }
    // Layers end one after another, so that each is seen.
    const [ix, iw] = [-o + p, r.inner[0]];
    const layers: [Paint, number, number, string][] = [
      ['wool', FLAT.insulation, 0.78, `Issiqlik qatlami ${FLAT.insulation} mm`],
      ['floor', FLAT.screed + r.fall / 2, 0.55, `Nishab styajkasi ${FLAT.screed}–${FLAT.screed + r.fall} mm`],
      ['dark', 20, 0.32, 'Gidroizolyatsiya, 2 qavat'],
    ];
    let up = top - SLAB + PLATE.thickness;
    const marks: Mark[] = [{ text: `Plita ${PLATE.thickness} mm`, from: [ix + iw * 0.9, up, house.d * 0.8] }];
    for (const [paint, h, part, words] of layers) {
      for (const q of bodies(house, -p)) b.box(q.x, up, q.y, Math.min(q.w, ix + iw * part - q.x), h, q.d, paint);
      up += h;
      marks.push({ text: words, from: [ix + iw * (part - 0.12), up, house.d * (0.25 + part * 0.6)] });
    }
    return site([...marks, ...outside(house, top + house.roof.height, 1000)], [0.4, 1.1, 1]);
  }
  // The timber: plates on the walls, posts and purlins, rafters, hips and the ridge, battens on a part of it.
  const half = TIMBER.rafter[1] / 2;
  b.bars(outerWalls(house).map((l): [Point, Point] => [[l.x1, top + 60, l.y1], [l.x2, top + 60, l.y2]]), 150, 150, 'wood');
  b.bars(roof.posts.map((p): [Point, Point] => [[p.x, top, p.y], [p.x, top + p.high - 250, p.y]]), 150, 150, 'wood');
  for (const span of carriers(house).spans) {
    const own = roof.posts.filter((p) => p.y === span.y && p.x > span.x1 && p.x < span.x2).sort((p, q) => p.x - q.x);
    b.bars(
      (own.length > 1 ? own.slice(0, -1) : own).map((p, i): [Point, Point] => {
        const next = own[i + 1] ?? p;
        return [[p.x - (i ? 0 : 300), top + p.high - 180, p.y], [next.x + (i >= own.length - 2 ? 300 : 0), top + next.high - 180, p.y]];
      }),
      150,
      150,
      'wood',
    );
  }
  for (const span of carriers(house).uprights) {
    const own = roof.posts.filter((p) => p.x === span.x && p.y > span.y1 && p.y < span.y2).sort((p, q) => p.y - q.y);
    b.bars(own.slice(0, -1).map((p, i): [Point, Point] => [[p.x, top + p.high - 180, p.y], [p.x, top + own[i + 1]!.high - 180, own[i + 1]!.y]]), 150, 150, 'wood');
  }
  const main = roof.parts[0]!;
  const middle = (main.y0 + main.y1) / 2;
  const [left, right] = [main.x0 + main.lean, main.x1 - main.lean];
  const ridge = top + (roof.free ? roof.height : main.height);
  const on = (x: number, y: number) => top + (roof.free ? roof.rise(x, y) : 300) + 200;
  const raised = ([x, y, up]: [number, number, number]): Point => [x, top + half + up, y];
  b.bars(roof.rafters.map((r): [Point, Point] => [raised(r.a), raised(r.b)]), 50, 200, 'wood');
  for (const kind of ['tizma', 'qirra', 'siniq', 'yondova'] as const)
    b.bars(roof.lines.filter((l) => l.kind === kind).map((l): [Point, Point] => [raised(l.a), raised(l.b)]), kind === 'tizma' ? 60 : 100, 220, 'wood');
  // Battens on the left part of the front slope.
  const until = house.w * 0.42;
  const slopeStep = battenOf(house) / Math.hypot(1, roof.slope);
  const battens: [Point, Point][] = [];
  if (!roof.free) for (let s = 60; s < main.run - 60; s += slopeStep) {
    const from = roof.x0 + (main.lean ? (s / main.run) * main.lean : 0);
    if (from < until) battens.push([[from, top + s * roof.slope + 240, roof.y1 - s], [until, top + s * roof.slope + 240, roof.y1 - s]]);
  }
  b.bars(battens, 100, 32, 'wool');
  const low = top + 200;
  return site(
    [
      ...chain('x', [roof.x0, -o, house.w + o, roof.x1], roof.y1 + house.porch + 1600, low, roof.y1),
      ...chain('x', [roof.x0, roof.x1], roof.y1 + house.porch + 3400, low, roof.y1),
      ...chain('y', [roof.y0, middle, roof.y1], roof.x1 + 1300, low, roof.x1),
      ...chain('y', [roof.y0, roof.y1], roof.x1 + 4100, low, roof.x1),
      ...(roof.free ? [{ text: 'Eng baland joyi', from: [roof.ridgeAt[0], on(...roof.ridgeAt) + 50, roof.ridgeAt[1]] as Point }] : [{ text: 'Tizma', from: [(left + right) / 2, ridge + 250, middle] as Point }, { text: battenWords(house), from: [house.w * 0.24, top + 500, roof.y1 - main.run * 0.3] as Point }]),
      { text: `Stropil, orasi ${TIMBER.step} mm gacha`, from: [house.w * 0.72, roof.free ? on(house.w * 0.72, roof.y1 - main.run * 0.3) : top + 500, roof.y1 - main.run * 0.3] },
    ],
    [0.5, 0.62, 1],
  );
}

/** One stage for the program that draws the printed catalog: the model, sizes for the view from above and where each point of the plan is. */
export function stageModel(house: House, id: StagePicture): { group: Group; way: [number, number, number]; marks: { text: string; from: Vector3; to?: Vector3; near?: [Vector3, Vector3]; at?: Vector3 }[]; at: (p: Point) => Vector3 } {
  const maps = { brick: brickTexture(), fine: grainTexture(0.1, 2600, 1.2, 3), rough: grainTexture(0.22, 1400, 5, 5), grass: Object.assign(grainTexture(0.2, 2600, 2.5, 9), { name: 'grass' }) };
  const b = new Builder(house, maps);
  const { group, marks, way } = make(b, house, id);
  return {
    group,
    way,
    at: (p) => b.at(p),
    marks: marks.map(({ text, from, to, near, at }) => ({ text, from: b.at(from), ...(to && { to: b.at(to) }), ...(at && { at: b.at(at) }), ...(near && { near: [b.at(near[0]), b.at(near[1])] as [Vector3, Vector3] }) })),
  };
}
