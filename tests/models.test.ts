import { existsSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MODELS, PIECES, type PieceType } from '../shared/house-look.js';
import { blocksOf, boundsOf } from '../shared/piece-shapes.js';
import { READY_COUNT, TINTS, readyIn } from '../shared/ready-models.js';

const own = Object.entries(MODELS).flatMap(([type, list]) => list.map((m) => ({ type: type as PieceType, model: m.id })));
const all = Object.keys(PIECES).flatMap((type) => readyIn(type));

describe('models of the furniture', () => {
  it('there are more than a thousand, every one with its picture', () => {
    expect(READY_COUNT).toBeGreaterThan(1000);
    expect(all).toHaveLength(READY_COUNT);
    const files = new Set(readdirSync('public/mebel3d'));
    expect(all.filter((r) => !files.has(`${r.id}.glb`) || !files.has(`${r.id}.webp`))).toEqual([]);
    expect(files.size).toBe(2 * READY_COUNT);
    expect(own.filter((m) => !existsSync(`public/mebel/${m.type}-${m.model}.webp`))).toEqual([]);
  });
  it('a finished model has a size and a colour that can be', () => {
    const tints = new Set<string>(TINTS.map((t) => t.id));
    for (const r of all) expect([r.id, r.w > 150 && r.w < 3600, r.d > 150 && r.d < 2700, r.h > 200 && r.h < 2300, tints.has(r.tint)]).toEqual([r.id, true, true, true, true]);
  });
  it('a drawn one stays inside its place on the plan and stands on the floor', () => {
    // These have a model of their own in each program instead of blocks.
    const other = new Set(['plant', 'fridge', 'washer', 'toilet', 'vanity', 'shower', 'bathtub'].map((type) => `${type}-zamonaviy`));
    const out = own.filter((m) => !other.has(`${m.type}-${m.model}`)).flatMap(({ type, model }) => {
      const { w, d } = PIECES[type];
      const boxes = blocksOf({ type, model, w, d })?.map(boundsOf) ?? [];
      const far = Math.max(...boxes.flatMap((b) => [-b.x[0] - w / 2, b.x[1] - w / 2, -b.z[0] - d / 2, b.z[1] - d / 2]));
      const low = Math.min(...boxes.map((b) => b.up[0]));
      return boxes.length && far <= 30 && low > -5 ? [] : [[type, model, Math.round(far), Math.round(low)].join(' ')];
    });
    expect(out).toEqual([]);
  });
});
