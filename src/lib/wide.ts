import { useSyncExternalStore } from 'react';

/** The same width as in styles.css: from here on it is a computer, not a phone. */
const WIDE = window.matchMedia('(min-width: 900px)');
const watch = (changed: () => void) => {
  WIDE.addEventListener('change', changed);
  return () => WIDE.removeEventListener('change', changed);
};
export const useWide = () => useSyncExternalStore(watch, () => WIDE.matches);
