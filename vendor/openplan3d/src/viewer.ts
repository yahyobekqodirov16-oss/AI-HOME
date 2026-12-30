/**
 * The viewer of AI HOME, built from OpenPlan3D's own scene code (its ThreeViewer.svelte without the panels). The Mini App
 * around it owns every button: it hands over the house as an OpenPlan3D project and hears where the customer tapped.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { get } from 'svelte/store';
import type { Floor, Project } from '$lib/models/types';
import { projectSettings } from '$lib/stores/settings';
import { disposeModel } from '$lib/utils/furnitureModelResources';
import { frameScene } from '$lib/utils/frameScene';
import { readProject } from '$lib/utils/projectValidation';
import { stairCuts } from '$lib/utils/stairOpenings';
import { createSceneLights, createSky } from '$lib/utils/viewer3d/sceneEnvironment';
import { buildDoors, buildWindows } from '$lib/utils/viewer3d/sceneOpenings';
import { buildRoomSurfaces } from '$lib/utils/viewer3d/sceneRooms';
import { buildStairs } from '$lib/utils/viewer3d/sceneStairs';
import { buildWallBodies } from '$lib/utils/viewer3d/sceneWalls';
import { setFinishes, type Finish } from './finish';
import { buildPiece, type Piece } from './pieces';

type Way = 'orbit' | 'top' | 'walk';
type Part = 'wall' | 'floor' | 'door' | 'window' | 'furniture';
/** Centimetres on the plan. */
interface Area {
  name?: string;
  x: number;
  y: number;
  w: number;
  d: number;
  /** The upper edge of what is looked at, when it is lower than a room. */
  h?: number;
}

/** What the project of OpenPlan3D has no place for, see shared/open-plan.ts of the app. */
interface Own {
  finishes: Finish[];
  frame: string;
  floors: { rooms: Area[]; outer: string[]; pieces: Piece[] }[];
}

const EYE = 160;
const query = new URLSearchParams(location.search);
const light = query.has('yengil');
const dark = query.has('tungi');
const host = document.querySelector<HTMLElement>('#view')!;
const scene = new THREE.Scene();
const plain = new THREE.Color(dark ? '#23262a' : '#e9edf0');
const { skyTexture } = createSky();
const camera = new THREE.PerspectiveCamera(45, 1, 5, 20000);
const renderer = new THREE.WebGLRenderer({ antialias: !light, preserveDrawingBuffer: true });
renderer.setPixelRatio(light ? 1 : Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = !light;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.25;
host.append(renderer.domElement);
createSceneLights(scene);

const ground = new THREE.Mesh(new THREE.CircleGeometry(9000, 48), new THREE.MeshStandardMaterial({ color: dark ? '#3c4a3d' : '#b9c4a6', roughness: 1 }));
ground.rotation.x = -Math.PI / 2;
ground.position.y = -31;
ground.receiveShadow = true;
scene.add(ground);
const house = new THREE.Group();
scene.add(house);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.12;
controls.maxPolarAngle = Math.PI / 2.1;
controls.minDistance = 60;
controls.maxDistance = 6000;

let project: Project | null = null;
let floor: Floor | null = null;
let own: Own['floors'][number] | null = null;
let frame = '#e0e0e0';
let way: Way = 'orbit';
let focus: Area | null = null;
let queued = false;
/** Seconds of one full turn. */
const SPIN = 9;
const up = new THREE.Vector3(0, 1, 0);
let spinning: { left: number; last: number } | null = null;
let glide: { from: THREE.Vector3; to: THREE.Vector3; look?: [THREE.Vector3, THREE.Vector3]; start: number } | null = null;
const walls = new Map<THREE.Object3D, string>();
/** Openings by their wall: they go together with it when it is in the way. */
const parts = new Map<string, THREE.Object3D[]>();
const solid = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
const ghost = new THREE.MeshBasicMaterial({ color: dark ? '#8d979f' : '#a9b2b8', transparent: true, opacity: 0.05, depthWrite: false });

/** The thing the customer has chosen: a frame on the glass with its name, as on a photo. */
let chosen: { id: string; name: string } | null = null;
const mark = document.createElement('div');
mark.className = 'mark';
mark.hidden = true;
mark.innerHTML = '<b></b><i></i><i></i><i></i><i></i>';
host.append(mark);
const pieceOf = (id: string) => house.children.find((o) => (o.userData.pick as { id?: string } | undefined)?.id === id);
function frameIt() {
  const object = chosen && way !== 'walk' ? pieceOf(chosen.id) : undefined;
  mark.hidden = !object;
  if (!object || !chosen) return;
  const bounds = new THREE.Box3().setFromObject(object);
  if (bounds.isEmpty()) return void (mark.hidden = true);
  const [w, h] = [host.clientWidth, host.clientHeight];
  const flat = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => new THREE.Vector3(i & 1 ? bounds.max.x : bounds.min.x, i & 2 ? bounds.max.y : bounds.min.y, i & 4 ? bounds.max.z : bounds.min.z).project(camera));
  const [xs, ys] = [flat.map((p) => ((p.x + 1) / 2) * w), flat.map((p) => ((1 - p.y) / 2) * h)];
  const [left, top] = [Math.max(6, Math.min(...xs) - 6), Math.max(34, Math.min(...ys) - 6)];
  Object.assign(mark.style, { left: `${left}px`, top: `${top}px`, width: `${Math.min(w - 6, Math.max(...xs) + 6) - left}px`, height: `${Math.min(h - 6, Math.max(...ys) + 6) - top}px` });
  mark.firstElementChild!.textContent = chosen.name;
}

function draw() {
  if (queued) return;
  queued = true;
  requestAnimationFrame((now) => {
    queued = false;
    if (spinning) {
      const by = Math.min(now - spinning.last, 60) * 0.001;
      spinning.last = now;
      spinning.left -= by;
      const angle = by * ((Math.PI * 2) / SPIN);
      camera.position.sub(controls.target).applyAxisAngle(up, angle).add(controls.target);
      if (spinning.left <= 0) spinning = null;
      draw();
    }
    if (glide) {
      const t = THREE.MathUtils.smoothstep(now - glide.start, 0, 450);
      camera.position.lerpVectors(glide.from, glide.to, t);
      if (glide.look) controls.target.lerpVectors(...glide.look, t);
      if (t === 1) glide = null;
      draw();
    }
    // Its own change event asks for the next picture until the turn has settled.
    if (way !== 'walk') controls.update();
    clearTheWay();
    renderer.render(scene, camera);
    frameIt();
    renderer.domElement.dataset.rendered = 'true';
  });
}
controls.addEventListener('change', draw);

/** A wall between the eye and what is looked at turns to glass; doors and windows in it are left out. */
function clearTheWay() {
  if (!floor) return;
  const [eye, aim] = [camera.position, controls.target];
  for (const [object, id] of walls) {
    const wall = floor.walls.find((w) => w.id === id);
    if (!(object instanceof THREE.Mesh) || !wall) continue;
    const side = (p: THREE.Vector3) => (wall.end.x - wall.start.x) * (p.z - wall.start.y) - (wall.end.y - wall.start.y) * (p.x - wall.start.x);
    const away = way === 'orbit' && (focus !== null || own?.outer.includes(id) === true) && side(eye) * side(aim) < 0;
    const skin = solid.get(object) ?? object.material;
    solid.set(object, skin);
    object.material = away ? (Array.isArray(skin) ? skin.map(() => ghost) : ghost) : skin;
    object.castShadow = !away;
    for (const part of parts.get(id) ?? []) part.visible = !away;
  }
}

function build() {
  if (!project || !floor) return;
  for (const [mesh, skin] of solid) mesh.material = skin;
  solid.clear();
  walls.clear();
  parts.clear();
  disposeModel(house);
  house.clear();
  const current = floor;
  buildWallBodies(current, house, walls);
  // Their tagger: called before the parts of each opening are added, and with null at the end.
  let wallOf: string | undefined;
  let seen = house.children.length;
  const tag = (next: { id: string } | null) => {
    if (wallOf) parts.set(wallOf, [...(parts.get(wallOf) ?? []), ...house.children.slice(seen)]);
    seen = house.children.length;
    wallOf = next ? [...current.doors, ...current.windows].find((o) => o.id === next.id)?.wallId : undefined;
  };
  buildDoors(current, house, tag as Parameters<typeof buildDoors>[2]);
  buildWindows(current, house, tag as Parameters<typeof buildWindows>[2], frame);
  tag(null);
  for (const piece of own?.pieces ?? []) house.add(buildPiece(piece, draw));
  buildRoomSurfaces(current, house, get(projectSettings), stairCuts(project.floors, current.id));
  buildStairs(project.floors, current, house);
  // Our own names, large enough for a phone, instead of the program's; a lighter ceiling for the walk.
  for (const object of [...house.children]) {
    if (object instanceof THREE.Sprite) house.remove(object);
    else if (object.userData.renderExclude && object instanceof THREE.Mesh && object.material instanceof THREE.MeshStandardMaterial && object.material.side === THREE.BackSide) {
      object.material.emissive.set('#8b8984');
      object.receiveShadow = false;
    }
  }
  for (const room of own?.rooms ?? []) if (room.name && room.d > 200 && room.w > 170) house.add(nameOf(room));
  labels();
  draw();
}
/** Names only over the whole floor: in one room or on a walk they are in the way. */
function labels() {
  for (const object of house.children) if (object instanceof THREE.Sprite) object.visible = way !== 'walk' && !focus;
}
function nameOf(room: Area): THREE.Sprite {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d')!;
  const font = '600 44px system-ui, sans-serif';
  context.font = font;
  [canvas.width, canvas.height] = [Math.ceil(context.measureText(room.name ?? '').width) + 40, 68];
  context.fillStyle = 'rgba(255, 255, 255, 0.92)';
  context.roundRect(0, 0, canvas.width, canvas.height, 34);
  context.fill();
  context.fillStyle = '#111';
  context.font = font;
  context.textBaseline = 'middle';
  context.fillText(room.name ?? '', 20, 36);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, transparent: true, toneMapped: false }));
  const high = Math.min(46, ((room.w * 0.96) / canvas.width) * canvas.height);
  sprite.scale.set((high * canvas.width) / canvas.height, high, 1);
  sprite.position.set(room.x + room.w / 2, 60, room.y + room.d / 2);
  sprite.renderOrder = 10;
  return sprite;
}

function box(): THREE.Box3 {
  if (focus) return new THREE.Box3(new THREE.Vector3(focus.x, 0, focus.y), new THREE.Vector3(focus.x + focus.w, focus.h ?? 220, focus.y + focus.d));
  const all = new THREE.Box3();
  for (const w of floor?.walls ?? []) for (const p of [w.start, w.end]) all.expandByPoint(new THREE.Vector3(p.x, 0, p.y)).expandByPoint(new THREE.Vector3(p.x, 270, p.y));
  return all;
}
function place(slow = false) {
  const [from, was] = [camera.position.clone(), controls.target.clone()];
  const all = box();
  const target = new THREE.Vector3();
  frameScene(camera, all, target, { view: way === 'top' ? 'top-down' : 'perspective' });
  if (way === 'orbit') {
    // From the front and from above, the way a model of a house is looked at.
    const far = camera.position.distanceTo(target) * (focus ? 0.92 : 0.86);
    camera.position.copy(target).addScaledVector(new THREE.Vector3(0.32, 1.05, 0.78).normalize(), far);
  } else camera.position.sub(target).multiplyScalar(0.9).add(target);
  controls.target.copy(target);
  if (slow) {
    glide = { from, to: camera.position.clone(), look: [was, target], start: performance.now() };
    camera.position.copy(from);
    controls.target.copy(was);
  }
  controls.update();
  draw();
}

const look = new THREE.Euler(0, 0, 0, 'YXZ');
function startWalk() {
  const room = focus ?? largest();
  // From a corner towards the middle: the whole room is in sight.
  const at = new THREE.Vector3(room.x + room.w * 0.82, EYE, room.y + room.d * 0.84);
  const middle = new THREE.Vector3(room.x + room.w * 0.35, 115, room.y + room.d * 0.3);
  camera.position.copy(at);
  camera.lookAt(middle);
  look.setFromQuaternion(camera.quaternion);
}
function largest(): Area {
  const rooms = own?.rooms;
  if (rooms?.length) return rooms.reduce((a, b) => (b.w * b.d > a.w * a.d ? b : a));
  const all = box();
  return { x: all.min.x, y: all.min.z, w: all.max.x - all.min.x, d: all.max.z - all.min.z };
}

const ray = new THREE.Raycaster();
/** What is under the finger: the point on the plan, moved a little to this side of the surface, and the kind of thing. */
function under(event: PointerEvent): { x: number; y: number; part: Part; id?: string } | null {
  const frame = renderer.domElement.getBoundingClientRect();
  ray.setFromCamera(new THREE.Vector2(((event.clientX - frame.left) / frame.width) * 2 - 1, 1 - ((event.clientY - frame.top) / frame.height) * 2), camera);
  const hit = ray.intersectObjects(house.children, true).find(({ object }) => {
    if (object instanceof THREE.Sprite || object.userData.renderExclude) return false;
    if (object instanceof THREE.Mesh && (object.material === ghost || (Array.isArray(object.material) && object.material[0] === ghost))) return false;
    for (let o: THREE.Object3D | null = object; o; o = o.parent) if (!o.visible) return false;
    return true;
  });
  if (!hit) return null;
  const point = hit.point.clone().addScaledVector(ray.ray.direction, -8);
  let pick: { kind: string; id?: string } | undefined;
  for (let o: THREE.Object3D | null = hit.object; o && !pick; o = o.parent) pick = o.userData.pick as typeof pick;
  const kind = pick?.kind;
  const part: Part = kind === 'furniture' || kind === 'door' || kind === 'window' ? kind : walls.has(hit.object) || hit.point.y > 6 ? 'wall' : 'floor';
  return { x: point.x, y: point.z, part, ...(part === 'furniture' && pick?.id && { id: pick.id }) };
}
/** A chosen thing goes with the finger over the floor. */
let drag: { object: THREE.Object3D; from: THREE.Vector3; grip: THREE.Vector3; moved: boolean } | null = null;
const floorPlane = new THREE.Plane(up, 0);
function onFloor(event: PointerEvent): THREE.Vector3 | null {
  const frame = renderer.domElement.getBoundingClientRect();
  ray.setFromCamera(new THREE.Vector2(((event.clientX - frame.left) / frame.width) * 2 - 1, 1 - ((event.clientY - frame.top) / frame.height) * 2), camera);
  return ray.ray.intersectPlane(floorPlane, new THREE.Vector3());
}
/** Before the controls hear of it: a finger on the chosen thing moves the thing, not the camera. */
host.addEventListener(
  'pointerdown',
  (event) => {
    spinning = null;
    if (!chosen || way === 'walk' || !event.isPrimary || !viewer.onMove) return;
    if (under(event)?.id !== chosen.id) return;
    const [object, grip] = [pieceOf(chosen.id), onFloor(event)];
    if (!object || !grip) return;
    controls.enabled = false;
    drag = { object, from: object.position.clone(), grip, moved: false };
  },
  true,
);
window.addEventListener('pointermove', (event) => {
  const to = drag && event.isPrimary ? onFloor(event) : null;
  if (!drag || !to) return;
  const by = to.sub(drag.grip);
  if (!drag.moved && by.length() < 6) return;
  drag.moved = true;
  drag.object.position.copy(drag.from).add(by);
  draw();
});
const drop = () => {
  if (!drag) return;
  const { object, from, moved } = drag;
  drag = null;
  controls.enabled = way !== 'walk';
  if (!moved || !chosen) return;
  press = null;
  const { x, z } = object.position;
  object.position.copy(from);
  viewer.onMove?.(chosen.id, x, z);
  draw();
};
window.addEventListener('pointerup', drop);
window.addEventListener('pointercancel', drop);
let press: { x: number; y: number; far: number } | null = null;
renderer.domElement.addEventListener('pointerdown', (event) => {
  press = event.isPrimary ? { x: event.clientX, y: event.clientY, far: 0 } : null;
  if (glide?.look) glide = null;
});
renderer.domElement.addEventListener('pointermove', (event) => {
  if (!press || !event.isPrimary) return;
  const [dx, dy] = [event.clientX - press.x, event.clientY - press.y];
  press.far += Math.hypot(dx, dy);
  [press.x, press.y] = [event.clientX, event.clientY];
  if (way !== 'walk') return;
  look.y += dx * 0.0045;
  look.x = THREE.MathUtils.clamp(look.x + dy * 0.0045, -1.2, 1.2);
  camera.quaternion.setFromEuler(look);
  draw();
});
renderer.domElement.addEventListener('pointerup', (event) => {
  const tapped = press && press.far < 9;
  press = null;
  if (!tapped) return;
  const hit = under(event);
  if (!hit) return;
  if (way === 'walk' && hit.part === 'floor') {
    glide = { from: camera.position.clone(), to: new THREE.Vector3(hit.x, EYE, hit.y), start: performance.now() };
    draw();
    return;
  }
  viewer.onTap?.(hit.x, hit.y, hit.part, hit.id);
});
new ResizeObserver(() => {
  const [w, h] = [host.clientWidth, host.clientHeight];
  if (!w || !h) return;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  labels();
  draw();
}).observe(host);

const viewer = {
  /** Shows a storey of a house. The camera stays where it is while the same storey only changes its look. */
  open(next: unknown, level: number) {
    const before = floor?.id;
    // The checker of the program itself: a broken house is refused here, not drawn half.
    const read = readProject(next as Record<string, unknown>);
    const { finishes, floors, frame: window } = (next as { aiHome: Own }).aiHome;
    setFinishes(finishes, build);
    [project, frame, own] = [read, window, floors[level] ?? floors[0] ?? null];
    floor = project.floors[level] ?? project.floors[0] ?? null;
    if (floor?.id !== before) focus = null;
    build();
    if (floor?.id === before) return;
    if (way === 'walk') startWalk();
    else place();
  },
  view(next: Way) {
    way = next;
    glide = null;
    spinning = null;
    controls.enabled = next !== 'walk';
    controls.enableRotate = next !== 'top';
    controls.touches.ONE = next === 'top' ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE;
    camera.fov = next === 'walk' ? 68 : 45;
    camera.updateProjectionMatrix();
    scene.background = next === 'walk' ? skyTexture : plain;
    ground.visible = next === 'walk';
    labels();
    if (next === 'walk') startWalk();
    else place();
    draw();
  },
  /** One room fills the view; null: the whole storey. */
  focus(area: Area | null) {
    focus = area;
    labels();
    if (way === 'walk') startWalk();
    else place(true);
    draw();
  },
  /** A frame round one thing; null: none. */
  select(id: string | null, name = '') {
    chosen = id ? { id, name } : null;
    draw();
  },
  /** Nearer above one, further below. */
  zoom(times: number) {
    if (way === 'walk') return;
    const to = controls.target.clone().addScaledVector(camera.position.clone().sub(controls.target), 1 / times);
    const far = to.distanceTo(controls.target);
    if (far < controls.minDistance || far > controls.maxDistance) return;
    glide = { from: camera.position.clone(), to, start: performance.now() };
    draw();
  },
  /** One full turn round what is in sight. */
  spin() {
    if (way === 'walk') return;
    if (way === 'top') viewer.view('orbit');
    glide = null;
    spinning = spinning ? null : { left: SPIN, last: performance.now() };
    draw();
  },
  picture: () => (renderer.render(scene, camera), renderer.domElement.toDataURL('image/jpeg', 0.85)),
  onTap: null as ((x: number, y: number, part: Part, id?: string) => void) | null,
  /** Where a thing was let go, centimetres. The app moves it there or leaves it. */
  onMove: null as ((id: string, x: number, y: number) => void) | null,
};
export type Viewer = typeof viewer;
scene.background = plain;
ground.visible = false;
Object.assign(window, { aiHomeViewer: viewer });
