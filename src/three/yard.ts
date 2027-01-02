/** The whole plot in light 3D: the same yard as on the drawings, with the house in its place. */
import { BoxGeometry, ConeGeometry, CylinderGeometry, ExtrudeGeometry, Group, IcosahedronGeometry, Mesh, MeshStandardMaterial, Path, Shape, SphereGeometry, Vector2, type BufferGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { frontLook, toPlot } from '../../shared/drawing.js';
import type { House } from '../../shared/house-maker.js';
import { blocksOfBuilding, planOf } from '../../shared/buildings.js';
import { CAR_PAINT } from '../../shared/car-shape.js';
import { fenceSides } from '../../shared/fence-blocks.js';
import { isOwnShape } from '../../shared/plot-shape.js';
import { isBuilding, type Building } from '../../shared/yard-things.js';
import { CLEAR, putCar, putExtra } from './yard-extras.js';
import { cutOut, makeYard, type AreaKind, type YardShed } from '../../shared/yard.js';

const AREA: Record<AreaKind, [color: string, top: number]> = {
  'yo‘l': ['#6b6e71', -40],
  trotuar: ['#c2bcb0', 20],
  ariq: ['#7aa3b5', -180],
  'ko‘cha-bog‘': ['#8da36a', 0],
  maydon: ['#b9b1a4', 60],
  'yo‘lak': ['#cfc5b4', 50],
  maysa: ['#86a35c', 12],
  gulzor: ['#7a5a40', 40],
  ekin: ['#6e4f34', 110],
  'bog‘': ['#93a86d', 6],
};
const GREEN: Record<string, string> = { atirgul: '#c2566c', chinor: '#5f8747', anor: '#6b8d4a', olma: '#75984f', nok: '#6f934c' };
const LOOK: Record<string, string> = { concrete: '#b9b6ae', glass: '#8fb4c4', gate: '#5b4636', dark: '#2f3335', steel: '#b9bcbf', soffit: '#a87343', trim: '#6b4a30', accent: '#a5764a', white: '#f3f2ee', earth: '#a0633c', marble: '#ded6c8', poolWater: '#3f9db8', fence: '#e4d9c3' };

export function buildYard(house: House, inner: Group, only?: Building): Group {
  const yard = makeYard(house);
  const { W, D } = yard;
  const look = frontLook(house);
  const colorOf = (name: string) => (name === 'wall' ? look.wall : name === 'roof' ? look.roof : name === 'frame' ? look.trim : (LOOK[name] ?? name)) as string;
  /** Everything of one colour becomes one mesh: a phone draws few large things faster than many small ones. */
  const parts = new Map<string, BufferGeometry[]>();
  const shed = only && yard.sheds.find((s) => s.kind === only);
  const [cx, cy] = shed ? [shed.x + shed.w / 2, shed.y + shed.d / 2] : [W / 2, D / 2];
  /** What a finger taps: the fence and the gates are meshes of their own. */
  let tapped = '';
  const add = (color: string, geometry: BufferGeometry, x: number, up: number, y: number) => {
    geometry.translate((x - cx) / 1000, up / 1000, (y - cy) / 1000);
    geometry.deleteAttribute('uv');
    const key = `${tapped}|${color}`;
    const list = parts.get(key) ?? [];
    list.push(geometry.index ? geometry.toNonIndexed() : geometry);
    parts.set(key, list);
  };
  const block = (color: string, x: number, up: number, y: number, w: number, h: number, d: number) => {
    if (w > 0 && h > 0 && d > 0) add(color, new BoxGeometry(w / 1000, h / 1000, d / 1000), x + w / 2, up + h / 2, y + d / 2);
  };
  const post = (color: string, x: number, up: number, y: number, r: number, h: number) => add(color, new CylinderGeometry(r / 1000, r / 1000, h / 1000, 10), x, up + h / 2, y);

  /** A flat piece of ground in any shape; `holes` are open. */
  const slab = (color: string, points: readonly [number, number][], up: number, h: number, holes: [number, number, number, number][] = []) => {
    const at = ([x, y]: readonly [number, number]) => new Vector2(x / 1000, -y / 1000);
    const shape = new Shape(points.map(at));
    for (const [x, y, w, d] of holes) shape.holes.push(new Path([[x, y], [x + w, y], [x + w, y + d], [x, y + d]].map((p) => at(p as [number, number]))));
    const g = new ExtrudeGeometry(shape, { depth: h / 1000, bevelEnabled: false });
    g.rotateX(-Math.PI / 2);
    add(color, g, 0, up, 0);
  };

  function stand(s: YardShed): void {
    const { x, y, w, d, h } = s;
    const at = (list: ReturnType<typeof blocksOfBuilding>) => list.forEach((b) => block(colorOf(b.look), x + b.x, b.up, y + b.y, b.w, b.h, b.d));
    if (isBuilding(s.kind)) {
      at(blocksOfBuilding(planOf(s.kind, w, d)));
      if (s.kind === 'tandir') add(LOOK.earth!, new CylinderGeometry(0.28, 0.55, 0.9, 20), x + w / 2, 510, y + d - 850);
    } else if (s.kind === 'qozonxona') {
      at(blocksOfBuilding({ ...planOf('oshxona', w, d), kind: 'garaj', holes: [{ side: 'old', kind: 'eshik', at: 400, width: 900, sill: 0, height: 2100 }, { side: 'old', kind: 'deraza', at: 1900, width: 900, sill: 1140, height: 900 }] }));
      post(LOOK.steel!, x + w * 0.7, h, y + d * 0.35, 90, 1500);
    } else if (s.kind === 'avto') {
      for (const px of [x + 60, x + w - 180]) for (const py of [y + 60, y + d - 180]) block(LOOK.dark!, px, 0, py, 120, h, 120);
      block(look.roof, x - 230, h, y - 250, w + 460, 140, d + 500);
    } else if (s.kind === 'ayvoncha') {
      for (const px of [x + 60, x + w - 180]) for (const py of [y + 60, y + d / 2 - 60, y + d - 180]) block(LOOK.trim!, px, 0, py, 120, h, 120);
      for (let k = 0; k < 9; k++) block(LOOK.accent!, x - 200, h, y - 100 + ((d + 120) * k) / 8, w + 400, 90, 60);
      block('#6f934c', x - 100, h + 90, y - 50, w + 200, 120, d + 100);
    } else {
      block(LOOK.trim!, x, 60, y, w, h - 60, d);
      block('#a83f35', x + 80, h, y + 80, w - 160, 110, d - 160);
      block(LOOK.accent!, x + w / 2 - 330, h + 260, y + d / 2 - 100, 660, 50, 660);
    }
  }

  if (shed) {
    for (const r of cutOut([shed.x - 12_000, shed.y - 12_000, shed.w + 24_000, shed.d + 24_000], shed.kind === 'hovuz' ? [[shed.x, shed.y, shed.w, shed.d]] : [])) block('#8da36a', r[0], -400, r[1], r[2], 400, r[3]);
    for (const a of yard.areas.filter((k) => k.name === 'Hovuz cheti' || k.name === `${shed.name} oldi`)) block(AREA['yo‘lak'][0], a.x, 0, a.y, a.w, 50, a.d);
    if (shed.kind === 'garaj') block(AREA.maydon[0], shed.x + 500, 0, shed.y + shed.d, shed.w - 1000, 60, 5000);
    stand(shed);
  } else {
    const out = 60_000;
    const pools = yard.sheds.filter((s) => s.kind === 'hovuz').map((s): [number, number, number, number] => [s.x, s.y, s.w, s.d]);
    const own = isOwnShape(house.input);
    if (own) {
      for (const r of cutOut([0, 0, W, D], pools)) block('#a9b38f', r[0], -400, r[1], r[2], 360, r[3]);
      slab('#93a86d', yard.corners, -380, 380, pools);
    } else for (const r of cutOut([0, 0, W, D], pools)) block('#93a86d', r[0], -400, r[1], r[2], 400, r[3]);
    for (const [x, y, w, d] of [[-out, -out, W + 2 * out, out], [-out, 0, out, D], [W, 0, out, D]] as const) block('#a9b38f', x, -420, y, w, 415, d);
    for (const a of yard.areas) {
      const [color, top] = AREA[a.kind];
      const wide = a.y >= D && a.kind !== 'maydon' && a.kind !== 'yo‘lak';
      if (a.kind === 'maysa' || a.kind === 'bog‘') continue;
      if (a.poly) slab(color, a.poly, -300, 300 + top + (a.name === 'Otmostka' ? -6 : 0));
      else block(color, wide ? -out : a.x, -400, a.y, wide ? W + 2 * out : a.w, 400 + top + (a.name === 'Otmostka' ? -6 : a.name === 'Ishkom osti' ? 4 : 0), a.d);
      if (a.kind === 'ekin') for (let i = 0; i < Math.floor(a.w / 450); i++) for (const row of [0.3, 0.7]) add('#5f8f3e', new ConeGeometry(0.14, 0.34, 6), a.x + 220 + i * 450, 260, a.y + a.d * row);
      if (a.kind === 'gulzor') for (let i = 0; i < Math.floor(a.w / 600); i++) add(['#d98fa5', '#e3c35f', '#b887c4'][i % 3]!, new IcosahedronGeometry(0.17, 0), a.x + 300 + i * 600, 190, a.y + a.d / 2);
    }
    yard.sheds.forEach(stand);
    for (const s of yard.extras) putExtra(s, add);
    for (const c of yard.cars) putCar(c, add);
    for (const t of yard.trees) {
      const [r, h] = [t.r / 1000, t.h / 1000];
      if (t.kind === 'atirgul') {
        add('#5f8747', new IcosahedronGeometry(0.3, 0), t.x, 300, t.y);
        add(GREEN.atirgul!, new IcosahedronGeometry(0.2, 0), t.x, 560, t.y);
        continue;
      }
      add('#6b4d35', new CylinderGeometry(0.07, 0.11, h * 0.5, 7), t.x, h * 250, t.y);
      const crown = new IcosahedronGeometry(r, 1);
      crown.scale(1, (h * 0.66) / (2 * r), 1);
      add(GREEN[t.kind] ?? '#7ba055', crown, t.x, h * 670, t.y);
    }
    // The fence and the gates: the same blocks as in the catalog pictures.
    for (const side of fenceSides(yard)) {
      const turn = (-side.turn * Math.PI) / 180;
      for (const b of side.blocks) {
        const g = b.ball ? new SphereGeometry(b.w / 2000, 12, 8) : new BoxGeometry(b.w / 1000, b.h / 1000, b.d / 1000);
        if (b.tilt) g.rotateX((b.tilt * Math.PI) / 180);
        g.translate((b.x + b.w / 2) / 1000, 0, (b.t + b.d / 2) / 1000);
        g.rotateY(turn);
        tapped = b.part;
        add(b.colour, g, side.at[0], b.up + b.h / 2, side.at[1]);
      }
    }
    tapped = '';
    const [hx, hy] = toPlot(house)(house.w / 2, house.d / 2);
    inner.position.set((hx - cx) / 1000, 0, (hy - cy) / 1000);
    if (house.sideways) inner.rotation.y = -Math.PI / 2;
  }
  const group = new Group();
  const glossy = new Set(['#1c2529', ...yard.cars.map((c) => CAR_PAINT[c.colour][1])]);
  for (const [key, list] of parts) {
    const [part, color] = key.split('|') as [string, string];
    const geometry = mergeGeometries(list);
    for (const g of list) g.dispose();
    const water = color === LOOK.poolWater;
    const clear = color === CLEAR;
    const mesh = new Mesh(geometry, new MeshStandardMaterial({ color, roughness: water || clear ? 0.15 : glossy.has(color) ? 0.35 : 0.92, flatShading: color === '#7ba055', ...(clear && { transparent: true, opacity: 0.3, depthWrite: false }) }));
    mesh.castShadow = !clear;
    mesh.receiveShadow = true;
    if (part) mesh.userData.part = part;
    group.add(mesh);
  }
  if (!shed) group.add(inner);
  return group;
}
