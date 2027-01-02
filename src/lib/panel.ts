import { useSyncExternalStore } from 'react';

/** The section that is open over the chat, as `/chat?och=/house/plan`; only addresses of this app. */
export function panelAddress(search: string): string | null {
  const to = new URLSearchParams(search).get('och');
  return to && /^\/(?!\/|chat|admin)/.test(to) ? to : null;
}

/** What Telegram's back button does while such a section is open. */
let back: (() => void) | null = null;
const listeners = new Set<() => void>();
export function setInnerBack(next: (() => void) | null): void {
  back = next;
  listeners.forEach((f) => f());
}
export const useInnerBack = () =>
  useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => listeners.delete(f);
    },
    () => back,
  );
