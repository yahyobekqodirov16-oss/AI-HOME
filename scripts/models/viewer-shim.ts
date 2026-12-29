import { Mesh, MeshStandardMaterial, type BufferGeometry } from 'three';

export const createDefaultMaterial = (color = '#ffffff', roughness = 0.9) => new MeshStandardMaterial({ color, roughness });
export const resolveMaterialRef = () => null;

/** Used only to cut tap holes, which the tap covers anyway. */
export const Brush = Mesh;
export const SUBTRACTION = 0;
export const ensureRenderableGeometryAttributes = (geometry: BufferGeometry) => geometry;
export class Evaluator {
  evaluate(target: Mesh) {
    return target;
  }
}
