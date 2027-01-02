import { describe, expect, it } from 'vitest';
import { makeHouse, type House, type HouseInput } from '../shared/house-maker.js';
import { freeRooms, pushSide, setFreeUse, straighten, toFree, whyNot } from '../shared/free-edit.js';
import { isPassage } from '../shared/free-plan.js';
import { HALL_IDS, setHall } from '../shared/hall-plan.js';
import { mistakes } from '../shared/house-check.js';
import { turnsOf } from '../shared/house-lists.js';
import { roofed } from '../shared/house-shape.js';
import { roofShape } from '../shared/roof-shape.js';
import { makeYard, type Yard } from '../shared/yard.js';
import { PLOT_SHAPES, shapedPlot } from '../shared/plot-shape.js';
import { joinWishes, tryWish, wishText, type HouseWish } from '../shared/chat.js';

const base: HouseInput = { plotLength: 40, plotWidth: 30, storeys: 1, bedrooms: 3, front: 'zamonaviy' };
const with_ = (house: House, edit: Partial<HouseInput> | null) => {
  expect(edit, whyNot()).toBeTruthy();
  const next = makeHouse({ ...house.input, ...edit })!;
  expect(next).toBeTruthy();
  expect(mistakes(next)).toEqual([]);
  return next;
};
const count = (house: House) => house.floors.flatMap((f) => f.rooms).filter((r) => !isPassage(r)).map((r) => r.use).sort();

describe('the passage goes any way', () => {
  for (const [storeys, bedrooms, plotWidth] of [[1, 3, 20], [2, 4, 17]] as const)
    for (const way of HALL_IDS)
      it(`${way}, ${storeys} storey(s)`, () => {
        const house = makeHouse({ ...base, storeys, bedrooms, plotWidth })!;
        const edit = setHall(house, way);
        // Over two storeys the stairs need a passage.
        if (way === 'yoq' && storeys === 2) return expect(edit).toBeNull();
        const next = with_(house, edit);
        expect(count(next)).toEqual(count(house));
        const passages = next.floors[0]!.rooms.filter(isPassage);
        if (way === 'yoq') expect(passages).toHaveLength(0);
        if (way === 'kondalang') expect(passages[0]!.w).toBeGreaterThan(passages[0]!.d);
        if (way === 'boyiga') expect(passages[0]!.d).toBeGreaterThan(passages[0]!.w);
        if (way === 'burilgan' || way === 'tarmoqli') {
          expect(passages.length).toBeGreaterThan(1);
          // Nothing stands where it turns: no wall and no door.
          expect(passages.every((p) => turnsOf(next.floors[0]!, p).length > 0)).toBe(true);
        }
      });

  it('is asked for by words too', () => {
    const house = makeHouse({ ...base, plotWidth: 20 })!;
    const wish: HouseWish = joinWishes({}, { rooms: [{ do: 'yolak', hall: 'boyiga' }] });
    expect(wishText(wish)).toMatch(/yo‘lak/i);
    const done = tryWish(house.input, wish);
    if (typeof done === 'string') throw new Error(done);
    const passage = done.floors[0]!.rooms.find(isPassage)!;
    expect(passage.d).toBeGreaterThan(passage.w);
  });

  it('turns a room into a passage and back', () => {
    const house = toFree(makeHouse({ ...base, plotWidth: 20 })!);
    const room = freeRooms(house).find((r) => r.use === 'storage') ?? freeRooms(house).find((r) => r.use === 'bedroom')!;
    const edit = setFreeUse(house, room.id, 'hallway');
    const next = with_(house, edit);
    expect(next.floors[0]!.rooms.filter(isPassage).length).toBe(house.floors[0]!.rooms.filter(isPassage).length + 1);
  });
});

/** Two storeys, all rooms at the back pushed out but the stairs: the step of the user's picture. */
const stepped = () => {
  const house = toFree(makeHouse({ ...base, plotWidth: 17, storeys: 2, bedrooms: 4 })!);
  const stairs = freeRooms(house).filter((r) => r.use === 'stairs');
  const back = Math.min(...freeRooms(house).map((r) => r.y));
  const rooms = freeRooms(house).map((r) => (r.y === back && !stairs.some((s) => s.id === r.id) ? { ...r, y: r.y - 800, d: r.d + 800 } : r));
  return makeHouse({ ...house.input, free: { ...house.input.free, rooms } as HouseInput['free'] });
};
describe('a small step in the outer wall', () => {
  it('does not appear when the room beside the stairs is pushed', () => {
    const house = toFree(makeHouse({ ...base, plotWidth: 17, storeys: 2, bedrooms: 4 })!);
    const stairs = freeRooms(house).find((r) => r.use === 'stairs')!;
    const beside = freeRooms(house).find((r) => r.level === 0 && r.y === stairs.y && (r.x + r.w === stairs.x || stairs.x + stairs.w === r.x))!;
    const next = with_(house, pushSide(house, beside.id, 'orqa', -800));
    const at = (use: string, id?: string) => freeRooms(next).find((r) => (id ? r.id === id : r.use === use))!;
    expect(at('stairs').y).toBe(at('', beside.id).y);
  });
  it('is taken away by one press, and roofed straight until then', () => {
    const house = stepped()!;
    expect(house).toBeTruthy();
    expect(house.ring!.length).toBeGreaterThan(4);
    expect(roofed(house).over.length).toBeGreaterThan(0);
    expect(with_(house, straighten(house)).ring!.length).toBe(4);
  });
  it('leaves no gable wall open at the eaves under any roof', () => {
    const house = stepped()!;
    for (const kind of ['gable', 'gambrel', 'barrel', 'halfhip', 'hip'] as const) {
      const roof = roofShape(makeHouse({ ...house.input, outside: { roof: { kind } } })!)!;
      expect(roof, kind).toBeTruthy();
      // One plain roof over one plain house: two gables at most.
      expect(roof.walls.length, kind).toBeLessThanOrEqual(2);
    }
  });
});

const grounds = (y: Yard, x: number, at: number) =>
  y.areas.some((a) => (a.poly ? inside(a.poly, x, at) : x >= a.x && x <= a.x + a.w && at >= a.y && at <= a.y + a.d)) ||
  (x >= y.house.x && x <= y.house.x + y.house.w && at >= y.house.y && at <= y.house.y + y.house.d);
function inside(poly: readonly (readonly number[])[], x: number, y: number): boolean {
  let odd = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [[ax, ay], [bx, by]] = [poly[i]!, poly[j]!] as [number[], number[]] as [[number, number], [number, number]];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) odd = !odd;
  }
  return odd;
}
describe('the yard of a slanted plot', () => {
  for (const { id } of PLOT_SHAPES)
    it(`${id}: ground everywhere, the street as wide as the front, trees on the plot`, () => {
      const house = makeHouse({ ...base, plotWidth: 22, storeys: 2, yard: { corners: shapedPlot(id, 22_000, 40_000) } })!;
      expect(house).toBeTruthy();
      const yard = makeYard(house);
      let [all, bare] = [0, 0];
      for (let x = 350; x < yard.W; x += 300)
        for (let y = 350; y < yard.D; y += 300) {
          if (!inside(yard.corners, x, y)) continue;
          all++;
          if (!grounds(yard, x, y)) bare++;
        }
      expect(bare / all).toBeLessThan(0.01);
      const road = yard.areas.find((a) => a.kind === 'yo‘l')!;
      expect([road.x, road.x + road.w]).toEqual(yard.front);
      for (const t of yard.trees.filter((t) => t.y > yard.D)) expect(t.x > yard.front[0] && t.x < yard.front[1]).toBe(true);
      const seat = yard.sheds.find((s) => s.kind === 'so‘ri');
      for (const c of yard.cars) if (seat) expect(Math.abs(c.x - (seat.x + seat.w / 2)) > seat.w / 2 || Math.abs(c.y - (seat.y + seat.d / 2)) > seat.d / 2).toBe(true);
    });
});
