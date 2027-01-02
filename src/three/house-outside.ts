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
  type Texture,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { FRONT_LOOK, columns, hasCanopy, houseTop, wallTop } from '../../shared/drawing.js';
import { bodies, faceOf, parapet, solids } from '../../shared/house-shape.js';
import { pitchedRoof, roofFaces } from '../../shared/house-stages.js';
import { archPoints, archRise, frontOf, PLINTH, SLAB, WALL, leavesOf, type House } from '../../shared/house-maker.js';

import { sized, type Building } from '../../shared/yard-things.js';
import { buildYard } from './yard.js';
import { daylight, glass, grassTexture } from './daylight.js';
import { brickTexture, grainTexture, realSize, roofTexture } from './surfaces.js';

const m = (mm: number) => mm / 1000;
const GLASS = '#9cc3d6';

/** Metres; x to the right of the drawing, z towards the street, the ground at 0. */
export function buildOutside(house: House): Group {
  const { ceiling } = house.tall;
  const group = new Group();
  const look = FRONT_LOOK[house.input.front];
  const { roof } = house;
  const front = frontOf(house);
  const bricky = front.facade === 'gisht';
  const paints = new Map<string, MeshStandardMaterial>();
  let [brickMap, grainMap, roofMap]: (Texture | undefined)[] = [];
  const tiles = () => (roofMap ??= roofTexture());
  const bricks = () => (brickMap ??= brickTexture());
  const grain = () => (grainMap ??= grainTexture(0.07, 2600, 1.1, 3));
  const paint = (color: string, shine = 0.9) => {
    const known = paints.get(color);
    if (known) return known;
    if (color === GLASS) {
      const made = glass();
      paints.set(color, made);
      return made;
    }
    const brick = color === look.wall && bricky;
    const metal = color === look.roof && roof.kind !== 'flat';
    const plain = shine >= 0.9 && !color.startsWith('#9c');
    const made = new MeshStandardMaterial({ color: brick ? (house.input.front === 'loft' ? '#c08a7c' : '#ffffff') : color, roughness: shine, side: DoubleSide, ...(plain && { map: brick ? bricks() : metal ? tiles() : grain() }) });
    paints.set(color, made);
    return made;
  };
  /** A box by its corner and size, in millimetres above the ground floor. */
  const block = (x: number, bottom: number, y: number, w: number, h: number, d: number, color: string, shine?: number) => {
    const geometry = new BoxGeometry(m(w), m(h), m(d));
    const mesh = new Mesh(geometry, paint(color, shine));
    mesh.position.set(m(x + w / 2 - house.w / 2), m(bottom + PLINTH + h / 2), m(y + d / 2 - house.d / 2));
    if (color === look.wall && bricky) realSize(geometry, mesh.position, 0.52, 0.3, m(PLINTH));
    else realSize(geometry, mesh.position, 1.6);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  };
  const o = WALL.outer;
  const { d, outerW, outerD, porch } = house;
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
      const mesh = new Mesh(geometry, paint(look.wall));
      if (x.vertical) geometry.rotateY(-Math.PI / 2);
      mesh.position.set(m((x.vertical ? x.x + o : from) - house.w / 2), m(base + PLINTH), m((x.vertical ? from : x.y) - house.d / 2));
      if (bricky) realSize(geometry, mesh.position, 0.52, 0.3, m(PLINTH));
      else realSize(geometry, mesh.position, 1.6);
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    }
    // The storey is closed from above, so that one cannot look through.
    for (const q of bodies(house, -o)) {
      block(q.x, base + ceiling, q.y, q.w, SLAB, q.d, '#d9d6cf');
      if (i === 0) block(q.x, -40, q.y, q.w, 40, q.d, '#cfc8bb');
    }

    for (const g of floor.gaps.filter((x) => x.kind !== 'door')) {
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
        const frame = front.frames === 'yoq' ? look.trim : '#f7f6f2';
        if (g.arch) {
          const pane = new ExtrudeGeometry(new Shape([[-half, 0] as const, ...archPoints(g, 24).map(([a, up]) => [a, g.height - archRise(g) + up] as const), [half, 0] as const].map(([a, up]) => new Vector2(m(a), m(up)))), { depth: m(20), bevelEnabled: false });
          if (g.vertical) pane.rotateY(-Math.PI / 2);
          const mesh = new Mesh(pane, paint(GLASS));
          const start = outward > 0 ? face - 190 : face + 170;
          mesh.position.set(m((g.vertical ? start + 20 : g.x) - house.w / 2), m(bottom + PLINTH), m((g.vertical ? g.y : start) - house.d / 2));
          group.add(mesh);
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
          group.add(mesh);
        }
        // A sill of metal throws a line of shadow under the window.
        if (g.sill) inset(-half - 40, -30, g.width + 80, 30, -50, 180, '#d8d9d6', 0.5);
      } else {
        inset(-half, 0, g.width, g.height, 150, 60, '#5b4636', 0.6);
        inset(half - 160, g.height / 2 - 60, 40, 160, 110, 40, '#d8c9b0', 0.3);
        if (!porch)
          for (let s = 0; s < 3; s++)
            block(g.x - half - 250 - s * 150, -150 * (s + 1), d + o, g.width + 500 + s * 300, 150, 700 + s * 300, '#b9bab8');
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
          group.add(mesh);
        } else inset(-half - f, g.height, g.width + 2 * f, f, -30, 30, look.trim);
        if (g.sill) inset(-half - f, -f, g.width + 2 * f, f, -30, 30, look.trim);
        if (!g.arch) for (const a of [-half - f, half]) inset(a, 0, f, g.height, -30, 30, look.trim);
      }
    }
  });

  if (porch) {
    block(-o, -PLINTH, d + o, outerW, PLINTH, porch, look.plinth);
    for (const x of columns(house)) block(x - 100, 0, d + o + porch - 275, 200, 2500, 200, look.trim);
    block(-o - 200, 2500, d + o, outerW + 400, 300, porch + 150, look.trim);
    const entry = house.floors[0]?.gaps.find((g) => g.kind === 'entry');
    if (entry)
      for (let s = 0; s < 2; s++)
        block(entry.x - 750 - s * 150, -150 * (s + 2), d + o + porch, 1500 + s * 300, 150, 300 + s * 300, '#b9bab8');
  }

  const top = wallTop(house);
  if (roof.kind === 'flat') {
    for (const q of parapet(house, 250, 60)) block(q.x, top, q.y, q.w, roof.height, q.d, look.roof);
  } else {
    const e = roof.eaves;
    const [x0, x1, z0, z1] = [-outerW / 2 - e, outerW / 2 + e, -outerD / 2 - e, outerD / 2 + e];
    const lean = roof.kind === 'hip' ? Math.min(outerW, outerD) / 2 + e : 0;
    const [low, high] = [top + PLINTH, top + PLINTH + roof.height];
    const corner = {
      a: [x0, low, z0],
      b: [x1, low, z0],
      c: [x1, low, z1],
      d: [x0, low, z1],
      l: [x0 + lean, high, 0],
      r: [x1 - lean, high, 0],
    };
    const faces = (list: number[][][], color: string, side = false) => {
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', new Float32BufferAttribute(list.flat(2).map(m), 3));
      geometry.setAttribute('uv', new Float32BufferAttribute(list.flat().flatMap(([x = 0, up = 0, y = 0]) => (color === look.wall ? [m(y) / 0.52, (m(up) - m(PLINTH)) / 0.3] : side ? [m(y), m(x)] : [m(x), m(y)])), 2));
      geometry.computeVertexNormals();
      const mesh = new Mesh(geometry, paint(color));
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    };
    const made = house.notches.length ? pitchedRoof(house) : null;
    if (made) {
      for (const q of roofFaces(made)) {
        const put = (u: number, s: number) => [q.low[0] + q.along[0] * u + q.up[0] * s - house.w / 2, low + s * made.slope, q.low[1] + q.along[1] * u + q.up[1] * s - house.d / 2];
        const cells = q.seen.slice(1).flatMap((n, i) => {
          const p = q.seen[i]!;
          const [k1, k2, k3, k4] = [put(p.at, p.from), put(n.at, n.from), put(n.at, n.to), put(p.at, p.to)];
          return [[k1, k2, k3], [k1, k3, k4]];
        });
        faces(cells, look.roof, q.along[0] === 0);
      }
      for (const q of bodies(house, e - 10)) block(q.x, top - 24, q.y, q.w, 20, q.d, '#8d857a');
      return group;
    }
    const { a, b, c, d: f, l, r } = corner;
    faces(
      [
        [f, c, r],
        [f, r, l],
        [b, a, l],
        [b, l, r],
      ],
      look.roof,
    );
    faces(
      [
        [a, f, l],
        [c, b, r],
      ],
      roof.kind === 'hip' ? look.roof : look.wall,
      true,
    );
    faces(
      [
        [a, b, c],
        [a, c, f],
      ],
      '#8d857a',
    );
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
  for (let i = 0; i < 9; i++) put(new BoxGeometry(1.6, 0.06, 0.7), paving, dx, 0.025, front + 1.9 + i * 0.82);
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

export interface OutsideView {
  close(): void;
}
/** For turning by finger. A phone draws only when something changes, and a slow one gets a lighter picture. */
/** `yard`: the whole plot with the house on it; a building: only that one. */
export function showOutside(host: HTMLElement, house: House, yard?: 'hovli' | Building): OutsideView {
  const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  // Neither the sun nor the house moves, so the shadow is drawn once.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  host.append(renderer.domElement);
  const scene = new Scene();
  const model = yard ? buildYard(house, buildOutside(house), yard === 'hovli' ? undefined : yard) : buildOutside(house);
  const plot = yard === 'hovli' ? { w: house.input.plotWidth * 1000, d: house.input.plotLength * 1000 } : yard ? sized(yard, house.input.yard?.things?.[yard] || undefined) : null;
  if (!yard) model.add(garden(house));
  scene.add(model, new HemisphereLight('#e8f1ff', '#c9b795', 0.9));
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
  const middle = new Vector3(0, plot ? high * 0.2 : high * 0.42, plot ? 0 : m(house.porch) / 2);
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
  });
  watch.observe(host);
  renderer.render(scene, camera);
  return {
    close: () => {
      cancelAnimationFrame(asked);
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
    (x.material as MeshStandardMaterial).map?.dispose();
    (x.material as MeshStandardMaterial).dispose();
  });
}
