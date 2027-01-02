import { useSyncExternalStore } from 'react';
import type { HouseCatalogInput } from '../../shared/domain.js';
import { api } from '../api/client.js';

/** A PDF that can be read in the app. */
export type PdfSource =
  | { kind: 'chizma'; name: string; wanted: HouseCatalogInput }
  | { kind: 'buyurtma'; name: string; id: string }
  | { kind: 'hammom'; name: string; id: string };

let open: PdfSource | null = null;
const listeners = new Set<() => void>();
export function openPdf(source: PdfSource | null): void {
  open = source;
  listeners.forEach((f) => f());
}
export const useOpenPdf = (): PdfSource | null =>
  useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => listeners.delete(f);
    },
    () => open,
  );

/** The last one read: opening it again costs nothing. */
let last: { key: string; file: Blob } | null = null;
export async function loadPdf(source: PdfSource): Promise<Blob> {
  // A bathroom catalog can have been changed since under the same number.
  const key = source.kind === 'hammom' ? '' : JSON.stringify(source);
  if (key && last?.key === key) return last.file;
  const file = await (source.kind === 'chizma' ? api.drawingsFile(source.wanted) : source.kind === 'buyurtma' ? api.orderFile(source.id) : api.projectFile(source.id));
  last = { key, file };
  return file;
}
/** Telegram's own copy, for sending on and keeping. */
export const sendToBot = (source: PdfSource): Promise<void> | null =>
  source.kind === 'chizma' ? api.sendDrawings(source.wanted) : source.kind === 'hammom' ? api.sendPdf(source.id) : null;
