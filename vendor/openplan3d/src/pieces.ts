/** Furniture: Kenney's models (CC0) put together to the real sizes of the plan, in the wood and the cloth that were chosen. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { carpet } from '../../../shared/carpet';
import { blocksOf, type Paint } from '../../../shared/piece-shapes';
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
  model?: 'zamonaviy' | 'klassik' | 'loft' | 'skandinav';
  rug: readonly [string, string, string | null, string | null] | null;
  /** No window behind it: cupboards can hang there. */
  clear: boolean;
}
const material = (color: string, roughness = 0.85) => new THREE.MeshStandardMaterial({ color, roughness });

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

  // Sofas, armchairs, low tables and chairs: the same body as in the pictures of the computer.
  const blocks = blocksOf(p);
  if (blocks) {
    const paints: Record<Paint, THREE.Material> = { soft: material(p.soft, 0.95), quiet: material('#e6dfd0', 0.95), wood: material(p.wood, 0.7), metal: material('#2a2c2e', 0.5) };
    for (const b of blocks) {
      const [bw, bh, bd] = [b.w / 10, b.h / 10, b.d / 10];
      const r = Math.min(b.r / 10, bw / 2.01, bh / 2.01, bd / 2.01);
      const mesh = new THREE.Mesh(b.round ? new THREE.CylinderGeometry(bw / 2, bw / 2, bh, bw > 20 ? 40 : 14).scale(1, 1, bd / bw) : new RoundedBoxGeometry(bw, bh, bd, r > 2 ? 4 : 2, r), paints[b.paint]);
      mesh.position.set(b.x / 10, b.up / 10 + bh / 2, b.z / 10);
      mesh.rotation.x = b.lean ?? 0;
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    }
    return group;
  }

  switch (p.type) {
    case 'bed':
      put('bedDouble', w, d, 95);
      break;
    case 'nightstand':
      put('cabinetBedDrawerTable', w, d, 50);
      put('lampRoundTable', 22, 22, 42, 0, -2, 50);
      break;
    case 'wardrobe': {
      const n = Math.max(1, Math.round(w / 90));
      for (let i = 0; i < n; i++) put('bookcaseClosedDoors', w / n, d, 235, -w / 2 + (w * (i + 0.5)) / n);
      break;
    }
    case 'tvstand':
      put('cabinetTelevision', w, d, 50);
      break;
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
    case 'table':
      put('table', w, d, 75);
      break;
    case 'desk':
      put('desk', w, d, 75);
      put('computerScreen', 48, 16, 38, 0, -d / 2 + 16, 75);
      break;
    case 'officechair':
      put('chairDesk', w, d, 98);
      break;
    case 'dresser':
      put('sideTableDrawers', w, d, 80);
      break;
    case 'lamp':
      put('lampRoundFloor', w, d, 160);
      break;
    case 'plant':
      put('pottedPlant', w, d, 115);
      break;
    case 'bookshelf':
      put('bookcaseOpen', w, d, 200);
      break;
    case 'shoecab':
      put('bookcaseClosed', w, d, 95);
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
    case 'xontaxta':
      box(p.wood, w, 5, d, 0, 30, 0, 2);
      for (const x of [-w / 2 + 9, w / 2 - 9]) for (const z of [-d / 2 + 9, d / 2 - 9]) box(p.wood, 8, 30, 8, x, 0, z, 1.5);
      break;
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
