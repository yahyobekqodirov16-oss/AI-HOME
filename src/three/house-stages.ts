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
import { columns, metres, placeOnPlot } from '../../shared/drawing.js';
import { PLINTH, SLAB, WALL, type House, type HouseFloor, type HouseGap } from '../../shared/house-maker.js';
import { bodies, outerWalls, parapet, wings } from '../../shared/house-shape.js';
import {
  BASE,
  FLAT,
  LINTEL,
  PLATE,
  TIMBER,
  carriers,
  cores,
  flatRoof,
  foundation,
  masonry,
  padWidth,
  pitchedRoof,
  trenchWidth,
} from '../../shared/house-stages.js';
import { formatNumber } from '../../shared/format.js';
import { type StagePicture } from '../../shared/stage-pictures.js';
import { brickTexture, grainTexture, matte, realSize } from './surfaces.js';

type Point = [x: number, up: number, y: number];
interface Mark {
  text: string;
  from: Point;
  /** With an end it is a size line, without one a note at a point. */
  to?: Point;
}
interface Site {
  group: Group;
  marks: Mark[];
  /** What has to be in the picture. */
  frame: Point[];
  way: [number, number, number];
}
const m = (mm: number) => mm / 1000;
const o = WALL.outer;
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
  const street = all.filter((x) => x.id === 'janub');
  const flat = all.filter((x) => x.y1 === x.y2 && x.id !== 'janub');
  const upright = all.filter((x) => x.x1 === x.x2);
  return [
    // The strip along the street is always the second one: a part of it is shown open.
    ...[...flat.slice(0, 1), ...street, ...flat.slice(1)].map((x): [number, number, number, number] => [x.x1 - h, x.y1 - h, x.x2 - x.x1 + outer, outer]),
    ...upright.map((x): [number, number, number, number] => [x.x1 - h, x.y1 + h, outer, x.y2 - x.y1 - outer]),
    ...carriers(house).spans.map((x): [number, number, number, number] => [x.x1 + h, x.y - middle / 2, x.x2 - x.x1 - outer, middle]),
  ];
}
/** The ground between strips of this width: [x, y, w, d]. */
function between(house: House, outer: number, middle: number): [number, number, number, number][] {
  const h = outer / 2;
  const { lines } = carriers(house);
  const edges = [-o / 2 + h, ...lines.flatMap((y) => [y - middle / 2, y + middle / 2]), house.d + o / 2 - h];
  return Array.from({ length: edges.length / 2 }, (_, i) => [edges[2 * i]!, edges[2 * i + 1]!] as const).flatMap(([a, z], i) =>
    (i === 0 ? wings(house) : [[-o, house.w + o] as const]).map(([x1, x2]): [number, number, number, number] => [x1 + o / 2 + h, a, x2 - x1 - o - outer, z - a]),
  );
}
/** The earth around a pit and between trenches. */
function earth(b: Builder, house: House, edge: number, level: number, around = 2500): void {
  const [x0, x1, y0, y1] = [-o / 2 - edge / 2, house.w + o / 2 + edge / 2, -o / 2 - edge / 2, house.d + o / 2 + edge / 2];
  const deep = BASE.depth;
  const below = house.porch;
  for (const [x, y, w, d] of [
    [x0 - around, y0 - around, x1 - x0 + 2 * around, around],
    [x0 - around, y1, x1 - x0 + 2 * around, around + below],
    [x0 - around, y0, around, y1 - y0],
    [x1, y0, around, y1 - y0],
  ] as const)
    b.box(x, -deep - 300, y, w, deep + 300 + level, d, 'soil');
  // The free place of the notch was not dug either.
  const g = (edge - o) / 2;
  for (const n of house.notches) {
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
  for (const c of cores(house)) b.box(c.x - c.w / 2 - 8, base, c.y - c.d / 2 - 8, c.w + 16, ceiling, c.d + 16, 'concrete');
}
function base(b: Builder, house: House): void {
  for (const q of bodies(house)) b.box(q.x, 0, q.y, q.w, PLINTH, q.d, 'concrete');
  for (const q of bodies(house, -o)) b.box(q.x, PLINTH, q.y, q.w, 4, q.d, 'floor');
  if (house.porch) b.box(-o, 0, house.d + o, house.outerW, PLINTH, house.porch, 'concrete');
}
/** Belt and slab over a storey. `open`: the front part still shows its steel. */
function plate(b: Builder, house: House, index: number, open = false): void {
  const { ceiling } = house.tall;
  const up = PLINTH + index * (ceiling + SLAB) + ceiling;
  for (const [x, y, w, d] of strips(house, o, WALL.middle)) b.box(x, up, y, w, SLAB, d, 'fresh');
  const { lines } = carriers(house);
  const edges = [0, ...lines.flatMap((y) => [y - WALL.middle / 2, y + WALL.middle / 2]), house.d];
  const stairs = index + 1 < house.floors.length ? (house.floors[index] as HouseFloor).rooms.find((r) => r.use === 'stairs') : undefined;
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

const n = (x: number, digits = 1) => formatNumber(x, digits);
const around = (house: House, low: number, high: number, more: number): Point[] =>
  [-o - more, house.w + o + more].flatMap((x) => [-o - more, house.d + o + house.porch + more].flatMap((y) => [low, high].map((up): Point => [x, up, y])));
/** Sizes of the house along the front and the right side. */
const sizes = (house: House, up: number, more = 900): Mark[] => {
  const front = house.d + o + house.porch + more;
  return [
    { text: `${metres(house.outerW)} m`, from: [-o, up, front], to: [house.w + o, up, front] },
    { text: `${metres(house.outerD)} m`, from: [house.w + o + more, up, -o], to: [house.w + o + more, up, house.d + o] },
  ];
};

function make(b: Builder, house: House, id: StagePicture): Site {
  const { ceiling } = house.tall;
  const { group } = b;
  const { Lx, Ly, lines, diagonal } = carriers(house);
  const f = foundation(house);
  const [x0, x1, y0, y1] = [-o / 2, house.w + o / 2, -o / 2, house.d + o / 2];
  const site = (marks: Mark[], frame: Point[], way: Site['way'] = [0.55, 0.62, 1]): Site => ({ group, marks, frame, way });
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
      ...[x0, x1].map((xx): [Point, Point] => [[xx, rope, y0 - 700], [xx, rope, y1 + 700]]),
      ...outerWalls(house).filter((l) => /-(chap|ong)$/.test(l.id)).map((l): [Point, Point] => [[l.x1, rope, y0 - 700], [l.x1, rope, l.y2 + 700]]),
    ];
    b.bars(ends, 40, 40, 'steel');
    b.bars([[[x0, rope, y0], [x1, rope, y1]], [[x1, rope, y0], [x0, rope, y1]]], 24, 24, 'dark');
    b.bars(ends.flat().map(([px, , py]): [Point, Point] => [[px, 0, py], [px, 700, py]]), 90, 90, 'wood');
    return site(
      [
        { text: `${metres(W)} m`, from: [left, 0, back + D + 700], to: [left + W, 0, back + D + 700] },
        { text: `${metres(D)} m`, from: [left + W + 700, 0, back], to: [left + W + 700, 0, back + D] },
        { text: `O‘q ${metres(Lx)} m`, from: [x0, rope, y1 + 500], to: [x1, rope, y1 + 500] },
        { text: `O‘q ${metres(Ly)} m`, from: [x1 + 500, rope, y0], to: [x1 + 500, rope, y1] },
        { text: `Diagonal ${metres(diagonal, 3)} m`, from: [(x0 + x1) / 2, rope, (y0 + y1) / 2] },
      ],
      [left - 500, left + W + 500].flatMap((px) => [back - 300, back + D + 700].map((py): Point => [px, 0, py])),
      [0.4, 0.95, 1],
    );
  }
  if (id === 'qazish' || id === 'poydevor') {
    const tw = trenchWidth(house);
    const pw = padWidth(house);
    earth(b, house, tw, -BASE.topsoil);
    b.box(x0 - tw / 2, -BASE.depth - 300, y0 - tw / 2, Lx + tw, 300, Ly + tw, 'dug');
    const holes = columns(house).map((x) => [x, house.d + o + house.porch - 200] as const);
    for (const [x, y] of holes) b.box(x - 450, -BASE.topsoil, y - 450, 900, 6, 900, 'dug');
    if (id === 'qazish') {
      for (const [x, y, w, d] of between(house, tw, tw)) b.box(x, -BASE.depth, y, w, BASE.depth - BASE.topsoil, d, 'soil');
      for (const [x, y, w, d] of strips(house, tw, tw)) b.box(x, -BASE.depth, y, w, BASE.bedding, d, 'sand');
      const mid = house.w * 0.5;
      return site(
        [
          { text: `Xandaq eni ${tw} mm`, from: [mid, -BASE.topsoil, y1 - tw / 2], to: [mid, -BASE.topsoil, y1 + tw / 2] },
          { text: `${metres(Lx)} m`, from: [x0, 0, y1 + tw], to: [x1, 0, y1 + tw] },
          { text: `${metres(Ly)} m`, from: [x1 + tw, 0, y0], to: [x1 + tw, 0, y1] },
          { text: `Chuqurligi ${BASE.depth} mm, yostiq ${BASE.bedding} mm`, from: [x0, -BASE.depth + BASE.bedding, house.d * 0.25] },
          { text: `Qaziladi ${n(f.trench)} m³`, from: [house.w * 0.3, -BASE.topsoil, (lines[0] ?? 0) / 2] },
        ],
        around(house, -BASE.topsoil, 0, 1900),
        [0.35, 1.05, 1],
      );
    }
    const padTop = -BASE.depth + BASE.bedding + BASE.padHeight;
    const stem = PLINTH - padTop;
    b.box(x0 - tw / 2, -BASE.depth, y0 - tw / 2, Lx + tw, 40, Ly + tw, 'sand');
    for (const [x, y, w, d] of strips(house, pw, pw)) b.box(x, padTop - BASE.padHeight, y, w, BASE.padHeight, d, 'concrete');
    // The right half of the front strip is shown before concrete, with its steel.
    const cut = house.w * 0.55;
    strips(house, BASE.stemOuter, BASE.stemMiddle).forEach(([x, y, w, d], i) => b.box(x, padTop, y, i === 1 ? cut - x : w, stem, d, 'fresh'));
    const inner = BASE.stemOuter / 2 - 50;
    const [low, high] = [padTop + 60, PLINTH - 60];
    b.bars([-inner, inner].flatMap((s) => [low, high].map((up): [Point, Point] => [[cut - 300, up, y1 + s], [x1 + 100, up, y1 + s]])), 34, 34, 'steel');
    b.bars(
      range(cut + 100, x1, 300).flatMap((x): [Point, Point][] => [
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
      b.box(x - 300, -BASE.topsoil, y - 300, 600, 20, 600, 'concrete');
      b.box(x - 150, -BASE.topsoil, y - 150, 300, PLINTH + BASE.topsoil, 300, 'fresh');
    }
    return site(
      [
        { text: `Tasma ${BASE.stemOuter} × ${stem} mm`, from: [house.w * 0.2, PLINTH, y1] },
        { text: `Tovon ${pw} × ${BASE.padHeight} mm`, from: [cut + 300, padTop, y1 + pw / 2 - 60] },
        { text: '4Ø12, xomut Ø8 har 300 mm', from: [house.w * 0.85, PLINTH - 60, y1] },
        { text: `Ichki tasma ${BASE.stemMiddle} mm`, from: [house.w * 0.35, PLINTH, lines[0] ?? 0] },
        { text: `Tovon va tasma betoni ${n(f.pad + f.stem)} m³`, from: [house.w * 0.75, padTop, y0 + pw / 2 - 100] },
        { text: `${metres(Lx)} m`, from: [x0, 0, y1 + tw + 200], to: [x1, 0, y1 + tw + 200] },
        { text: `${metres(Ly)} m`, from: [x1 + tw, 0, y0], to: [x1 + tw, 0, y1] },
      ],
      around(house, -BASE.topsoil, PLINTH, 1700),
      [0.35, 0.85, 1],
    );
  }
  // From here the ground is level again.
  b.box(-200_000, -300, -200_000, 400_000, 300, 400_000, 'grass');
  base(b, house);
  const g = masonry(house);
  if (id === 'devor1' || id === 'devor2') {
    const index = id === 'devor1' ? 0 : 1;
    for (let i = 0; i <= index; i++) walls(b, house, i);
    for (let i = 0; i < index; i++) plate(b, house, i);
    const low = PLINTH + index * (ceiling + SLAB);
    const own = g[index];
    const window = (house.floors[index] as HouseFloor).gaps.find((x: HouseGap) => x.wall === 'janub' && x.kind === 'window' && x.height > 1000);
    return site(
      [
        ...sizes(house, 0),
        { text: `${ceiling} mm, ${ceiling / 75} qator`, from: [-o - 500, low, house.d + o], to: [-o - 500, low + ceiling, house.d + o] },
        ...(window ? [{ text: `Deraza ${window.width} × ${window.height}`, from: [window.x, low + window.sill + window.height / 2, house.d + o] as Point }] : []),
        ...(window ? [{ text: `Peremichka ${LINTEL.height} mm`, from: [window.x + window.width / 2, low + window.sill + window.height + 110, house.d + o] as Point }] : []),
        ...(own ? [{ text: `Tashqi devor 380 mm, ${n(own.outer)} m²`, from: [house.w * 0.6, low + ceiling, -o / 2] as Point }, { text: `Ichki 250 mm, ${n(own.middle)} m²`, from: [house.w * 0.35, low + ceiling, lines[0] ?? 0] as Point }] : []),
        ...(cores(house).length ? [{ text: 'Temir-beton o‘zak', from: [house.w + o / 2, low + ceiling, house.d + o / 2] as Point }] : []),
      ],
      around(house, 0, low + ceiling, 900),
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
    const edge = top - SLAB;
    return site(
      [
        ...sizes(house, 0),
        { text: `Belbog‘ 380 × ${SLAB} mm, 4Ø12`, from: [house.w * 0.15, top, house.d + o / 2] },
        { text: `Plita ${PLATE.thickness} mm`, from: [house.w * 0.4, edge + PLATE.thickness, (lines[0] ?? 0) / 2] },
        { text: `To‘r Ø${PLATE.bar}, har ${PLATE.step} mm`, from: [house.w * 0.7, edge + 40, (lines.at(-1) ?? 0) + 2000] },
        { text: `+${metres(top - PLINTH, 3)}`, from: [house.w + o, top, -o] },
      ],
      around(house, 0, top, 900),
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
    const marks: Mark[] = [{ text: `Plita ${PLATE.thickness} mm`, from: [ix + iw * 0.9, up, house.d * 0.6] }];
    for (const [paint, h, part, words] of layers) {
      for (const q of bodies(house, -p)) b.box(q.x, up, q.y, Math.min(q.w, ix + iw * part - q.x), h, q.d, paint);
      up += h;
      marks.push({ text: words, from: [ix + iw * (part - 0.12), up, house.d * (0.25 + part * 0.6)] });
    }
    return site(
      [...marks, { text: `Parapet ${house.roof.height} mm`, from: [house.w + o, top, house.d + o], to: [house.w + o, top + house.roof.height, house.d + o] }, ...sizes(house, 0)],
      around(house, top - 1500, top + high, 700),
      [0.4, 1.1, 1],
    );
  }
  // The timber: plates on the walls, posts and purlins, rafters, hips and the ridge, battens on a part of it.
  const half = TIMBER.rafter[1] / 2;
  b.bars(outerWalls(house).map((l): [Point, Point] => [[l.x1, top + 60, l.y1], [l.x2, top + 60, l.y2]]), 150, 150, 'wood');
  b.bars(roof.posts.map((p): [Point, Point] => [[p.x, top, p.y], [p.x, top + p.high - 250, p.y]]), 150, 150, 'wood');
  for (const span of carriers(house).spans) {
    const own = roof.posts.filter((p) => p.y === span.y && p.x > span.x1 && p.x < span.x2).sort((p, q) => p.x - q.x);
    b.bars(
      own.map((p, i): [Point, Point] => {
        const next = own[i + 1] ?? p;
        return [[p.x - (i ? 0 : 300), top + p.high - 180, p.y], [next.x + (i >= own.length - 2 ? 300 : 0), top + next.high - 180, p.y]];
      }),
      150,
      150,
      'wood',
    );
  }
  const main = roof.parts[0]!;
  const middle = (main.y0 + main.y1) / 2;
  const [left, right] = [main.x0 + main.lean, main.x1 - main.lean];
  const ridge = top + main.height;
  const raised = ([x, y, up]: [number, number, number]): Point => [x, top + half + up, y];
  b.bars(roof.rafters.map((r): [Point, Point] => [raised(r.a), raised(r.b)]), 50, 200, 'wood');
  for (const kind of ['tizma', 'qirra', 'yondova'] as const)
    b.bars(roof.lines.filter((l) => l.kind === kind).map((l): [Point, Point] => [raised(l.a), raised(l.b)]), kind === 'tizma' ? 60 : 100, 220, 'wood');
  // Battens on the left part of the front slope.
  const until = house.w * 0.42;
  const slopeStep = TIMBER.battenStep / Math.hypot(1, roof.slope);
  const battens: [Point, Point][] = [];
  for (let s = 60; s < main.run - 60; s += slopeStep) {
    const from = roof.x0 + (main.lean ? (s / main.run) * main.lean : 0);
    if (from < until) battens.push([[from, top + s * roof.slope + 240, roof.y1 - s], [until, top + s * roof.slope + 240, roof.y1 - s]]);
  }
  b.bars(battens, 100, 32, 'wool');
  const probe = roof.rafters.find((r) => r.way === 'y' && r.run >= main.run - 25 && r.a[1] === roof.y1 && r.a[0] > house.w * 0.5);
  return site(
    [
      ...sizes(house, 0),
      { text: `Stropil 50 × 200, qadami ${TIMBER.step} mm gacha`, from: [house.w * 0.68, top + roof.slope * main.run * 0.25 + 200, roof.y1 - main.run * 0.25] },
      { text: `Obreshetka har ${TIMBER.battenStep} mm`, from: [house.w * 0.22, top + roof.slope * main.run * 0.3 + 250, roof.y1 - main.run * 0.3] },
      ...(probe ? [{ text: `${metres(probe.length)} m`, from: [probe.a[0], top + 260, roof.y1] as Point, to: [probe.a[0], ridge + 260, middle] as Point }] : []),
      { text: `Tizma +${metres(top + roof.height - PLINTH, 3)}`, from: [roof.ridgeAt[0], top + roof.height + 200, roof.ridgeAt[1]] },
    ],
    [...around(house, 0, top, 900), [left, ridge + 300, middle], [right, ridge + 300, middle], [roof.ridgeAt[0], top + roof.height + 300, roof.ridgeAt[1]]],
    [0.5, 0.62, 1],
  );
}

/** One stage without a camera of the phone: for the program that draws the printed catalog. */
export function stageModel(house: House, id: StagePicture): { group: Group; frame: Vector3[]; way: [number, number, number]; marks: { text: string; from: Vector3; to?: Vector3 }[] } {
  const maps = { brick: brickTexture(), fine: grainTexture(0.1, 2600, 1.2, 3), rough: grainTexture(0.22, 1400, 5, 5), grass: Object.assign(grainTexture(0.2, 2600, 2.5, 9), { name: 'grass' }) };
  const b = new Builder(house, maps);
  const { group, marks, frame, way } = make(b, house, id);
  return { group, frame: frame.map((p) => b.at(p)), way, marks: marks.map(({ text, from, to }) => ({ text, from: b.at(from), ...(to && { to: b.at(to) }) })) };
}
