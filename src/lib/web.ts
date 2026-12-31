import { webApp } from './telegram.js';

/** Opened in an ordinary browser: no Telegram around it, so no Telegram buttons and no sign-in from it. */
export const onWeb = (): boolean => !webApp()?.initData;

/** Storage can be closed (private window), and the app works without it. */
export function keep(where: 'localStorage' | 'sessionStorage', key: string, value: string | null): void {
  try {
    if (value === null) window[where].removeItem(key);
    else window[where].setItem(key, value);
  } catch {
    /* only not remembered */
  }
}
export function kept(where: 'localStorage' | 'sessionStorage', key: string): string | null {
  try {
    return window[where].getItem(key);
  } catch {
    return null;
  }
}

/** To the chat with the bot: Telegram closes the app over it, a browser opens it beside. */
export function openChat(botUsername: string): void {
  if (!onWeb()) webApp()?.close();
  else if (botUsername) window.location.href = `https://t.me/${botUsername}`;
}
