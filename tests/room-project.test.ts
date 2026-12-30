import { describe, expect, it } from 'vitest';
import { houseCatalogInput } from '../shared/domain.js';
import { checkHouse, mistakes } from '../shared/house-check.js';
import { changeGap } from '../shared/house-edit.js';
import { ROOM_USES, houseInput, makeHouse, roomAnswers, type House } from '../shared/house-maker.js';
import { roomAmounts, roomOf, roomPoints, roomRules, roomWallSheet } from '../shared/room-project.js';
import { roomWalls } from '../shared/stage-drawings.js';
import { catalogLength, renderHousePdf } from '../server/pdf/house.js';
import { pictureIds, pictureMarks } from '../server/scene/catalog.js';
import { airUnitAt } from '../server/scene/yard.js';

const SIZES = [[3300, 3700], [4500, 4000], [3300, 8000], [8000, 3700], [6200, 5400], [8000, 8000]] as const;
const rooms = ROOM_USES.flatMap((use) => SIZES.flatMap(([w, d]) => [2700, 3300].map((ceiling) => makeHouse(roomAnswers({ use, w, d }, { ceiling: ceiling as 2700 })) as House)));

describe('one room by itself', () => {
  it('agrees with itself at every size', () => {
    for (const house of rooms) {
      const at = JSON.stringify(house.input.room);
      expect(mistakes(house), at).toEqual([]);
      // A room below the norm is drawn, and the catalog says so.
      const below = roomRules(house).filter((r) => !r.fits);
      expect(checkHouse(house).some((c) => c.result === 'qarang'), at).toBe(below.length > 0);
      if (house.input.room!.w === 4500 || house.input.room!.w === 6200) expect(below, at).toEqual([]);
      expect(roomAmounts(house).every((l) => l.value > 0)).toBe(true);
      expect(new Set(roomPoints(house).map((p) => p.mark)).size).toBe(roomPoints(house).length);
      for (const i of [0, 1, 2, 3]) expect(JSON.stringify(roomWallSheet(house, i))).not.toMatch(/null|NaN/);
    }
  });
  it('keeps the door and the window where the customer has put them, on the walls too', () => {
    let house = makeHouse(roomAnswers({ use: 'bedroom', w: 5000, d: 4000 }))!;
    const { room } = roomOf(house);
    for (const [end, x] of [['eshik', 4200], ['deraza', 1500]] as const) house = makeHouse({ ...house.input, ...changeGap(house, `${room.id}-${end}`, { x })! })!;
    expect(house.floors[0]!.gaps.map((g) => g.x)).toEqual([4200, 1500]);
    const [up, , down] = roomWalls(house, house.floors[0]!, roomOf(house).room);
    // One looks at the wall of the door from the window, so left and right change places.
    expect((up!.holes[0]!.from + up!.holes[0]!.to) / 2).toBe(1500);
    expect((down!.holes[0]!.from + down!.holes[0]!.to) / 2).toBe(800);
    expect(mistakes(house)).toEqual([]);
    expect(houseInput.parse(house.input)).toEqual(house.input);
  });
  it('is ordered only as a room, and a house never as one', () => {
    const room = roomAnswers({ use: 'office', w: 4000, d: 4000 });
    const { room: _, ...house } = room;
    expect(houseCatalogInput.safeParse({ house: room, part: 'xona' }).success).toBe(true);
    expect(houseCatalogInput.safeParse({ house: room, part: 'uy' }).success).toBe(false);
    expect(houseCatalogInput.safeParse({ house, part: 'xona' }).success).toBe(false);
    expect(houseCatalogInput.safeParse({ house: { ...room, room: { use: 'office', w: 2000, d: 4000 } }, part: 'xona' }).success).toBe(false);
  });
  it.each(ROOM_USES)('has one page for each entry of its contents: %s', async (use) => {
    const house = makeHouse(roomAnswers({ use, w: 4500, d: 4200 }))!;
    const ids = pictureIds(house, 'xona');
    expect(ids.slice(0, 3)).toEqual(['qavat1', 'xona101', 'xona101-orqa']);
    expect(Object.keys(pictureMarks(house, 'xona')).every((id) => ids.includes(id))).toBe(true);
    const pdf = (await renderHousePdf(house, {}, 'xona')).toString('latin1');
    expect(pdf.match(/\/Type \/Page\b(?!s)/g)?.length).toBe(catalogLength(house, {}, 'xona'));
  });
});

it('hangs the outdoor air conditioner on the wall, under the eaves and beside the windows', () => {
  for (const storeys of [1, 2] as const)
    for (const [plotLength, plotWidth] of [[40, 25], [30, 20], [25, 16]] as const) {
      const house = makeHouse({ plotLength, plotWidth, storeys, bedrooms: 3, front: 'milliy' });
      if (!house) continue;
      const { y, up } = airUnitAt(house);
      expect(up + 600).toBeLessThan(house.tall.ceiling);
      expect(y).toBeGreaterThan(400);
      expect(y).toBeLessThan(house.d - 400);
      const beside = house.floors[0]!.gaps.filter((g) => g.vertical && g.x > house.w - 200);
      for (const g of beside) expect(Math.abs(g.y - y)).toBeGreaterThan(g.width / 2 + 400);
    }
});
