/** Small pictures of the furniture for the app, drawn from the same bodies as the 3D view. Run: node tooling/pictures.mjs */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { PIECES, modelsOf, type PieceType } from '../../../shared/house-look';
import { buildPiece } from '../src/pieces';

const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
renderer.setSize(320, 240);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
const environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment()).texture;
const names = Object.entries(PIECES).flatMap(([type, p]) => (modelsOf(type).length ? modelsOf(type).map((m) => [type, m.id]) : p.uses.length ? [[type, '']] : []));
function stage(): THREE.Scene {
  const scene = new THREE.Scene();
  scene.environment = environment;
  scene.environmentIntensity = 0.7;
  const sun = new THREE.DirectionalLight('#fff', 2.4);
  sun.position.set(2, 4, 3);
  scene.add(sun);
  return scene;
}
/** The piece as large as the picture allows, seen from its front left. */
function shoot(scene: THREE.Scene, piece: THREE.Object3D, plain?: () => void): string {
  const box = new THREE.Box3().setFromObject(piece);
  const middle = box.getCenter(new THREE.Vector3());
  const camera = new THREE.PerspectiveCamera(20, 4 / 3, 1, 9999);
  const way = new THREE.Vector3(0.5, 0.36, 1).normalize();
  camera.position.copy(middle).addScaledVector(way, 2000);
  camera.lookAt(middle);
  camera.updateMatrixWorld();
  // As near as the corners allow.
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(camera));
  const reach = Math.max(...corners.flatMap((c) => [Math.abs(c.x), Math.abs(c.y)]));
  camera.zoom = 0.94 / reach;
  camera.updateProjectionMatrix();
  if (plain) {
    plain();
    renderer.toneMapping = THREE.NoToneMapping;
  }
  renderer.render(scene, camera);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  return renderer.domElement.toDataURL('image/webp', plain ? 1 : 0.86);
}
async function picture(type: string, model: string): Promise<string> {
  const { w, d } = PIECES[type as PieceType];
  const scene = stage();
  const piece = buildPiece({ id: 'x', type, x: 0, y: 0, w, d, turn: 0, wood: '#b88a58', soft: '#b8a88f', rug: null, clear: true, ...(model && { model: model as 'loft' }) }, () => undefined);
  scene.add(piece);
  for (let i = 0; i < 40 && (!piece.children.length || i < 6); i++) await new Promise((r) => setTimeout(r, 100));
  return shoot(scene, piece);
}
/** A finished model: its picture, its mean colour without light, and its size in millimetres. */
async function ready(file: string) {
  const bytes = Uint8Array.from(atob(file), (c) => c.charCodeAt(0));
  const { scene: piece } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes.buffer, '');
  piece.scale.setScalar(100);
  const scene = stage();
  scene.add(piece);
  const size = new THREE.Box3().setFromObject(piece).getSize(new THREE.Vector3()).multiplyScalar(10);
  const image = shoot(scene, piece);
  const flat = new Image();
  flat.src = shoot(scene, piece, () =>
    piece.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const m = o.material as THREE.MeshStandardMaterial;
      o.material = new THREE.MeshBasicMaterial({ map: m.map, color: m.color, side: m.side, visible: m.opacity > 0.6 });
    }),
  );
  await flat.decode();
  const pen = new OffscreenCanvas(80, 60).getContext('2d')!;
  pen.drawImage(flat, 0, 0, 80, 60);
  const dots = pen.getImageData(0, 0, 80, 60).data;
  const sum = [0, 0, 0, 0];
  for (let i = 0; i < dots.length; i += 4) if (dots[i + 3]! > 250) [0, 1, 2].forEach((k) => (sum[k]! += dots[i + k]!)), sum[3]!++;
  piece.traverse((o) => o instanceof THREE.Mesh && (o.geometry.dispose(), (o.material as THREE.MeshBasicMaterial).map?.dispose()));
  return { image, color: sum.slice(0, 3).map((v) => Math.round(v / Math.max(1, sum[3]!))), size: [size.x, size.y, size.z].map(Math.round) };
}
Object.assign(window, { names, picture, ready });
