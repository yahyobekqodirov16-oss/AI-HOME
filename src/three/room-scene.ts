import {
  AmbientLight,
  BoxGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  Group,
  Mesh,
  Plane,
  Raycaster,
  Vector2,
  MeshStandardMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  RepeatWrapping,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
  type BufferGeometry,
  type Material,
  type Object3D,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  FIXTURES,
  levelOf,
  lookOf,
  type EstimateLine,
  type Level,
  type Material as CatalogMaterial,
  type ProjectInput,
} from '../../shared/domain.js';
import { RULES } from '../../shared/estimate.js';
import { roomPlan, type FixtureKind, type WallSide } from '../../shared/room-plan.js';
import { ON_WALL, basin, bathtub, showerGlass, showerSet, toilet, type Models, type Paints } from './fixtures.js';

type Tile = NonNullable<CatalogMaterial['tile']>;
const DEFAULT_TILE: Tile = { lengthMm: 600, widthMm: 300, thicknessMm: 8 };

/** One tile with its joint; repeated so that tiles keep their real size. */
function tileMaterial(color: string, tile: Tile, width: number, height: number): MeshStandardMaterial {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = `#${new Color(color).multiplyScalar(0.62).getHexString()}`;
    // 4 mm on each axis: thinner joints disappear on a phone screen.
    ctx.fillRect(0, 0, Math.max(1.5, (256 * 4) / tile.lengthMm), 256);
    ctx.fillRect(0, 0, 256, Math.max(1.5, (256 * 4) / tile.widthMm));
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.wrapS = map.wrapT = RepeatWrapping;
  map.anisotropy = 4;
  map.repeat.set((width * 1000) / tile.lengthMm, (height * 1000) / tile.widthMm);
  return new MeshStandardMaterial({ map, roughness: 0.35 });
}

export interface RoomSceneOptions {
  input: ProjectInput;
  level: Level;
  lines: EstimateLine[];
  models: Models;
  background: string;
}

/** Builds the furnished room. Kept apart from the renderer so it can be tested without WebGL. */
export function buildRoom({ input, level, lines, models }: Omit<RoomSceneOptions, 'background'>) {
  const plan = roomPlan(input);
  const style = lookOf(input);
  const { width: W, height: D } = plan;
  const H = input.height;
  const wallTile = lines.find((l) => l.role === 'wall_tile')?.tile ?? DEFAULT_TILE;
  const floorTile = lines.find((l) => l.role === 'floor_tile')?.tile ?? DEFAULT_TILE;

  const paints: Paints = {
    ceramic: new MeshStandardMaterial({ color: '#ffffff', roughness: 0.18 }),
    metal: new MeshStandardMaterial({ color: style.metal, roughness: 0.28, metalness: 0.75 }),
    wood: new MeshStandardMaterial({ color: style.accent, roughness: 0.6 }),
    glass: new MeshStandardMaterial({ color: '#dcebf0', roughness: 0.05, transparent: true, opacity: 0.22, depthWrite: false }),
    mirror: new MeshStandardMaterial({ color: '#e8f1f5', roughness: 0.04, metalness: 0.9 }),
    dark: new MeshStandardMaterial({ color: '#3a3f42', roughness: 0.8 }),
  };

  const room = new Group();
  const floor = new Mesh(new PlaneGeometry(W, D), tileMaterial(style.floor, floorTile, W, D));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  room.add(floor);

  // Each wall is a group whose +z looks into the room, with x = 0 in its middle.
  const places: Record<WallSide, { size: number; at: Vector3; turn: number }> = {
    top: { size: W, at: new Vector3(0, 0, -D / 2), turn: 0 },
    bottom: { size: W, at: new Vector3(0, 0, D / 2), turn: Math.PI },
    left: { size: D, at: new Vector3(-W / 2, 0, 0), turn: Math.PI / 2 },
    right: { size: D, at: new Vector3(W / 2, 0, 0), turn: -Math.PI / 2 },
  };
  const wetWall = plan.fixtures.find((f) => f.kind === 'dush' || f.kind === 'vanna')?.wall ?? 'top';
  const walls = Object.fromEntries(
    (Object.keys(places) as WallSide[]).map((side) => {
      const { size, at, turn } = places[side];
      const group = new Group();
      group.name = `wall-${side}`;
      group.position.copy(at);
      group.rotation.y = turn;
      const color = side === wetWall ? style.accent : style.wall;
      const face = new Mesh(new PlaneGeometry(size, H), tileMaterial(color, wallTile, size, H));
      face.position.y = H / 2;
      face.receiveShadow = true;
      group.add(face);
      room.add(group);
      return [side, group];
    }),
  ) as Record<WallSide, Group>;

  // The bottom wall looks back into the room, so its x runs against the plan.
  const door = new Mesh(new BoxGeometry(plan.door.width, input.doorHeight, 0.03), paints.wood);
  door.position.set(W / 2 - plan.door.x - plan.door.width / 2, input.doorHeight / 2, 0.015);
  walls.bottom.add(door);

  for (const f of plan.fixtures) {
    const object = new Group();
    object.name = f.kind;
    const center = new Vector3(f.x + f.w / 2 - W / 2, 0, f.y + f.h / 2 - D / 2);
    const depth = f.wall === 'top' || f.wall === 'bottom' ? f.h : f.w;
    const inward = new Vector3(0, 0, 1).applyAxisAngle(new Vector3(0, 1, 0), places[f.wall].turn);
    object.position.copy(center).addScaledVector(inward, -depth / 2);
    object.rotation.y = places[f.wall].turn;
    if (f.kind === 'unitaz') object.add(toilet(levelOf(input, 'toilet', level), models, paints));
    if (f.kind === 'rakovina') object.add(basin(levelOf(input, 'basin', level), models, paints));
    const shower = levelOf(input, 'shower_mixer', level);
    if (f.kind === 'vanna') object.add(bathtub(models, paints), showerSet(shower, models, paints));
    if (f.kind === 'dush') {
      const near = (gap: number) => gap < 0.03;
      const [start, end] =
        f.wall === 'top' || f.wall === 'bottom' ? [near(f.x), near(W - f.x - f.w)] : [near(f.y), near(D - f.y - f.h)];
      // Seen from inside the room, the left end is the near one only at the top and right walls.
      const [left, right] = f.wall === 'top' || f.wall === 'right' ? [start, end] : [end, start];
      const glass = levelOf(input, 'shower_enclosure', level);
      object.add(
        showerGlass(glass, RULES.shower.along, { left: !left, right: !right }, paints),
        showerSet(shower, models, paints),
      );
    }
    const flat = object.getObjectByName(ON_WALL);
    if (flat) {
      object.updateMatrixWorld(true);
      walls[f.wall].attach(flat);
    }
    room.add(object);
  }
  return { room, walls, size: new Vector3(W, H, D) };
}

function disposeTree(root: Object3D): void {
  root.traverse((node) => {
    const mesh = node as Partial<Mesh<BufferGeometry, Material>>;
    if (!mesh.geometry?.userData.shared) mesh.geometry?.dispose();
    const material = mesh.material as MeshStandardMaterial | undefined;
    material?.map?.dispose();
    material?.dispose();
  });
}

export interface RoomView {
  /** Shows a changed room from the same point of view. */
  update(options: RoomSceneOptions): void;
  /** What is on the screen now, as a JPEG data address. */
  picture(): string;
  close(): void;
}
/** Called while a fixture is dragged, with the point its centre is over, in metres on the drawing. */
export type OnMove = (kind: FixtureKind, point: { x: number; y: number }) => void;

/** Shows the room in `host`. Throws without WebGL. */
export function showRoom(host: HTMLElement, options: RoomSceneOptions, onMove?: OnMove): RoomView {
  const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  const canvas = renderer.domElement;
  host.append(canvas);

  let { room, walls, size } = buildRoom(options);
  const scene = new Scene();
  scene.background = new Color(options.background);
  scene.add(room);
  const pmrem = new PMREMGenerator(renderer);
  const environment = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.4;
  scene.add(new AmbientLight('#ffffff', 0.35));
  const sun = new DirectionalLight('#fff6e8', 1.3);
  const reach = Math.max(size.x, size.z);
  sun.position.set(reach * 0.5, size.y + 2, reach * 0.9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 4;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.1, far: reach * 3 + 6 });
  scene.add(sun);

  const camera = new PerspectiveCamera(42, 1, 0.05, 60);
  const target = new Vector3(0, size.y * 0.45, 0);
  // Far enough for the whole room to fit, whatever its proportions.
  const distance = (size.length() / 2 / Math.sin((42 * Math.PI) / 360)) * 0.92;
  camera.position.copy(new Vector3(0.45, 0.62, 0.8).normalize().multiplyScalar(distance).add(target));
  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(target);
  controls.enablePan = false;
  controls.minDistance = distance * 0.4;
  controls.maxDistance = distance * 1.5;
  controls.minPolarAngle = 0.15;
  controls.maxPolarAngle = Math.PI / 2 - 0.08;
  // A vertical swipe keeps scrolling the page; sideways turns the room, two fingers zoom. Fixtures can go anywhere.
  canvas.style.touchAction = onMove ? 'none' : 'pan-y';

  // Draw only when something changed: an idle view must not drain the battery.
  let frame = 0;
  const draw = () => {
    frame = 0;
    for (const wall of Object.values(walls)) {
      const inward = new Vector3(0, 0, 1).applyQuaternion(wall.quaternion);
      wall.visible = inward.dot(camera.position.clone().sub(wall.position)) > 0;
    }
    renderer.render(scene, camera);
  };
  const redraw = () => {
    frame ||= requestAnimationFrame(draw);
  };
  const fit = () => {
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    // Narrow screens need a wider angle to keep the whole width in view.
    camera.fov = w / h < 1 ? 52 : 42;
    camera.updateProjectionMatrix();
    redraw();
  };
  controls.addEventListener('change', redraw);
  const resize = new ResizeObserver(fit);
  resize.observe(host);
  controls.update();
  fit();

  const ray = new Raycaster();
  const aim = (event: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    const at = new Vector2(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2);
    ray.setFromCamera(at, camera);
  };
  let held: { kind: FixtureKind; id: number; plane: Plane; offset: Vector3 } | null = null;
  const take = (event: PointerEvent) => {
    if (held || !event.isPrimary) return;
    aim(event);
    const things = room.children.filter((x) => FIXTURES.some((k) => k === x.name));
    const hit = ray.intersectObjects(things, true)[0];
    if (!hit) return;
    const thing = things.find((x) => x.getObjectById(hit.object.id));
    const spot = roomPlan(options.input).fixtures.find((f) => f.kind === thing?.name);
    if (!spot) return;
    const center = new Vector3(spot.x + spot.w / 2 - size.x / 2, hit.point.y, spot.y + spot.h / 2 - size.z / 2);
    held = {
      kind: spot.kind,
      id: event.pointerId,
      plane: new Plane(new Vector3(0, 1, 0), -hit.point.y),
      offset: center.sub(hit.point),
    };
    // Keeps the camera still: OrbitControls listens on the canvas, after this.
    event.stopPropagation();
    host.setPointerCapture(event.pointerId);
  };
  const drag = (event: PointerEvent) => {
    if (!held || event.pointerId !== held.id) return;
    aim(event);
    const point = ray.ray.intersectPlane(held.plane, new Vector3());
    if (!point) return;
    point.add(held.offset);
    onMove?.(held.kind, { x: point.x + size.x / 2, y: point.z + size.z / 2 });
  };
  const drop = (event: PointerEvent) => {
    if (event.pointerId === held?.id) held = null;
  };
  if (onMove) {
    host.addEventListener('pointerdown', take, true);
    host.addEventListener('pointermove', drag);
    host.addEventListener('pointerup', drop);
    host.addEventListener('pointercancel', drop);
  }

  const close = () => {
    cancelAnimationFrame(frame);
    host.removeEventListener('pointerdown', take, true);
    host.removeEventListener('pointermove', drag);
    host.removeEventListener('pointerup', drop);
    host.removeEventListener('pointercancel', drop);
    resize.disconnect();
    controls.dispose();
    disposeTree(room);
    sun.dispose();
    environment.dispose();
    pmrem.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
  };

  return {
    close,
    update(next) {
      options = next;
      scene.remove(room);
      disposeTree(room);
      ({ room, walls, size } = buildRoom(next));
      scene.add(room);
      redraw();
    },
    picture() {
      draw();
      return canvas.toDataURL('image/jpeg', 0.82);
    },
  };
}
