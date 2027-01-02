import { describe, expect, it } from 'vitest';
import { amountFits } from '../shared/house-check.js';
import { FRONTS, SHAPES, makeHouse, type House, type HouseInput } from '../shared/house-maker.js';
import { footprint } from '../shared/house-shape.js';
import { pitchedRoof, stages } from '../shared/house-stages.js';
import { ROOFS, ROOF_KINDS, ROOF_SIDES, type RoofKind } from '../shared/outside-look.js';
import { areaOf, roofShape, slopesOf } from '../shared/roof-shape.js';

const BASE: HouseInput = { plotLength: 40, plotWidth: 30, storeys: 1, bedrooms: 3, front: 'zamonaviy' };
const PITCHED = ROOF_KINDS.filter((k) => k !== 'flat');
const made = (more: Partial<HouseInput>): House => {
  const house = makeHouse({ ...BASE, ...more });
  if (!house) throw new Error('does not fit');
  return house;
};
const withRoofOf = (kind: RoofKind, more: NonNullable<NonNullable<HouseInput['outside']>['roof']> = {}, rest: Partial<HouseInput> = {}) => made({ ...rest, outside: { roof: { kind, ...more } } });

describe('a roof shaped by the customer', () => {
  it.each(PITCHED.flatMap((kind) => SHAPES.map((s) => [kind, s.id] as const)))('%s over %s covers the whole house once', (kind, shape) => {
    for (const turn of [0, 1] as const) {
      const house = withRoofOf(kind, { turn }, { shape });
      const roof = roofShape(house)!;
      const plan = roof.pieces.reduce((a, p) => a + areaOf(p.points), 0);
      expect(Math.abs(plan / footprint(house, house.roof.eaves) - 1)).toBeLessThan(0.002);
      // Every slope for laying is as large as its piece.
      slopesOf(roof).forEach((s, i) => {
        const own = s.seen.slice(1).reduce((a, q, k) => a + ((q.at - s.seen[k]!.at) * (q.to - q.from + s.seen[k]!.to - s.seen[k]!.from)) / 2, 0);
        expect(Math.abs(own - areaOf(roof.pieces[i]!.points))).toBeLessThan(areaOf(roof.pieces[i]!.points) * 0.01 + 30_000);
      });
      expect(house.roof.height).toBeLessThanOrEqual(7001);
      for (const a of stages(house).find((s) => s.id === 'tom')!.amounts) expect(amountFits(a), `${a.name}: ${a.calc} = ${a.value}`).toBe(true);
    }
  });
  it('has the lines its kind should have', () => {
    const count = (kind: RoofKind, line: string, turn: 0 | 1 = 0) => roofShape(withRoofOf(kind, { turn }))!.lines.filter((l) => l.kind === line).length;
    expect(count('gable', 'tizma', 1)).toBe(1);
    expect(count('hip', 'qirra', 1)).toBe(4);
    expect([count('gambrel', 'tizma'), count('gambrel', 'siniq')]).toEqual([1, 2]);
    expect([count('mansard', 'siniq'), count('mansard', 'qirra')]).toEqual([4, 8]);
    expect(count('shed', 'tizma')).toBe(0);
    expect(count('halfhip', 'qirra')).toBe(4);
  });
  it('closes its open ends with walls', () => {
    const shed = roofShape(withRoofOf('shed'))!;
    expect(shed.walls.map((w) => w.side).sort()).toEqual(['chap', 'ong', 'orqa']);
    expect(roofShape(withRoofOf('gable', { turn: 1 }))!.walls.map((w) => w.side).sort()).toEqual(['old', 'orqa']);
    expect(roofShape(withRoofOf('mansard'))!.walls).toEqual([]);
    expect(roofShape(withRoofOf('dutch'))!.walls).toHaveLength(2);
  });
  it('carries gables, dormers, roof windows and a chimney', () => {
    const house = withRoofOf('hip', { pitch: 35, adds: [{ kind: 'fronton', side: 'old', at: 4000 }, { kind: 'dormer', side: 'old', at: 9000 }, { kind: 'oyna', side: 'orqa', at: 5000 }, { kind: 'mori', side: 'orqa', at: 8000 }] });
    const roof = roofShape(house)!;
    expect(roof.things.map((t) => t.left)).toEqual([false, false, false, false]);
    expect(roof.lines.some((l) => l.kind === 'yondova')).toBe(true);
    expect(roof.walls.filter((w) => w.of === 'fronton')).toHaveLength(1);
    expect(roof.walls.filter((w) => w.of === 'dormer').length).toBeGreaterThanOrEqual(3);
    const plan = roof.pieces.reduce((a, p) => a + areaOf(p.points), 0);
    expect(Math.abs(plan / footprint(house, house.roof.eaves) - 1)).toBeLessThan(0.002);
    for (const a of stages(house).find((s) => s.id === 'tom')!.amounts) expect(amountFits(a), `${a.name}: ${a.calc} = ${a.value}`).toBe(true);
  });
  it('says what cannot stand there', () => {
    const house = withRoofOf('gable', { adds: [{ kind: 'dormer', side: 'chap', at: 4000 }] });
    expect(roofShape(house)!.things[0]!.left).toBe(true);
  });
  it('changes only what was asked: a ready style stays as it was', () => {
    for (const { id } of FRONTS) expect(made({ front: id }).roof.free).toBeUndefined();
    const steep = made({ front: 'klassik', outside: { roof: { pitch: 35, eaves: 900 } } });
    expect(steep.roof.free).toBeUndefined();
    expect(pitchedRoof(steep)!.degrees).toBeCloseTo(35, 0);
    void [ROOFS, ROOF_SIDES];
  });
});
