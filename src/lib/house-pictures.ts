/** The 3D viewer of the house (vendor/floorcery/src/aihome.ts). */
import { editorProject, type House } from '../../shared/house-maker.js';

export interface HouseViewer {
  view(way: 'orbit' | 'top' | 'walk'): void;
  level(id: string): void;
  picture(level: string): Promise<string>;
  roomPicture(room: string): Promise<string>;
}
declare global {
  interface Window {
    aiHomeHouse?: unknown;
  }
}
export const VIEWER_URL = `${import.meta.env.BASE_URL}uy-rejasi/index.html?korish`;
/** A phone with little memory or few cores gets the 3D without shadows, so that it turns smoothly. */
export const lightPhone = (): boolean =>
  ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 3 || (navigator.hardwareConcurrency || 8) <= 4;
export const levelId = (index: number) => `qavat-${index + 1}`;
export function prepareViewer(house: House): void {
  window.aiHomeHouse = editorProject(house);
}
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function waitForViewer(frame: HTMLIFrameElement, stopped = () => false): Promise<HouseViewer> {
  for (const began = Date.now(); Date.now() - began < 30_000 && !stopped(); await pause(200)) {
    const viewer = (frame.contentWindow as { aiHomeViewer?: HouseViewer } | null)?.aiHomeViewer;
    if (viewer) return viewer;
  }
  throw new Error('The 3D viewer did not start');
}
