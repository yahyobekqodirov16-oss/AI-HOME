/** The building site in 3D, stage by stage, from the same house and the same sizes as the drawings, with the main numbers on it. */
import {
  AmbientLight,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  Quaternion,
  RepeatWrapping,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from 'three';
import { columns, metres, placeOnPlot } from '../../shared/drawing.js';
import { CEILING, PLINTH, SLAB, WALL, type House, type HouseFloor, type HouseGap } from '../../shared/house-maker.js';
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
  roofRise,
  trenchWidth,
} from '../../shared/house-stages.js';
import { formatNumber } from '../../shared/format.js';
import { stagePictureIds, type StagePicture } from '../../shared/stage-pictures.js';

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
  grass: '#c9cfbd',
  wood: '#cf9f5f',
  floor: '#d6d2c8',
  dark: '#3b3d3f',
  wool: '#e9dc93',
  brick: '#c98468',
} as const;
type Paint = keyof typeof PAINT;

/** Rows of 65 mm bricks with 10 mm joints; one picture covers 0.52 × 0.3 m of a wall. */
function brickTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [256, 256];
  const c = canvas.getContext('2d') as CanvasRenderingContext2D;
  c.fillStyle = '#d8d0c4';
  c.fillRect(0, 0, 256, 256);
  const shades = ['#c17a5c', '#b96f52', '#c98468', '#bd755a'];
  for (let row = 0; row < 4; row++)
    for (let i = -1; i < 2; i++) {
      c.fillStyle = shades[(row * 3 + i + 4) % 4] as string;
      c.fillRect(i * 128 + (row % 2 ? 64 : 0) + 3, row * 64 + 5, 123, 56);
    }
  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

class Builder {
  readonly group = new Group();
  private readonly paints = new Map<Paint, MeshStandardMaterial>();
  constructor(
    private readonly house: House,
    private readonly bricks: CanvasTexture,
  ) {}
  /** From the plan to the scene: metres, the yard at zero, the street towards the camera. */
  at([x, up, y]: Point): Vector3 {
    return new Vector3(m(x - this.house.w / 2), m(up), m(y - this.house.d / 2));
  }
  paint(name: Paint): MeshStandardMaterial {
    const known = this.paints.get(name);
    if (known) return known;
    const made = new MeshStandardMaterial({ color: name === 'brick' ? '#ffffff' : PAINT[name], roughness: 0.92 });
    if (name === 'brick') made.map = this.bricks;
    this.paints.set(name, made);
    return made;
  }
  /** A box by its corner and size on the plan; `up` is above the yard. */
  box(x: number, up: number, y: number, w: number, h: number, d: number, paint: Paint): void {
    if (w <= 0 || h <= 0 || d <= 0) return;
    const geometry = new BoxGeometry(m(w), m(h), m(d));
    const mesh = new Mesh(geometry, this.paint(paint));
    mesh.position.copy(this.at([x + w / 2, up + h / 2, y + d / 2]));
    if (paint === 'brick') {
      // Bricks keep their real size on every wall.
      const [position, normal, uv] = [geometry.attributes.position, geometry.attributes.normal, geometry.attributes.uv];
      if (position && normal && uv)
        for (let i = 0; i < position.count; i++) {
          const side = Math.abs(normal.getX(i)) > 0.5;
          const flat = Math.abs(normal.getY(i)) > 0.5;
          const along = side ? position.getZ(i) + mesh.position.z : position.getX(i) + mesh.position.x;
          const high = flat ? position.getZ(i) + mesh.position.z : position.getY(i) + mesh.position.y - m(PLINTH);
          uv.setXY(i, along / 0.52, high / 0.3);
        }
    }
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
  const [x0, x1, y0, y1] = [-o / 2, house.w + o / 2, -o / 2, house.d + o / 2];
  const h = outer / 2;
  return [
    [x0 - h, y0 - h, x1 - x0 + outer, outer],
    [x0 - h, y1 - h, x1 - x0 + outer, outer],
    [x0 - h, y0 + h, outer, y1 - y0 - outer],
    [x1 - h, y0 + h, outer, y1 - y0 - outer],
    ...carriers(house).lines.map((y): [number, number, number, number] => [x0 + h, y - middle / 2, x1 - x0 - outer, middle]),
  ];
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
}

function walls(b: Builder, house: House, index: number): void {
  const floor = house.floors[index] as HouseFloor;
  const base = PLINTH + index * (CEILING + SLAB);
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
      put(at, 0, start - at, CEILING, 'brick');
      put(start, 0, g.width, g.sill, 'brick');
      put(start, head + LINTEL.height, g.width, CEILING - head - LINTEL.height, 'brick');
      const embed = g.width > 1500 ? 350 : 250;
      put(start - embed, head, g.width + 2 * embed, LINTEL.height, 'concrete', 6);
      at = start + g.width;
    }
    put(at, 0, to - at, CEILING, 'brick');
  }
  for (const c of cores(house)) b.box(c.x - c.w / 2 - 8, base, c.y - c.d / 2 - 8, c.w + 16, CEILING, c.d + 16, 'concrete');
}
function base(b: Builder, house: House): void {
  b.box(-o, 0, -o, house.outerW, PLINTH, house.outerD, 'concrete');
  b.box(0, PLINTH, 0, house.w, 4, house.d, 'floor');
  if (house.porch) b.box(-o, 0, house.d + o, house.outerW, PLINTH, house.porch, 'concrete');
}
/** Belt and slab over a storey. `open`: the front part still shows its steel. */
function plate(b: Builder, house: House, index: number, open = false): void {
  const up = PLINTH + index * (CEILING + SLAB) + CEILING;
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
    if (stairs && stairs.y >= a && stairs.y < z) {
      b.box(0, up, a, stairs.x, PLATE.thickness, z - a, 'concrete');
      b.box(stairs.x + stairs.w, up, a, house.w - stairs.x - stairs.w, PLATE.thickness, z - a, 'concrete');
    } else b.box(0, up, a, house.w, PLATE.thickness, z - a, 'concrete');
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
  const { group } = b;
  const { Lx, Ly, lines, diagonal } = carriers(house);
  const f = foundation(house);
  const [x0, x1, y0, y1] = [-o / 2, house.w + o / 2, -o / 2, house.d + o / 2];
  const site = (marks: Mark[], frame: Point[], way: Site['way'] = [0.55, 0.62, 1]): Site => ({ group, marks, frame, way });
  const last = house.floors.length - 1;
  const top = PLINTH + house.floors.length * (CEILING + SLAB);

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
      const edges = [y0 + tw / 2, ...lines.flatMap((y) => [y - tw / 2, y + tw / 2]), y1 - tw / 2];
      for (let i = 0; i < edges.length; i += 2)
        b.box(x0 + tw / 2, -BASE.depth, edges[i] as number, Lx - tw, BASE.depth - BASE.topsoil, (edges[i + 1] as number) - (edges[i] as number), 'soil');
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
    const low = PLINTH + index * (CEILING + SLAB);
    const own = g[index];
    const window = (house.floors[index] as HouseFloor).gaps.find((x: HouseGap) => x.wall === 'janub' && x.kind === 'window' && x.height > 1000);
    return site(
      [
        ...sizes(house, 0),
        { text: `${CEILING} mm, ${CEILING / 75} qator`, from: [-o - 500, low, house.d + o], to: [-o - 500, low + CEILING, house.d + o] },
        ...(window ? [{ text: `Deraza ${window.width} × ${window.height}`, from: [window.x, low + window.sill + window.height / 2, house.d + o] as Point }] : []),
        ...(window ? [{ text: `Peremichka ${LINTEL.height} mm`, from: [window.x + window.width / 2, low + window.sill + window.height + 110, house.d + o] as Point }] : []),
        ...(own ? [{ text: `Tashqi devor 380 mm, ${n(own.outer)} m²`, from: [house.w * 0.6, low + CEILING, -o / 2] as Point }, { text: `Ichki 250 mm, ${n(own.middle)} m²`, from: [house.w * 0.35, low + CEILING, lines[0] ?? 0] as Point }] : []),
        ...(cores(house).length ? [{ text: 'Temir-beton o‘zak', from: [house.w + o / 2, low + CEILING, house.d + o / 2] as Point }] : []),
      ],
      around(house, 0, low + CEILING, 900),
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
    for (const [x, y, w, d] of [
      [-o, -o, house.outerW, p],
      [-o, house.d + o - p, house.outerW, p],
      [-o, -o + p, p, house.outerD - 2 * p],
      [house.w + o - p, -o + p, p, house.outerD - 2 * p],
    ] as const) {
      b.box(x, top, y, w, high, d, 'brick');
      b.box(x - 30, top + high, y - 30, w + 60, 60, d + 60, 'dark');
    }
    // Layers end one after another, so that each is seen.
    const [ix, iy, iw, id_] = [-o + p, -o + p, r.inner[0], r.inner[1]];
    const layers: [Paint, number, number, string][] = [
      ['wool', FLAT.insulation, 0.78, `Issiqlik qatlami ${FLAT.insulation} mm`],
      ['floor', FLAT.screed + r.fall / 2, 0.55, `Nishab styajkasi ${FLAT.screed}–${FLAT.screed + r.fall} mm`],
      ['dark', 20, 0.32, 'Gidroizolyatsiya, 2 qavat'],
    ];
    let up = top - SLAB + PLATE.thickness;
    const marks: Mark[] = [{ text: `Plita ${PLATE.thickness} mm`, from: [ix + iw * 0.9, up, house.d * 0.6] }];
    for (const [paint, h, part, words] of layers) {
      b.box(ix, up, iy, iw * part, h, id_, paint);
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
  const lift = (y: number) => top + roofRise(roof, y);
  b.bars([[[x0, top + 60, y0], [x1, top + 60, y0]], [[x0, top + 60, y1], [x1, top + 60, y1]], [[x0, top + 60, y0], [x0, top + 60, y1]], [[x1, top + 60, y0], [x1, top + 60, y1]]], 150, 150, 'wood');
  b.bars(roof.posts.map((p): [Point, Point] => [[p.x, top, p.y], [p.x, lift(p.y) - 250, p.y]]), 150, 150, 'wood');
  for (const y of lines) {
    const own = roof.posts.filter((p) => p.y === y).map((p) => p.x);
    if (own.length) b.bars([[[Math.min(...own) - 300, lift(y) - 180, y], [Math.max(...own) + 300, lift(y) - 180, y]]], 150, 150, 'wood');
  }
  const ridge = top + roof.height;
  b.bars(
    roof.rafters.map((r): [Point, Point] => {
      const high = top + (r.run / (r.way === 'y' ? roof.run : roof.lean)) * roof.height;
      return r.way === 'y' ? [[r.x, top + half, r.y], [r.x, high + half, r.y === roof.y0 ? r.y + r.run : r.y - r.run]] : [[r.x, top + half, r.y], [r.x === roof.x0 ? r.x + r.run : r.x - r.run, high + half, r.y]];
    }),
    50,
    200,
    'wood',
  );
  if (roof.ridge > 1) b.bars([[[roof.left, ridge + half, roof.middle], [roof.right, ridge + half, roof.middle]]], 60, 220, 'wood');
  if (roof.hips)
    b.bars(
      ([[roof.x0, roof.left], [roof.x1, roof.right]] as const).flatMap(([x, end]) => [roof.y0, roof.y1].map((y): [Point, Point] => [[x, top + half, y], [end, ridge + half, roof.middle]])),
      100,
      220,
      'wood',
    );
  // Battens on the left part of the front slope.
  const until = house.w * 0.42;
  const slopeStep = TIMBER.battenStep / Math.hypot(1, roof.slope);
  const battens: [Point, Point][] = [];
  for (let s = 60; s < roof.run - 60; s += slopeStep) {
    const from = roof.x0 + (roof.lean ? (s / roof.run) * roof.lean : 0);
    if (from < until) battens.push([[from, top + s * roof.slope + 240, roof.y1 - s], [until, top + s * roof.slope + 240, roof.y1 - s]]);
  }
  b.bars(battens, 100, 32, 'wool');
  const probe = roof.rafters.find((r) => r.full && r.y === roof.y1 && r.x > house.w * 0.5) ?? roof.rafters.find((r) => r.full);
  return site(
    [
      ...sizes(house, 0),
      { text: `Stropil 50 × 200, qadami ${TIMBER.step} mm gacha`, from: [house.w * 0.68, top + roof.slope * roof.run * 0.25 + 200, roof.y1 - roof.run * 0.25] },
      { text: `Obreshetka har ${TIMBER.battenStep} mm`, from: [house.w * 0.22, top + roof.slope * roof.run * 0.3 + 250, roof.y1 - roof.run * 0.3] },
      ...(probe ? [{ text: `${metres(probe.length)} m`, from: [probe.x, top + 260, roof.y1] as Point, to: [probe.x, ridge + 260, roof.middle] as Point }] : []),
      { text: `Tizma +${metres(ridge - PLINTH, 3)}`, from: [roof.right, ridge + 200, roof.middle] },
    ],
    [...around(house, 0, top, 900), [roof.left, ridge + 300, roof.middle], [roof.right, ridge + 300, roof.middle]],
    [0.5, 0.62, 1],
  );
}

/** Numbers are written over the finished picture, so that they stay sharp. */
function writeMarks(c: CanvasRenderingContext2D, marks: Mark[], place: (p: Point) => [number, number], w: number, h: number): void {
  const size = Math.round(w * 0.0165);
  c.font = `600 ${size}px "Noto Sans", "Segoe UI", Roboto, sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineWidth = size / 8;
  c.strokeStyle = c.fillStyle = '#111';
  const taken: [number, number, number, number][] = [];
  const labels: [string, number, number, number, number][] = [];
  for (const mark of marks) {
    const [ax, ay] = place(mark.from);
    const wide = c.measureText(mark.text).width + size * 0.9;
    const high = size * 1.55;
    let [x, y] = [ax, ay - size * 3];
    if (mark.to) {
      const [bx, by] = place(mark.to);
      c.beginPath();
      c.moveTo(ax, ay);
      c.lineTo(bx, by);
      c.stroke();
      for (const [px, py] of [[ax, ay], [bx, by]] as const) {
        c.beginPath();
        c.moveTo(px - size * 0.4, py + size * 0.4);
        c.lineTo(px + size * 0.4, py - size * 0.4);
        c.stroke();
      }
      [x, y] = [(ax + bx) / 2, (ay + by) / 2];
    }
    const [sx, sy] = [x, y];
    const fits = () => {
      x = Math.min(w - wide / 2 - 4, Math.max(wide / 2 + 4, x));
      y = Math.min(h - high / 2 - 4, Math.max(high / 2 + 4, y));
      return taken.every(([l, t, r, u]) => x + wide / 2 < l || x - wide / 2 > r || y + high / 2 < t || y - high / 2 > u);
    };
    // Up and down in turns until it covers no other number.
    for (let i = 1; !fits() && i < 40; i++) [x, y] = [sx, sy + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * size * 0.8];
    if (!mark.to || Math.abs(y - sy) > size) {
      c.beginPath();
      c.moveTo(mark.to ? sx : ax, mark.to ? sy : ay);
      c.lineTo(x, y);
      c.stroke();
    }
    if (!mark.to) {
      c.beginPath();
      c.arc(ax, ay, size * 0.28, 0, 7);
      c.fill();
    }
    taken.push([x - wide / 2 - 3, y - high / 2 - 3, x + wide / 2 + 3, y + high / 2 + 3]);
    labels.push([mark.text, x, y, wide, high]);
  }
  for (const [words, x, y, wide, high] of labels) {
    c.fillStyle = '#fff';
    c.fillRect(x - wide / 2, y - high / 2, wide, high);
    c.lineWidth = 1;
    c.strokeRect(x - wide / 2, y - high / 2, wide, high);
    c.fillStyle = '#111';
    c.fillText(words, x, y + size * 0.05);
  }
}

/** All stages of one house as JPEG pictures. One renderer for all: phones allow only a few. */
export async function stagePictures(house: House): Promise<Partial<Record<StagePicture, string>>> {
  const [w, h] = [1320, 760];
  const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  const bricks = brickTexture();
  const result: Partial<Record<StagePicture, string>> = {};
  try {
    renderer.setSize(w, h, false);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [w, h];
    const c = canvas.getContext('2d') as CanvasRenderingContext2D;
    for (const id of stagePictureIds(house)) {
      const b = new Builder(house, bricks);
      const { group, marks, frame, way } = make(b, house, id);
      const scene = new Scene();
      scene.background = new Color('#dfe4d6');
      scene.add(group, new AmbientLight('#ffffff', 1.7));
      const points = frame.map((p) => b.at(p));
      const middle = points.reduce((a, p) => a.add(p), new Vector3()).multiplyScalar(1 / points.length);
      const reach = Math.max(...points.map((p) => p.distanceTo(middle)));
      const sun = new DirectionalLight('#fff3df', 2.4);
      sun.position.copy(middle).add(new Vector3(reach * 0.9, reach * 2, reach * 0.7));
      sun.target.position.copy(middle);
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.bias = -0.0006;
      sun.shadow.normalBias = 0.03;
      Object.assign(sun.shadow.camera, { left: -reach * 1.3, right: reach * 1.3, top: reach * 1.3, bottom: -reach * 1.3, far: reach * 6 });
      scene.add(sun, sun.target);
      const camera = new PerspectiveCamera(30, w / h, 0.5, 2000);
      const toward = new Vector3(...way).normalize();
      const stand = (away: number) => {
        camera.clearViewOffset();
        camera.position.copy(middle).addScaledVector(toward, away);
        camera.lookAt(middle);
        camera.updateMatrixWorld();
        const seen = points.map((p) => p.clone().project(camera));
        const [xs, ys] = [seen.map((q) => q.x), seen.map((q) => q.y)];
        const [left, right, low, high] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
        // What is shown stands in the middle of the picture; its numbers need some place above.
        camera.setViewOffset(w, h, ((left + right) / 4) * w, (-(low + high) / 4 - 0.02) * h, w, h);
        return right - left < 1.86 && high - low < 1.72;
      };
      let away = reach;
      while (!stand(away) && away < reach * 12) away *= 1.03;
      renderer.render(scene, camera);
      c.drawImage(renderer.domElement, 0, 0, w, h);
      writeMarks(c, marks, (p) => {
        const q = b.at(p).project(camera);
        return [((q.x + 1) / 2) * w, ((1 - q.y) / 2) * h];
      }, w, h);
      result[id] = canvas.toDataURL('image/jpeg', 0.82);
      group.traverse((x) => {
        if (!(x instanceof Mesh)) return;
        x.geometry.dispose();
        (x.material as MeshStandardMaterial).dispose();
        if (x instanceof InstancedMesh) x.dispose();
      });
      sun.shadow.map?.dispose();
      // The phone stays able to answer a touch between two pictures.
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  } finally {
    bricks.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }
  return result;
}
