import { describe, expect, it } from 'vitest';
import { mistakes } from '../shared/house-check.js';
import { houseAreas } from '../shared/house-lists.js';
import { homeRules } from '../shared/house-norms.js';
import { PLACES, STYLES } from '../shared/house-look.js';
import { CEILINGS, PLANS, SLAB, STAIR, WALL, houseInput, makeHouse, roomAnswers, type House, type HouseInput } from '../shared/house-maker.js';
import { openPlan } from '../shared/open-plan.js';

const base: HouseInput = { plotLength: 30, plotWidth: 20, storeys: 1, bedrooms: 3, front: 'milliy' };
const all: House[] = [];
for (const storeys of [1, 2] as const)
  for (const bedrooms of [2, 3, 4] as const)
    for (const [plotLength, plotWidth] of [
      [30, 20],
      [40, 15],
      [20, 20],
      [15, 16],
      [12, 30],
      [13, 13],
    ] as const) {
      for (const { id: plan } of PLANS)
        for (let place = 0; place < PLACES; place++) {
          const input = { ...base, storeys, bedrooms, plotLength, plotWidth, plan, look: { style: STYLES[place]!.id } };
          const first = makeHouse(input);
          if (!first) continue;
          const rooms = Object.fromEntries(first.floors.flatMap((f) => f.rooms.map((r) => [r.id, { place }])));
          all.push(makeHouse({ ...input, look: { ...input.look, rooms } }) as House);
        }
    }

describe('makeHouse', () => {
  it('makes a house for an ordinary plot of six sotix', () => {
    const house = makeHouse(base);
    expect(house?.floors[0]?.rooms.map((r) => r.name)).toEqual([
      'Yotoqxona 1',
      'Yotoqxona 2',
      'Yotoqxona 3',
      'Hammom',
      'Mehmonxona',
      'Kirish',
      'Oshxona',
      'Yo‘lak',
    ]);
    expect(house?.sideways).toBe(false);
  });
  it('tries many plots', () => expect(all.length).toBeGreaterThan(20));
  it('refuses what does not fit', () => {
    expect(makeHouse({ ...base, plotLength: 9, plotWidth: 9 })).toBeNull();
    expect(houseInput.safeParse({ ...base, plotLength: 5 }).success).toBe(false);
  });
  it('gives sizes that add up exactly to the outer size', () => {
    for (const house of all)
      for (const { rooms } of house.floors)
        for (const y of new Set(rooms.map((r) => r.y))) {
          const row = rooms.filter((r) => r.y === y);
          const inside = row.reduce((s, r) => s + r.w, 0) + WALL.part * (row.length - 1);
          expect(inside).toBe(house.w);
          expect(inside + 2 * WALL.outer).toBe(house.outerW);
        }
  });
  it('stays inside the plot', () => {
    for (const { outerW, outerD, porch, sideways, setback, input } of all) {
      const [w, d] = sideways ? [outerD + porch, outerW] : [outerW, outerD + porch];
      expect(w + 2 * setback).toBeLessThanOrEqual(input.plotWidth * 1000);
      expect(d + 2 * setback).toBeLessThanOrEqual(input.plotLength * 1000);
    }
  });
  it('puts every opening in a wall that is there, away from its ends', () => {
    for (const { floors } of all)
      for (const { gaps, walls } of floors)
        for (const g of gaps) {
          const wall = walls.find((w) => w.id === g.wall);
          expect(wall, g.wall).toBeDefined();
          if (!wall) continue;
          const [a, b, at] = g.vertical ? [wall.y1, wall.y2, g.y] : [wall.x1, wall.x2, g.x];
          expect(at - g.width / 2).toBeGreaterThanOrEqual(a);
          expect(at + g.width / 2).toBeLessThanOrEqual(b);
        }
  });
  it('keeps furniture inside its room and out of the door', () => {
    for (const { floors } of all)
      for (const { rooms, items, gaps } of floors)
        for (const item of items) {
          const side = item.turn % 180 !== 0;
          const [w, d] = side ? [item.d, item.w] : [item.w, item.d];
          const box = [item.x - w / 2, item.y - d / 2, item.x + w / 2, item.y + d / 2] as const;
          const room = rooms.find((r) => item.id.startsWith(`${r.id}-`));
          expect(room).toBeDefined();
          if (!room) continue;
          const where = `${item.id} ${room.w}x${room.d}`;
          expect(box[0], where).toBeGreaterThanOrEqual(room.x);
          expect(box[1], where).toBeGreaterThanOrEqual(room.y);
          expect(box[2], where).toBeLessThanOrEqual(room.x + room.w);
          expect(box[3], where).toBeLessThanOrEqual(room.y + room.d);
          const door = gaps.find((g) => g.id === `${room.id}-eshik`);
          // A door opens over a carpet.
          if (!door || item.type === 'rug') continue;
          const [top, bottom] =
            door.into === 'up' ? [room.y + room.d - door.width, room.y + room.d] : [room.y, room.y + door.width];
          const inWay = box[0] < door.x + door.width / 2 && box[2] > door.x - door.width / 2 && box[1] < bottom && box[3] > top;
          expect(inWay, `${where} stands in the door`).toBe(false);
        }
  });
  it('lets no two pieces stand in each other', () => {
    for (const { input, floors } of all)
      for (const { items } of floors) {
        const solid = items.filter((i) => i.type !== 'rug' && i.type !== 'tv');
        const sides = solid.map((i) => (i.turn % 180 ? [i.d, i.w] : [i.w, i.d]) as [number, number]);
        solid.forEach((a, i) =>
          solid.slice(i + 1).forEach((b, k) => {
            const [[aw, ad], [bw, bd]] = [sides[i]!, sides[i + 1 + k]!];
            const over = Math.min((aw + bw) / 2 - Math.abs(a.x - b.x), (ad + bd) / 2 - Math.abs(a.y - b.y));
            // A chair is pushed a little under its table.
            const chair = [a, b].some((x) => x.type.endsWith('chair'));
            expect(over, `${a.id} and ${b.id}, ${input.plan} ${input.plotLength}x${input.plotWidth}`).toBeLessThanOrEqual(chair ? 60 : 1);
          }),
        );
      }
  });
  it('makes no mistakes in any plan', () => {
    for (const house of all) expect(mistakes(house), JSON.stringify(house.input)).toEqual([]);
  });
  it('makes plans that differ', () => {
    const house = (plan: (typeof PLANS)[number]['id']) => makeHouse({ ...base, plan })?.floors[0]?.rooms.map((r) => `${r.id} ${r.x} ${r.y}`).join();
    expect(new Set(PLANS.map((p) => house(p.id))).size).toBe(PLANS.length);
  });
  it('gives a room the width that was asked for and takes it from its row', () => {
    const before = makeHouse(base)!;
    const after = makeHouse({ ...base, wide: { oshxona: 4500 } })!;
    const width = (h: House, id: string) => h.floors[0]!.rooms.find((r) => r.id === id)!.w;
    expect(width(after, 'oshxona')).toBe(4500);
    expect(width(after, 'mehmon')).toBe(width(before, 'mehmon') + width(before, 'oshxona') - 4500);
    // More than there is: as much as can be, and the house stays right.
    expect(mistakes(makeHouse({ ...base, wide: { oshxona: 12_000, yotoq1: 1000 } })!)).toEqual([]);
  });
  it('keeps the stairs easy to climb and inside their room at every height', () => {
    for (let ceiling = CEILINGS.least; ceiling <= CEILINGS.most; ceiling += CEILINGS.step) {
      const house = makeHouse({ ...base, storeys: 2, ceiling, size: { w: 9000, d: 9000 } })!;
      const { riser, steps } = house.tall;
      expect(riser * steps).toBeCloseTo(ceiling + SLAB);
      expect(2 * riser + STAIR.going).toBeGreaterThan(560);
      expect(2 * riser + STAIR.going).toBeLessThan(620);
      expect(mistakes(house)).toEqual([]);
      const room = house.floors[0]!.rooms.find((r) => r.use === 'stairs')!;
      expect(house.floors[0]!.items.find((t) => t.type === 'stair-u')!.d).toBeLessThanOrEqual(room.d);
      expect(homeRules(house).filter((r) => !r.fits)).toEqual([]);
    }
    const walls = (ceiling: number) => houseAreas(makeHouse({ ...base, ceiling })!).outerWall;
    expect(walls(3300)).toBeGreaterThan(walls(2700) * 1.2);
    expect(houseInput.safeParse({ ...base, ceiling: 2800 }).success).toBe(false);
  });
  it('gives the 3D viewer ids that are not repeated and a place for everything', () => {
    for (const house of [...all.filter((_, i) => i % 5 === 0), makeHouse(roomAnswers({ use: 'living', w: 4500, d: 4000 }))!, makeHouse(roomAnswers({ use: 'kitchen', w: 3300, d: 3700 }))!]) {
      const { floors, aiHome } = openPlan(house) as { floors: Record<'walls' | 'doors' | 'windows' | 'rooms', { id: string }[]>[]; aiHome: { floors: { pieces: { wood: string }[] }[] } };
      const ids = floors.flatMap((f) => [...f.walls, ...f.doors, ...f.windows, ...f.rooms].map((x) => x.id));
      expect(new Set(ids).size).toBe(ids.length);
      for (const p of aiHome.floors.flatMap((f) => f.pieces)) expect(p.wood).toMatch(/^#/);
    }
  });
});
