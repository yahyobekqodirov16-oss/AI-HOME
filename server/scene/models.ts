/** Takes the 3D models of the app (building stages, windows, doors, stairs) as they are and gives them the materials of the catalog. */
import { Box3, InstancedMesh, Matrix4, Mesh, PerspectiveCamera, Vector3, type Color, type MeshStandardMaterial, type Object3D } from 'three';
import { Stage, type Camera, type Look } from './stage.js';

const PHOTOS: Record<string, Partial<Look>> = {
  brick: { map: 'red_brick', size: 1.55 },
  fine: { map: 'concrete_wall_008', size: 1.8 },
  rough: { map: 'brown_mud', size: 1.8 },
  grass: { map: 'leafy_grass', size: 2.4 },
  wood: { map: 'oak_veneer_01', size: 1.1, turn: true },
  laminate: { map: 'laminate_floor_02', size: 1.5 },
};
const hex = (c: Color) => `#${c.getHexString()}`;
function lookOf(m: MeshStandardMaterial): Look {
  if (m.transparent && m.opacity < 0.9) return { kind: 'glass', color: '#eef6f5' };
  const photo = m.map ? PHOTOS[m.map.name] : undefined;
  const plain = hex(m.color) === '#ffffff';
  return { ...(photo ?? {}), ...(!(photo && plain) && { color: hex(m.color) }), rough: m.roughness, metal: m.metalness, ...(photo && m.roughness < 0.6 && { roughK: 0.7 }) };
}

/** Everything of a three.js model as triangles by material, in metres as it stands. */
export function stageOf(model: Object3D, more: Record<string, Look> = {}): Stage {
  const st = new Stage({ ...more });
  st.at = new Matrix4();
  const names = new Map<string, string>();
  model.updateMatrixWorld(true);
  model.traverse((x) => {
    if (!(x instanceof Mesh)) return;
    const material = x.material as MeshStandardMaterial;
    // The grain of a board runs along it: up in a door, along in a rail.
    const own = new Box3().setFromObject(x).getSize(new Vector3());
    const upright = material.map?.name === 'wood' && own.y > own.x && own.y > own.z;
    const key = `${material.uuid}${upright}`;
    let name = names.get(key);
    if (!name) {
      name = `m${names.size}`;
      names.set(key, name);
      st.looks[name] = { ...lookOf(material), ...(upright && { turn: false }) };
    }
    // Rounded shapes keep their soft light, boxes their edges: normals are kept only where the shape has them.
    const smooth = x.geometry.type === 'RoundedBoxGeometry';
    if (x instanceof InstancedMesh)
      for (let i = 0; i < x.count; i++) {
        const own = new Matrix4();
        x.getMatrixAt(i, own);
        st.add(x.geometry.clone(), name, own.premultiply(x.matrixWorld), smooth);
      }
    else st.add(x.geometry, name, x.matrixWorld.clone(), smooth);
  });
  return st;
}

/** Stands as near as the whole frame fits and puts it in the middle of the picture. */
export function aim(frame: Vector3[], way: [number, number, number], w: number, h: number, fov = 30, fill = 0.88): Camera {
  const middle = frame.reduce((a, p) => a.add(p), new Vector3()).multiplyScalar(1 / frame.length);
  const reach = Math.max(...frame.map((p) => p.distanceTo(middle)));
  const toward = new Vector3(...way).normalize();
  const camera = new PerspectiveCamera((2 * Math.atan(Math.tan((fov * Math.PI) / 360) * (h / w)) * 180) / Math.PI, w / h, 0.01, 1e5);
  const [tx, ty] = [Math.tan((fov * Math.PI) / 360), Math.tan((fov * Math.PI) / 360) * (h / w)];
  const right = new Vector3();
  const up = new Vector3();
  let goal = middle;
  /** Puts the frame in the middle from this far and says whether it fits. */
  const stand = (away: number): boolean => {
    goal = middle;
    let fits = false;
    for (let i = 0; i < 12; i++) {
      camera.position.copy(goal).addScaledVector(toward, away);
      camera.lookAt(goal);
      camera.updateMatrixWorld();
      camera.matrixWorld.extractBasis(right, up, new Vector3());
      const seen = frame.map((p) => p.clone().project(camera));
      const [xs, ys] = [seen.map((q) => q.x), seen.map((q) => q.y)];
      const [left, end, low, high] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      fits = end - left < 2 * fill && high - low < 2 * fill && frame.every((p) => p.clone().sub(camera.position).dot(toward) < 0);
      goal = goal.clone().addScaledVector(right, ((left + end) / 2) * tx * away * 0.8).addScaledVector(up, ((low + high) / 2) * ty * away * 0.8);
    }
    return fits;
  };
  // From far away nearer and nearer, until the frame no longer fits.
  let away = (reach / Math.min(tx, ty)) * 1.5;
  while (away > reach * 0.2 && stand(away * 0.98)) away *= 0.98;
  stand(away);
  const from = goal.clone().addScaledVector(toward, away);
  return { from: from.toArray(), to: goal.toArray(), fov };
}
