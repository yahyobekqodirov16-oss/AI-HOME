import { describe, expect, it } from 'vitest';
import type { AdminData, EstimateLine } from '../shared/domain.js';
import { missingNames, unpricedMaterials } from '../shared/estimate.js';

const line = (name: string, role: EstimateLine['role'], cost: EstimateLine['cost']) => ({ name, role, cost }) as EstimateLine;

describe('materials without a price', () => {
  it('names the expensive ones first', () => {
    const lines = [
      line('Shift profili', 'ceiling_profile', null),
      line('Eshik, namga chidamli', 'door', null),
      line('Unitaz', 'toilet', { min: 1, max: 2 }),
      line('Devor plitkasi 30×60, mat', 'wall_tile', null),
    ];
    expect(missingNames({ lines })).toEqual(['devor plitkasi 30×60', 'eshik', 'shift profili']);
  });
  it('counts only prices a customer of the city can see', () => {
    const shop = (id: string, extra: object) => ({ id, city: 'A', active: true, isDemo: false, national: false, ...extra });
    const data = {
      materials: ['m1', 'm2', 'm3', 'm4', 'm5'].map((id) => ({ id })),
      shops: [
        shop('own', {}),
        shop('far', { city: 'B' }),
        shop('all', { city: 'B', national: true }),
        shop('hidden', { active: false }),
        shop('sample', { isDemo: true }),
      ],
      offers: [
        { materialId: 'm1', shopId: 'own' },
        { materialId: 'm2', shopId: 'all' },
        { materialId: 'm3', shopId: 'far' },
        { materialId: 'm4', shopId: 'hidden' },
        { materialId: 'm5', shopId: 'sample' },
      ],
    } as unknown as AdminData;
    expect(unpricedMaterials(data, 'A').map((m) => m.id)).toEqual(['m3', 'm4', 'm5']);
    expect(unpricedMaterials(data, 'B').map((m) => m.id)).toEqual(['m1', 'm4', 'm5']);
  });
});
