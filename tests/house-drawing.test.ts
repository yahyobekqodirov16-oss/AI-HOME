import { describe, expect, it } from 'vitest';
import { frontSheet, openingTypes, placeOnPlot, planSheet, plotSheet, sectionSheet, type Sheet } from '../shared/drawing.js';
import { houseAreas, quantities, roomRows } from '../shared/house-lists.js';
import { FRONTS, makeHouse, type House } from '../shared/house-maker.js';
import { renderHousePdf } from '../server/pdf/house.js';

const houses: House[] = [];
for (const { id: front } of FRONTS)
  for (const storeys of [1, 2] as const)
    for (const bedrooms of [2, 3, 4] as const)
      for (const [plotLength, plotWidth] of [
        [30, 20],
        [20, 13],
        [14, 25],
      ] as const) {
        const house = makeHouse({ plotLength, plotWidth, storeys, bedrooms, front });
        if (house) houses.push(house);
      }
const texts = (s: Sheet) => s.shapes.flatMap((x) => (x.t === 'text' ? [x.text] : []));

describe('house drawings', () => {
  it('have only real numbers and stay on the sheet', () => {
    expect(houses.length).toBeGreaterThan(40);
    for (const house of houses)
      for (const sheet of [
        ...house.floors.map((_, i) => planSheet(house, i)),
        frontSheet(house, 'old'),
        frontSheet(house, 'orqa'),
        frontSheet(house, 'ong'),
        sectionSheet(house),
        plotSheet(house),
      ]) {
        expect(JSON.stringify(sheet), sheet.name).not.toMatch(/null|NaN|undefined/);
        for (const s of sheet.shapes) {
          if (s.t !== 'text') continue;
          expect(s.size, `${sheet.name}: ${s.text}`).toBeGreaterThan(0);
          expect(s.x, `${sheet.name}: ${s.text}`).toBeGreaterThanOrEqual(sheet.x);
          expect(s.x, `${sheet.name}: ${s.text}`).toBeLessThanOrEqual(sheet.x + sheet.w);
          expect(s.y, `${sheet.name}: ${s.text}`).toBeGreaterThanOrEqual(sheet.y);
          expect(s.y, `${sheet.name}: ${s.text}`).toBeLessThanOrEqual(sheet.y + sheet.h);
        }
      }
  });
  it('write the same sizes on the plan, the front and the plot', () => {
    for (const house of houses) {
      const { w, W } = placeOnPlot(house);
      expect(texts(planSheet(house, 0))).toContain(String(house.outerW));
      expect(texts(frontSheet(house, 'old'))).toContain(String(house.outerW));
      expect(texts(frontSheet(house, 'ong'))).toContain(String(house.outerD));
      expect(texts(plotSheet(house))).toEqual(expect.arrayContaining([String(w), String(W)]));
      for (const room of house.floors[0]?.rooms ?? [])
        if (room.y === 0) expect(texts(planSheet(house, 0))).toContain(String(room.w));
    }
  });
  it('mark every opening and count each once', () => {
    for (const house of houses) {
      const types = openingTypes(house);
      expect(types.every((t) => t.mark)).toBe(true);
      expect(new Set(types.map((t) => t.mark)).size).toBe(types.length);
      expect(types.reduce((a, t) => a + t.count, 0)).toBe(house.floors.flatMap((f) => f.gaps).length);
    }
  });
});

describe('house tables', () => {
  it('count walls and rooms by hand for one house', () => {
    const house = makeHouse({ plotLength: 30, plotWidth: 20, storeys: 1, bedrooms: 3, front: 'zamonaviy' });
    if (!house) throw new Error('No house');
    const row = roomRows(house).find((r) => r.name === 'Yotoqxona 1');
    // 3,50 × 4,00, height 2,70, one door 0,9 × 2,05 and one window.
    const window = house.floors[0]?.gaps.find((g) => g.id === 'yotoq1-deraza');
    expect(row?.floor).toBeCloseTo(14, 5);
    expect(row?.walls).toBeCloseTo(2 * 7.5 * 2.7 - 0.9 * 2.05 - ((window?.width ?? 0) * 1.5) / 1000, 5);
    const outside =
      house.floors[0]?.gaps.filter((g) => g.kind !== 'door').reduce((a, g) => a + (g.width * g.height) / 1e6, 0) ?? 0;
    const ring = (2 * (house.outerW + house.outerD - 2 * 380)) / 1000;
    expect(houseAreas(house).outerWall).toBeCloseTo(ring * 2.7 - outside, 5);
  });
  it('give positive amounts for every house', () => {
    for (const house of houses)
      for (const line of quantities(house).flatMap((g) => g.lines)) expect(line.value, line.name).toBeGreaterThan(0);
  });
});

it('prints the album even when a picture cannot be read', async () => {
  const house = houses[0];
  if (!house) throw new Error('No house');
  const pdf = await renderHousePdf(house, { outside: 'data:image/jpeg;base64,AAAA', inside: [] });
  expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
}, 20_000);
