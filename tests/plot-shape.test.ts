import { describe, expect, it } from 'vitest';
import { wishedHouse, wishText } from '../shared/chat.js';
import { fenceSides } from '../shared/fence-blocks.js';
import { FENCES, GATES, withFence } from '../shared/fence-look.js';
import { houseInput, makeHouse, plotSotix, type HouseInput, type YardWish } from '../shared/house-maker.js';
import { reshapePlot, withSide } from '../shared/plot-edit.js';
import { PLOT_SHAPES, cornersOf, cornersProblem, edgesOf, groundOf, isInside, rectInside, shapedPlot, type Corner } from '../shared/plot-shape.js';
import { gardenSheet, pipesSheet } from '../shared/system-drawings.js';
import { makeYard, yardAreas, yardList, yardRules } from '../shared/yard.js';

const base: HouseInput = { plotLength: 36, plotWidth: 28, storeys: 1, bedrooms: 3, front: 'zamonaviy' };
const on = (yard: YardWish, more: Partial<HouseInput> = {}) => {
  const house = makeHouse({ ...base, ...more, yard });
  if (!house) throw new Error(`No house: ${JSON.stringify(yard)}`);
  return { house, yard: makeYard(house) };
};

describe('a plot of any shape', () => {
  it('measures its ground and knows what lies on it', () => {
    const l: Corner[] = [[0, 0], [20_000, 0], [20_000, 30_000], [10_000, 30_000], [10_000, 15_000], [0, 15_000]];
    // By hand: 20 × 15 + 10 × 15 = 450 m².
    expect(groundOf(l)).toBe(450e6);
    expect(plotSotix({ plotWidth: 20, plotLength: 30, yard: { corners: l } })).toBe(4.5);
    expect(rectInside(l, { x: 1000, y: 1000, w: 18_000, d: 13_000 })).toBe(true);
    expect(rectInside(l, { x: 5000, y: 10_000, w: 8000, d: 8000 })).toBe(false);
    expect(edgesOf(l).filter((e) => e.street)).toMatchObject([{ long: 10_000, side: 'old' }]);
    expect(edgesOf([...l].reverse()).find((e) => e.street)?.into).toEqual([0, -1]);
  });
  it('refuses crossed sides and a plot without a street side', () => {
    expect(cornersProblem([[0, 0], [20_000, 20_000], [20_000, 0], [0, 20_000]])).toMatch(/kesish/);
    expect(cornersProblem([[0, 0], [20_000, 0], [10_000, 20_000]])).toMatch(/Ko‘cha/);
    expect(makeHouse({ ...base, yard: { corners: [[0, 0], [28_000, 0], [14_000, 36_000]] } })).toBeNull();
  });
  it('keeps the house, its buildings, its trees and its pipes inside the fence', () => {
    for (const { id } of PLOT_SHAPES)
      for (const [w, d] of [[28, 36], [40, 30], [22, 45]] as const)
        for (const gate of ['chap', 'ong', undefined] as const) {
          const input: HouseInput = { ...base, plotWidth: w, plotLength: d, yard: { corners: shapedPlot(id, w * 1000, d * 1000), ...(gate && { gate }), things: { oshxona: {}, hovuz: {}, tandir: {} } } };
          const house = makeHouse(input);
          const name = `${id} ${w}x${d} ${gate}`;
          if (!house) throw new Error(name);
          const yard = makeYard(house);
          const own = cornersOf(input);
          expect(rectInside(own, yard.house, 900), name).toBe(true);
          for (const s of yard.sheds) expect(rectInside(own, s), `${name} ${s.name}`).toBe(true);
          for (const t of yard.trees.filter((x) => x.y < yard.D)) expect(isInside(own, t.x, t.y), `${name} ${t.kind}`).toBe(true);
          for (const p of yard.pipes) for (const [x, y] of p.points) expect(y >= yard.D || isInside(own, x, y), `${name} ${p.name} ${x} ${y}`).toBe(true);
          expect(yard.gates.every((g) => g.x - g.w / 2 >= yard.front[0] && g.x + g.w / 2 <= yard.front[1]), name).toBe(true);
          const areas = yardAreas(yard);
          expect(areas.plot, name).toBeCloseTo(groundOf(own) / 1e6, 5);
          expect(areas.share).toBeGreaterThan(0);
          expect(JSON.stringify([gardenSheet(house), pipesSheet(house), yardList(yard), yardRules(house, yard), fenceSides(yard)]), name).not.toMatch(/null|NaN|undefined|Infinity/);
        }
  });
  it('moves what stands on it when a corner is pulled outwards, and becomes a rectangle again', () => {
    const { house, yard } = on({ home: { x: 6000, y: 8000 } });
    const wider = reshapePlot(house, [[-4000, 0], [28_000, 0], [28_000, 36_000], [0, 36_000]]);
    if (typeof wider === 'string') throw new Error(wider);
    expect(wider).toMatchObject({ plotWidth: 32, plotLength: 36, yard: { home: { x: 10_000, y: 8000 } } });
    expect(houseInput.safeParse({ ...base, ...wider }).success).toBe(true);
    const long = reshapePlot(house, withSide(yard.corners, 0, 30_000));
    if (typeof long === 'string') throw new Error(long);
    expect(long).toMatchObject({ plotWidth: 30, plotLength: 36 });
    expect(long.yard.corners).toBeUndefined();
    expect(reshapePlot(house, [[0, 0], [7000, 0], [7000, 36_000], [0, 36_000]])).toMatch(/8 metr/);
  });
});

describe('the fence and the gates', () => {
  it('stand where the customer has put them and never in each other', () => {
    for (const at of [2500, 9000, 14_000, 25_000])
      for (const wicketAt of [undefined, 3000, 14_500, 27_000]) {
        const { yard } = on({ entrance: { at, w: 4000, ...(wicketAt && { wicketAt }) } });
        const [gate, wicket] = [yard.gates.find((g) => g.kind === 'darvoza')!, yard.gates.find((g) => g.kind === 'eshikcha')!];
        expect(gate.w).toBe(4000);
        expect(Math.abs(gate.x - wicket.x)).toBeGreaterThanOrEqual((gate.w + wicket.w) / 2 + yard.fence.pillar - 1);
      }
  });
  it('are counted by their kind', () => {
    const { yard } = on({ fence: { ...withFence(undefined, 'hamma', { kind: 'profnastil' }), old: { kind: 'tosh', height: 1500 }, orqa: { kind: 'yoq' } } });
    const line = (name: string) => yardList(yard).find((l) => l.name === name)?.value;
    // By hand: two sides of 36 m; the street side 28 m without the gates of 3,6 and 1 m.
    expect(line('Profnastil, uzunligi')).toBe('72 m');
    expect(line('Tosh devor, uzunligi')).toBe('23,4 m');
    expect(line('Tosh devor, yuzi, bir tomoni')).toBe('35,1 m²');
    // 36 m in fields of 2,5 m: 15 fields, 16 posts on each side.
    expect(line('Profnastil, ustuni')).toBe('32 dona');
  });
  it('are built of blocks in every kind and every style', () => {
    for (const f of FENCES)
      for (const g of GATES) {
        const { yard } = on({ fence: { hamma: { kind: f.id } }, entrance: { style: g.id } });
        const blocks = fenceSides(yard).flatMap((s) => s.blocks);
        expect(blocks.some((b) => b.part === 'darvoza') && blocks.some((b) => b.part === 'eshikcha')).toBe(true);
        expect(blocks.some((b) => b.part.startsWith('to‘siq')), f.id).toBe(f.id !== 'yoq');
      }
  });
});

describe('the outside asked for in words', () => {
  it('goes into the house and is told back', () => {
    const wish = { look: { roof: 'gable', pitch: 35, cover: 'sopol', roofColour: 'qizil', finish: 'gisht', roofAdd: ['mori'] }, yardLook: { fence: 'panjara', gate: 'surma', gateColour: 'qora', plotShape: 'kesik' } } as const;
    const house = wishedHouse(base, wish as unknown as Parameters<typeof wishedHouse>[1])!;
    expect(house.input.outside).toMatchObject({ roof: { kind: 'gable', pitch: 35, cover: 'sopol', adds: [{ kind: 'mori' }] }, walls: { hamma: { finish: 'gisht' } } });
    expect(house.input.yard).toMatchObject({ fence: { hamma: { kind: 'panjara' } }, entrance: { style: 'surma', colour: '#2e3336' } });
    expect(house.input.yard?.corners).toHaveLength(5);
    expect(houseInput.safeParse(house.input).success).toBe(true);
    expect(wishText(wish as unknown as Parameters<typeof wishText>[0])).toMatch(/ikki nishabli tom.*darvoza yon suriladigan/);
    // Another ready style starts afresh.
    expect(wishedHouse(house.input, { front: 'klassik' })!.input.outside).toBeUndefined();
  });
});
