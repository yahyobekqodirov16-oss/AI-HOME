/** Small pictures of the furniture for the app, drawn from the same bodies as the 3D view. Run: node tooling/pictures.mjs */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { PIECES, modelsOf, type PieceType } from '../../../shared/house-look';
import { buildPiece } from '../src/pieces';

const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
renderer.setSize(320, 240);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
const environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment()).texture;
const names = Object.entries(PIECES).flatMap(([type, p]) => (p.uses.length ? (modelsOf(type).length ? modelsOf(type).map((m) => [type, m.id]) : [[type, '']]) : []));
async function picture(type: string, model: string): Promise<string> {
  const { w, d } = PIECES[type as PieceType];
  const scene = new THREE.Scene();
  scene.environment = environment;
  scene.environmentIntensity = 0.7;
  const sun = new THREE.DirectionalLight('#fff', 2.4);
  sun.position.set(2, 4, 3);
  scene.add(sun);
  const piece = buildPiece({ id: 'x', type, x: 0, y: 0, w, d, turn: 0, wood: '#b88a58', soft: '#b8a88f', rug: null, clear: true, ...(model && { model: model as 'loft' }) }, () => undefined);
  scene.add(piece);
  for (let i = 0; i < 40 && (!piece.children.length || i < 6); i++) await new Promise((r) => setTimeout(r, 100));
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
  renderer.render(scene, camera);
  return renderer.domElement.toDataURL('image/webp', 0.86);
}
Object.assign(window, { names, picture });
