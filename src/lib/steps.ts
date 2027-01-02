import type { HouseDraft } from './house.js';

/** The one way through a house, the same on every screen of it. */
export const HOUSE_STEPS = [
  { id: 'size', to: '/house/edit', name: 'O‘lcham', about: 'Uy, qavat, yotoqxona va yer' },
  { id: 'rooms', to: '/house/plan', name: 'Xonalar', about: '2D chizma, 3D, devor, pol va mebel' },
  { id: 'front', to: '/house/front', name: 'Tashqi', about: 'Uslub, 3D va fasadlar' },
  { id: 'plot', to: '/house/plot', name: 'Hovli', about: 'Darvoza, garaj, bog‘, tandir, hovuz' },
  { id: 'catalog', to: '/house/catalog', name: 'Katalog', about: 'Chizma, rasm va miqdorlar bitta PDF da' },
] as const;
export type HouseStep = (typeof HOUSE_STEPS)[number]['id'];

/** The same five steps in the same order for everyone. Who came for one side of a new house is taken to it after the sizes. */
export function nextStep(now: HouseStep, goal: HouseDraft['goal'] = 'uy') {
  const wanted = now === 'size' ? { tashqi: 'front', hovli: 'plot', uy: null, ichki: null }[goal] : null;
  return wanted ? HOUSE_STEPS.find((s) => s.id === wanted) : HOUSE_STEPS[HOUSE_STEPS.findIndex((s) => s.id === now) + 1];
}
