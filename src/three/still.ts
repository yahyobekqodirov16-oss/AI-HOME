/** What a picture for the catalog shows; the program in render/ draws it. */
import type { Vector3 } from 'three';

export interface Mark3D {
  text: string;
  from: Vector3;
  /** With an end it is a size line, without one a note at a point. */
  to?: Vector3;
}
export interface Shot {
  /** From the middle of the frame towards the camera. */
  way: [number, number, number];
}
