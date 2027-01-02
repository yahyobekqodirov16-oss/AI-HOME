import { sizeText } from '../../shared/drawing.js';
import { makeHouse } from '../../shared/house-maker.js';
import { api } from '../api/client.js';
import { changeHouse, draftWith, savedHouse, sameHouse } from './house.js';
import { webApp } from './telegram.js';

/** A button under the house made in the bot opens the app with that house in it. Another house on this phone is not replaced without asking. */
export async function takeBotHouse(): Promise<void> {
  if (new URLSearchParams(window.location.search).get('uy') !== 'bot') return;
  try {
    const { house: input } = await api.botHouse();
    const house = input && makeHouse(input);
    if (!house) return;
    const now = savedHouse();
    const next = draftWith(now, house);
    if (now.done && sameHouse(now, next)) return;
    if (now.done && !(await sure(`Botda tuzilgan uy (${sizeText(house.outerW, house.outerD)}) ochilsinmi? U ilovadagi hozirgi uyingiz o‘rniga yoziladi.`))) return;
    changeHouse(next);
  } catch {
    // The app opens with its own house then.
  }
}
const sure = (question: string) =>
  new Promise<boolean>((done) => {
    const app = webApp();
    // An old Telegram cannot ask, so the house of the app stays.
    if (!app?.showConfirm || !app.isVersionAtLeast?.('6.2')) done(false);
    else app.showConfirm(question, done);
  });
