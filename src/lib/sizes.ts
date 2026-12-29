import { STYLES, projectInput, type ProjectInput } from '../../shared/domain.js';
import { usualCity } from './city.js';

export const ROOM_SIZES = ['length', 'width'] as const;
export const OTHER_SIZES = ['height', 'doorWidth', 'doorHeight'] as const;
export const SIZES = [...ROOM_SIZES, ...OTHER_SIZES] as const;
export type SizeKey = (typeof SIZES)[number];
export const isSize = (key: unknown): key is SizeKey => SIZES.some((k) => k === key);

/** Reads "2,5" as metres. No side of a bathroom is 50 m, so 50 and more is taken as centimetres. */
export function toMetres(text: string): number {
  if (text.trim() === '') return NaN;
  const value = Number(text.trim().replace(',', '.'));
  return value >= 50 ? Math.round(value) / 100 : value;
}
export const sizeText = (value: number): string => String(value).replace('.', ',');

export type Draft = Omit<ProjectInput, SizeKey> & Record<SizeKey, string>;
export const emptyDraft = (cities: { name: string; isDemo: boolean }[]): Draft => ({
  city: usualCity(cities),
  level: 'ortacha',
  style: 'oq-minimal',
  wet: 'dush',
  length: '',
  width: '',
  height: '2,7',
  doorWidth: '0,7',
  doorHeight: '2',
});
const KEY = 'ai-home:draft';
/** Answers of a catalog that is not finished yet, kept on this phone. Storage may be off, then nothing is kept. */
export function savedDraft(empty: Draft, cities: string[]): Draft {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (!saved || typeof saved !== 'object') return empty;
    const { wet, style, city, ...sizes } = saved as Record<string, unknown>;
    const draft = { ...empty };
    for (const key of SIZES) {
      const text = sizes[key];
      if (typeof text === 'string') draft[key] = text;
    }
    if (wet === 'dush' || wet === 'vanna') draft.wet = wet;
    draft.style = STYLES.find((s) => s.id === style)?.id ?? empty.style;
    // Places that came from the house plan.
    const layout = projectInput.shape.layout.safeParse(sizes.layout).data;
    const doorAt = projectInput.shape.doorAt.safeParse(sizes.doorAt).data;
    if (layout) draft.layout = layout;
    if (doorAt !== undefined) draft.doorAt = doorAt;
    draft.city = cities.find((name) => name === city) ?? empty.city;
    return draft;
  } catch {
    return empty;
  }
}
export function saveDraft(draft: Draft | null): void {
  try {
    if (draft) localStorage.setItem(KEY, JSON.stringify(draft));
    else localStorage.removeItem(KEY);
  } catch {
    // The questions work without it.
  }
}
export const readDraft = (draft: Draft) => ({
  ...draft,
  ...(Object.fromEntries(SIZES.map((k) => [k, toMetres(draft[k])])) as Record<SizeKey, number>),
});
