import { describe, expect, it } from 'vitest';
import { FRONTS, STREET_SIDES, makeHouse, type House } from '../shared/house-maker.js';
import { electricSheet, gardenSheet, heatSheet, pipesSheet, raySheet, sunAt, sunSheet, waterSheet } from '../shared/system-drawings.js';
import { electricPlan, heatRows, placements, radiators, socketsNeeded, streetOf, sunDays, worldSide } from '../shared/systems.js';
import { makeYard, yardAreas, yardList, yardRules } from '../shared/yard.js';
import { placeMarks } from '../server/pdf/house.js';
import { pictureMarks, pictureSets } from '../server/scene/catalog.js';

const houses: House[] = [];
for (const { id: front } of FRONTS)
  for (const { id: street } of STREET_SIDES)
    for (const [plotLength, plotWidth, storeys, bedrooms] of [
      [40, 25, 2, 4],
      [20, 13, 2, 3],
      [30, 20, 1, 3],
      [14, 25, 1, 2],
      [12, 20, 2, 3],
      [60, 60, 1, 4],
    ] as const) {
      const house = makeHouse({ plotLength, plotWidth, storeys, bedrooms, front, street });
      if (house) houses.push(house);
    }

describe('yard', () => {
  it('stays on its plot and keeps to the norm where the plot is large enough', () => {
    expect(houses.length).toBeGreaterThan(60);
    for (const house of houses) {
      const yard = makeYard(house);
      const name = JSON.stringify(house.input);
      for (const s of yard.sheds) expect(s.x >= 0 && s.y >= 0 && s.x + s.w <= yard.W && s.y + s.d <= yard.D, `${name} ${s.name}`).toBe(true);
      for (const p of yard.pipes) for (const [x, y] of p.points) expect(x > 0 && x < yard.W && y > 0, `${name} ${p.name}`).toBe(true);
      for (const p of yard.points) expect(p.x > 0 && p.x < yard.W && p.y > 0, `${name} ${p.name}`).toBe(true);
      const areas = yardAreas(yard);
      expect(areas.share).toBeGreaterThan(0);
      expect(areas.share).toBeLessThan(1);
      expect(JSON.stringify([yardList(yard), yardRules(house, yard)])).not.toMatch(/NaN|undefined|Infinity/);
      for (const sheet of [gardenSheet(house), pipesSheet(house), sunSheet(house), raySheet(900, 1500, '')]) expect(JSON.stringify(sheet), sheet.name).not.toMatch(/null|NaN/);
    }
    const large = makeHouse({ plotLength: 40, plotWidth: 25, storeys: 2, bedrooms: 4, front: 'milliy' });
    if (!large) throw new Error('No house');
    expect(yardRules(large, makeYard(large)).filter((r) => !r.fits)).toEqual([]);
  });
});

describe('sun, heating and electricity', () => {
  it('knows the sky over Qo‘qon', () => {
    // 90 − 40,53 ± 23,44, by hand.
    expect(sunDays().map((d) => Math.round(d.noon))).toEqual([73, 49, 26]);
    expect(sunAt(0, 12).side).toBeCloseTo(180, 5);
    expect(sunAt(0, 12).up).toBeCloseTo(49.47, 2);
    expect(sunAt(0, 6).side).toBeCloseTo(90, 5);
    expect(sunAt(23.44, 18).side).toBeGreaterThan(270);
  });
  it('turns the house with its street', () => {
    for (const house of houses) {
      // The front looks at the street: down on the plan of a straight house.
      if (!house.sideways) expect(worldSide(house, 'quyi')).toBe(streetOf(house));
      const all = placements(house);
      expect(all).toHaveLength(house.floors.flatMap((f) => f.rooms).length);
    }
  });
  it('heats every room and gives it the sockets of the norm', () => {
    for (const house of houses) {
      const name = JSON.stringify(house.input);
      expect(JSON.stringify(heatRows(house))).not.toMatch(/null|NaN/);
      for (const r of radiators(house)) expect(r.length).toBeGreaterThanOrEqual(500);
      house.floors.forEach((floor, i) => {
        const sockets = electricPlan(house, i);
        for (const room of floor.rooms) {
          const own = sockets.filter((s) => s.room === room.id && (s.kind === 'rozetka' || s.kind === 'nam')).length;
          expect(own, `${name} ${room.name}`).toBeGreaterThanOrEqual(socketsNeeded(room));
          if (['bedroom', 'living', 'kitchen', 'office'].includes(room.use)) expect(radiators(house).some((r) => r.room === room.id && r.floor === i), `${name} ${room.name}`).toBe(true);
        }
        for (const sheet of [heatSheet(house, i), waterSheet(house, i), electricSheet(house, i)]) expect(JSON.stringify(sheet), sheet.name).not.toMatch(/null|NaN/);
      });
    }
  });
});

it('describes every picture of the catalog to the drawing program', () => {
  for (const house of houses.filter((h) => h.input.street === 'garb')) {
    for (const set of pictureSets(house)) {
      if (house.input.front !== 'milliy' && !set.id.startsWith('hovli')) continue;
      const { scene, shots } = set.make();
      expect(scene.meshes.length, set.id).toBeGreaterThan(0);
      for (const m of scene.meshes) expect(scene.materials[m.material], `${set.id} ${m.material}`).toBeTruthy();
      for (const name of set.pictures) expect(JSON.stringify(shots[name]?.camera), name).toMatch(/^\{(?!.*null).*\}$/);
    }
    expect(JSON.stringify(pictureMarks(house))).not.toMatch(/null|NaN/);
  }
}, 120_000);
it('never writes one label of a picture over another', () => {
  for (const house of houses.filter((h) => h.input.street === 'garb'))
    for (const [name, marks] of Object.entries(pictureMarks(house))) {
      const size = 8.5;
      const all = placeMarks(marks, name.startsWith('bosqich') ? 770 : 440, name.startsWith('bosqich') ? 441 : 291, size);
      all.forEach((a, i) =>
        all.slice(i + 1).forEach((b) => expect(Math.abs(a.x - b.x) >= (a.wide + b.wide) / 2 || Math.abs(a.y - b.y) >= size * 1.56, `${JSON.stringify(house.input)} ${name}: ${a.text} / ${b.text}`).toBe(true)),
      );
    }
}, 60_000);
