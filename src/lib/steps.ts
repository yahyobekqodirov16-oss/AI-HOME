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

/** Who came for one side of the house is led through that side only. */
export const stepsOf = (goal: HouseDraft['goal']) =>
  HOUSE_STEPS.filter(({ id }) => (goal === 'tashqi' ? id !== 'rooms' && id !== 'plot' : goal === 'hovli' ? id !== 'rooms' && id !== 'front' : true));

export const nextStep = (goal: HouseDraft['goal'], now: HouseStep) => {
  // A screen outside the customer's own way still leads on.
  const at = HOUSE_STEPS.findIndex((s) => s.id === now);
  return stepsOf(goal).find((s) => HOUSE_STEPS.indexOf(s) > at);
};
