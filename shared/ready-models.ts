/**
 * Real furniture as finished 3D models, from the Amazon Berkeley Objects (Amazon.com, CC BY 4.0), see THIRD_PARTY.md.
 * The light copies for the phone are public/mebel3d/<id>.glb with a picture beside each; the drawing computer takes the
 * full ones from their source (render/get_assets.py). scripts/ready-models/ makes both the files and the list.
 */
import { READY_LIST } from './ready-list.js';
import type { PieceType } from './house-look.js';

export const TINTS = [
  { id: 'oq', name: 'Oq', color: '#f3f1ec' },
  { id: 'bej', name: 'Bej', color: '#cdb899' },
  { id: 'kulrang', name: 'Kulrang', color: '#8d9093' },
  { id: 'qora', name: 'Qora', color: '#2b2c2e' },
  { id: 'jigar', name: 'Jigarrang', color: '#7a4f31' },
  { id: 'kok', name: 'Ko‘k', color: '#48617a' },
  { id: 'yashil', name: 'Yashil', color: '#5f6f5b' },
  { id: 'qizil', name: 'Qizil va sariq', color: '#b2593a' },
] as const;
export type Tint = (typeof TINTS)[number]['id'];
export interface Ready {
  id: string;
  type: PieceType;
  /** Its number among its kind, what the customer sees. */
  n: number;
  /** Real sizes, millimetres. */
  w: number;
  d: number;
  h: number;
  tint: Tint;
}
const all = new Map<string, Ready>();
const kinds = new Map<string, Ready[]>();
for (const line of READY_LIST.split(' ')) {
  const [id, type, w, d, h, tint] = line.split('/');
  if (!id || !type) continue;
  const list = kinds.get(type) ?? [];
  const one: Ready = { id, type: type as PieceType, n: list.length + 1, w: Number(w), d: Number(d), h: Number(h), tint: tint as Tint };
  kinds.set(type, [...list, one]);
  all.set(id, one);
}
export const READY_COUNT = all.size;
export const readyOf = (id: string | undefined): Ready | undefined => (id ? all.get(id) : undefined);
export const readyIn = (type: string): readonly Ready[] => kinds.get(type) ?? [];
/** Folder of its full model on the drawing computer. */
export const readyAsset = (id: string) => `abo-${id}`;
