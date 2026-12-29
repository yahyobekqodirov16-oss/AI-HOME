/**
 * Bathroom fixtures for the 3D view, in metres. Every fixture stands with its back at z = 0,
 * is centred on x and faces +z, so the room can place it against any wall.
 * The .glb files are made by scripts/models/build.mjs from an open-source project, see THIRD_PARTY.md.
 */
import { BoxGeometry, CylinderGeometry, Group, Mesh, type BufferGeometry, type Material, type Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Level } from '../../shared/domain.js';
import type { FixtureKind } from '../../shared/room-plan.js';

export interface Paints {
  ceramic: Material;
  metal: Material;
  wood: Material;
  glass: Material;
  mirror: Material;
  dark: Material;
}
type Point = [number, number, number];

function part(group: Group, geometry: BufferGeometry, material: Material, at: Point, turn: Point = [0, 0, 0]): Mesh {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(...at);
  mesh.rotation.set(...turn);
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}
const box = (w: number, h: number, d: number) => new BoxGeometry(w, h, d);
const rod = (radius: number, length: number) => new CylinderGeometry(radius, radius, length, 16);

const files = import.meta.glob<string>('./models/*.glb', { query: '?url', import: 'default', eager: true });

/** Things that hang flat on a wall and disappear together with it. */
export const ON_WALL = 'on-wall';

export type Models = Map<string, Object3D>;

/** The bath looks the same at every level and always comes with a shower column. */
export function modelNames(kinds: FixtureKind[], level: Level): string[] {
  return kinds.flatMap((kind) => (kind === 'vanna' ? ['vanna', `dush-${level}`] : [`${kind}-${level}`]));
}

export async function loadModels(names: string[]): Promise<Models> {
  const loader = new GLTFLoader();
  return new Map(
    await Promise.all(
      names.map(async (name) => [name, (await loader.loadAsync(files[`./models/${name}.glb`] ?? name)).scene] as const),
    ),
  );
}

/** Gives the parts of a model the colours of the chosen style; the files name only the kind of material. */
function painted(models: Models, name: string, paints: Paints): Object3D {
  const model = models.get(name);
  if (!model) throw new Error(`3D model is missing: ${name}`);
  model.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    const paint = (node.material as Material).name as keyof Paints;
    node.material = paints[paint] ?? paints.ceramic;
    node.castShadow = node.receiveShadow = true;
  });
  return model;
}

export function toilet(level: Level, models: Models, p: Paints): Group {
  const g = new Group();
  g.add(painted(models, `unitaz-${level}`, p));
  // The cistern of a wall-hung toilet is inside the wall: only its flush plate shows.
  if (level === 'premium') part(g, box(0.24, 0.15, 0.012), p.metal, [0, 1.02, 0.006]).name = ON_WALL;
  return g;
}

export function basin(level: Level, models: Models, p: Paints): Group {
  const g = new Group();
  g.add(painted(models, `rakovina-${level}`, p));
  const mirror = part(g, box(level === 'premium' ? 0.6 : 0.5, 0.7, 0.012), p.mirror, [0, 1.55, 0.008]);
  mirror.name = ON_WALL;
  mirror.castShadow = false;
  return g;
}

export const bathtub = (models: Models, p: Paints) => painted(models, 'vanna', p);
export const showerSet = (level: Level, models: Models, p: Paints) => painted(models, `dush-${level}`, p);

/** Two glass sides of a corner shower, measured from its corner at x = 0, z = 0. */
export function showerGlass(level: Level, side: number, p: Paints): Group {
  const g = new Group();
  part(g, box(side, 0.03, side), p.ceramic, [side / 2, 0.015, side / 2]);
  part(g, rod(0.045, 0.004), p.metal, [side / 2, 0.032, side / 2]);
  if (level === 'tejamkor') {
    // A rail for a curtain instead of glass.
    part(g, rod(0.012, side), p.metal, [side / 2, 1.95, side], [0, 0, Math.PI / 2]);
    part(g, rod(0.012, side), p.metal, [side, 1.95, side / 2], [Math.PI / 2, 0, 0]);
    return g;
  }
  part(g, box(side, 1.95, 0.008), p.glass, [side / 2, 1, side]).castShadow = false;
  part(g, box(0.008, 1.95, side), p.glass, [side, 1, side / 2]).castShadow = false;
  const post = level === 'premium' ? 0.008 : 0.016;
  part(g, rod(post, 1.95), p.metal, [side, 1, side]);
  part(g, rod(0.01, 0.35), p.metal, [side * 0.72, 1.05, side + 0.035]);
  return g;
}
