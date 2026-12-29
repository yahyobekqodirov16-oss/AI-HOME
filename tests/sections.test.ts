/** The parts of the app that are plain functions: calculators, the arrangement of the room, and what the AI may decide. */
import { describe, expect, it } from 'vitest';
import { CALCULATORS, calculateWith } from '../shared/calculators.js';
import { DEMO_CITY, DEMO_LABOUR, DEMO_MATERIALS } from '../shared/demo-data.js';
import type { AiDesignInput, Offer, ProjectInput } from '../shared/domain.js';
import { projectInput } from '../shared/domain.js';
import { estimate } from '../shared/estimate.js';
import { RAW_MATERIALS, materialInfo } from '../shared/raw-materials.js';
import { roomPlan, snapToWall, startLayout } from '../shared/room-plan.js';
import { buyingOrder } from '../shared/work-plan.js';
import { composeDesign, parseChoice, ruleChoice } from '../server/services/design.js';

const room: ProjectInput = {
  city: DEMO_CITY,
  level: 'ortacha',
  style: 'oq-minimal',
  wet: 'dush',
  length: 3,
  width: 2,
  height: 2.7,
  doorWidth: 0.7,
  doorHeight: 2,
};
const offers: Offer[] = DEMO_MATERIALS.map((m) => ({
  materialId: m.id,
  shopId: 's',
  shopName: 'Do‘kon',
  shopPhone: '',
  price: m.level === 'premium' ? 900_000 : m.level === 'ortacha' ? 300_000 : 100_000,
  updatedAt: new Date().toISOString(),
  isDemo: true,
}));
const labour = DEMO_LABOUR.map((l) => ({ ...l, isDemo: true, updatedAt: new Date().toISOString() }));
const calculate = (input: ProjectInput, list = offers) =>
  estimate(input, { materials: DEMO_MATERIALS, offers: list, labour }, new Date());

describe('calculators', () => {
  const run = (id: string, values: Record<string, number>) => {
    const c = CALCULATORS.find((x) => x.id === id)!;
    return calculateWith(c, { ...Object.fromEntries(c.fields.map((f) => [f.key, f.value])), ...values });
  };
  it('work with their first values and give only known materials', () => {
    const known = new Set([...DEMO_MATERIALS, ...RAW_MATERIALS].map((m) => m.id));
    for (const c of CALCULATORS) {
      const result = run(c.id, {});
      if ('error' in result) throw new Error(`${c.id}: ${result.error}`);
      for (const line of result.lines) {
        expect(line.value, `${c.id} ${line.label}`).toBeGreaterThan(0);
        if (line.materialId) expect(known).toContain(line.materialId);
      }
    }
  });
  it('count tiles with the reserve', () => {
    // 10 m² and 10% are 11 m²; a tile of 50 × 50 cm covers 0.25 m².
    const result = run('plitka', { area: 10, length: 50, width: 50, reserve: 10, pack: 1 });
    expect('lines' in result && result.lines.map((l) => l.value)).toEqual(expect.arrayContaining([44, 11]));
  });
  it('name the field with a bad value', () => {
    expect(run('plitka', { area: NaN })).toMatchObject({ key: 'area' });
    expect(run('plitka', { area: -1 })).toMatchObject({ key: 'area' });
  });
  it('describe every raw material', () => {
    for (const m of RAW_MATERIALS) expect(materialInfo(m).use, m.id).not.toBe('');
  });
});

describe('arranging the room', () => {
  it('keeps a hand made arrangement and names what stands in the way', () => {
    const layout = startLayout(room);
    expect(roomPlan({ ...room, layout }).fits).toBe(true);
    const onTop = layout.map((p) => ({ ...p, wall: 'top' as const, at: 0 }));
    const plan = roomPlan({ ...room, layout: onTop });
    expect(plan.fits).toBe(false);
    expect(plan.clashes).toEqual(expect.arrayContaining(['dush', 'unitaz', 'rakovina']));
  });
  it('snaps to the nearest wall and never leaves the room', () => {
    expect(snapToWall('unitaz', { x: 2.9, y: 1 }, 3, 2)).toEqual({ kind: 'unitaz', wall: 'right', at: 0.8 });
    const far = snapToWall('rakovina', { x: 9, y: -4 }, 3, 2);
    const plan = roomPlan({ ...room, layout: startLayout(room).map((p) => (p.kind === 'rakovina' ? far : p)) });
    const basin = plan.fixtures.find((f) => f.kind === 'rakovina')!;
    expect(basin.x + basin.w).toBeLessThanOrEqual(3);
    expect(basin.y).toBeGreaterThanOrEqual(0);
  });
  it('ignores an arrangement made for another kind of room', () => {
    const old = startLayout(room);
    expect(roomPlan({ ...room, wet: 'vanna', layout: old }).fixtures.map((f) => f.kind)).toContain('vanna');
  });
  it('prices a single thing at its own level', () => {
    const toilet = (picks?: ProjectInput['picks']) =>
      calculate(projectInput.parse({ ...room, picks })).levels.ortacha.lines.find((l) => l.role === 'toilet')?.cost?.min;
    expect(toilet({ toilet: 'premium' })).toBeGreaterThan(toilet()!);
  });
  it('puts every material into the buying order once', () => {
    const { lines } = calculate(room).levels.ortacha;
    const ids = buyingOrder(lines).flatMap((s) => s.lines.map((l) => l.materialId));
    expect([...ids].sort()).toEqual(lines.map((l) => l.materialId).sort());
  });
});

describe('design from the customer’s words', () => {
  const { level: _level, style: _style, wet: _wet, ...size } = room;
  const wish: AiDesignInput = { ...size, wish: 'Vanna kerak, iliq ranglar', budget: null, consent: false, photo: null };
  const make = (x: AiDesignInput, list?: Offer[]) => composeDesign(x, ruleChoice(x.wish), 'qoida', (i) => calculate(i, list));

  it('reads simple wishes without AI', () => {
    expect(make(wish).input).toMatchObject({ wet: 'vanna', style: 'tabiiy-yogoch' });
    expect(ruleChoice('oddiy hammom')).toMatchObject({ wet: null, style: null });
  });
  it('never puts a bathtub where it does not fit', () => {
    const { input, design } = make({ ...wish, length: 1.6, width: 1.5 });
    expect(input.wet).toBe('dush');
    expect(design.reasons.join()).toContain('sig‘maydi');
    expect(projectInput.safeParse(input).success).toBe(true);
  });
  it('stays within the budget, or says that it cannot', () => {
    const cheapest = calculate({ ...room, level: 'tejamkor' }).levels.tejamkor.total.max;
    const budget = cheapest + 3_000_000;
    const { input } = make({ ...wish, wish: 'dush', budget });
    const total = calculate(input).levels[input.level].total;
    expect(total.max).toBeLessThanOrEqual(budget);
    expect(total.max).toBeGreaterThan(cheapest);
    const poor = make({ ...wish, wish: 'dush', budget: 500_000 });
    expect(poor.input.level).toBe('tejamkor');
    expect(poor.design.reasons.join(' ')).toContain('yetmaydi');
  });
  it('does not trust the AI answer blindly', () => {
    expect(() => parseChoice('salom')).toThrow();
    const odd = { wet: 'hovuz', style: 'yoq', level: 'oltin', focus: ['toilet', 'toilet', 'x'], reasons: ['Sabab'] };
    expect(parseChoice(JSON.stringify(odd))).toMatchObject({ wet: null, style: null, level: null, focus: ['toilet'] });
  });
});
