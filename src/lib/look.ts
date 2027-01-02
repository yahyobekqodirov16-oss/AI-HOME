import { webApp } from './telegram.js';

/** --bg of the styles. */
const PAGE = { light: '#eef3f3', dark: '#0c1719' } as const;
/** Telegram's own parts of the window take the page colour. */
export function paintWindow(): void {
  const color = PAGE[document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'];
  webApp()?.setHeaderColor?.(color);
  webApp()?.setBackgroundColor?.(color);
}
