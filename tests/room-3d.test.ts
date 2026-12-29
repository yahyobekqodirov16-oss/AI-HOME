import { readFileSync } from 'node:fs';
import { Box3, type Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { LEVELS, type ProjectInput } from '../shared/domain.js';
import { DEMO_MATERIALS } from '../shared/demo-data.js';
import { estimate } from '../shared/estimate.js';
import { roomPlan } from '../shared/room-plan.js';
import { modelNames, type Models } from '../src/three/fixtures.js';
import { buildRoom } from '../src/three/room-scene.js';

/** The real model files, read from disk instead of over the network. */
async function models(names: string[]): Promise<Models> {
  const loader = new GLTFLoader();
  const entries = names.map(async (name): Promise<[string, Object3D]> => {
    const file = readFileSync(new URL(`../src/three/models/${name}.glb`, import.meta.url));
    return [name, (await loader.parseAsync(new Uint8Array(file).buffer, '')).scene];
  });
  return new Map(await Promise.all(entries));
}

// Tile pictures are drawn on a canvas, which Node does not have.
beforeAll(() => {
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
  return () => vi.unstubAllGlobals();
});

const rooms: Pick<ProjectInput, 'length' | 'width' | 'wet'>[] = [
  { length: 2.5, width: 3, wet: 'dush' },
  { length: 1.7, width: 1.5, wet: 'dush' },
  { length: 1.7, width: 2.2, wet: 'vanna' },
  { length: 4, width: 3, wet: 'vanna' },
];

describe('3D room', () => {
  for (const level of LEVELS) {
    it.each(rooms)(`stands every fixture on its place on the drawing, ${level}: $length x $width, $wet`, async (size) => {
      const input: ProjectInput = { city: 'X', level, style: 'marmar', height: 2.7, doorWidth: 0.7, doorHeight: 2, ...size };
      const plan = roomPlan(input);
      const names = modelNames(
        plan.fixtures.map((f) => f.kind),
        level,
      );
      const { room } = buildRoom({ input, level, lines: [], models: await models(names) });
      expect(plan.fixtures.length).toBeGreaterThan(0);
      for (const f of plan.fixtures) {
        const box = new Box3().setFromObject(room.getObjectByName(f.kind)!);
        // 3 cm of slack: rims, handles and the shower door handle stick out a little.
        const slack = f.kind === 'dush' ? 0.06 : 0.03;
        expect(box.min.x + plan.width / 2, `${f.kind} left`).toBeGreaterThan(f.x - slack);
        expect(box.max.x + plan.width / 2, `${f.kind} right`).toBeLessThan(f.x + f.w + slack);
        expect(box.min.z + plan.height / 2, `${f.kind} back`).toBeGreaterThan(f.y - slack);
        expect(box.max.z + plan.height / 2, `${f.kind} front`).toBeLessThan(f.y + f.h + slack);
        expect(box.min.y).toBeGreaterThan(-0.01);
        expect(box.max.y).toBeLessThan(input.height);
      }
    });
  }

  it('uses the real tile size of the chosen level', () => {
    const input: ProjectInput = {
      city: 'X',
      level: 'premium',
      style: 'marmar',
      wet: 'dush',
      length: 3,
      width: 2,
      height: 2.7,
      doorWidth: 0.7,
      doorHeight: 2,
    };
    const result = estimate(input, { materials: DEMO_MATERIALS, offers: [], labour: [] }, new Date('2026-12-29T00:00:00Z'));
    for (const level of LEVELS) {
      const line = result.levels[level].lines.find((l) => l.role === 'wall_tile');
      expect(line?.tile).toEqual(DEMO_MATERIALS.find((m) => m.role === 'wall_tile' && m.level === level)?.tile);
      expect(line?.tile).toBeDefined();
    }
  });
});
