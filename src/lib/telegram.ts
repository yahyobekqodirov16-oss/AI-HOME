/** The part of window.Telegram.WebApp this app uses (official telegram-web-app.js). */
interface WebApp {
  initData: string;
  colorScheme: 'light' | 'dark';
  platform: string;
  ready(): void;
  expand(): void;
  close(): void;
  setHeaderColor?(color: string): void;
  setBackgroundColor?(color: string): void;
  /** Bot API 7.7 and newer. */
  disableVerticalSwipes?(): void;
  enableVerticalSwipes?(): void;
  /** Bot API 8.0 and newer. */
  isFullscreen?: boolean;
  requestFullscreen?(): void;
  exitFullscreen?(): void;
  /** Bot API 6.2 and newer. */
  showConfirm?(message: string, answer: (yes: boolean) => void): void;
  isVersionAtLeast?(version: string): boolean;
  onEvent(event: 'themeChanged' | 'fullscreenChanged', handler: () => void): void;
  offEvent(event: 'themeChanged' | 'fullscreenChanged', handler: () => void): void;
  /** These return the button itself. "unknown" stops an effect from returning it: React would call it as a clean-up and crash. */
  BackButton: { show(): unknown; hide(): unknown; onClick(cb: () => void): unknown; offClick(cb: () => void): unknown };
}
declare global {
  interface Window {
    Telegram?: { WebApp?: WebApp };
  }
}
export const webApp = (): WebApp | undefined => window.Telegram?.WebApp;
