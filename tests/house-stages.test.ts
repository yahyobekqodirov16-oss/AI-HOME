import { describe, expect, it } from 'vitest';
import type { Sheet } from '../shared/drawing.js';
import { facadeRows, houseAreas, quantities, roomFinish, roomRows } from '../shared/house-lists.js';
import { CEILING, CEILINGS, FRONTS, makeHouse, type House } from '../shared/house-maker.js';
import { LINTEL, ROW, cores, lintels, masonry, rules, stages } from '../shared/house-stages.js';
import {
  foundationDetail,
  foundationSheet,
  masonrySheet,
  pegSheet,
  plateSheet,
  rafterSheet,
  roofSection,
  roofSheet,
  roomSheet,
  roomWalls,
  trenchSheet,
  wallSection,
  wallSheet,
} from '../shared/stage-drawings.js';
import { detailSheets, legendSheet } from '../shared/detail-drawings.js';
import { details, doorParts, windowParts } from '../shared/house-details.js';
import { homeRules, roomChecks } from '../shared/house-norms.js';
import { catalogLength, renderHousePdf } from '../server/pdf/house.js';
import { pictureIds, pictureMarks } from '../server/scene/catalog.js';

const houses: House[] = [];
for (const { id: front } of FRONTS)
  for (const storeys of [1, 2] as const)
    for (const bedrooms of [2, 3, 4] as const)
      for (const [plotLength, plotWidth] of [
        [30, 20],
        [20, 13],
        [14, 25],
      ] as const) {
        const house = makeHouse({ plotLength, plotWidth, storeys, bedrooms, front });
        if (house) houses.push(house);
      }
// Every height that can be chosen, with stairs.
for (let ceiling = CEILINGS.least + CEILINGS.step; ceiling <= CEILINGS.most; ceiling += CEILINGS.step)
  houses.push(makeHouse({ plotLength: 30, plotWidth: 25, storeys: 2, bedrooms: 3, front: 'milliy', ceiling })!);
const sheets = (house: House): Sheet[] => [
  pegSheet(house),
  trenchSheet(house),
  foundationSheet(house),
  foundationDetail(house),
  wallSection(house),
  roofSheet(house),
  roofSection(house),
  rafterSheet(house) ?? roofSheet(house),
  legendSheet(),
  ...details(house).flatMap((d) => detailSheets(house, d)),
  ...house.floors.flatMap((floor, i) => [
    masonrySheet(house, i),
    plateSheet(house, i),
    ...floor.rooms.flatMap((room) => [roomSheet(floor, room), ...roomWalls(house, floor, room).map((w) => wallSheet(w, true, house.tall.ceiling))]),
  ]),
];

/** A tiny grey picture. */
const DOT = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABsSFBcUERsXFhceHBsgKEIrKCUlKFE6PTBCYFVlZF9VXVtqeJmBanGQc1tdhbWGkJ6jq62rZ4C8ybqmx5moq6T/2wBDARweHigjKE4rK06kbl1upKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKT/wAARCAADAAQDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwAooooA/9k=';

describe('stage drawings', () => {
  it('have only real numbers and stay on the sheet', () => {
    const off: string[] = [];
    for (const house of houses)
      for (const sheet of sheets(house)) {
        expect(JSON.stringify(sheet), sheet.name).not.toMatch(/null|NaN|undefined/);
        for (const s of sheet.shapes)
          if (s.t === 'text' && !(s.size > 0 && s.x >= sheet.x && s.x <= sheet.x + sheet.w && s.y >= sheet.y && s.y <= sheet.y + sheet.h))
            off.push(`${sheet.name}: ${s.text}`);
      }
    expect(off).toEqual([]);
  });
});

describe('building stages', () => {
  it('give six stages with positive amounts, and say where each size comes from', () => {
    for (const house of houses) {
      const all = stages(house);
      expect(all.map((s) => s.id)).toEqual(['yer', 'qazish', 'poydevor', 'devor', 'yopma', 'tom']);
      for (const s of all) {
        for (const a of s.amounts) expect(a.value, `${s.name}: ${a.name}`).toBeGreaterThan(0);
        expect(JSON.stringify(s)).not.toMatch(/NaN|undefined|Infinity/);
        expect(s.steps.length).toBeGreaterThan(0);
      }
    }
  });
  it('count the foundation by hand for one house', () => {
    const house = makeHouse({ plotLength: 30, plotWidth: 20, storeys: 2, bedrooms: 4, front: 'milliy' });
    if (!house) throw new Error('No house');
    // Axes 11,52 × 10,38. The inner strips run between the pads of the outer ones; 1000 × 300 pad, 1150 mm high strip.
    const ring = 2 * (11.52 + 10.38);
    const inner = 2 * 11.52;
    const pad = (ring + inner - 4 * 0.5) * 1 * 0.3;
    const strip = ring * 0.4 * 1.15 + (inner - 4 * 0.2) * 0.3 * 1.15;
    expect(stages(house)[2]?.amounts[0]?.value).toBeCloseTo(pad, 1);
    expect(stages(house)[2]?.amounts[1]?.value).toBeCloseTo(strip, 1);
  });
  it('lay whole rows of brick between floor and ceiling', () => {
    expect(CEILING % ROW).toBe(0);
    for (const gap of houses.flatMap((h) => h.floors.flatMap((f) => f.gaps))) expect((gap.sill + gap.height) % ROW, gap.id).toBe(0);
  });
  it('put one lintel over every opening', () => {
    for (const house of houses)
      expect(lintels(house).reduce((a, l) => a + l.count, 0)).toBe(house.floors.flatMap((f) => f.gaps).length);
  });
  it('agree with the tables of the app', () => {
    for (const house of houses) {
      const outer = masonry(house).reduce((a, f) => a + f.outer, 0);
      // Lintels and cores are concrete, so there is less brick than wall.
      const beams = lintels(house).reduce((a, l) => a + (l.thickness === 380 ? (l.count * l.length * LINTEL.height) / 1e6 : 0), 0);
      const concrete = houseAreas(house).outerWall - beams - outer;
      if (cores(house).length) expect(concrete).toBeGreaterThan(0);
      else expect(concrete).toBeCloseTo(0, 5);
      const walls = quantities(house).find((g) => g.name === 'Devorlar')?.lines[0];
      expect(stages(house)[3]?.amounts[0]?.value).toBeCloseTo(walls?.value ?? 0, 5);
    }
  });
  it('put concrete cores into the walls of a house with a high ceiling', () => {
    const low = makeHouse({ plotLength: 30, plotWidth: 20, storeys: 1, bedrooms: 2, front: 'zamonaviy', size: { w: 10_000, d: 10_000 } })!;
    const high = makeHouse({ ...low.input, ceiling: 3000 })!;
    expect(cores(low)).toEqual([]);
    expect(cores(high).length).toBeGreaterThan(0);
  });
  it('leave only the wall spacing to the engineer', () => {
    for (const rule of houses.flatMap(rules)) if (!rule.fits) expect(rule.rule).toMatch(/^Ko‘ndalang/);
  });
});

describe('rooms and sides', () => {
  it('have walls and materials that add up to the tables', () => {
    for (const house of houses) {
      for (const row of roomRows(house)) {
        const floor = house.floors[Number(row.number[0]) - 1];
        const room = floor?.rooms.find((r) => r.id === row.id);
        if (!floor || !room) throw new Error(row.number);
        const net = roomWalls(house, floor, room).reduce(
          (a, w) =>
            a +
            (w.length * house.tall.ceiling -
              w.holes.reduce((b, g) => b + (g.to - g.from) * g.height, 0) -
              (w.open ?? []).reduce((b, [p, q]) => b + (q - p) * house.tall.ceiling, 0)) /
              1e6,
          0,
        );
        expect(net, `${row.number} ${row.name}`).toBeCloseTo(row.walls, 5);
        for (const line of roomFinish(house, row)) expect(line.value, line.name).toBeGreaterThan(0);
      }
      expect(facadeRows(house).reduce((a, r) => a + r.net, 0)).toBeCloseTo(houseAreas(house).facade, 5);
    }
  });
});

describe('parts of the house, one by one', () => {
  it('show every kind of window and door, and fill the opening exactly', () => {
    for (const house of houses) {
      const list = details(house);
      expect(new Set(list.map((d) => d.id)).size).toBe(list.length);
      const count = list.reduce((a, d) => a + (d.type?.count ?? 0), 0);
      expect(count).toBe(house.floors.flatMap((f) => f.gaps).length);
      for (const d of list) {
        expect(JSON.stringify(d)).not.toMatch(/NaN|undefined|Infinity/);
        if (d.kind === 'window' && d.type) {
          const p = windowParts(d.type);
          expect(p.w + 40).toBe(d.type.width);
          expect(Math.min(...p.glass), d.title).toBeGreaterThan(300);
        }
        if (d.kind === 'door' && d.type) {
          const p = doorParts(d.type);
          expect(p.w + 2 * p.side).toBeCloseTo(d.type.width, 5);
          expect(p.h + p.top + (p.entry ? p.side : 0)).toBeCloseTo(d.type.height, 5);
          expect(p.side).toBeGreaterThan(5);
        }
        // Each room is named beside its window or door.
        if (d.type) expect(d.note).toMatch(/dona\. \S/);
        // Floors of all rooms end at one level.
        if (d.kind === 'floor') expect((d.layers ?? []).reduce((a, x) => a + x.thick, 0)).toBe(d.id.endsWith('-2') ? 300 : 460);
      }
    }
  });
});
describe('norm for homes', () => {
  it('is met by every house on a plot of a usual size', () => {
    for (const house of houses.filter((h) => h.input.plotLength >= 30)) {
      expect(roomChecks(house).filter((c) => !c.fits)).toEqual([]);
      expect(homeRules(house).filter((r) => !r.fits)).toEqual([]);
    }
  });
  it('says so when a small plot makes a bathroom narrower', () => {
    const checks = [8, 9, 10, 11, 12].flatMap((plotWidth) =>
      [1, 2].flatMap((storeys) => {
        const house = makeHouse({ plotLength: 40, plotWidth, storeys: storeys as 1 | 2, bedrooms: 2, front: 'zamonaviy' });
        return house ? roomChecks(house) : [];
      }),
    );
    for (const c of checks) expect(c.fits).toBe(c.area >= (c.leastArea ?? 0) && c.width >= (c.leastWidth ?? 0) && (c.light ?? 0) <= 10);
  });
});

it.each(['uy', 'interyer', 'eksteryer'] as const)('gives every entry of the contents exactly one page: %s', async (part) => {
  for (const house of [houses.find((h) => h.floors.length === 1), houses.findLast((h) => h.floors.length === 2)]) {
    if (!house) throw new Error('No house');
    // With pictures as well: they take room on the pages of windows and doors.
    const dot = Buffer.from(DOT.slice(DOT.indexOf(',') + 1), 'base64');
    const pictures = { files: Object.fromEntries(pictureIds(house, part).map((name) => [name, dot])), marks: pictureMarks(house, part) };
    for (const own of [{}, pictures]) {
      const pdf = (await renderHousePdf(house, own, part)).toString('latin1');
      expect(pdf.match(/\/Type \/Page\b(?!s)/g)?.length).toBe(catalogLength(house, own, part));
    }
  }
}, 60_000);
