import { useSyncExternalStore } from 'react';

/** The same width as in styles.css: from here on it is a computer, not a phone. */
const WIDE = window.matchMedia('(min-width: 900px)');
const watch = (changed: () => void) => {
  WIDE.addEventListener('change', changed);
  return () => WIDE.removeEventListener('change', changed);
};
export const useWide = () => useSyncExternalStore(watch, () => WIDE.matches);
/** The work on the house stands beside the talk. */
const BESIDE = window.matchMedia('(min-width: 1280px)');
const watchBeside = (changed: () => void) => {
  BESIDE.addEventListener('change', changed);
  return () => BESIDE.removeEventListener('change', changed);
};
export const isBeside = () => BESIDE.matches;
export const useBeside = () => useSyncExternalStore(watchBeside, isBeside);
/** The list of talks fits beside the talk. */
const TALK = window.matchMedia('(min-width: 1100px)');
const watchTalk = (changed: () => void) => {
  TALK.addEventListener('change', changed);
  return () => TALK.removeEventListener('change', changed);
};
export const useWideTalk = () => useSyncExternalStore(watchTalk, () => TALK.matches);
