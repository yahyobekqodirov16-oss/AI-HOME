/** The car and the smaller things of the yard for the catalog pictures: the same shapes as on the phone, with more points. */
import { BufferGeometry, Float32BufferAttribute } from 'three';
import { CAR_PAINT, carMeshes, type CarBody, type CarColour, type CarPaint } from '../../shared/car-shape.js';
import { THINGS, type YardExtra } from '../../shared/yard-things.js';
import { blocksOfExtra } from '../../shared/yard-shapes.js';
import type { YardPiece } from '../../shared/yard.js';
import { body } from './furniture.js';
import type { Stage } from './stage.js';

const CAR: Record<Exclude<CarPaint, 'body'>, string> = { window: 'carWindow', black: 'carBlack', tyre: 'tyre', rim: 'rim', lamp: 'carLamp', red: 'carRed', plate: 'white' };
/** The middle of the car; at turn 0 its nose looks to the street. */
export function car(st: Stage, x: number, up: number, y: number, turn: number, body: CarBody, colour: CarColour): void {
  const paint = `mashina-${colour}`;
  Object.assign(st.looks, {
    [paint]: { color: CAR_PAINT[colour][1], rough: 0.22, shine: 0.9 },
    carWindow: { color: '#0d1214', rough: 0.05, shine: 0.9 },
    carBlack: { color: '#17191a', rough: 0.5 },
    tyre: { color: '#1b1b1c', rough: 0.85 },
    rim: { color: '#b4b8bb', rough: 0.3, metal: 0.9 },
    carLamp: { color: '#dfe6ea', rough: 0.08, shine: 0.9 },
    carRed: { color: '#8a0f12', rough: 0.12, shine: 0.9 },
  });
  st.inside(x, up, y, -turn, () => {
    for (const part of carMeshes(body, 1.6)) {
      const g = new BufferGeometry();
      g.setAttribute('position', new Float32BufferAttribute(part.points, 3));
      g.setAttribute('normal', new Float32BufferAttribute(part.normals, 3));
      st.add(g, part.paint === 'body' ? paint : CAR[part.paint], undefined, true);
    }
  });
}

/** The smaller things in garden colours: wood under oil, terracotta cloth. */
export function extra(st: Stage, s: YardPiece): void {
  const [w, d] = s.turn % 180 ? [s.d, s.w] : [s.w, s.d];
  Object.assign(st.looks, { gardenCloth: { map: 'rough_linen', color: '#a65f3e', size: 0.5 }, sandbox: { map: 'brown_mud', color: '#d2b783', size: 1.4 }, greenhouse: { kind: 'sheer', color: '#eef4f2' } });
  // The glass house is covered with milky sheets, as they are sold.
  st.inside(s.x + s.w / 2, 0, s.y + s.d / 2, s.turn, () =>
    body(st, blocksOfExtra(s.kind, w, d, THINGS[s.kind].h), { cloth: 'linen', cloth2: 'gardenCloth', wood: 'oak', rug: null }, { sand: 'sandbox', water: 'poolWater', ...(s.kind === 'issiqxona' && { glass: 'greenhouse' }) }),
  );
}
/** A paved or solid foot: no grass grows through these. */
export const COVERS: ReadonlySet<string> = new Set<YardExtra>(['maydoncha', 'favvora', 'issiqxona', 'chiqindi', 'basketbol', 'itxona', 'suvbak']);
