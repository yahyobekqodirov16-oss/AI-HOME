import { describe, expect, it } from 'vitest';
import { mistakes } from '../shared/house-check.js';
import * as edit from '../shared/house-edit.js';
import { FRONTS, SHAPES, archPoints, archRise, bedroomCount, houseInput, makeHouse, type House, type HouseInput } from '../shared/house-maker.js';
import { footprint, outline } from '../shared/house-shape.js';
import { pitchedRoof, roofFaces } from '../shared/house-stages.js';

const base: HouseInput = { plotLength: 30, plotWidth: 20, storeys: 2, bedrooms: 3, front: 'milliy' };
const house = (more: Partial<HouseInput> = {}): House => {
  const made = makeHouse({ ...base, ...more });
  if (!made) throw new Error('no house');
  return made;
};
/** The change goes the way of the app: through the schema and a new house, and the house has no mistakes. */
const after = (h: House, change: edit.HouseEdit | null): House => {
  expect(change).not.toBeNull();
  const next = makeHouse(houseInput.parse({ ...h.input, ...change }));
  expect(next).not.toBeNull();
  expect(mistakes(next!)).toEqual([]);
  return next!;
};
const rooms = (h: House) => h.floors.flatMap((f) => f.rooms);
const windows = (h: House, id: string) => h.floors.flatMap((f) => f.gaps).filter((g) => g.id.startsWith(`${id}-deraza`));

describe('shapes of the house', () => {
  it('every shape and storey count makes a house without mistakes, and its roof covers it exactly', () => {
    for (const { id: shape } of SHAPES)
      for (const storeys of [1, 2] as const)
        for (const bedrooms of [2, 3, 4] as const) {
          const h = house({ shape, storeys, bedrooms });
          expect(mistakes(h), `${shape} ${storeys} ${bedrooms}`).toEqual([]);
          expect(h.notches.length).toBe(shape === 'togri' ? 0 : shape === 't' ? 2 : 1);
          const roof = pitchedRoof(h);
          if (!roof || !h.notches.length) continue;
          const area = roofFaces(roof).reduce((all, f) => all + f.seen.slice(1).reduce((s, y, i) => s + ((y.at - f.seen[i]!.at) * (y.to - y.from + f.seen[i]!.to - f.seen[i]!.from)) / 2, 0), 0);
          expect(area / footprint(h, h.roof.eaves)).toBeCloseTo(1, 2);
        }
  });
  it('an L is smaller than the rectangle around it', () => {
    const h = house({ shape: 'l-ong', storeys: 1 });
    expect(footprint(h)).toBeLessThan(h.outerW * h.outerD - 5e6);
    expect(outline(h).length).toBe(6);
  });
  it('every front makes a house', () => {
    expect(FRONTS.length).toBeGreaterThanOrEqual(12);
    for (const { id } of FRONTS) expect(mistakes(house({ front: id, shape: 'l-chap' })), id).toEqual([]);
  });
  it('a wall of the outline can be moved', () => {
    const h = house({ shape: 'l-ong', storeys: 1 });
    const wall = edit.outlineWalls(h).find((w) => w.way === 'x')!;
    const next = after(h, edit.moveOutline(h, wall.id, wall.at - 500));
    expect(edit.outlineWalls(next).find((w) => w.id === wall.id)!.at).toBeCloseTo(wall.at - 500, -2);
  });
});

describe('own rooms', () => {
  it('as many bedrooms and bathrooms as asked', () => {
    for (const count of [1, 2, 5, 6]) {
      const next = after(house(), edit.setCount(house(), 'bedroom', count));
      expect(bedroomCount(next.input)).toBe(count);
    }
    const next = after(house(), edit.setCount(house(), 'bathroom', 3));
    expect(rooms(next).filter((r) => r.use === 'bathroom').length).toBe(3);
  });
  it('a room is added, moved over the corridor, gets another use and name, and goes', () => {
    let h = house({ storeys: 1 });
    h = after(h, edit.addRoom(h, 0, 'top', 'office'));
    const id = 'xona1';
    const y = rooms(h).find((r) => r.id === id)!.y;
    h = after(h, edit.shiftRoom(h, id, 'narigi'));
    expect(rooms(h).find((r) => r.id === id)!.y).not.toBe(y);
    h = after(h, edit.setRoomUse(h, id, 'bedroom'));
    h = after(h, edit.renameRoom(h, id, 'Bolalar xonasi'));
    expect(rooms(h).find((r) => r.id === id)).toMatchObject({ use: 'bedroom', name: 'Bolalar xonasi' });
    h = after(h, edit.removeRoom(h, id));
    expect(rooms(h).some((r) => r.id === id)).toBe(false);
  });
  it('the entrance and the stairs stay', () => {
    const h = house();
    for (const id of ['kirish', 'zina', 'zina2', 'yolak']) expect(edit.removeRoom(h, id)).toBeNull();
  });
  it('a room gets the width and the depth asked for', () => {
    const h = house({ storeys: 1 });
    const room = rooms(h).find((r) => r.id === 'mehmon')!;
    expect(rooms(after(h, edit.setWidth(h, 0, 'mehmon', room.w - 400))).find((r) => r.id === 'mehmon')!.w).toBe(room.w - 400);
    expect(rooms(after(h, edit.setDepth(h, 'mehmon', room.d + 300))).find((r) => r.id === 'mehmon')!.d).toBeCloseTo(room.d + 300, -2);
  });
});

describe('windows', () => {
  it('one to three of them, evenly, and back to one', () => {
    let h = house({ storeys: 1, bedrooms: 2 });
    for (const count of [2, 3, 1]) {
      h = after(h, edit.setWindows(h, 'mehmon', count));
      expect(windows(h, 'mehmon').length).toBe(count);
    }
  });
  it('height, sill and an arch, never over the lintel', () => {
    let h = house();
    h = after(h, edit.shapeWindow(h, 'mehmon-deraza', { form: 'ark', sill: 0, height: 9000 }));
    const [w] = windows(h, 'mehmon');
    expect(w).toMatchObject({ arch: true, sill: 0 });
    expect(w!.sill + w!.height).toBeLessThanOrEqual(h.tall.ceiling - 150);
    h = after(h, edit.likeThis(h, 'mehmon-deraza'));
    expect(windows(h, 'yotoq1')[0]).toMatchObject({ arch: true, sill: 0, height: w!.height });
  });
  it('the arch begins and ends at the sides of the opening', () => {
    const g = { width: 1500, height: 1500 };
    const points = archPoints(g);
    expect(points[0]![0]).toBeCloseTo(-750, 3);
    expect(points.at(-1)![0]).toBeCloseTo(750, 3);
    expect(points[0]![1]).toBeCloseTo(0, 3);
    expect(Math.max(...points.map((p) => p[1]))).toBeCloseTo(archRise(g), 3);
  });
});
