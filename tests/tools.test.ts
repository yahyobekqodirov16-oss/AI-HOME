import { describe, expect, it } from 'vitest';
import { seasonAdvice } from '../shared/advice.js';
import { DEMO_MATERIALS } from '../shared/demo-data.js';
import { leadInput } from '../shared/domain.js';
import { parsePrice, parsePriceTable, priceTable } from '../shared/price-import.js';

describe('price table', () => {
  it.each([
    ['85000', 85_000],
    ['85 000', 85_000],
    ['85\u00a0000 so‘m', 85_000],
    ['1.250.000', 1_250_000],
    ['85,000', 85_000],
    ['85.5', null],
    ['0', null],
    ['-5', null],
    ['kelishiladi', null],
  ])('reads %s as %s', (text, price) => expect(parsePrice(text)).toBe(price));

  it('gives back exactly what was copied out', () => {
    const table = priceTable(DEMO_MATERIALS, (id) => DEMO_MATERIALS.find((m) => m.id === id)?.price);
    const { rows, problems } = parsePriceTable(table, DEMO_MATERIALS);
    expect(problems).toEqual([]);
    expect(rows).toEqual(DEMO_MATERIALS.map((m) => ({ materialId: m.id, price: m.price })));
  });
  it('skips empty prices and names every line it cannot use', () => {
    const { rows, problems } = parsePriceTable('kod;narx\nyelim;50 000\ngrunt;\nboshqa;1000\nyelim;arzon', DEMO_MATERIALS);
    expect(rows).toEqual([{ materialId: 'yelim', price: 50_000 }]);
    expect(problems).toEqual(['4-qator: “boshqa” degan material yo‘q', '5-qator: “arzon” narx emas']);
  });
});

describe('phone', () => {
  it.each([
    ['90 123 45 67', '+998901234567'],
    ['998901234567', '+998901234567'],
    ['+998 (90) 123-45-67', '+998901234567'],
  ])('stores %s as %s', (phone, saved) => expect(leadInput.parse({ phone }).phone).toBe(saved));
  it('refuses half a number', () => expect(leadInput.safeParse({ phone: '90 123' }).success).toBe(false));
});

describe('season advice', () => {
  it('follows the month in Tashkent and the region', () => {
    expect(seasonAdvice('Farg‘ona', new Date('2026-12-29T00:00:00Z')).join()).toMatch(/Qish.*yer osti suvi/);
    expect(seasonAdvice('Toshkent', new Date('2026-07-01T00:00:00Z')).join()).toMatch(/^Yoz(?!.*yer osti)/);
    expect(seasonAdvice('X', new Date('2026-05-31T20:00:00Z')).join()).toMatch(/^Yoz/);
  });
});
