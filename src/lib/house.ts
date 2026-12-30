import { houseInput, makeHouse, type House, type HouseInput, type StreetSide } from '../../shared/house-maker.js';
import { toMetres } from './sizes.js';

/** Answers about the house, kept on this phone. The sizes stay as they were typed. */
export interface HouseDraft extends Omit<HouseInput, 'plotLength' | 'plotWidth' | 'street'> {
  plotLength: string;
  plotWidth: string;
  /** The side of the world where the street is; null: not known. */
  street: StreetSide | null;
  /** All questions were answered, so there is a house to show. */
  done: boolean;
  /** What the customer came for: decides which screen comes after the questions. */
  goal: 'uy' | 'tashqi';
}
export const EMPTY_HOUSE: HouseDraft = {
  plotLength: '',
  plotWidth: '',
  storeys: 1,
  bedrooms: 3,
  front: 'zamonaviy',
  street: null,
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
    return { ...pick.data, street: side.data ?? null, plotLength, plotWidth, done: done === true, goal: goal === 'tashqi' ? 'tashqi' : 'uy' };
  } catch {
    return EMPTY_HOUSE;
  }
}
export function saveHouse(draft: HouseDraft): void {
  latest = draft;
  try {
    localStorage.setItem(KEY, JSON.stringify(draft));
  } catch {
    // Kept in memory only.
  }
}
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
