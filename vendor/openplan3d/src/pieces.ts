/** Furniture: Kenney's models (CC0) put together to the real sizes of the plan, in the wood and the cloth that were chosen. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { carpet } from '../../../shared/carpet';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { blocksOf, type Block, type Paint } from '../../../shared/piece-shapes';
import type { ModelId } from '../../../shared/house-look';
import { readyOf } from '../../../shared/ready-models';
import { disposeModel, isModelDisposed, loadCatalogModel } from '$lib/utils/furnitureModelResources';

/** As on our plan: millimetres, the back is up at 0 degrees. */
export interface Piece {
  id: string;
  type: string;
  x: number;
  y: number;
  w: number;
  d: number;
  turn: number;
  wood: string;
  soft: string;
  model?: ModelId;
  /** A finished model instead of our own body. */
  ready?: string;
  rug: readonly [string, string, string | null, string | null] | null;
  /** No window behind it: cupboards can hang there. */
  clear: boolean;
}
const material = (color: string, roughness = 0.85) => new THREE.MeshStandardMaterial({ color, roughness });

/** Where the finished models lie: beside the Mini App. */
export let readyBase = '../mebel3d/';
export const setReadyBase = (path: string) => void (readyBase = path);

function shapeOf(b: Block): THREE.BufferGeometry {
  const [bw, bh, bd] = [b.w / 10, b.h / 10, b.d / 10];
  const r = Math.min(b.r / 10, bw / 2.01, bh / 2.01, bd / 2.01);
  const shape = b.ball
    ? new THREE.SphereGeometry(0.5, bw > 12 ? 20 : 10, bw > 12 ? 14 : 8).scale(bw, bh, bd)
    : b.round
      ? new THREE.CylinderGeometry((b.top ?? b.w) / 20, bw / 2, bh, bw > 20 ? 36 : 12).scale(1, 1, bd / bw)
      : r < 0.7
        ? new THREE.BoxGeometry(bw, bh, bd)
        : new RoundedBoxGeometry(bw, bh, bd, r > 2 ? 4 : 1, r);
  shape.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(b.lean ?? 0, b.spin ?? 0, b.roll ?? 0)).setPosition(b.x / 10, b.up / 10 + bh / 2, b.z / 10));
  if (!shape.index) return shape;
  const flat = shape.toNonIndexed();
  shape.dispose();
  return flat;
}
const PLAIN: Record<Exclude<Paint, 'soft' | 'quiet' | 'wood'>, [color: string, roughness: number, metalness?: number]> = {
  metal: ['#2a2c2e', 0.5], front: ['#eceae3', 0.5], brass: ['#c39a55', 0.35, 0.7], steel: ['#b9bcbf', 0.32, 0.7], glass: ['#dcebec', 0.08], mirror: ['#c3d0d6', 0.06, 0.85], ceramic: ['#f7f7f5', 0.15], screen: ['#121315', 0.25], light: ['#fff1d8', 0.9],
  leaf: ['#55753d', 0.7], clay: ['#a5623f', 0.85], straw: ['#b98f5c', 0.95], stone: ['#d8d2c6', 0.4], water: ['#8fc7d2', 0.1], red: ['#8f3a2f', 0.75], blue: ['#33506a', 0.75], sand: ['#cdb688', 0.8], green: ['#4d6145', 0.8],
};
function paintOf(paint: Paint, p: Piece): THREE.Material {
  if (paint === 'soft') return material(p.soft, 0.95);
  if (paint === 'quiet') return material('#e6dfd0', 0.95);
  if (paint === 'wood') return material(p.wood, 0.7);
  const [color, roughness, metalness = 0] = PLAIN[paint];
  const clear = paint === 'glass' ? 0.22 : paint === 'water' ? 0.35 : 1;
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, ...(clear < 1 && { transparent: true, opacity: clear, depthWrite: false }), ...(paint === 'light' && { emissive: '#ffd9a0', emissiveIntensity: 0.55 }) });
}

export function buildPiece(p: Piece, redraw: () => void): THREE.Group {
  const group = new THREE.Group();
  group.position.set(p.x / 10, 0, p.y / 10);
  group.rotation.y = (-p.turn * Math.PI) / 180;
  group.userData.pick = { kind: 'furniture', id: p.id };
  const [w, d] = [p.w / 10, p.d / 10];

  /** A model brought to a size; x and z are the middle of its place, z grows away from the wall. */
  const put = (file: string, mw: number, md: number, mh: number, x = 0, z = 0, up = 0, turn = 0) =>
    void loadCatalogModel(file).then((model) => {
      if (!model) return;
      if (isModelDisposed(group)) return disposeModel(model);
      const holder = new THREE.Group();
      model.rotation.y = (turn * Math.PI) / 180;
      holder.add(model);
      const bounds = new THREE.Box3().setFromObject(holder);
      const size = bounds.getSize(new THREE.Vector3());
      holder.scale.set(mw / size.x, mh / size.y, md / size.z);
      const middle = bounds.getCenter(new THREE.Vector3());
      holder.position.set(x - middle.x * holder.scale.x, up - bounds.min.y * holder.scale.y, z - middle.z * holder.scale.z);
      holder.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
          if (!(m instanceof THREE.MeshStandardMaterial)) continue;
          if (p.type === 'tv' && m.name === 'metal') m.color.set('#14171a');
          if (m.name === 'wood') m.color.set(p.wood);
          if (m.name === 'woodDark') m.color.set(p.wood).multiplyScalar(0.72);
          if (p.type === 'plant' && /leaf|plant|grass/i.test(m.name)) m.color.set('#6f9460');
          if (m.name === 'carpet' || m.name === 'carpetBlue') m.color.set(p.soft);
        }
      });
      group.add(holder);
      redraw();
    });
  const box = (color: string, bw: number, bh: number, bd: number, x: number, up: number, z: number, radius = 1) => {
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(bw, bh, bd, 3, radius), material(color));
    mesh.position.set(x, up + bh / 2, z);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  };

  if (p.ready) {
    // Real furniture: its own size, colours and cloth. A plain body stands there while it is on its way.
    const high = (readyOf(p.ready)?.h ?? 700) / 10;
    box('#d9d4ca', w * 0.96, high * 0.94, d * 0.96, 0, 0, 0, 3);
    const wait = group.children[0] as THREE.Mesh;
    void loadCatalogModel(new URL(`${readyBase}${p.ready}.glb`, location.href).href).then((model) => {
      if (!model) return;
      if (isModelDisposed(group)) return disposeModel(model);
      group.remove(wait);
      disposeModel(wait);
      model.scale.setScalar(100);
      group.add(model);
      redraw();
    });
    return group;
  }
  // The same body as in the pictures of the computer; one mesh for each paint, a phone draws few big things faster than many small ones.
  const blocks = blocksOf(p);
  if (blocks) {
    const byPaint = new Map<Paint, THREE.BufferGeometry[]>();
    for (const b of blocks) byPaint.set(b.paint, [...(byPaint.get(b.paint) ?? []), shapeOf(b)]);
    for (const [paint, shapes] of byPaint) {
      const mesh = new THREE.Mesh(mergeGeometries(shapes), paintOf(paint, p));
      for (const shape of shapes) shape.dispose();
      mesh.castShadow = paint !== 'glass' && paint !== 'water';
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    return group;
  }

  switch (p.type) {
    case 'tv':
      put('televisionModern', w, 14, w * 0.62, 0, 4, 78);
      break;
    case 'counter': {
      const n = Math.round(w / 60);
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + (w * (i + 0.5)) / n;
        put(i === 1 ? 'kitchenSink' : i === n - 1 ? 'kitchenStove' : i % 2 ? 'kitchenCabinet' : 'kitchenCabinetDrawer', w / n, d, i === 1 ? 104 : 90, x);
        if (p.clear) put(i === n - 1 ? 'hoodModern' : 'kitchenCabinetUpper', w / n, i === n - 1 ? 45 : 34, i === n - 1 ? 72 : 70, x, -d / 2 + 18, 148);
      }
      break;
    }
    case 'fridge':
      put('kitchenFridgeLarge', w, d, 190);
      break;
    case 'plant':
      put('pottedPlant', w, d, 115);
      break;
    case 'shower':
      put('shower', w, d, 215);
      break;
    case 'bathtub':
      put('bathtub', w, d, 60);
      break;
    case 'toilet':
      put('toilet', w, d, 78);
      break;
    case 'vanity':
      put('bathroomCabinetDrawer', w, d, 82);
      put('bathroomSinkSquare', w * 0.9, d * 0.9, 18, 0, 0, 78);
      put('bathroomMirror', w, 5, 80, 0, -d / 2 + 3, 118);
      break;
    case 'washer':
      put('washer', w, d, 85);
      break;
    case 'korpacha': {
      // Mats on a low board, a row of pillows by the wall.
      box(p.soft, w, 14, d, 0, 0, 0, 5);
      const n = Math.max(1, Math.round(w / 75));
      for (let i = 0; i < n; i++) box(i % 2 ? p.wood : p.soft, w / n - 5, 34, 13, -w / 2 + (w * (i + 0.5)) / n, 13, -d / 2 + 8, 6);
      break;
    }
    case 'rug':
      if (p.rug) {
        // One picture: many flat pieces over each other would flicker.
        const canvas = document.createElement('canvas');
        [canvas.width, canvas.height] = [1024, Math.round((1024 * p.d) / p.w)];
        const context = canvas.getContext('2d')!;
        const k = canvas.width / p.w;
        for (const { color, points } of carpet(p.w, p.d, p.rug)) {
          context.fillStyle = color;
          context.beginPath();
          for (const [x, y] of points) context.lineTo((x + p.w / 2) * k, (y + p.d / 2) * k);
          context.fill();
        }
        const map = new THREE.CanvasTexture(canvas);
        map.colorSpace = THREE.SRGBColorSpace;
        map.anisotropy = 8;
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, 1.2, d), [0, 1, 2, 3, 4, 5].map((side) => (side === 2 ? new THREE.MeshStandardMaterial({ map, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1.5, polygonOffsetUnits: -2 }) : material(p.rug![1], 1))));
        mesh.position.y = 2.6;
        mesh.receiveShadow = true;
        group.add(mesh);
      }
      break;
    default:
      box(p.wood, w, 75, d, 0, 0, 0);
  }
  return group;
}
