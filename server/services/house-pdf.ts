/** What must hold before a catalog of a house goes out, whether it was asked for in the app or in the bot. */
import type { House } from '../../shared/house-maker.js';

/** Sent by the bot or opened in the app. */
export const PDFS_PER_DAY = 20;
export const MISTAKE_TEXT = 'Bu uyning hisobida xato topildi, shuning uchun katalog chiqarilmadi. Xabar bizga yetdi, tuzatamiz.';

/** The house is looked through before anything is drawn: nobody should wait a day for a catalog that cannot go out. Gives the notice for the admins. */
export async function catalogMistakes(house: House): Promise<string | null> {
  const { mistakes } = await import('../../shared/house-check.js');
  const wrong = mistakes(house);
  if (!wrong.length) return null;
  console.error('Catalog check failed:', JSON.stringify(house.input), wrong.join(' | '));
  return `Katalog tekshiruvdan o‘tmadi, mijozga yuborilmadi.\n${wrong.join('\n')}\n${JSON.stringify(house.input)}`;
}
