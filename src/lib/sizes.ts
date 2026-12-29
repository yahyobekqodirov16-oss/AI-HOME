import type { ProjectInput } from '../../shared/domain.js';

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
export const readDraft = (draft: Draft) => ({
  ...draft,
  ...(Object.fromEntries(SIZES.map((k) => [k, toMetres(draft[k])])) as Record<SizeKey, number>),
});
