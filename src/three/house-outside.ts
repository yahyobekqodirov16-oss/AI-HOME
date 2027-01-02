/** The house from outside in 3D: the same walls, openings, veranda and roof as on the facade drawings. */
import {
  BoxGeometry,
  BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  IcosahedronGeometry,
  Path,
  DirectionalLight,
  DoubleSide,
  ExtrudeGeometry,
  Shape,
  Vector2,
  Float32BufferAttribute,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Raycaster,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { chimneyTop, columns, frontLook, hasCanopy, houseTop, wallLook, wallTop } from '../../shared/drawing.js';
import { bodies, entryFace, faceOf, parapet, sideOf, solids, type FaceSide } from '../../shared/house-shape.js';
import { openingsLook } from '../../shared/house-look.js';
import { coverOf } from '../../shared/outside-look.js';
import { eavesBoards, heightAt, lowEdges, roofEdges, roofShape, slopesOf } from '../../shared/roof-shape.js';
import { archPoints, archRise, frontOf, PLINTH, SLAB, WALL, leavesOf, type House } from '../../shared/house-maker.js';

import { sized, type Building } from '../../shared/yard-things.js';
import { buildYard } from './yard.js';
import { daylight, glass, grassTexture } from './daylight.js';
import { coverPicture, grainTexture, realSize, wallPicture } from './surfaces.js';

const m = (mm: number) => mm / 1000;
const GLASS = '#9cc3d6';

/** What a finger can choose on the house: a wall by its storey and side, a window, the roof or a thing on it. */
export type OutsidePart = `devor:${number}:${string}` | `deraza:${string}` | `eshik:${string}` | `tom:${number}` | `yard:${string}` | 'tom' | 'sokol' | 'ayvon' | 'qo‘ra' | 'darvoza' | 'eshikcha' | `to‘siq:${string}`;

/** Metres; x to the right of the drawing, z towards the street, the ground at 0. */
export function buildOutside(house: House): Group {
  const { ceiling } = house.tall;
  const group = new Group();
  const look = frontLook(house);
  const { roof } = house;
  const front = frontOf(house);
  const own = house.input.outside;
  const paints = new Map<string, MeshStandardMaterial>();
  let part: OutsidePart = 'sokol';
  const put = (mesh: Mesh) => {
    mesh.userData.part = part;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  };
  const grain = wallPicture('boyoq', false);
  const paint = (color: string, shine = 0.9) => {
    const known = paints.get(color);
    if (known) return known;
    const made = color === GLASS ? glass() : new MeshStandardMaterial({ color, roughness: shine, side: DoubleSide, ...(shine >= 0.9 && { map: grain.map }) });
    paints.set(color, made);
    return made;
  };
  /** A wall with its finish: brick in its real size, slabs of stone, boards. */
  const wallPaint = (storey: number, side: FaceSide) => {
    const { finish, colour } = wallLook(house, storey, side);
    const key = `${finish}${colour}`;
    // The usual brick keeps its own many colours, any other one is tinted.
    const usual = finish === 'gisht' && colour === '#b4694a';
    const picture = wallPicture(finish, usual);
    const material = paints.get(key) ?? new MeshStandardMaterial({ color: usual ? '#ffffff' : colour, roughness: 0.9, side: DoubleSide, map: picture.map });
    paints.set(key, material);
    return { material, picture };
  };
  /** A box by its corner and size, in millimetres above the ground floor. */
  const block = (x: number, bottom: number, y: number, w: number, h: number, d: number, color: string, shine?: number) => {
    if (w <= 0 || h <= 0 || d <= 0) return;
    const geometry = new BoxGeometry(m(w), m(h), m(d));
    const mesh = new Mesh(geometry, paint(color, shine));
    mesh.position.set(m(x + w / 2 - house.w / 2), m(bottom + PLINTH + h / 2), m(y + d / 2 - house.d / 2));
    realSize(geometry, mesh.position, 1.6);
    put(mesh);
  };
  const o = WALL.outer;
  const { d, outerW, porch } = house;
  for (const q of bodies(house)) block(q.x, -PLINTH, q.y, q.w, PLINTH, q.d, look.plinth);

  house.floors.forEach((floor, i) => {
    const base = i * (ceiling + SLAB);
    const high = ceiling + SLAB;
    // Every outer wall is one piece with its openings cut out: no joints to be seen, and an arch is an arch.
    for (const x of solids(house)) {
      const [from, long] = x.vertical ? [x.y, x.d] : [x.x, x.w];
      const shape = new Shape([new Vector2(0, 0), new Vector2(m(long), 0), new Vector2(m(long), m(high)), new Vector2(0, m(high))]);
      for (const g of floor.gaps.filter((q) => q.wall === x.id)) {
        const [mid, half] = [(g.vertical ? g.y : g.x) - from, g.width / 2];
        const top = g.arch ? archPoints(g, 24).map(([a, up]) => [mid + a, g.sill + g.height - archRise(g) + up] as const) : [[mid - half, g.sill + g.height], [mid + half, g.sill + g.height]] as const;
        shape.holes.push(new Path([[mid + half, g.sill], [mid - half, g.sill], ...top].map(([a, up]) => new Vector2(m(a!), m(up!)))));
      }
      const geometry = new ExtrudeGeometry(shape, { depth: m(o), bevelEnabled: false });
      part = `devor:${i}:${sideOf(x.id)}`;
      const { material, picture } = wallPaint(i, sideOf(x.id));
      const mesh = new Mesh(geometry, material);
      if (x.vertical) geometry.rotateY(-Math.PI / 2);
      mesh.position.set(m((x.vertical ? x.x + o : from) - house.w / 2), m(base + PLINTH), m((x.vertical ? from : x.y) - house.d / 2));
      realSize(geometry, mesh.position, picture.wide, picture.high, m(PLINTH));
      put(mesh);
    }
    // The storey is closed from above, so that one cannot look through.
    for (const q of bodies(house, -o)) {
      block(q.x, base + ceiling, q.y, q.w, SLAB, q.d, '#d9d6cf');
      if (i === 0) block(q.x, -40, q.y, q.w, 40, q.d, '#cfc8bb');
    }

    for (const g of floor.gaps.filter((x) => x.kind !== 'door')) {
      part = g.kind === 'window' ? `deraza:${g.id}` : `eshik:${g.id}`;
      const { at: face, out: outward } = faceOf(house, g.wall);
      const [bottom, half] = [base + g.sill, g.width / 2];
      /** Placed by its middle along the wall, its depth from the outer face inwards. */
      const inset = (
        along: number,
        up: number,
        len: number,
        h: number,
        deep: number,
        thick: number,
        color: string,
        shine?: number,
      ) => {
        const across = outward > 0 ? face - deep - thick : face + deep;
        if (g.vertical) block(across, bottom + up, g.y + along, thick, h, len, color, shine);
        else block(g.x + along, bottom + up, across, len, h, thick, color, shine);
      };
      if (g.kind === 'window') {
        const bar = 60;
        const frame = own?.frame ?? openingsLook(house.input).frame?.color ?? (front.frames === 'yoq' ? look.trim : '#f7f6f2');
        if (g.arch) {
          const pane = new ExtrudeGeometry(new Shape([[-half, 0] as const, ...archPoints(g, 24).map(([a, up]) => [a, g.height - archRise(g) + up] as const), [half, 0] as const].map(([a, up]) => new Vector2(m(a), m(up)))), { depth: m(20), bevelEnabled: false });
          if (g.vertical) pane.rotateY(-Math.PI / 2);
          const mesh = new Mesh(pane, paint(GLASS));
          const start = outward > 0 ? face - 190 : face + 170;
          mesh.position.set(m((g.vertical ? start + 20 : g.x) - house.w / 2), m(bottom + PLINTH), m((g.vertical ? g.y : start) - house.d / 2));
          put(mesh);
        } else inset(-half, 0, g.width, g.height, 170, 20, GLASS, 0.12);
        inset(-half, 0, g.width, bar, 130, 80, frame);
        if (!g.arch) inset(-half, g.height - bar, g.width, bar, 130, 80, frame);
        const upTo = (a: number) => (g.arch ? g.height - archRise(g) + archPoints(g, 40).reduce((p, q) => (Math.abs(q[0] - a) < Math.abs(p[0] - a) ? q : p))[1] : g.height);
        for (const a of [-half, half - bar, ...Array.from({ length: leavesOf(g.width) - 1 }, (_, i) => -half + (g.width * (i + 1)) / leavesOf(g.width) - bar / 2)]) inset(a, 0, bar, Math.min(upTo(a), upTo(a + bar)), 130, 80, frame);
        if (g.arch) {
          // The frame follows the arch; what sticks out of the opening is hidden in the wall.
          const arc = archPoints(g, 24).map(([a, up]) => [a, g.height - archRise(g) + up] as const);
          const inner = arc.map(([a, up]) => [a * (1 - bar / half), up - bar * 0.9] as const).reverse();
          const geometry = new ExtrudeGeometry(new Shape([...arc, ...inner].map(([a, up]) => new Vector2(m(a), m(up)))), { depth: m(80), bevelEnabled: false });
          if (g.vertical) geometry.rotateY(-Math.PI / 2);
          const mesh = new Mesh(geometry, paint(frame));
          const start = outward > 0 ? face - 210 : face + 130;
          mesh.position.set(m((g.vertical ? start + 80 : g.x) - house.w / 2), m(bottom + PLINTH), m((g.vertical ? g.y : start) - house.d / 2));
          put(mesh);
        }
        // A sill of metal throws a line of shadow under the window.
        if (g.sill) inset(-half - 40, -30, g.width + 80, 30, -50, 180, '#d8d9d6', 0.5);
      } else {
        inset(-half, 0, g.width, g.height, 150, 60, look.door, 0.6);
        inset(half - 160, g.height / 2 - 60, 40, 160, 110, 40, '#d8c9b0', 0.3);
        if (!porch)
          for (let s = 0; s < 3; s++)
            block(g.x - half - 250 - s * 150, -150 * (s + 1), entryFace(house), g.width + 500 + s * 300, 150, 700 + s * 300, '#b9bab8');
        if (hasCanopy(house)) inset(-half - 500, g.height + 120, g.width + 1000, 160, -1000, 1000, look.trim);
      }
      if (front.frames !== 'yoq') {
        const f = 120;
        if (g.arch) {
          const ring = (more: number) => archPoints({ width: g.width + 2 * more, height: g.height + more }, 24).map(([a, up]) => [a, g.height + more - archRise({ width: g.width + 2 * more, height: g.height + more }) + up] as const);
          const geometry = new ExtrudeGeometry(new Shape([[-half - f, 0] as const, ...ring(f), [half + f, 0] as const, [half, 0] as const, ...ring(0).reverse(), [-half, 0] as const].map(([a, up]) => new Vector2(m(a), m(up)))), { depth: m(30), bevelEnabled: false });
          if (g.vertical) geometry.rotateY(-Math.PI / 2);
          const mesh = new Mesh(geometry, paint(look.trim));
          mesh.position.set(m((g.vertical ? (outward > 0 ? face + 30 : face) : g.x) - house.w / 2), m(bottom + PLINTH), m((g.vertical ? g.y : outward > 0 ? face : face - 30) - house.d / 2));
          put(mesh);
        } else inset(-half - f, g.height, g.width + 2 * f, f, -30, 30, look.trim);
        if (g.sill) inset(-half - f, -f, g.width + 2 * f, f, -30, 30, look.trim);
        if (!g.arch) for (const a of [-half - f, half]) inset(a, 0, f, g.height, -30, 30, look.trim);
      }
    }
  });

  part = 'ayvon';
  if (porch) {
    block(-o, -PLINTH, d + o, outerW, PLINTH, porch, look.plinth);
    for (const x of columns(house)) block(x - 100, 0, d + o + porch - 275, 200, 2500, 200, look.trim);
    block(-o - 200, 2500, d + o, outerW + 400, 300, porch + 150, look.trim);
    const entry = house.floors[0]?.gaps.find((g) => g.kind === 'entry');
    if (entry)
      for (let s = 0; s < 2; s++)
        block(entry.x - 750 - s * 150, -150 * (s + 2), d + o + porch, 1500 + s * 300, 150, 300 + s * 300, '#b9bab8');
  }

  part = 'tom';
  const top = wallTop(house);
  if (roof.kind === 'flat') {
    for (const q of parapet(house, 250, 60)) block(q.x, top, q.y, q.w, roof.height, q.d, look.roof);
    return group;
  }
  const made = roofShape(house)!;
  type Vec = readonly [number, number, number];
  /** Flat pieces by their corners, heights from the top of the walls; every corner has its place on the picture. */
  const sheet = (list: Vec[][], material: MeshStandardMaterial, place: (p: Vec) => [number, number]) => {
    const points = list.flatMap((p) => p.slice(2).flatMap((c, i) => [p[0]!, p[i + 1]!, c]));
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(points.flatMap(([x, y, up]) => [m(x - house.w / 2), m(top + PLINTH + up), m(y - house.d / 2)]), 3));
    geometry.setAttribute('uv', new Float32BufferAttribute(points.flatMap(place), 2));
    geometry.computeVertexNormals();
    put(new Mesh(geometry, material));
  };
  const cover = coverPicture(coverOf(house).id);
  const covered = new MeshStandardMaterial({ color: look.roof, roughness: coverOf(house).id === 'bitum' || coverOf(house).id === 'sopol' ? 0.95 : 0.6, side: DoubleSide, map: cover.map });
  const all = [...made.pieces, ...made.under];
  const slopes = [...slopesOf(made), ...slopesOf({ ...made, pieces: made.under })];
  all.forEach((p, i) => {
    const body = made.bodies[p.body]!;
    part = body.add === undefined ? 'tom' : `tom:${body.add}`;
    const q = slopes[i]!;
    const long = Math.hypot(1, q.slope);
    sheet([p.points.map(([x, y]): Vec => [x, y, heightAt(p, [x, y])])], covered, ([x, y]) => [m((x - q.low[0]) * q.along[0] + (y - q.low[1]) * q.along[1]) / cover.wide, (m((x - q.low[0]) * q.up[0] + (y - q.low[1]) * q.up[1]) * long) / cover.high]);
    // The edge of the roof has a thickness where nothing goes on beside it.
    const bottom = i < made.pieces.length ? roofEdges(made, p) : lowEdges(p);
    if (bottom.length) sheet(bottom.map(([a, b]): Vec[] => [a, b, [b[0], b[1], b[2] - 150], [a[0], a[1], a[2] - 150]]), paint(look.trim), ([x, y, up]) => [m(x + y) / 1.6, m(up) / 1.6]);
  });
  const last = house.floors.length - 1;
  for (const w of made.walls) {
    part = w.of === 'dormer' || w.of === 'fronton' ? `tom:${made.bodies.find((b) => b.of === w.of && w.points.every(([x, y]) => x >= b.rect.x - 1 && x <= b.rect.x + b.rect.w + 1 && y >= b.rect.y - 1 && y <= b.rect.y + b.rect.d + 1))?.add ?? 0}` : `devor:${last}:${w.side}`;
    const { material, picture } = wallPaint(last, w.side);
    const flank = w.side === 'ong' || w.side === 'chap';
    sheet([w.points.map(([x, y, up]): [number, number, number] => [x, y, up < 1 ? -15 : Math.max(0, up - 30)])], w.of === 'dormer' ? paint(look.trim) : material, ([x, y, up]) => [m(flank ? y - house.d / 2 : x - house.w / 2) / picture.wide, m(top + up) / picture.high]);
  }
  // Boards under the overhang.
  part = 'tom';
  for (const q of eavesBoards(made)) block(q.x, top - 24, q.y, q.w, 20, q.d, '#8d857a');
  for (const t of made.things) {
    if (t.left) continue;
    part = `tom:${t.index}`;
    if (t.kind === 'mori') {
      const head = chimneyTop(house, t);
      block(t.x - t.w / 2, top + t.z - t.w * t.rise - 50, t.y - t.w / 2, t.w, head - t.z + t.w * t.rise + 50, t.w, '#a5664b');
      block(t.x - t.w / 2 - 60, top + head, t.y - t.w / 2 - 60, t.w + 120, 60, t.w + 120, '#3b3f42', 0.5);
      continue;
    }
    if (!t.glass) continue;
    // Glass a little in front of its slope or wall, in a frame.
    const k = Math.hypot(1, t.rise);
    const out = (by: number) => (t.kind === 'oyna' ? ([-t.up_[0] * t.rise * (by / k), -t.up_[1] * t.rise * (by / k), by / k] as const) : ([-t.up_[0] * by, -t.up_[1] * by, 0] as const));
    const shift = (list: readonly Vec[], by: number) => list.map(([x, y, z]): Vec => [x + out(by)[0], y + out(by)[1], z + out(by)[2]]);
    const mid = [0, 1, 2].map((n) => t.glass!.reduce((a, p) => a + p[n]!, 0) / 4) as unknown as Vec;
    const wide = t.glass.map((p): Vec => [mid[0] + (p[0] - mid[0]) * 1.16, mid[1] + (p[1] - mid[1]) * 1.16, mid[2] + (p[2] - mid[2]) * 1.16]);
    sheet([shift(wide, 45)], paint(own?.frame ?? '#f7f6f2'), () => [0, 0]);
    sheet([shift(t.glass, 60)], paint(GLASS), () => [0, 0]);
  }
  return group;
}
/** What stands around a house by itself: paving, a way to its door, a few trees and bushes. They are decoration, not a plan. */
function garden(house: House): Group {
  const group = new Group();
  const paving = new MeshStandardMaterial({ color: '#cfc8ba', roughness: 0.95, map: grainTexture(0.12, 2600, 2.6, 6) });
  const put = (geometry: BufferGeometry, material: MeshStandardMaterial, x: number, up: number, z: number) => {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, up, z);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  };
  const place = (x: number) => m(x);
  for (const q of bodies(house, 1000)) put(new BoxGeometry(m(q.w), 0.06, m(q.d)), paving, place(q.x + q.w / 2 - house.w / 2), 0.03, place(q.y + q.d / 2 - house.d / 2));
  const front = m(house.d / 2 + WALL.outer + house.porch);
  if (house.porch) put(new BoxGeometry(m(house.outerW) + 1.6, 0.06, m(house.porch) + 0.8), paving, 0, 0.028, front - m(house.porch) / 2);
  const door = house.floors[0]?.gaps.find((g) => g.kind === 'entry');
  const dx = m((door?.x ?? house.w / 2) - house.w / 2);
  for (let i = -Math.round(m(house.d + WALL.outer - entryFace(house)) / 0.82); i < 9; i++) put(new BoxGeometry(1.6, 0.06, 0.7), paving, dx, 0.025, front + 1.9 + i * 0.82);
  const [bark, leaf, leaf2, bush] = [['#6b4d35', 1], ['#6f8f47', 0.95], ['#839f52', 0.95], ['#5d7d3f', 0.95]].map(([color, roughness]) => new MeshStandardMaterial({ color: color as string, roughness: roughness as number, flatShading: true })) as [MeshStandardMaterial, MeshStandardMaterial, MeshStandardMaterial, MeshStandardMaterial];
  const [w, d] = [m(house.outerW) / 2, m(house.outerD) / 2];
  const tree = (x: number, z: number, h: number, material: MeshStandardMaterial) => {
    put(new CylinderGeometry(0.09, 0.15, h * 0.5, 7), bark, x, h * 0.25, z);
    for (const [ox, up, oz, r] of [[0, 0.68, 0, 0.27], [0.17, 0.55, 0.08, 0.19], [-0.16, 0.57, -0.1, 0.2], [0.03, 0.52, -0.18, 0.17]] as const) put(new IcosahedronGeometry(h * r, 1), material, x + ox * h, h * up, z + oz * h);
  };
  tree(-w - 4.2, -d - 1.5, 6.4, leaf);
  tree(w + 4.6, -d - 3, 7.2, leaf2);
  tree(-w * 0.2, -d - 6.5, 7.6, leaf);
  tree(w + 6.5, d * 0.7, 4.6, leaf);
  put(new ConeGeometry(0.75, 3.4, 9), bush, -w - 2.4, 1.7, front + 1.2);
  for (const x of [-w - 0.6, -w + 0.9, -w + 2.3, w - 1.8, w - 0.4]) if (Math.abs(x - dx) > 1.9) put(new IcosahedronGeometry(0.5, 1), bush, x, 0.35, front + 1.75);
  return group;
}

/** A handle that is pulled along one line. Millimetres of the house drawing; `up` is counted from the floor of the ground storey. */
export interface Grip {
  id: string;
  name: string;
  x: number;
  y: number;
  up: number;
  along: 'x' | 'y' | 'up';
  /** One press of an arrow key. */
  step?: number;
}
export interface OutsideWants {
  onPick?: (part: OutsidePart | null) => void;
  /** Where the handle is now on its line; `done`: the finger has let it go. */
  onGrip?: (id: string, at: number, done: boolean) => void;
}
export interface OutsideView {
  /** The same house after a change: the camera stays where it is. */
  show(house: House): void;
  pick(part: OutsidePart | null): void;
  grips(list: Grip[]): void;
  close(): void;
}
/** For turning by finger. A phone draws only when something changes, and a slow one gets a lighter picture. */
/** `yard`: the whole plot with the house on it; a building: only that one. */
export function showOutside(host: HTMLElement, house: House, yard?: 'hovli' | Building, wants: () => OutsideWants = () => ({})): OutsideView {
  const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  // Neither the sun nor the house moves, so the shadow is drawn once.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  host.append(renderer.domElement);
  const scene = new Scene();
  /** The house alone, for its handles, and all that is shown. */
  let [inner, model] = [new Group(), new Group()];
  const build = (of: House) => {
    inner = buildOutside(of);
    model = yard ? buildYard(of, inner, yard === 'hovli' ? undefined : yard) : new Group().add(inner, garden(of));
    scene.add(model);
  };
  build(house);
  const plot = yard === 'hovli' ? { w: house.input.plotWidth * 1000, d: house.input.plotLength * 1000 } : yard ? sized(yard, house.input.yard?.things?.[yard] || undefined) : null;
  scene.add(new HemisphereLight('#e8f1ff', '#c9b795', 0.9));
  const [wide, high] = plot ? [m(Math.max(plot.w, plot.d)) + 1, yard === 'hovli' ? m(houseTop(house) + PLINTH) : 3] : [m(Math.max(house.outerW, house.outerD + house.porch)), m(houseTop(house) + PLINTH)];
  const dark = daylight(renderer, scene, Math.max(40, wide * 3));
  const sun = new DirectionalLight('#ffe9c8', 3.4);
  sun.position.set(-wide * 0.9, high + wide * 0.85, wide * 1.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 3;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  const lit = plot ? wide : wide * 1.25;
  Object.assign(sun.shadow.camera, { left: -lit, right: lit, top: lit, bottom: -lit, far: wide * 5 });
  scene.add(sun);
  const ground = new Mesh(new PlaneGeometry(wide * 60, wide * 60), new MeshStandardMaterial({ color: '#8fa765', roughness: 1, map: grassTexture() }));
  const { uv, position } = ground.geometry.attributes;
  for (let i = 0; i < position!.count; i++) uv!.setXY(i, position!.getX(i) / 3, position!.getY(i) / 3);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  // The plot brings ground of its own; this one lies under it.
  if (plot) ground.position.y = -0.41;
  scene.add(ground);

  const camera = new PerspectiveCamera(32, 1, 0.5, 2000);
  const middle = new Vector3(0, plot ? high * 0.2 : high * 0.42, yard === 'hovli' ? m(plot!.d) * 0.09 : plot ? 0 : m(house.porch) / 2);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enablePan = false;
  controls.maxPolarAngle = Math.PI / 2 - 0.04;
  controls.target.copy(middle);
  let asked = 0;
  let [frames, spent, last] = [0, 0, 0];
  const draw = () => {
    asked = 0;
    const now = performance.now();
    renderer.render(scene, camera);
    // While a finger turns the house: fewer than 30 pictures a second means too much detail for this phone.
    if (now - last < 250) {
      frames++;
      spent += now - last;
    }
    last = now;
    place();
    if (frames === 20) {
      if (spent / frames > 33 && renderer.getPixelRatio() > 1) {
        renderer.setPixelRatio(Math.max(1, renderer.getPixelRatio() * 0.7));
        render();
      }
      [frames, spent] = [0, 0];
    }
  };
  /** However often a finger moves, one picture for each frame of the screen. */
  const render = () => {
    asked ||= requestAnimationFrame(draw);
  };
  // What is chosen glows; the handles are usual buttons over the picture, so that they take the colours of the app.
  let chosen: OutsidePart | null = null;
  let glowing: Mesh[] = [];
  const glow = () => {
    for (const x of glowing) {
      (x.material as MeshStandardMaterial).dispose();
      x.material = x.userData.plain as MeshStandardMaterial;
    }
    glowing = [];
    if (chosen)
      model.traverse((x) => {
        if (!(x instanceof Mesh) || x.userData.part !== chosen) return;
        x.userData.plain = x.material;
        const own = (x.material as MeshStandardMaterial).clone();
        own.emissive.set(getComputedStyle(host).getPropertyValue('--brand').trim() || '#0b6e7f');
        own.emissiveIntensity = 0.55;
        x.material = own;
        glowing.push(x);
      });
    render();
  };
  let pulled: { grip: Grip; from: number } | null = null;
  const buttons = new Map<string, { el: HTMLButtonElement; grip: Grip }>();
  const spot = (g: Grip) => {
    inner.updateWorldMatrix(true, false);
    return inner.localToWorld(new Vector3(m(g.x - house.w / 2), m(g.up + PLINTH), m(g.y - house.d / 2)));
  };
  const place = () => {
    const [w, h] = [host.clientWidth, host.clientHeight];
    for (const { el, grip } of buttons.values()) {
      const at = spot(grip).project(camera);
      el.hidden = at.z > 1;
      el.style.transform = `translate(-50%, -50%) translate(${Math.min(w - 20, Math.max(20, ((at.x + 1) / 2) * w))}px, ${Math.min(h - 20, Math.max(20, ((1 - at.y) / 2) * h))}px)`;
    }
  };
  const ray = new Raycaster();
  const aim = (e: PointerEvent) => {
    const r = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(new Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera);
  };
  /** How far along the line of the handle the finger points: the nearest point of two lines. Millimetres. */
  const along = (g: Grip): number | null => {
    const from = spot(g);
    const way = spot({ ...g, [g.along]: g[g.along] + 1000 }).sub(from).normalize();
    const { origin, direction } = ray.ray;
    const b = way.dot(direction);
    const k = 1 - b * b;
    if (k < 0.02) return null;
    const gap = from.sub(origin);
    return ((b * gap.dot(direction) - gap.dot(way)) / k) * 1000;
  };
  const button = (grip: Grip) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = `grip ${grip.along}`;
    const own = { el, grip };
    let start = 0;
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      aim(e);
      start = along(own.grip) ?? 0;
      pulled = { grip: { ...own.grip }, from: own.grip[own.grip.along] };
    });
    const move = (e: PointerEvent, done: boolean) => {
      if (!pulled) return;
      aim(e);
      const now = along(pulled.grip);
      const at = now === null ? own.grip[own.grip.along] : pulled.from + now - start;
      if (done) pulled = null;
      wants().onGrip?.(grip.id, Math.round(at), done);
    };
    el.addEventListener('pointermove', (e) => move(e, false));
    el.addEventListener('pointerup', (e) => move(e, true));
    el.addEventListener('pointercancel', (e) => move(e, true));
    el.addEventListener('keydown', (e) => {
      const way = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key];
      if (!way) return;
      e.preventDefault();
      wants().onGrip?.(grip.id, own.grip[grip.along] + way * (own.grip.step ?? 100), true);
    });
    host.append(el);
    return own;
  };
  const canvas = renderer.domElement;
  let pressed: [number, number] | null = null;
  canvas.addEventListener('pointerdown', (e) => (pressed = [e.clientX, e.clientY]));
  canvas.addEventListener('pointerup', (e) => {
    const { onPick } = wants();
    if (!pressed || !onPick || Math.hypot(e.clientX - pressed[0], e.clientY - pressed[1]) > 6) return;
    aim(e);
    onPick((ray.intersectObject(model, true).find((q) => q.object.userData.part)?.object.userData.part as OutsidePart | undefined) ?? null);
  });
  const size = () => {
    const [w, h] = [host.clientWidth || 1, host.clientHeight || 1];
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  size();
  // Far enough for the whole house both across and up.
  const reach = (plot ? Math.hypot(m(plot.w), m(plot.d)) : Math.hypot(m(house.outerW), m(house.outerD + house.porch))) / 2 + 0.6;
  const half = Math.tan((camera.fov * Math.PI) / 360);
  const from = new Vector3(yard === 'hovli' ? 0.5 : 0.62, yard === 'hovli' ? 0.85 : plot ? 0.5 : 0.24, 1).normalize();
  let away = Math.max(reach / (half * camera.aspect), (high * 0.62 + 0.5) / half) + reach * (camera.aspect > 1 ? 0.75 : 0.12);
  if (yard === 'hovli' && plot) {
    // As near as all four corners of the plot and the roof in the middle allow.
    const [x, z] = [m(plot.w) / 2, m(plot.d) / 2];
    const ends = [new Vector3(-x, 0, -z), new Vector3(x, 0, -z), new Vector3(-x, 0, z), new Vector3(x, 0, z), new Vector3(0, high, 0)];
    const right = new Vector3(0, 1, 0).cross(from).normalize();
    const up = from.clone().cross(right);
    const fits = ends.map((end) => end.sub(middle).dot(from) + Math.max(Math.abs(end.dot(right)) / (half * camera.aspect), Math.abs(end.dot(up)) / half));
    away = Math.max(...fits) * 1.04;
  }
  camera.position.copy(middle).add(from.multiplyScalar(away));
  controls.minDistance = reach * (plot ? 0.4 : 1.2);
  controls.maxDistance = away * 1.8;
  controls.update();
  controls.addEventListener('change', render);
  const watch = new ResizeObserver(() => {
    size();
    renderer.render(scene, camera);
    place();
  });
  watch.observe(host);
  renderer.render(scene, camera);
  return {
    show: (next) => {
      house = next;
      glowing = [];
      scene.remove(model);
      free(model);
      build(next);
      renderer.shadowMap.needsUpdate = true;
      glow();
    },
    pick: (part) => {
      if (part === chosen) return;
      chosen = part;
      glow();
    },
    grips: (list) => {
      for (const [id, { el }] of buttons)
        if (!list.some((g) => g.id === id)) {
          el.remove();
          buttons.delete(id);
        }
      for (const g of list) {
        const own = buttons.get(g.id) ?? button(g);
        own.grip = g;
        own.el.setAttribute('aria-label', g.name);
        own.el.title = g.name;
        buttons.set(g.id, own);
      }
      render();
    },
    close: () => {
      cancelAnimationFrame(asked);
      for (const { el } of buttons.values()) el.remove();
      watch.disconnect();
      controls.dispose();
      free(scene);
      dark();
      sun.shadow.map?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}
function free(scene: Object3D): void {
  scene.traverse((x) => {
    if (!(x instanceof Mesh)) return;
    x.geometry.dispose();
    for (const own of [x.material, x.userData.plain] as (MeshStandardMaterial | undefined)[]) {
      // Pictures of walls and roofs are kept for the next change.
      if (own?.map && !own.map.userData.kept) own.map.dispose();
      own?.dispose();
    }
  });
}
