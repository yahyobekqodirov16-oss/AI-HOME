import { describe, expect, it } from 'vitest';
import type { LabourRate, Offer, ProjectInput } from '../shared/domain.js';
import { projectInput } from '../shared/domain.js';
import { DEMO_LABOUR, DEMO_MATERIALS, DEMO_SHOPS } from '../shared/demo-data.js';
import { estimate, groutKgPerM2, isStale, measure, packsNeeded, quantityFor } from '../shared/estimate.js';
import { roomPlan } from '../shared/room-plan.js';

const room: ProjectInput = {
  city: 'X',
  level: 'ortacha',
  style: 'marmar',
  wet: 'dush',
  length: 2.5,
  width: 3,
  height: 2.7,
  doorWidth: 0.7,
  doorHeight: 2,
};
const now = new Date('2026-12-29T00:00:00Z');
const labour: LabourRate[] = DEMO_LABOUR.map((l) => ({ ...l, isDemo: true, updatedAt: now.toISOString() }));
const offers: Offer[] = DEMO_MATERIALS.flatMap((m) =>
  DEMO_SHOPS.map((s) => ({
    materialId: m.id,
    shopId: s.name,
    shopName: s.name,
    shopPhone: s.phone,
    price: Math.round(m.price * s.factor),
    updatedAt: now.toISOString(),
    isDemo: true,
  })),
);
const catalog = { materials: DEMO_MATERIALS, offers, labour };

describe('quantities (same numbers as the plan and renovation-estimator)', () => {
  const m = measure(room);
  it('measures walls, floor and waterproofing', () => {
    expect(m.wallArea).toBeCloseTo(28.3, 2);
    expect(m.floorArea).toBeCloseTo(7.5, 2);
    expect(m.waterproofArea).toBeCloseTo(13.48, 2);
  });
  it('gives tile with reserve, glue, waterproofing and grout', () => {
    expect(quantityFor('wall_tile', room, m)).toBeCloseTo(31.13, 2);
    expect(quantityFor('floor_tile', room, m)).toBeCloseTo(8.25, 2);
    const glue = quantityFor('glue', room, m)!;
    expect(glue).toBeCloseTo(186.16, 2);
    expect(packsNeeded(glue, 25)).toBe(8);
    expect(quantityFor('waterproofing', room, m)).toBeCloseTo(18.87, 2);
    expect(quantityFor('grout', room, m)).toBeCloseTo(4.58, 2);
    expect(groutKgPerM2({ lengthMm: 600, widthMm: 300, thicknessMm: 8 })).toBeCloseTo(0.128, 4);
  });
  it('does not buy an extra pack because of floating point noise', () => {
    expect(packsNeeded(0.1 + 0.2, 0.3)).toBe(1);
    expect(packsNeeded(2.01, 1)).toBe(3);
  });
  it('only lists what the chosen shower or bath needs', () => {
    expect(quantityFor('bathtub', room, m)).toBeNull();
    expect(quantityFor('floor_drain', { ...room, wet: 'vanna' }, m)).toBeNull();
  });
});

describe('estimate', () => {
  const result = estimate(room, catalog, now);
  it('costs whole packs at the cheapest and dearest shop', () => {
    const glue = result.levels.ortacha.lines.find((l) => l.role === 'glue')!;
    expect(glue.packs).toBe(8);
    expect(glue.cost).toEqual({ min: 8 * 58_280, max: 8 * 67_580 });
  });
  it('totals equal the sum of the lines plus labour', () => {
    for (const level of Object.values(result.levels)) {
      const min = level.lines.reduce((s, l) => s + l.cost!.min, 0);
      const work = result.labourLines.reduce((s, l) => s + l.cost.min, 0);
      expect(level.total.min).toBe(min + work);
      expect(level.missingPrices).toBe(0);
    }
  });
  it('orders the three levels by price and marks sample data', () => {
    const { tejamkor, ortacha, premium } = result.levels;
    expect(tejamkor.total.max).toBeLessThan(ortacha.total.min);
    expect(ortacha.total.max).toBeLessThan(premium.total.min);
    expect(result.isDemo).toBe(true);
  });
  it('reports a missing price instead of counting it as free', () => {
    const r = estimate(room, { ...catalog, offers: offers.filter((o) => o.materialId !== 'yelim') }, now);
    expect(r.levels.ortacha.missingPrices).toBe(1);
    expect(r.levels.ortacha.lines.find((l) => l.role === 'glue')!.cost).toBeNull();
  });
  it('marks a price older than 30 days', () => {
    expect(isStale('2026-11-29T00:00:00Z', now)).toBe(false);
    expect(isStale('2026-11-28T23:59:00Z', now)).toBe(true);
  });
  it('warns when the bath does not fit', () => {
    expect(measure({ ...room, wet: 'vanna', length: 1.5, width: 1.5 }).warnings.join()).toContain('sig‘maydi');
  });
});

describe('input and room plan', () => {
  it('rejects impossible rooms', () => {
    expect(projectInput.safeParse({ ...room, height: 2, doorHeight: 2.2 }).success).toBe(false);
    expect(projectInput.safeParse({ ...room, length: 0 }).success).toBe(false);
    expect(projectInput.safeParse(room).success).toBe(true);
  });
  it('keeps fixtures inside the room and apart for many sizes', () => {
    for (const wet of ['dush', 'vanna'] as const)
      for (let length = 1; length <= 4; length += 0.25)
        for (let width = 1; width <= 4; width += 0.25) {
          const p = roomPlan({ ...room, wet, length, width });
          for (const [i, a] of p.fixtures.entries()) {
            expect(a.x + a.w).toBeLessThanOrEqual(p.width + 1e-6);
            expect(a.y + a.h).toBeLessThanOrEqual(p.height + 1e-6);
            for (const b of p.fixtures.slice(i + 1)) {
              const apart =
                a.x + a.w <= b.x + 1e-6 || b.x + b.w <= a.x + 1e-6 || a.y + a.h <= b.y + 1e-6 || b.y + b.h <= a.y + 1e-6;
              expect(apart).toBe(true);
            }
          }
        }
    expect(roomPlan(room).fits).toBe(true);
    expect(roomPlan({ ...room, length: 1.7, width: 1.5 }).fits).toBe(true);
  });
  it('has 40 sample materials with unique ids', () => {
    expect(new Set(DEMO_MATERIALS.map((m) => m.id)).size).toBe(40);
  });
});
