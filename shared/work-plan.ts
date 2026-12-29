import type { EstimateLine, Measures, ProjectInput, Range, Role } from './domain.js';

/** Order of work; text for the customer, checked by the master on site. */
export function workOrder(input: ProjectInput): string[] {
  const wet = input.wet === 'dush' ? 'dush' : 'vanna';
  return [
    'Suv va elektrni o‘chirish, eski plitka va jihozlarni olib tashlash.',
    'Suv va kanalizatsiya quvurlarini tortish, bosim ostida sinash.',
    'Chiroq, ventilyator va rozetka simlarini tortish. Buni elektrik bajaradi.',
    'Devor va polni tekislash, polni oqava tomonga qiya qilish.',
    `Grunt surtish, keyin pol va ${wet} atrofiga ikki qavat gidroizolyatsiya. Burchaklarga lenta yopishtiriladi.`,
    'Gidroizolyatsiya qurigach, uni suv quyib sinash.',
    'Devor plitkasi, keyin pol plitkasi. Yelim qurigach, choklar to‘ldiriladi.',
    'Shift paneli, chiroqlar va ventilyatorni o‘rnatish.',
    `Unitaz, rakovina, ${wet} va aralashtirgichlarni o‘rnatish, birikmalarni silikonlash.`,
    'Eshikni o‘rnatish va hamma joyni suv bilan yakuniy tekshirish.',
  ];
}

export function masterChecks(input: ProjectInput): string[] {
  const list = [
    'Devorni buzish yoki teshishdan oldin: ko‘taruvchi devormi yoki yo‘qmi.',
    'Yashirin quvur va simlar qayerdan o‘tgani.',
    'Elektr: himoya avtomati, yerga ulash va suvdan xavfsiz masofa.',
    'Gaz quvuri yoki gaz kolonkasi bo‘lsa, unga faqat gaz xizmati ustasi tegadi.',
    'Devor va polning tekisligi: yelim va tekislash qorishmasi miqdori shunga bog‘liq.',
    'Kanalizatsiya chiqishining joyi va qiyaligi.',
  ];
  if (input.wet === 'vanna') list.push('Pol to‘la vannaning og‘irligini ko‘tara olishi.');
  return list;
}

export interface Stage {
  name: string;
  days: Range;
}
/** Rough length of the work with one master and a helper, drying included. The master names the real one. */
export function workDays(m: Pick<Measures, 'wallArea' | 'floorArea'>): Stage[] {
  const area = m.wallArea + m.floorArea;
  const byArea = (fast: number, slow: number): Range => ({
    min: Math.max(1, Math.ceil(area / fast)),
    max: Math.max(1, Math.ceil(area / slow)),
  });
  return [
    { name: 'Eskisini buzish va chiqarish', days: byArea(25, 15) },
    { name: 'Quvur va simlar', days: { min: 2, max: 3 } },
    { name: 'Tekislash, gidroizolyatsiya va qurishi', days: { min: 3, max: 5 } },
    { name: 'Plitka va choklar', days: byArea(9, 6) },
    { name: 'Shift, eshik va jihozlar', days: { min: 2, max: 3 } },
  ];
}
export const totalDays = (stages: Stage[]): Range =>
  stages.reduce((a, s) => ({ min: a.min + s.days.min, max: a.max + s.days.max }), { min: 0, max: 0 });

const BUYING: { title: string; why: string; roles: Role[] }[] = [
  {
    title: '1. Ish boshlanmasdan',
    why: 'Quvur va oqava joyi shu jihozlarning o‘lchamiga qarab belgilanadi.',
    roles: ['toilet', 'basin', 'bathtub', 'shower_enclosure', 'shower_mixer', 'basin_mixer', 'floor_drain'],
  },
  {
    title: '2. Quvur va sim uchun',
    why: 'Devor yopilishidan oldin kerak bo‘ladi.',
    roles: ['sewer_set', 'water_set', 'fan', 'lamp'],
  },
  {
    title: '3. Namdan himoya va plitka',
    why: 'Plitkani bitta partiyadan oling, keyin rangi mos kelmasligi mumkin.',
    roles: ['primer', 'waterproofing', 'waterproof_tape', 'wall_tile', 'floor_tile', 'glue', 'tile_spacers', 'grout'],
  },
  {
    title: '4. Oxirgi bosqich',
    why: 'Erta olinsa, ish paytida shikastlanadi.',
    roles: ['ceiling_profile', 'ceiling_panel', 'door', 'siphon', 'silicone'],
  },
];
/** What to buy first and why, with only the materials this room needs. */
export function buyingOrder(lines: EstimateLine[]): { title: string; why: string; lines: EstimateLine[] }[] {
  return BUYING.map(({ roles, ...step }) => ({
    ...step,
    lines: roles.flatMap((role) => lines.filter((l) => l.role === role)),
  })).filter((step) => step.lines.length > 0);
}

export const TOOLS_NEEDED = [
  'Perforator va zubilo: eski plitkani ko‘chirish uchun',
  'Lazer yoki suvli shaytan (uroven)',
  'Plitka kesgich va olmos diskli bolgarka',
  'Tishli shpatel 8–10 mm, oddiy shpatellar',
  'Qorishtirgich (mikser) va chelaklar',
  'Mo‘yqalam va valik: grunt va gidroizolyatsiya uchun',
  'Rezina shpatel va gubka: choklar uchun',
  'Quvur payvandlagich (PPR) va kalitlar',
  'Silikon to‘pponchasi',
  'Ko‘zoynak, respirator, qo‘lqop',
];
export const TOOLS_NOTE = 'Odatda ustaning o‘z asboblari bo‘ladi. Ish oldidan nima yetishmasligini so‘rang.';
