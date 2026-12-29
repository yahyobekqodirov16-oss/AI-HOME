import { describe, expect, it } from 'vitest';
import { projectInput } from '../shared/domain.js';
import { bathOf, isBath, type HouseRoom } from '../shared/house-plan.js';
import { roomPlan } from '../shared/room-plan.js';

/** 2.4 x 1.8 m, its corner at (1000, 2000); the door is in the bottom wall, near the right corner. */
const room: HouseRoom = {
  id: 'r1',
  name: 'Hammom',
  use: 'bathroom',
  height: 2700,
  poly: [
    [1000, 2000],
    [3400, 2000],
    [3400, 3800],
    [1000, 3800],
  ],
  doors: [
    { x: 9000, y: 9000, width: 900, height: null },
    { x: 2900, y: 3860, width: 700, height: 2000 },
  ],
  items: [
    { type: 'shower', x: 1450, y: 2450 },
    { type: 'toilet', x: 2400, y: 2330 },
    { type: 'vanity', x: 3170, y: 2600 },
    { type: 'washer', x: 1300, y: 3500 },
  ],
};
/** The same room turned by a quarter: what was right is now below. */
const turned: HouseRoom = {
  ...room,
  poly: room.poly.map(([x, y]) => [-y, x]),
  doors: room.doors.map((d) => ({ ...d, x: -d.y, y: d.x })),
  items: room.items.map((i) => ({ ...i, x: -i.y, y: i.x })),
};
const answers = { city: 'Farg‘ona', level: 'ortacha', style: 'marmar', doorWidth: 0.7, doorHeight: 2 };

describe('a bathroom from the house plan', () => {
  it('takes the sizes, the door and the places of the fixtures', () => {
    const bath = bathOf(room);
    expect(bath).toMatchObject({
      length: 2.4,
      width: 1.8,
      height: 2.7,
      wet: 'dush',
      doorWidth: 0.7,
      doorHeight: 2,
      rectangular: true,
    });
    expect(bath.doorAt).toBeCloseTo(1.55);
    expect(bath.layout?.map((p) => [p.kind, p.wall])).toEqual([
      ['dush', 'top'],
      ['unitaz', 'top'],
      ['rakovina', 'right'],
    ]);
  });
  it('gives the same answers however the room is turned in the house', () => {
    expect(bathOf(turned)).toEqual(bathOf(room));
    const twice = {
      ...turned,
      poly: turned.poly.map(([x, y]) => [-y, x] as [number, number]),
      doors: turned.doors.map((d) => ({ ...d, x: -d.y, y: d.x })),
      items: turned.items.map((i) => ({ ...i, x: -i.y, y: i.x })),
    };
    expect(bathOf(twice)).toEqual(bathOf(room));
  });
  it('can be calculated and drawn', () => {
    const input = projectInput.parse({ ...answers, ...bathOf(room) });
    expect(roomPlan(input).fixtures).toHaveLength(3);
  });
  it('leaves the places to the app when the door is in a short wall or something is missing', () => {
    const short = bathOf({ ...room, doors: [{ x: 940, y: 3000, width: 700, height: null }] });
    expect(short).toMatchObject({ length: 2.4, width: 1.8, doorWidth: 0.7 });
    expect(short).not.toHaveProperty('layout');
    expect(short).not.toHaveProperty('doorAt');
    expect(bathOf({ ...room, items: [] })).not.toHaveProperty('layout');
  });
  it('chooses a bathtub only where the catalog bathtub fits', () => {
    const tub = [{ type: 'bathtub', x: 1500, y: 2400 }];
    expect(bathOf({ ...room, items: tub }).wet).toBe('vanna');
    const small = room.poly.map(([x, y]) => [x / 2, y / 2] as [number, number]);
    expect(bathOf({ ...room, poly: small, items: tub }).wet).toBe('dush');
  });
  it('says when the room is not a rectangle', () => {
    const l: HouseRoom['poly'] = [
      [0, 0],
      [2400, 0],
      [2400, 900],
      [1200, 900],
      [1200, 1800],
      [0, 1800],
    ];
    expect(bathOf({ ...room, poly: l }).rectangular).toBe(false);
  });
  it('knows a bathroom from other rooms', () => {
    expect([room, { ...room, use: 'toilet' }, { ...room, use: null }].map(isBath)).toEqual([true, true, false]);
  });
});
