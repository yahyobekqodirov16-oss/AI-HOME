import type { Range } from './domain.js';

/** 1234567 -> "1 234 567" with non-breaking spaces. */
export function formatNumber(value: number, digits = 0): string {
  const [whole = '0', fraction] = value.toFixed(digits).split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
  const trimmed = fraction?.replace(/0+$/, '');
  return trimmed ? `${grouped},${trimmed}` : grouped;
}
export function formatSom(value: number): string {
  return `${formatNumber(value)}\u00a0so‘m`;
}
export function formatRange(range: Range): string {
  return range.min === range.max ? formatSom(range.min) : `${formatNumber(range.min)} – ${formatSom(range.max)}`;
}
/** Date as dd.mm.yyyy in Tashkent, the same on the server and on the phone. */
export function formatDate(iso: string): string {
  const d = new Date(new Date(iso).getTime() + 5 * 3600_000);
  return [d.getUTCDate(), d.getUTCMonth() + 1, d.getUTCFullYear()].map((n) => String(n).padStart(2, '0')).join('.');
}
