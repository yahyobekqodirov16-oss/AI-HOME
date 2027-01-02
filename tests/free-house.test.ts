import { describe, expect, it } from 'vitest';
import { bedroomCount, makeHouse, type House, type HouseInput } from '../shared/house-maker.js';
import { addBeside, freeRooms, moveFreeWall, freeWalls, placeGap, pushSide, removeFree, setFreeHouse, setFreeStoreys, splitFree, swapFree, toFree, whyNot } from '../shared/free-edit.js';
import { mistakes } from '../shared/house-check.js';
import { joinWishes, tryWish, wishText, type HouseWish } from '../shared/chat.js';

const base: HouseInput = { plotLength: 40, plotWidth: 30, storeys: 1, bedrooms: 3, front: 'zamonaviy' };
const made = (house: House, edit: Partial<HouseInput> | null) => {
  expect(edit, whyNot()).toBeTruthy();
  const next = makeHouse({ ...house.input, ...edit })!;
  expect(next).toBeTruthy();
  expect(mistakes(next)).toEqual([]);
  return next;
};
const room = (house: House, name: string) => house.floors.flatMap((f) => f.rooms).find((r) => r.name === name)!;
const places = (house: House) => house.floors.map((f) => f.rooms.map(({ id, use, name, x, y, w, d }) => ({ id, use, name, x, y, w, d })).sort((a, b) => a.id.localeCompare(b.id)));

describe('a house of any shape', () => {
  it('keeps every room where it was when a ready plan becomes free', () => {
    for (const storeys of [1, 2] as const)
      for (const bedrooms of [2, 3, 4] as const) {
        const house = makeHouse({ ...base, storeys, bedrooms })!;
        const free = toFree(house);
        expect(free.input.free).toBeTruthy();
        expect(places(free)).toEqual(places(house));
        expect(mistakes(free)).toEqual([]);
      }
  });

  it('pushes one room out, and only that room grows', () => {
    const house = toFree(makeHouse(base)!);
    const next = made(house, pushSide(house, room(house, 'Mehmonxona').id, 'old', 1200));
    expect(room(next, 'Mehmonxona').d).toBe(room(house, 'Mehmonxona').d + 1200);
    expect(room(next, 'Oshxona').d).toBe(room(house, 'Oshxona').d);
    expect(next.ring!.length).toBeGreaterThan(4);
  });

  it('says why a step that is too short cannot be built', () => {
    const house = toFree(makeHouse(base)!);
    expect(pushSide(house, room(house, 'Mehmonxona').id, 'old', 200)).toBeNull();
    expect(whyNot()).toContain('0,6 m');
  });

  it('adds, splits, swaps and removes rooms', () => {
    let house = toFree(makeHouse(base)!);
    const count = freeRooms(house).length;
    house = made(house, addBeside(house, room(house, 'Oshxona').id, 'ong', 'office'));
    expect(freeRooms(house)).toHaveLength(count + 1);
    house = made(house, splitFree(house, room(house, 'Mehmonxona').id, 'x', 3000, 'storage'));
    expect(freeRooms(house)).toHaveLength(count + 2);
    const [a, b] = [room(house, 'Yotoqxona 1').x, room(house, 'Yotoqxona 3').x];
    house = made(house, swapFree(house, room(house, 'Yotoqxona 1').id, room(house, 'Yotoqxona 3').id));
    expect([room(house, 'Yotoqxona 3').x, room(house, 'Yotoqxona 1').x]).toEqual([a, b]);
    house = made(house, removeFree(house, room(house, 'Ish xonasi').id));
    expect(freeRooms(house)).toHaveLength(count + 1);
  });

  it('puts a window in a side wall', () => {
    const house = toFree(makeHouse(base)!);
    const own = room(house, 'Yotoqxona 1');
    const gap = house.floors[0]!.gaps.find((g) => g.kind === 'window' && Math.abs(g.x - own.x - own.w / 2) < own.w / 2)!;
    const next = made(house, placeGap(house, gap.id, own.x - 200, own.y + own.d / 2));
    expect(next.floors[0]!.gaps.find((g) => g.id === gap.id)!.vertical).toBe(true);
  });

  it('leaves the way to a door free on both sides of its wall', () => {
    let house = toFree(makeHouse(base)!);
    const hall = room(house, 'Kirish');
    house = made(house, placeGap(house, `${room(house, 'Oshxona').id}-eshik`, hall.x + hall.w + 60, hall.y + 2000));
    const door = house.floors[0]!.gaps.find((g) => g.id === `${room(house, 'Oshxona').id}-eshik`)!;
    expect(door.vertical).toBe(true);
    const inWay = house.floors[0]!.items.filter((t) => t.type !== 'rug' && Math.abs(t.y - door.y) < 450 && Math.abs(t.x - door.x) < 600);
    expect(inWay).toEqual([]);
  });

  it('changes the size and the storeys of the whole house', () => {
    let house = toFree(makeHouse(base)!);
    house = made(house, pushSide(house, room(house, 'Mehmonxona').id, 'old', 1000));
    house = made(house, setFreeHouse(house, { w: 15000 }));
    expect(house.outerW).toBe(15000);
    house = made(house, setFreeStoreys(house, 2));
    expect(house.floors).toHaveLength(2);
    expect(house.floors[1]!.rooms.some((r) => r.use === 'stairs')).toBe(true);
  });

  it('never makes a house that cannot be built, whatever is pulled', () => {
    let seed = 7;
    const any = (n: number) => ((seed = (seed * 16807) % 2147483647) % n + n) % n;
    let done = 0;
    for (const storeys of [1, 2] as const) {
      let house = toFree(makeHouse({ ...base, storeys })!);
      for (let i = 0; i < 60; i++) {
        const rooms = freeRooms(house);
        const one = rooms[any(rooms.length)]!;
        const level = any(storeys);
        const walls = freeWalls(house, level);
        const wall = walls[any(walls.length)]!;
        const side = (['orqa', 'ong', 'old', 'chap'] as const)[any(4)]!;
        const by = (any(60) - 30) * 50;
        const edit = [() => pushSide(house, one.id, side, by), () => moveFreeWall(house, level, wall.id, wall.at + by), () => removeFree(house, one.id), () => addBeside(house, one.id, side, 'bedroom')][any(4)]!();
        if (!edit) continue;
        house = made(house, edit);
        done++;
      }
    }
    expect(done).toBeGreaterThan(20);
  });
});

describe('rooms changed in words', () => {
  const wished = (wish: HouseWish, from: HouseInput = base) => {
    const house = tryWish(from, wish);
    if (typeof house === 'string') throw new Error(house || 'does not fit');
    expect(mistakes(house)).toEqual([]);
    return house;
  };

  it('does what was asked, room by room', () => {
    const house = wished({ rooms: [{ do: 'sur', room: 'mehmonxona', side: 'old', by: 1 }, { do: 'qosh', use: 'office', room: 'Oshxona', side: 'ong' }, { do: 'olcham', room: 'Yotoqxona 1', d: 5 }] });
    expect(room(house, 'Mehmonxona').d).toBe(room(makeHouse(base)!, 'Mehmonxona').d + 1000);
    expect(room(house, 'Ish xonasi')).toBeTruthy();
    expect(room(house, 'Yotoqxona 1').d).toBe(5000);
  });

  it('names the rooms when one is not there, and the reason when it does not fit', () => {
    expect(tryWish(base, { rooms: [{ do: 'ol', room: 'Sauna' }] })).toContain('Mehmonxona');
    expect(tryWish(base, { rooms: [{ do: 'sur', room: 'Mehmonxona', side: 'old', by: 0.2 }] })).toContain('0,6 m');
    expect(tryWish(base, { rooms: [{ do: 'sur', room: 'Mehmonxona', side: 'old', by: 2 }] })).toContain('Ko‘pi bilan 1,2 m');
  });

  it('joins wishes in the order they were said', () => {
    const first: HouseWish = { rooms: [{ do: 'sur', room: 'Mehmonxona', side: 'old', by: 1.2 }] };
    const both = joinWishes(first, { bedrooms: 4 });
    const house = wished(both);
    expect(bedroomCount(house.input)).toBe(4);
    expect(house.input.free).toBeTruthy();
    expect(wishText(both)).toBe('Mehmonxona ko‘cha tomonga 1,2 m kattalashadi, 4 yotoqxona');
    expect(joinWishes(both, { shape: 'burchak' as never }).rooms).toBeUndefined();
  });

  it('keeps a hand drawn house when a storey is added', () => {
    const one = wished({ rooms: [{ do: 'sur', room: 'Mehmonxona', side: 'old', by: 1.2 }] });
    const two = wished({ storeys: 2 }, one.input);
    expect(two.ring!.length).toBe(one.ring!.length);
  });
});
