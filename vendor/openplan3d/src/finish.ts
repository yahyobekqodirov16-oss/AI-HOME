/** Walls and floors as the customer chose them: the same photos of Poly Haven (CC0) that the drawing computer uses. */
import * as THREE from 'three';
import { catalogAssetUrl } from '$lib/utils/catalogAssetUrl';

export interface Finish {
  id: string;
  color: string;
  map?: string;
  /** Metres that one photo covers. */
  size?: number;
  /** The photo keeps its own colours; otherwise only its grain is taken. */
  own?: boolean;
}
let finishes: Finish[] = [];
let ready: () => void = () => undefined;
const photos = new Map<string, HTMLImageElement | null>();
const canvases = new Map<string, HTMLCanvasElement>();

export function setFinishes(list: Finish[], onReady: () => void): void {
  finishes = list;
  ready = onReady;
}
function painted({ id, map, color, own }: Finish): HTMLCanvasElement | null {
  const key = `${id}-${color}`;
  const done = canvases.get(key);
  if (done || !map) return done ?? null;
  const image = photos.get(map);
  if (image === undefined) {
    photos.set(map, null);
    const next = new Image();
    next.onload = () => {
      photos.set(map, next);
      ready();
    };
    next.src = catalogAssetUrl(`/textures/${map}.webp`);
  }
  if (!image) return null;
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [image.naturalWidth, image.naturalHeight];
  const context = canvas.getContext('2d')!;
  context.drawImage(image, 0, 0);
  if (!own) {
    const data = context.getImageData(0, 0, canvas.width, canvas.height);
    const p = data.data;
    let sum = 0;
    for (let i = 0; i < p.length; i += 4) sum += p[i]! + p[i + 1]! + p[i + 2]!;
    const mean = sum / (p.length / 4);
    const rgb = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
    for (let i = 0; i < p.length; i += 4) {
      const k = (p[i]! + p[i + 1]! + p[i + 2]!) / mean;
      for (let c = 0; c < 3; c++) p[i + c] = rgb[c]! * k;
    }
    context.putImageData(data, 0, 0);
  }
  canvases.set(key, canvas);
  return canvas;
}
/** `w` and `d`: how many centimetres one unit of the surface's own coordinates covers. */
function surface(finish: Finish, w: number, d: number): THREE.MeshStandardMaterial {
  const canvas = painted(finish);
  if (!canvas) return new THREE.MeshStandardMaterial({ color: finish.color, roughness: 0.9 });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;
  const size = (finish.size ?? 2) * 100;
  map.repeat.set(w / size, d / size);
  return new THREE.MeshStandardMaterial({ map, roughness: 0.75 });
}
export function floorFinish(id: string, w: number, d: number): THREE.MeshStandardMaterial | null {
  const finish = finishes.find((f) => f.id === id);
  return finish ? surface(finish, w, d) : null;
}
/** The program knows walls by their colour only, so a photo is found by it. */
export function wallFinish(color: string): THREE.MeshStandardMaterial | null {
  const finish = finishes.find((f) => f.map && f.id.startsWith('devor-') && f.color === color.toLowerCase());
  return finish ? surface(finish, 200, 200) : null;
}
