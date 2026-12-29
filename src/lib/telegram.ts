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
  onEvent(event: 'themeChanged', handler: () => void): void;
  offEvent(event: 'themeChanged', handler: () => void): void;
  BackButton: { show(): void; hide(): void; onClick(cb: () => void): void; offClick(cb: () => void): void };
}
declare global {
  interface Window {
    Telegram?: { WebApp?: WebApp };
  }
}
export const webApp = (): WebApp | undefined => window.Telegram?.WebApp;
