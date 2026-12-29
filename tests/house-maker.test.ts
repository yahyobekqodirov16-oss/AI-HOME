import { describe, expect, it } from 'vitest';
import { SETBACK, WALL, editorProject, houseInput, makeHouse, type House, type HouseInput } from '../shared/house-maker.js';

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
      const house = makeHouse({ ...base, storeys, bedrooms, plotLength, plotWidth });
      if (house) all.push(house);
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
    for (const { outerW, outerD, porch, sideways, input } of all) {
      const [w, d] = sideways ? [outerD + porch, outerW] : [outerW, outerD + porch];
      expect(w + 2 * SETBACK).toBeLessThanOrEqual(input.plotWidth * 1000);
      expect(d + 2 * SETBACK).toBeLessThanOrEqual(input.plotLength * 1000);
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
          if (!door) continue;
          const [top, bottom] =
            door.into === 'up' ? [room.y + room.d - door.width, room.y + room.d] : [room.y, room.y + door.width];
          const inWay = box[0] < door.x + door.width / 2 && box[2] > door.x - door.width / 2 && box[1] < bottom && box[3] > top;
          expect(inWay, `${where} stands in the door`).toBe(false);
        }
  });
  it('gives the editor the same rooms, with ids that are not repeated', () => {
    for (const house of all) {
      const project = editorProject(house) as {
        furniture: { id: string }[];
        levels?: { content?: { furniture: { id: string }[] } }[];
      };
      const ids = [project, ...(project.levels?.flatMap((l) => l.content ?? []) ?? [])].flatMap((f) =>
        f.furniture.map((x) => x.id),
      );
      expect(new Set(ids).size).toBe(ids.length);
    }
  });
});
