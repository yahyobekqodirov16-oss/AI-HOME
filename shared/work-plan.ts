import type { ProjectInput } from './domain.js';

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
