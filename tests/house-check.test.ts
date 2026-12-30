import { describe, expect, it } from 'vitest';
import { amountFits, checkHouse, forEngineer, mistakes, work } from '../shared/house-check.js';
import { FRONTS, makeHouse, type House } from '../shared/house-maker.js';
import { stages } from '../shared/house-stages.js';
import { renderHousePdf } from '../server/pdf/house.js';

const houses: House[] = FRONTS.flatMap(({ id: front }) =>
  ([1, 2] as const).flatMap((storeys) =>
    [1, 2, 4, 6].flatMap((bedrooms) =>
      [[40, 25], [30, 20], [20, 13], [14, 25], [40, 8]].flatMap(([plotLength = 0, plotWidth = 0]) => makeHouse({ plotLength, plotWidth, storeys, bedrooms, front } as House['input']) ?? []),
    ),
  ),
);
const sample = () => structuredClone(makeHouse({ plotLength: 40, plotWidth: 25, storeys: 2, bedrooms: 4, front: 'milliy' }) as House);

describe('the check before a catalog goes out', () => {
  it('works out a written formula', () => {
    expect(work('(43,8 × 1,3 + 2 × 10,22 × 1,3 + 5 × 0,9 × 0,9) × 0,9')).toBeCloseTo(78.81, 2);
    expect(work('10 − 2 − 3 + 1 200 ÷ 4 ÷ 3')).toBe(105);
    for (const bad of ['', '2 ×', '(2 + 3', '2 m × 3', '2) + 1']) expect(work(bad), bad).toBeNaN();
  });
  it('finds no mistake in any house the app can make', () => {
    expect(houses.length).toBeGreaterThan(60);
    for (const house of houses) expect(mistakes(house), JSON.stringify(house.input)).toEqual([]);
  });
  it('leaves no amount without its formula', () => {
    const counted = new Set(houses.flatMap((h) => stages(h).flatMap((s) => s.amounts.filter((a) => Number.isNaN(work(a.calc))).map((a) => a.name))));
    expect([...counted].sort()).toEqual(['Kalta stropil', 'Qirra stropili, qo‘sh', 'To‘liq stropil']);
  });
  it('sees a wrong amount, a window outside its wall and rooms over one another', () => {
    const amount = stages(sample())[1]?.amounts[0];
    if (!amount) throw new Error('No amount');
    expect(amountFits(amount)).toBe(true);
    // The very mistake a reader suspected: the pits of the columns left out.
    expect(amountFits({ ...amount, calc: '83,5 × 0,9' })).toBe(false);

    const window = sample();
    const gap = window.floors[0]?.gaps.find((g) => g.kind === 'window' && g.wall === 'janub');
    if (gap) gap.x = -900;
    expect(mistakes(window).join()).toContain('Eshik va derazalar o‘rni');

    const rooms = sample();
    const room = rooms.floors[0]?.rooms[1];
    if (room) room.x -= 500;
    expect(mistakes(rooms).join()).toContain('Xonalar joylashuvi');
  });
  it('does not make a PDF with a mistake in it', async () => {
    const house = sample();
    const room = house.floors[0]?.rooms[1];
    if (room) room.x -= 500;
    await expect(renderHousePdf(house)).rejects.toMatchObject({ code: 'catalog_mistake' });
  });
  it('says what a person must confirm, with values', () => {
    for (const house of houses) {
      const asked = forEngineer(house);
      for (const a of asked) expect(a.here.length, a.what).toBeGreaterThan(5);
      expect(JSON.stringify([asked, checkHouse(house)])).not.toMatch(/undefined|NaN|; ;|"; /);
    }
  }, 60_000);
});
