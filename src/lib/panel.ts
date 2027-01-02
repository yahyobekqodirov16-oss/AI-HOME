import { useSyncExternalStore } from 'react';

/** The section that is open over the chat, as `/chat?och=/house/plan`; only addresses of this app. */
export function panelAddress(search: string): string | null {
  const to = new URLSearchParams(search).get('och');
  return to && /^\/(?!\/|chat|admin)/.test(to) ? to : null;
}

/** What Telegram's back button does while such a section is open. */
const backs: (() => void)[] = [];
const listeners = new Set<() => void>();
/** What was opened last goes first. Gives back how to take it away. */
export function setInnerBack(back: () => void): () => void {
  backs.push(back);
  listeners.forEach((f) => f());
  return () => {
    backs.splice(backs.indexOf(back), 1);
    listeners.forEach((f) => f());
  };
}
export const useInnerBack = () =>
  useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => listeners.delete(f);
    },
    () => backs.at(-1) ?? null,
  );
