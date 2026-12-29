/** The 3D viewer of the house (vendor/floorcery/src/aihome.ts) and the pictures it makes for the catalog. */
import { editorProject, type House } from '../../shared/house-maker.js';

export interface HouseViewer {
  view(way: 'orbit' | 'top' | 'walk'): void;
  level(id: string): void;
  picture(level: string): Promise<string>;
}
declare global {
  interface Window {
    aiHomeHouse?: unknown;
  }
}
export const VIEWER_URL = `${import.meta.env.BASE_URL}uy-rejasi/index.html?korish`;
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
/** Smaller than the PNG that comes out of the viewer: it is sent over a phone's internet. */
async function jpeg(png: string): Promise<string> {
  const image = new Image();
  image.src = png;
  await image.decode();
  const canvas = document.createElement('canvas');
  const k = Math.min(1, 1500 / image.width);
  [canvas.width, canvas.height] = [Math.round(image.width * k), Math.round(image.height * k)];
  canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.85);
}
/** Every storey from above with room names and sizes. The frame is on the page but not seen, or browsers would not draw it. */
export async function insidePictures(house: House): Promise<string[]> {
  prepareViewer(house);
  const frame = document.createElement('iframe');
  Object.assign(frame.style, {
    position: 'fixed',
    left: '0',
    top: '0',
    width: '1120px',
    height: '640px',
    border: '0',
    opacity: '0.01',
    zIndex: '-1',
    pointerEvents: 'none',
  });
  frame.src = VIEWER_URL;
  frame.tabIndex = -1;
  frame.setAttribute('aria-hidden', 'true');
  document.body.append(frame);
  try {
    const viewer = await waitForViewer(frame);
    const pictures: string[] = [];
    for (let i = 0; i < house.floors.length; i++) pictures.push(await jpeg(await viewer.picture(levelId(i))));
    return pictures;
  } finally {
    frame.remove();
  }
}
