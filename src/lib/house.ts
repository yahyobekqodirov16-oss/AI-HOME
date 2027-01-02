import { useEffect, useState } from 'react';
import { houseInput, makeHouse, type House, type HouseInput, type StreetSide } from '../../shared/house-maker.js';
import { toMetres } from './sizes.js';
import { HOUSE_STEPS, type HouseStep } from './steps.js';

/** Answers about the house, kept on this phone. The sizes stay as they were typed. */
export interface HouseDraft extends Omit<HouseInput, 'plotLength' | 'plotWidth' | 'street'> {
  plotLength: string;
  plotWidth: string;
  /** The side of the world where the street is; null: not known. */
  street: StreetSide | null;
  /** What the customer calls it. */
  name: string;
  /** All questions were answered, so there is a house to show. */
  done: boolean;
  /** What the customer came for: decides which screen comes after the questions. */
  goal: 'uy' | 'tashqi' | 'ichki' | 'hovli';
  /** The step that was open last. */
  at?: HouseStep | undefined;
}
export const EMPTY_HOUSE: HouseDraft = {
  plotLength: '30',
  plotWidth: '20',
  storeys: 1,
  bedrooms: 3,
  front: 'zamonaviy',
  street: null,
  name: 'Mening uyim',
  done: false,
  goal: 'uy',
};
const KEY = 'ai-home:house';
/** Storage may be off: then the house lives until the app is closed. */
let latest: HouseDraft | null = null;

export function savedHouse(): HouseDraft {
  if (latest) return latest;
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (!saved || typeof saved !== 'object') return EMPTY_HOUSE;
    const { plotLength, plotWidth, storeys, bedrooms, front, street, done, goal } = saved as Record<string, unknown>;
    const pick = houseInput.pick({ storeys: true, bedrooms: true, front: true }).safeParse({ storeys, bedrooms, front });
    if (!pick.success || typeof plotLength !== 'string' || typeof plotWidth !== 'string') return EMPTY_HOUSE;
    const side = houseInput.shape.street.safeParse(street ?? undefined);
    // A choice that this version does not know is left out, the house stays.
    const all = saved as Record<string, unknown>;
    const own = Object.fromEntries(
      (['shape', 'notch', 'notchAt', 'turned', 'back', 'rooms', 'free', 'plan', 'wide', 'size', 'ceiling', 'gaps', 'split', 'look', 'yard', 'outside'] as const).flatMap((key) => {
        const { data } = houseInput.shape[key].safeParse(all[key]);
        return data === undefined ? [] : [[key, data]];
      }),
    ) as Partial<HouseInput>;
    return {
      ...pick.data,
      ...own,
      name: typeof all.name === 'string' && all.name.trim() ? all.name.slice(0, 40) : EMPTY_HOUSE.name,
      street: side.data ?? null,
      plotLength,
      plotWidth,
      done: done === true,
      goal: goal === 'tashqi' || goal === 'ichki' || goal === 'hovli' ? goal : 'uy',
      at: HOUSE_STEPS.find((s) => s.id === all.at)?.id,
    };
  } catch {
    return EMPTY_HOUSE;
  }
}
const listeners = new Set<(draft: HouseDraft) => void>();
/** The house as it is now, for every screen that shows it at the same time. */
export function useHouseDraft(): HouseDraft {
  const [draft, setDraft] = useState(savedHouse);
  useEffect(() => {
    setDraft(savedHouse());
    listeners.add(setDraft);
    return () => void listeners.delete(setDraft);
  }, []);
  return draft;
}
export function saveHouse(draft: HouseDraft): void {
  latest = draft;
  listeners.forEach((f) => f(draft));
  try {
    localStorage.setItem(KEY, JSON.stringify(draft));
  } catch {
    // Kept in memory only.
  }
}
/** What was changed by hand on the plan belongs to that plan only: a new ready plan starts afresh. */
export const BY_HAND = { wide: undefined, gaps: undefined, split: undefined, rooms: undefined, free: undefined, back: undefined, notchAt: undefined } as const;
export const readHouse = (draft: HouseDraft) =>
  houseInput.safeParse({ ...draft, street: draft.street ?? undefined, plotLength: toMetresOfPlot(draft.plotLength), plotWidth: toMetresOfPlot(draft.plotWidth) });
/** A plot can be 60 m long, so only numbers over 200 are taken as centimetres. */
function toMetresOfPlot(text: string): number {
  const value = Number(text.trim().replace(',', '.') || NaN);
  return value > 200 ? toMetres(text) : value;
}
export function houseOf(draft: HouseDraft): House | null {
  const input = readHouse(draft);
  return input.success ? makeHouse(input.data) : null;
}

const typed = (value: number) => String(value).replace('.', ',');
/** The draft with a house in it that the program has made, for example from a wish in the chat. */
export function draftWith(draft: HouseDraft, house: House): HouseDraft {
  const { plotLength, plotWidth, street, ...input } = house.input;
  const base = draft.done ? draft : EMPTY_HOUSE;
  return { name: base.name, goal: base.goal, at: base.at, done: true, ...input, street: street ?? null, plotLength: typed(plotLength), plotWidth: typed(plotWidth) };
}

/** Which step was open last says nothing about the house itself. */
export const sameHouse = (a: HouseDraft, b: HouseDraft): boolean => JSON.stringify({ ...a, at: null }) === JSON.stringify({ ...b, at: null });
/** Changes can be taken back one by one. */
const past: { before: HouseDraft; after: HouseDraft; at: number }[] = [];
const PAST = 60;
/** Presses that follow each other at once, as on a slider, are one change. */
const ONE_CHANGE = 500;
export function changeHouse(after: HouseDraft): void {
  const before = savedHouse();
  const last = past.at(-1);
  if (!sameHouse(before, after)) {
    if (last && Date.now() - last.at < ONE_CHANGE && sameHouse(last.after, before)) Object.assign(last, { after, at: Date.now() });
    else past.push({ before, after, at: Date.now() });
    if (past.length > PAST) past.shift();
  }
  saveHouse(after);
}
/** Only while nothing else has changed the house since, so that work in an editor is never lost. */
export const canUndoHouse = (): boolean => past.length > 0 && sameHouse(past.at(-1)!.after, savedHouse());
export function undoHouse(): void {
  if (canUndoHouse()) saveHouse({ ...past.pop()!.before, at: savedHouse().at });
}
