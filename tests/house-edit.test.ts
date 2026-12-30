import { describe, expect, it } from 'vitest';
import { mistakes } from '../shared/house-check.js';
import { addPiece, addWall, addWindow, changeGap, dressPiece, fits, movePiece, moveWall, planWalls, removeWall, removeWindow, splitUses, withPiece, type HouseEdit } from '../shared/house-edit.js';
import { PIECES, type PieceType } from '../shared/house-look.js';
import { houseInput, makeHouse, type House, type HouseInput } from '../shared/house-maker.js';
import { readyIn } from '../shared/ready-models.js';

const base: HouseInput = { plotLength: 40, plotWidth: 25, storeys: 1, bedrooms: 3, front: 'zamonaviy' };
const made = (input: HouseInput): House => {
  const house = makeHouse(houseInput.parse(JSON.parse(JSON.stringify(input))));
  if (!house) throw new Error('no house');
  return house;
};
const after = (house: House, edit: HouseEdit | null) => {
  expect(edit).not.toBeNull();
  return made({ ...house.input, ...edit });
};
const room = (house: House, id: string) => house.floors.flatMap((f) => f.rooms).find((r) => r.id === id)!;
const gap = (house: House, id: string) => house.floors.flatMap((f) => f.gaps).find((g) => g.id === id);

describe('the size of the house', () => {
  it.each(['kocha', 'hovli-teskari'] as const)('follows the customer within the limits: %s', (plan) => {
    for (const storeys of [1, 2] as const) {
      const { limits } = made({ ...base, plan, storeys });
      for (const [w, d] of [[limits.w[0], limits.d[0]], [limits.w[1], limits.d[1]], [limits.w[0], limits.d[1]]] as const) {
        const house = made({ ...base, plan, storeys, size: { w: Math.max(5000, w), d: Math.max(5000, d) } });
        expect(Math.abs(house.outerW - w)).toBeLessThanOrEqual(10);
        expect(Math.abs(house.outerD - d)).toBeLessThanOrEqual(20);
        expect(mistakes(house)).toEqual([]);
      }
    }
  });
  it('brings an impossible size to the nearest one', () => {
    const house = made({ ...base, size: { w: 59_000, d: 59_000 } });
    expect(house.outerW).toBeLessThanOrEqual(25_000 - 2 * house.setback);
  });
});

describe('walls', () => {
  it('move, and only the two rooms beside them change', () => {
    for (const storeys of [1, 2] as const) {
      const house = made({ ...base, storeys });
      const free = planWalls(house, 0).filter((w) => w.range[1] - w.range[0] > 100);
      expect(free.length).toBeGreaterThan(0);
      for (const wall of free) {
        const to = wall.range[1] - wall.x > 100 ? wall.x + 100 : wall.x - 100;
        const next = after(house, moveWall(house, 0, wall.id, to));
        for (const r of house.floors[0]!.rooms) {
          const same = room(next, r.id);
          const by = r.id === wall.left.id ? to - wall.x : r.id === wall.right.id ? wall.x - to : 0;
          expect([r.id, same.w]).toEqual([r.id, r.w + by]);
        }
        expect(mistakes(next)).toEqual([]);
      }
    }
  });
  it('divide a large room and can be taken away again', () => {
    const house = made({ ...base, size: { w: 19_000, d: 11_000 } });
    const big = house.floors[0]!.rooms.filter((r) => splitUses(r, r.w - 2200).includes('storage'))[0]!;
    expect(big).toBeDefined();
    const next = after(house, addWall(house, big.id, big.w - 2200, 'storage'));
    expect(room(next, `${big.id}q`).name).toBe('Omborxona');
    expect(mistakes(next)).toEqual([]);
    const back = after(next, removeWall(next, 0, `${big.id}-devor`));
    expect(room(back, `${big.id}q`)).toBeUndefined();
    expect(mistakes(back)).toEqual([]);
  });
});

describe('doors and windows', () => {
  const house = made(base);
  it('a door moves to the other end and the furniture leaves the way free', () => {
    for (const id of ['mehmon', 'yotoq1', 'oshxona']) {
      const r = room(house, id);
      const next = after(house, changeGap(house, `${id}-eshik`, { x: r.x + r.w - 700 }));
      expect(gap(next, `${id}-eshik`)!.x).toBeCloseTo(r.x + r.w - 700, -2);
      expect(next.floors[0]!.items.filter((t) => t.id.startsWith(`${id}-`)).length).toBeGreaterThan(2);
      expect(mistakes(next)).toEqual([]);
    }
  });
  it('a second window comes, moves and goes; the only one of a living room stays', () => {
    const r = room(house, 'mehmon');
    const next = after(house, addWindow(house, 'mehmon', r.x + r.w - 600));
    expect(next.floors[0]!.gaps.filter((g) => g.id.startsWith('mehmon-deraza'))).toHaveLength(2);
    expect(mistakes(next)).toEqual([]);
    const one = after(next, removeWindow(next, 'mehmon-deraza'));
    expect(one.floors[0]!.gaps.filter((g) => g.id.startsWith('mehmon-deraza')).length).toBe(1);
    expect(removeWindow(one, 'mehmon-deraza')).toBeNull();
    expect(gap(after(next, removeWindow(next, 'mehmon-deraza2')), 'mehmon-deraza2')).toBeUndefined();
  });
  it('a window gets another width', () => {
    expect(gap(after(house, changeGap(house, 'mehmon-deraza', { width: 2400 })), 'mehmon-deraza')!.width).toBe(2400);
  });
});

describe('furniture', () => {
  const house = made(base);
  it('every offered thing finds a free place in some room and stays there', () => {
    for (const type of Object.keys(PIECES) as PieceType[]) {
      const uses: readonly string[] = PIECES[type].uses;
      if (!uses.length) continue;
      const rooms = house.floors[0]!.rooms.filter((r) => uses.includes(r.use));
      const placed = rooms.flatMap((r) => {
        // One of a kind that is there already makes room for the new one.
        const old = house.floors[0]!.items.filter((t) => t.id.startsWith(`${r.id}-`) && (t.type === type || PIECES[t.type as PieceType]?.group === PIECES[type].group));
        const free = old.reduce((h, t) => made({ ...h.input, look: withPiece(h.input.look, r.id, t.id.slice(r.id.length + 1), { off: true }) }), house);
        const found = addPiece(free, r.id, type);
        return found ? [made({ ...house.input, look: found.look }).floors[0]!.items.find((t) => t.id === found.id)] : [];
      });
      if (rooms.length) expect([type, placed.some(Boolean), placed.every(Boolean)]).toEqual([type, true, true]);
    }
  });
  it('a sofa moves only where it fits, and takes its own shape and cloth', () => {
    const sofa = house.floors[0]!.items.find((t) => t.id.startsWith('mehmon-') && t.type === 'sofa')!;
    const look = movePiece(house, 'mehmon', sofa, { y: sofa.y - 300 });
    expect(look).not.toBeNull();
    const moved = made({ ...house.input, look: withPiece(look!, 'mehmon', sofa.id.slice(7), { model: 'loft', soft: 'kok' }) });
    expect(moved.floors[0]!.items.find((t) => t.id === sofa.id)).toMatchObject({ y: sofa.y - 300, model: 'loft', soft: 'kok' });
    expect(fits(house, 'mehmon', { ...sofa, x: sofa.x - 900 })).toBe(false);
  });
  it('a finished model comes with its own size, by adding and by changing, and goes again', () => {
    const small = [...readyIn('armchair')].sort((a, b) => a.w * a.d - b.w * b.d)[0]!;
    const found = addPiece(house, 'mehmon', 'armchair', { ready: small.id })!;
    expect(made({ ...house.input, look: found.look }).floors[0]!.items.find((t) => t.id === found.id)).toMatchObject({ ready: small.id, w: small.w, d: small.d });
    const sofa = house.floors[0]!.items.find((t) => t.id.startsWith('mehmon-') && t.type === 'sofa')!;
    const other = readyIn('sofa').find((r) => r.w < 1700)!;
    const next = made({ ...house.input, look: dressPiece(house, 'mehmon', sofa, { ready: other.id })! });
    const now = next.floors[0]!.items.find((t) => t.id === sofa.id)!;
    expect(now).toMatchObject({ ready: other.id, w: other.w, d: other.d });
    expect(mistakes(next)).toEqual([]);
    const back = made({ ...house.input, look: dressPiece(next, 'mehmon', now, { model: 'loft' })! }).floors[0]!.items.find((t) => t.id === sofa.id)!;
    expect(back).toMatchObject({ model: 'loft', w: sofa.w, d: sofa.d });
    expect(back.ready).toBeUndefined();
    expect(dressPiece(house, 'mehmon', sofa, { ready: small.id })).toBeNull();
  });
  it('a table takes its chairs along, a removed bed its night tables', () => {
    const table = house.floors[0]!.items.find((t) => t.type === 'table')!;
    const chairs = (h: House) => h.floors[0]!.items.filter((t) => t.type === 'chair').map((t) => t.x);
    const look = movePiece(house, 'oshxona', table, { x: table.x - 200 });
    expect(chairs(made({ ...house.input, look: look! }))).toEqual(chairs(house).map((x) => x - 200));
    const bed = house.floors[0]!.items.find((t) => t.id.startsWith('yotoq1-') && t.type === 'bed')!;
    const next = made({ ...house.input, look: withPiece(undefined, 'yotoq1', bed.id.slice(7), { off: true }) });
    expect(next.floors[0]!.items.filter((t) => t.id.startsWith('yotoq1-') && (t.type === 'nightstand' || t.type === 'bed'))).toEqual([]);
  });
});
