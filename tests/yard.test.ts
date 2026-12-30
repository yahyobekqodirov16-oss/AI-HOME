import { describe, expect, it } from 'vitest';
import { blocksOfBuilding, buildingAmounts, buildingSheet, planOf } from '../shared/buildings.js';
import { BUILDINGS, THINGS, THING_KINDS, YARD_EXTRAS, isBuilding } from '../shared/yard-things.js';
import { FRONTS, STREET_SIDES, makeHouse, type House, type YardWish } from '../shared/house-maker.js';
import { electricSheet, gardenSheet, heatSheet, pipesSheet, raySheet, sunAt, sunSheet, waterSheet } from '../shared/system-drawings.js';
import { electricPlan, heatRows, placements, radiators, socketsNeeded, streetOf, sunDays, worldSide } from '../shared/systems.js';
import { makeYard, yardAreas, yardList, yardRules } from '../shared/yard.js';
import { placeMarks } from '../server/pdf/house.js';
import { pictureMarks, pictureSets, yardShots } from '../server/scene/catalog.js';

type Box = { x: number; y: number; w: number; d: number };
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
/** Building scenes takes time: every size of plot and nearly every front once, and the other shapes and heights. */
const some: House[] = [
  ...houses.filter((h) => h.input.street === 'garb').filter((_, i) => i % 7 === 0),
  ...(['l-ong', 'u', 't'] as const).flatMap((shape) => makeHouse({ plotLength: 40, plotWidth: 30, storeys: shape === 'u' ? 1 : 2, bedrooms: 4, front: FRONTS[0].id, shape }) ?? []),
];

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
      for (const sheet of [gardenSheet(house), pipesSheet(house), sunSheet(house), raySheet(900, 1500, '', 2700)]) expect(JSON.stringify(sheet), sheet.name).not.toMatch(/null|NaN/);
    }
    const large = makeHouse({ plotLength: 40, plotWidth: 25, storeys: 2, bedrooms: 4, front: 'milliy' });
    if (!large) throw new Error('No house');
    expect(yardRules(large, makeYard(large)).filter((r) => !r.fits)).toEqual([]);
  });
});

describe('what the customer puts into the yard', () => {
  const base = { plotLength: 40, plotWidth: 25, storeys: 2, bedrooms: 4, front: 'milliy' } as const;
  const make = (yard: YardWish, more = {}) => {
    const house = makeHouse({ ...base, ...more, yard });
    if (!house) throw new Error('No house');
    return { house, yard: makeYard(house) };
  };
  const all = Object.fromEntries(BUILDINGS.map((k) => [k, {}]));
  it('finds a place for everything on ten sotix and lets nothing stand on another', () => {
    const { yard } = make({ things: all });
    expect(yard.left).toEqual([]);
    for (const kind of BUILDINGS) expect(yard.sheds.some((s) => s.kind === kind), kind).toBe(true);
  });
  it('keeps things apart on every plot, wherever they are pulled', () => {
    const cross = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.d && b.y < a.y + a.d;
    for (const base of houses.filter((h) => h.input.street === 'janub'))
      for (const at of [undefined, { x: 0, y: 0 }, { x: 9000, y: 9000 }, { x: 99_000, y: 99_000 }])
        for (const gate of ['chap', 'ong'] as const) {
          const house = makeHouse({ ...base.input, yard: { ...(at && { home: at }), gate, things: Object.fromEntries(THING_KINDS.filter((k) => THINGS[k].moves).map((k) => [k, at ?? {}])) } });
          if (!house) throw new Error('No house');
          const yard = makeYard(house);
          const name = JSON.stringify(house.input);
          const list: Box[] = [yard.house, ...yard.sheds.filter((s) => s.kind !== 'so‘ri')];
          list.forEach((a, i) => list.slice(i + 1).forEach((b) => expect(cross(a, b), `${name} ${JSON.stringify([a, b])}`).toBe(false)));
          for (const a of list) expect(a.x >= 0 && a.y >= 0 && a.x + a.w <= yard.W && a.y + a.d <= yard.D, name).toBe(true);
          // A garage has nothing under it, a pool no pipe through it.
          for (const s of yard.sheds.filter((x) => isBuilding(x.kind)))
            for (const p of yard.pipes.filter((x) => x.kind !== 'elektr' && x.kind !== 'isitish'))
              for (const [i, [x2, y2]] of p.points.slice(1).entries()) {
                const [x1, y1] = p.points[i] as [number, number];
                expect(cross(s, { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1) || 1, d: Math.abs(y2 - y1) || 1 }), `${name} ${s.name} ${p.name}`).toBe(false);
              }
          expect(JSON.stringify([yardList(yard), yardRules(house, yard), gardenSheet(house), pipesSheet(house)])).not.toMatch(/null|NaN|undefined|Infinity/);
          const { share } = yardAreas(yard);
          expect(share, name).toBeGreaterThanOrEqual(0);
          // What the customer has let go stays there when anything else is asked for again.
          const kept = (y: typeof yard) => makeYard(makeHouse({ ...house.input, yard: { ...house.input.yard, home: { x: y.house.x, y: y.house.y }, things: Object.fromEntries(y.spots.map((s) => [s.kind, { x: s.x, y: s.y }])) } })!);
          const once = kept(yard);
          const twice = kept(once);
          // On a plot with no room to spare one thing may push another out.
          if (twice.spots.length === yard.spots.length) for (const s of once.spots) expect(twice.spots.find((k) => k.kind === s.kind), `${name} ${s.kind}`).toMatchObject({ x: s.x, y: s.y });
        }
  }, 120_000);
  it('takes away what is not wanted', () => {
    const { yard } = make({ things: { avto: false, ishkom: false, qozonxona: false, ekin: false, bog: false, gul: false } });
    expect(yard.sheds).toEqual([]);
    expect(yard.trees.filter((t) => t.kind !== 'chinor')).toEqual([]);
  });
  it('puts animals fifteen metres away where the plot has them and says so where it has not', () => {
    const far = make({ things: { molxona: {} } }, { plotLength: 60 });
    expect(yardRules(far.house, far.yard).find((r) => r.clause === '657-band')?.fits).toBe(true);
    const near = make({ things: { molxona: { x: far.yard.house.x, y: far.yard.house.y - 9000 } } }, { plotLength: 60 });
    expect(yardRules(near.house, near.yard).find((r) => r.clause === '657-band')?.fits).toBe(false);
  });
  it('draws and counts every building in every size', () => {
    for (const kind of BUILDINGS) {
      const { range } = THINGS[kind];
      for (const w of range.w) for (const d of range.d) {
        const plan = planOf(kind, w, d);
        for (const q of plan.holes) expect(q.at >= 0 && q.at + q.width <= (q.side === 'old' || q.side === 'orqa' ? w : d), `${kind} ${w}`).toBe(true);
        const front = plan.holes.filter((q) => q.side === 'old').sort((a, b) => a.at - b.at);
        front.slice(1).forEach((q, i) => expect(q.at - front[i]!.at - front[i]!.width, `${kind} ${w}`).toBeGreaterThanOrEqual(200));
        expect(JSON.stringify([buildingSheet(plan), buildingAmounts(plan), blocksOfBuilding(plan)])).not.toMatch(/null|NaN|undefined/);
      }
    }
    // By hand: 4,5 × 7 m, walls 25 cm: ring 22 m; 22 × 0,4 × 0,7 = 6,16 m³.
    expect(buildingAmounts(planOf('garaj', 4500, 7000)).find((l) => l.name === 'Poydevor betoni')?.value).toBe('6,2 m³');
    // 2,6 × 5,6 × 1,35 = 19,66 m³ of water.
    expect(buildingAmounts(planOf('hovuz', 3000, 6000)).find((l) => l.name === 'Suv')?.value).toBe('19,7 m³');
  });
  it('gives the drawing program every building, in the yard and alone', () => {
    const { house } = make({ things: all });
    const yard = pictureSets(house, 'hovli');
    expect(yard.flatMap((s) => s.pictures)).toEqual(expect.arrayContaining(BUILDINGS.map((k) => `bino-${k}`)));
    for (const set of [...yard, ...BUILDINGS.flatMap((k) => pictureSets(house, k))]) {
      const { scene, shots } = set.make();
      for (const m of scene.meshes) expect(scene.materials[m.material], m.material).toBeTruthy();
      for (const name of set.pictures) expect(JSON.stringify(shots[name]?.camera), name).toMatch(/^\{(?!.*null).*\}$/);
    }
  }, 60_000);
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
  for (const house of some) {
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
const paper = (name: string): [number, number] => (name.endsWith('-tepa') ? [770, 441] : name.startsWith('bosqich') ? [500, 320] : name === 'yaqin-suv' ? [520, 312] : name.startsWith('yaqin') ? [380, 310] : [470, 311]);
it('never writes one label of a picture over another', () => {
  for (const house of some)
    for (const [name, marks] of Object.entries(pictureMarks(house))) {
      const size = 8.5;
      const all = placeMarks(marks, ...paper(name), size);
      all.forEach((a, i) =>
        all.slice(i + 1).forEach((b) => expect(Math.abs(a.x - b.x) >= (a.wide + b.wide) / 2 || Math.abs(a.y - b.y) >= (a.tall + b.tall) / 2, `${JSON.stringify(house.input)} ${name}: ${a.words} / ${b.words}`).toBe(true)),
      );
    }
}, 60_000);
it('puts no camera of the yard into a building', () => {
  const full = makeHouse({ plotLength: 40, plotWidth: 27, storeys: 1, bedrooms: 3, front: FRONTS[0].id, yard: { things: Object.fromEntries(YARD_EXTRAS.map((k) => [k, {}])) } });
  for (const house of [...houses, ...(full ? [full] : [])]) {
    const yard = makeYard(house);
    const shots = yardShots(house, (x, up, y) => [x / 1000, up / 1000, y / 1000]);
    const walls = [{ ...yard.house, h: 1e5 }, ...yard.sheds.filter((s) => s.kind !== 'so‘ri' && s.kind !== 'hovuz'), ...yard.extras];
    for (const [name, { camera }] of Object.entries(shots)) {
      const [x, up, y] = camera.from.map((v) => v * 1000) as [number, number, number];
      const inside = walls.find((w) => x > w.x && x < w.x + w.w && y > w.y && y < w.y + w.d && up < w.h);
      expect(inside, `${JSON.stringify(house.input)} ${name}`).toBeUndefined();
    }
  }
});
it('shows each stage from above and its places from near', () => {
  const names = some.map((house) => pictureSets(house).flatMap((s) => s.pictures));
  for (const list of names) {
    expect(new Set(list).size).toBe(list.length);
    for (const stage of ['yer', 'qazish', 'poydevor', 'devor1', 'tom']) expect(list).toEqual(expect.arrayContaining([`bosqich-${stage}`, `bosqich-${stage}-tepa`]));
    expect(list).toEqual(expect.arrayContaining(['yaqin-xandaq', 'yaqin-tovon', 'yaqin-gisht', 'yaqin-suv']));
  }
});
