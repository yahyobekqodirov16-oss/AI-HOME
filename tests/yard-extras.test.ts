import { describe, expect, it } from 'vitest';
import { CAR_BODIES, CAR_COLOURS, CAR_FORMS, carMeshes, carOutline } from '../shared/car-shape.js';
import { makeHouse, type YardWish } from '../shared/house-maker.js';
import { boundsOf } from '../shared/piece-blocks.js';
import { extraItems, extrasSheet, gardenSheet } from '../shared/system-drawings.js';
import { blocksOfExtra } from '../shared/yard-shapes.js';
import { THINGS, YARD_EXTRAS } from '../shared/yard-things.js';
import { makeYard } from '../shared/yard.js';
import { pictureSets } from '../server/scene/catalog.js';

const make = (yard: YardWish, more = {}) => {
  const house = makeHouse({ plotLength: 40, plotWidth: 25, storeys: 1, bedrooms: 3, front: 'zamonaviy', ...more, yard });
  if (!house) throw new Error('No house');
  return { house, yard: makeYard(house) };
};
const family = [{ body: 'sedan', colour: 'oq' }, { body: 'krossover', colour: 'qora' }, { body: 'miniven', colour: 'ko‘k' }] as const;

describe('cars', () => {
  it('have the size they say, stand on their wheels and look outwards', () => {
    for (const body of CAR_BODIES) {
      const { l, h } = CAR_FORMS[body];
      const all = carMeshes(body).flatMap((m) => {
        expect(m.points.length).toBe(m.normals.length);
        expect([...m.points, ...m.normals].every(Number.isFinite), `${body} ${m.paint}`).toBe(true);
        return m.points;
      });
      const range = (k: number) => all.filter((_, i) => i % 3 === k).reduce(([a, b], v) => [Math.min(a, v), Math.max(b, v)] as [number, number], [1e9, -1e9] as [number, number]);
      expect(Math.abs(range(1)[0])).toBeLessThan(5);
      expect(Math.abs(range(1)[1] - h)).toBeLessThan(40);
      expect(range(2)[1] - range(2)[0]).toBeGreaterThan(l - 160);
      expect(range(2)[1] - range(2)[0]).toBeLessThan(l + 60);
      const skin = carMeshes(body).find((m) => m.paint === 'body')!;
      // Volume by the way the faces are wound: turned inside out it would be negative.
      let volume = 0;
      let wrong = 0;
      for (let i = 0; i < skin.points.length; i += 9) {
        const [a, b, c] = [0, 3, 6].map((k) => skin.points.slice(i + k, i + k + 3)) as [number[], number[], number[]];
        const cross = [0, 1, 2].map((k) => (b[(k + 1) % 3]! - a[(k + 1) % 3]!) * (c[(k + 2) % 3]! - a[(k + 2) % 3]!) - (b[(k + 2) % 3]! - a[(k + 2) % 3]!) * (c[(k + 1) % 3]! - a[(k + 1) % 3]!));
        volume += a.reduce((s, v, k) => s + v * cross[k]!, 0) / 6;
        if (cross.reduce((s, v, k) => s + v * (skin.normals[i + k]! + skin.normals[i + k + 3]! + skin.normals[i + k + 6]!), 0) < 0) wrong++;
      }
      expect(volume, body).toBeGreaterThan(0);
      expect(wrong / (skin.points.length / 9), body).toBeLessThan(0.02);
      expect(carOutline(body).body.flat().every(Number.isFinite)).toBe(true);
    }
  });
  it('stand under the canopy, on the open place and on the drive, never on one another', () => {
    const { yard } = make({ cars: [...family], things: { avtojoy: {} } }, { plotWidth: 28 });
    expect(yard.cars.map((c) => c.place)).toEqual(['soyabon', 'ochiq joy', 'avto yo‘l']);
    expect(yard.carsOut).toBe(0);
    yard.cars.forEach((a, i) => yard.cars.slice(i + 1).forEach((b) => expect(Math.abs(a.x - b.x) > 1900 || Math.abs(a.y - b.y) > 4600).toBe(true)));
    for (const c of yard.cars) expect(c.y + 2300 < yard.D && c.x > 1000 && c.x < yard.W - 1000).toBe(true);
  });
  it('are one white sedan until said otherwise, and none when none is wanted', () => {
    expect(make({}).yard.cars).toMatchObject([{ body: 'sedan', colour: 'oq', place: 'soyabon' }]);
    expect(make({ cars: [] }).yard.cars).toEqual([]);
    expect(make({ cars: [...family], things: { garaj: { w: 6000 } } }).yard.cars.some((c) => c.place === 'garaj')).toBe(true);
    // A narrow plot has no way in for a car.
    const narrow = make({ cars: [...family] }, { plotLength: 14, plotWidth: 25 }).yard;
    expect(narrow.cars.length + narrow.carsOut).toBe(3);
  });
});

describe('smaller things of the yard', () => {
  it('fit into the place they take', () => {
    for (const kind of YARD_EXTRAS) {
      const { range, h } = THINGS[kind];
      for (const w of range.w)
        for (const d of range.d)
          for (const b of blocksOfExtra(kind, w, d, h)) {
            const k = boundsOf(b);
            expect(Object.values(k).flat().every(Number.isFinite), kind).toBe(true);
            // A handle or a cloth may reach a little further.
            expect(Math.max(-k.x[0], k.x[1]) <= w / 2 + 280 && Math.max(-k.z[0], k.z[1]) <= d / 2 + 200, `${kind} ${JSON.stringify(b)}`).toBe(true);
            expect(k.up[0] > -60 && k.up[1] < h + 120, `${kind} ${JSON.stringify(b)}`).toBe(true);
          }
    }
  });
  it('all find a place on ten sotix, are listed, numbered, drawn and turned', () => {
    const things = Object.fromEntries(YARD_EXTRAS.map((k) => [k, { turn: 90 as const }]));
    const { house, yard } = make({ things, cars: CAR_COLOURS.slice(0, 2).map((colour) => ({ body: 'sedan' as const, colour })) });
    expect(yard.left).toEqual([]);
    const bench = yard.extras.find((s) => s.kind === 'skameyka')!;
    expect([bench.w, bench.d]).toEqual([THINGS.skameyka.d, THINGS.skameyka.w]);
    const names = extraItems(house).map((l) => l.name);
    for (const kind of YARD_EXTRAS) expect(names).toContain(THINGS[kind].name);
    expect(names.filter((l) => l.includes('-mashina'))).toHaveLength(2);
    expect(JSON.stringify([gardenSheet(house), extrasSheet(house)])).not.toMatch(/null|NaN/);
    const cars = yard.cars.map((c) => ({ x: c.x - 950, y: c.y - 2300, w: 1900, d: 4600 }));
    for (const s of yard.extras) for (const c of cars) expect(s.x < c.x + c.w && c.x < s.x + s.w && s.y < c.y + c.d && c.y < s.y + s.d, s.name).toBe(false);
    const { scene } = pictureSets(house, 'hovli')[0]!.make();
    for (const m of scene.meshes) expect(scene.materials[m.material], m.material).toBeTruthy();
    expect(scene.materials['mashina-oq']).toBeTruthy();
  }, 60_000);
});
