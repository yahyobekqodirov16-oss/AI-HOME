import { useSyncExternalStore } from 'react';
import { webApp } from './telegram.js';
import { keep, kept, onWeb } from './web.js';

const REMEMBERED = 'ai-home:toliq-ekran';
/** Telegram in a browser tab only passes the wish on, there the browser itself is asked. */
const APPS = ['tdesktop', 'macos', 'android', 'ios'];
const byTelegram = () => {
  const app = webApp();
  return !onWeb() && !!app?.isVersionAtLeast?.('8.0') && APPS.includes(app.platform);
};
/** An iPhone's browser cannot do it at all, so there is no button there. */
const possible = () => byTelegram() || document.fullscreenEnabled === true;
const isFull = () => (byTelegram() ? (webApp()?.isFullscreen ?? false) : document.fullscreenElement !== null);

function watch(changed: () => void): () => void {
  const app = webApp();
  app?.onEvent('fullscreenChanged', changed);
  document.addEventListener('fullscreenchange', changed);
  return () => {
    app?.offEvent('fullscreenChanged', changed);
    document.removeEventListener('fullscreenchange', changed);
  };
}

function toggle(): void {
  const full = isFull();
  if (byTelegram()) {
    keep('localStorage', REMEMBERED, full ? null : '1');
    if (full) webApp()?.exitFullscreen?.();
    else webApp()?.requestFullscreen?.();
  } else if (full) void document.exitFullscreen().catch(() => undefined);
  else void document.documentElement.requestFullscreen().catch(() => undefined);
}

export const useFullscreen = () => ({ full: useSyncExternalStore(watch, isFull), possible: possible(), toggle });

/** Who chose the full screen in Telegram gets it the next time too. A browser allows it only at a tap. */
export function restoreFullscreen(): void {
  if (byTelegram() && !isFull() && kept('localStorage', REMEMBERED)) webApp()?.requestFullscreen?.();
}
