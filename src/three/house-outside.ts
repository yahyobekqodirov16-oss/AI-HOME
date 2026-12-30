/** The house from outside in 3D: the same walls, openings, veranda and roof as on the facade drawings. */
import {
  BoxGeometry,
  BufferGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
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
import { FRONT_LOOK, columns, houseTop, wallTop } from '../../shared/drawing.js';
import { CEILING, PLINTH, SLAB, WALL, leavesOf, type House, type HouseGap } from '../../shared/house-maker.js';

import { StillCamera, skyBackground } from './still.js';
import { brickTexture, grainTexture, realSize, roofTexture } from './surfaces.js';

const m = (mm: number) => mm / 1000;
const GLASS = '#9cc3d6';

/** Metres; x to the right of the drawing, z towards the street, the ground at 0. */
export function buildOutside(house: House): Group {
  const group = new Group();
  const look = FRONT_LOOK[house.input.front];
  const { roof } = house;
  const paints = new Map<string, MeshStandardMaterial>();
  let [brickMap, grainMap, roofMap]: (Texture | undefined)[] = [];
  const tiles = () => (roofMap ??= roofTexture());
  const bricks = () => (brickMap ??= brickTexture());
  const grain = () => (grainMap ??= grainTexture(0.07, 2600, 1.1, 3));
  const paint = (color: string, shine = 0.9) => {
    const known = paints.get(color);
    if (known) return known;
    const brick = color === look.wall && house.input.front === 'gishtli';
    const metal = color === look.roof && roof.kind !== 'flat';
    const plain = shine >= 0.9 && !color.startsWith('#9c');
    const made = new MeshStandardMaterial({ color: brick ? '#ffffff' : color, roughness: shine, side: DoubleSide, ...(plain && { map: brick ? bricks() : metal ? tiles() : grain() }) });
    paints.set(color, made);
    return made;
  };
  /** A box by its corner and size, in millimetres above the ground floor. */
  const block = (x: number, bottom: number, y: number, w: number, h: number, d: number, color: string, shine?: number) => {
    const geometry = new BoxGeometry(m(w), m(h), m(d));
    const mesh = new Mesh(geometry, paint(color, shine));
    mesh.position.set(m(x + w / 2 - house.w / 2), m(bottom + PLINTH + h / 2), m(y + d / 2 - house.d / 2));
    if (color === look.wall && house.input.front === 'gishtli') realSize(geometry, mesh.position, 0.52, 0.3, m(PLINTH));
    else realSize(geometry, mesh.position, 1.6);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  };
  const o = WALL.outer;
  const { w, d, outerW, outerD, porch } = house;
  block(-o, -PLINTH, -o, outerW, PLINTH, outerD, look.plinth);

  house.floors.forEach((floor, i) => {
    const base = i * (CEILING + SLAB);
    const high = CEILING + SLAB;
    /** A wall in pieces around its openings. */
    const wall = (gaps: HouseGap[], from: number, to: number, put: (a: number, b: number, len: number, h: number) => void) => {
      let at = from;
      for (const g of [...gaps].sort((p, q) => (p.vertical ? p.y - q.y : p.x - q.x))) {
        const start = (g.vertical ? g.y : g.x) - g.width / 2;
        put(at, 0, start - at, high);
        if (g.sill) put(start, 0, g.width, g.sill);
        put(start, g.sill + g.height, g.width, high - g.sill - g.height);
        at = start + g.width;
      }
      put(at, 0, to - at, high);
    };
    for (const [id, y] of [
      ['shimol', -o],
      ['janub', d],
    ] as const)
      wall(
        floor.gaps.filter((g) => g.wall === id),
        -o,
        w + o,
        (a, b, len, h) => block(a, base + b, y, len, h, o, look.wall),
      );
    for (const [id, x] of [
      ['garb', -o],
      ['sharq', w],
    ] as const)
      wall(
        floor.gaps.filter((g) => g.wall === id),
        0,
        d,
        (a, b, len, h) => block(x, base + b, a, o, h, len, look.wall),
      );
    // The storey is closed from above, so that one cannot look through.
    block(0, base + CEILING, 0, w, SLAB, d, '#d9d6cf');
    if (i === 0) block(0, -40, 0, w, 40, d, '#cfc8bb');

    for (const g of floor.gaps.filter((x) => x.kind !== 'door')) {
      const outward = g.wall === 'janub' || g.wall === 'sharq' ? 1 : -1;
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
        const face = g.wall === 'janub' ? d + o : g.wall === 'sharq' ? w + o : -o;
        const across = outward > 0 ? face - deep - thick : face + deep;
        if (g.vertical) block(across, bottom + up, g.y + along, thick, h, len, color, shine);
        else block(g.x + along, bottom + up, across, len, h, thick, color, shine);
      };
      if (g.kind === 'window') {
        const bar = 60;
        const frame = house.input.front === 'zamonaviy' ? look.trim : house.input.front === 'milliy' ? look.trim : '#f7f6f2';
        inset(-half, 0, g.width, g.height, 170, 20, GLASS, 0.12);
        inset(-half, 0, g.width, bar, 130, 80, frame);
        inset(-half, g.height - bar, g.width, bar, 130, 80, frame);
        for (const a of [-half, half - bar, ...Array.from({ length: leavesOf(g.width) - 1 }, (_, i) => -half + (g.width * (i + 1)) / leavesOf(g.width) - bar / 2)]) inset(a, 0, bar, g.height, 130, 80, frame);
      } else {
        inset(-half, 0, g.width, g.height, 150, 60, '#5b4636', 0.6);
        inset(half - 160, g.height / 2 - 60, 40, 160, 110, 40, '#d8c9b0', 0.3);
        if (!porch)
          for (let s = 0; s < 3; s++)
            block(g.x - half - 250 - s * 150, -150 * (s + 1), d + o, g.width + 500 + s * 300, 150, 700 + s * 300, '#b9bab8');
        if (house.input.front === 'zamonaviy') inset(-half - 500, g.height + 120, g.width + 1000, 160, -1000, 1000, look.trim);
      }
      if (house.input.front === 'klassik' || house.input.front === 'gishtli') {
        const f = 120;
        inset(-half - f, g.height, g.width + 2 * f, f, -30, 30, look.trim);
        if (g.sill) inset(-half - f, -f, g.width + 2 * f, f, -30, 30, look.trim);
        for (const a of [-half - f, half]) inset(a, 0, f, g.height, -30, 30, look.trim);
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
    for (const [x, y, len, deep] of [
      [-o - 60, -o - 60, outerW + 120, 250],
      [-o - 60, d + o + 60 - 250, outerW + 120, 250],
      [-o - 60, -o + 190, 250, outerD - 380],
      [w + o + 60 - 250, -o + 190, 250, outerD - 380],
    ] as const)
      block(x, top, y, len, roof.height, deep, look.roof);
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

export interface OutsideView {
  close(): void;
}
/** For turning by finger. A phone draws only when something changes, and a slow one gets a lighter picture. */
export function showOutside(host: HTMLElement, house: House, background: string): OutsideView {
  const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  // Neither the sun nor the house moves, so the shadow is drawn once.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  host.append(renderer.domElement);
  const scene = new Scene();
  scene.background = new Color(background);
  const model = buildOutside(house);
  scene.add(model, new HemisphereLight('#f4f8ff', '#b9b09c', 2.1));
  const [wide, high] = [m(Math.max(house.outerW, house.outerD + house.porch)), m(houseTop(house) + PLINTH)];
  const sun = new DirectionalLight('#fff0d8', 2.8);
  sun.position.set(-wide, high + wide, wide * 1.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -wide, right: wide, top: wide, bottom: -wide, far: wide * 5 });
  scene.add(sun);
  const ground = new Mesh(new PlaneGeometry(wide * 80, wide * 80), new MeshStandardMaterial({ color: '#a9b38f', roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const camera = new PerspectiveCamera(32, 1, 0.5, 2000);
  const middle = new Vector3(0, high * 0.42, m(house.porch) / 2);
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
  const reach = Math.hypot(m(house.outerW), m(house.outerD + house.porch)) / 2 + 0.6;
  const half = Math.tan((camera.fov * Math.PI) / 360);
  const away = Math.max(reach / (half * camera.aspect), (high * 0.62 + 0.5) / half) + reach * (camera.aspect > 1 ? 1.1 : 0.3);
  camera.position.copy(middle).add(new Vector3(0.62, 0.24, 1).normalize().multiplyScalar(away));
  controls.minDistance = reach * 1.2;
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
/** The outside as a picture for the PDF: grass, a path and a clear sky. */
export async function outsidePicture(house: House): Promise<string> {
  const camera = new StillCamera(1520, 860, 2500);
  const background = skyBackground();
  const model = buildOutside(house);
  const lawn = new Mesh(new PlaneGeometry(2000, 2000), new MeshStandardMaterial({ color: '#8fa06c', roughness: 1, map: grainTexture(0.24, 2600, 2.5, 9) }));
  (lawn.material as MeshStandardMaterial).map?.repeat.set(700, 700);
  lawn.rotation.x = -Math.PI / 2;
  lawn.receiveShadow = true;
  model.add(lawn);
  const [x, z, top] = [m(house.outerW / 2), m(house.outerD / 2), m(houseTop(house) + PLINTH)];
  const paving = new Mesh(new BoxGeometry(2 * x + 2, 0.04, 2 * z + 2 + 2 * m(house.porch)), new MeshStandardMaterial({ color: '#c9c5bb', roughness: 0.95, map: grainTexture(0.1, 2600, 1.2, 3) }));
  paving.position.y = 0.01;
  paving.receiveShadow = true;
  const entry = house.floors[0]?.gaps.find((g) => g.kind === 'entry');
  const path = new Mesh(new BoxGeometry(1.6, 0.04, 40), paving.material);
  path.position.set(m((entry?.x ?? house.w / 2) - house.w / 2), 0.008, z + 20);
  path.receiveShadow = true;
  model.add(paving, path);
  const front = z + m(house.porch);
  try {
    return await camera.jpeg({
      model,
      frame: [-x, x].flatMap((a) => [-z, front].flatMap((c) => [0, top].map((up) => new Vector3(a, up, c)))),
      way: [0.6, 0.13, 1],
      background,
      fill: 0.82,
      fov: 32,
    });
  } finally {
    free(model);
    background.dispose();
    camera.close();
  }
}
