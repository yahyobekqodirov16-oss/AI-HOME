/** The cars and the smaller things of the yard for the phone: the same bodies as in the catalog, with few points. */
import { BoxGeometry, BufferGeometry, CylinderGeometry, Euler, Float32BufferAttribute, Matrix4, SphereGeometry } from 'three';
import { CAR_PAINT, carMeshes, type CarPaint } from '../../shared/car-shape.js';
import type { Block, Paint } from '../../shared/piece-blocks.js';
import { THINGS } from '../../shared/yard-things.js';
import { blocksOfExtra } from '../../shared/yard-shapes.js';
import type { YardCar, YardPiece } from '../../shared/yard.js';

/** Puts a body given in metres around its own middle on the plot. */
export type Put = (color: string, geometry: BufferGeometry, x: number, up: number, y: number) => void;
export const CLEAR = '#dcebec';
const PAINT: Record<Paint, string> = {
  soft: '#a65f3e', quiet: '#e6dfd0', wood: '#a5764a', metal: '#2f3335', front: '#eceae3', brass: '#c39a55', steel: '#b9bcbf', glass: CLEAR, mirror: '#c3d0d6', ceramic: '#f3f2ee', screen: '#1b1d1f', light: '#fff1d8',
  leaf: '#5f8747', clay: '#a0633c', straw: '#b98f5c', stone: '#d3ccbf', water: '#7fb9c9', red: '#a83f35', blue: '#3d668c', sand: '#d9c08c', green: '#5b7a50',
};
function shapeOf(b: Block): BufferGeometry {
  const [w, h, d] = [b.w / 1000, b.h / 1000, b.d / 1000];
  const g = b.ball ? new SphereGeometry(0.5, w > 0.3 ? 14 : 8, w > 0.3 ? 9 : 6).scale(w, h, d) : b.round ? new CylinderGeometry((b.top ?? b.w) / 2000, w / 2, h, w > 0.6 ? 24 : w > 0.15 ? 12 : 6).scale(1, 1, d / w) : new BoxGeometry(w, h, d);
  return g.applyMatrix4(new Matrix4().makeRotationFromEuler(new Euler(b.lean ?? 0, b.spin ?? 0, b.roll ?? 0)).setPosition(b.x / 1000, (b.up + b.h / 2) / 1000, b.z / 1000));
}
export function putExtra(s: YardPiece, put: Put): void {
  const [w, d] = s.turn % 180 ? [s.d, s.w] : [s.w, s.d];
  const turn = new Matrix4().makeRotationY((-s.turn * Math.PI) / 180);
  for (const b of blocksOfExtra(s.kind, w, d, THINGS[s.kind].h)) put(PAINT[b.paint], shapeOf(b).applyMatrix4(turn), s.x + s.w / 2, 12, s.y + s.d / 2);
}
const CAR: Record<Exclude<CarPaint, 'body'>, string> = { window: '#1c2529', black: '#1b1d1f', tyre: '#242526', rim: '#b9bcbf', lamp: '#eef3f5', red: '#a3191c', plate: '#f3f2ee' };
export function putCar(car: YardCar, put: Put): void {
  // Behind the doors of a garage nobody sees it.
  if (car.place === 'garaj') return;
  for (const part of carMeshes(car.body, 0.8)) {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(part.points.map((v) => v / 1000), 3));
    g.setAttribute('normal', new Float32BufferAttribute(part.normals, 3));
    put(part.paint === 'body' ? CAR_PAINT[car.colour][1] : CAR[part.paint], g, car.x, 60, car.y);
  }
}
