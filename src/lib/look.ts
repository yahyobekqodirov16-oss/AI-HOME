import { webApp } from './telegram.js';

const PAGE = { issiq: { light: '#f8f7f3', dark: '#161412' }, kok: { light: '#f3f6fc', dark: '#0b1220' } } as const;
/** Telegram's own parts of the window take the page colour. */
export function paintWindow(): void {
  const { theme, look } = document.documentElement.dataset;
  const color = PAGE[look === 'kok' ? 'kok' : 'issiq'][theme === 'dark' ? 'dark' : 'light'];
  webApp()?.setHeaderColor?.(color);
  webApp()?.setBackgroundColor?.(color);
}
/** The chat and what opens in it: white cards, navy and blue (the user's picture of 2027-01-01). */
export function blueLook(on: boolean): void {
  if (on) document.documentElement.dataset.look = 'kok';
  else delete document.documentElement.dataset.look;
  paintWindow();
}
