import Papa from 'papaparse';
import type { Material } from './domain.js';

export interface ParsedPrices {
  rows: { materialId: string; price: number }[];
  problems: string[];
}

/** "85 000", "85.000", "85,000" and "85000 so‘m" are the same price; anything unclear is refused. */
export function parsePrice(text: string): number | null {
  const clean = text
    .replace(/so[‘'’`ʻ]?m|uzs/gi, '')
    .replace(/[\s\u00a0\u202f]/g, '')
    .replace(/[.,](?=\d{3}(?:\D|$))/g, '');
  const price = /^\d+$/.test(clean) ? Number(clean) : NaN;
  return price > 0 && price <= 1_000_000_000 ? price : null;
}
const plain = (text: string) =>
  text
    .toLowerCase()
    .replace(/[‘'’`ʻʼ]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();

/** Reads cells copied from Excel or Google Sheets, or CSV: material code or name first, price last. */
export function parsePriceTable(text: string, materials: Material[]): ParsedPrices {
  const known = new Map(materials.flatMap((m) => [[plain(m.id), m.id] as const, [plain(m.name), m.id] as const]));
  // Names can be shared by levels, and then only the code is exact enough.
  const names = materials.map((m) => plain(m.name));
  const { data } = Papa.parse<string[]>(text.trim(), { skipEmptyLines: 'greedy', delimitersToGuess: ['\t', ';', ',', '|'] });
  const rows: ParsedPrices['rows'] = [];
  const problems: string[] = [];
  data.forEach((cells, i) => {
    const values = cells.map((x) => x.trim());
    const label = values[0] ?? '';
    const last = values.at(-1) ?? '';
    const key = plain(label);
    const materialId = known.get(key);
    if (!materialId) {
      // The first line is usually a heading.
      if (i > 0 || parsePrice(last) !== null) problems.push(`${i + 1}-qator: “${label}” degan material yo‘q`);
      return;
    }
    if (key !== plain(materialId) && names.filter((n) => n === key).length > 1) {
      problems.push(`${i + 1}-qator: “${label}” bir nechta, kodini yozing`);
      return;
    }
    if (values.length < 2 || last === '') return;
    const price = parsePrice(last);
    if (price === null) problems.push(`${i + 1}-qator: “${last}” narx emas`);
    else rows.push({ materialId, price });
  });
  return { rows, problems };
}

/** The same table to fill in, tab separated so that it pastes into a spreadsheet as cells. */
export function priceTable(materials: Material[], priceOf: (materialId: string) => number | undefined): string {
  return [['kod', 'material', 'qadoq', 'narx'], ...materials.map((m) => [m.id, m.name, m.packName, String(priceOf(m.id) ?? '')])]
    .map((cells) => cells.join('\t'))
    .join('\n');
}
