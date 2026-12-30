/** The 3D viewer of the house (vendor/openplan3d/src/viewer.ts). It has the same address, so it is called directly. */
import type { House } from '../../shared/house-maker.js';
import { openPlan } from '../../shared/open-plan.js';

export type Way = 'orbit' | 'top' | 'walk';
export type Part = 'wall' | 'floor' | 'door' | 'window' | 'furniture';
export interface HouseViewer {
  open(project: unknown, level: number): void;
  view(way: Way): void;
  /** Centimetres on the plan; null: the whole storey. */
  focus(area: { x: number; y: number; w: number; d: number; h?: number } | null): void;
  /** A frame with a name round one thing. */
  select(id: string | null, name?: string): void;
  zoom(times: number): void;
  /** One full turn. */
  spin(): void;
  picture(): string;
  onTap: ((x: number, y: number, part: Part, id?: string) => void) | null;
  onMove: ((id: string, x: number, y: number) => void) | null;
}
/** A phone with little memory or few cores gets the 3D without shadows, so that it turns smoothly. */
export const lightPhone = (): boolean =>
  ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 3 || (navigator.hardwareConcurrency || 8) <= 4;
export const viewerUrl = (): string =>
  `${import.meta.env.BASE_URL}uy-3d/index.html?${lightPhone() ? 'yengil&' : ''}${document.documentElement.dataset.theme === 'dark' ? 'tungi' : ''}`;
export const showHouse = (viewer: HouseViewer, house: House, level: number) => viewer.open(openPlan(house), level);
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function waitForViewer(frame: HTMLIFrameElement, stopped = () => false): Promise<HouseViewer> {
  for (const began = Date.now(); Date.now() - began < 30_000 && !stopped(); await pause(150)) {
    const viewer = (frame.contentWindow as { aiHomeViewer?: HouseViewer } | null)?.aiHomeViewer;
    if (viewer) return viewer;
  }
  throw new Error('The 3D viewer did not start');
}
