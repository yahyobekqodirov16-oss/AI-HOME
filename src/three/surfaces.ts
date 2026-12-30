/** Materials that look like themselves: brick in its real size, plaster, concrete and earth with their grain, and the CC0 photos of Poly Haven for floors. */
import { CanvasTexture, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, TextureLoader, type BufferGeometry, type Texture, type Vector3 } from 'three';

const canvasTexture = (size: number, paint: (c: CanvasRenderingContext2D) => void): CanvasTexture => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  paint(canvas.getContext('2d') as CanvasRenderingContext2D);
  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
};
/** The same grain every time, so that two catalogs of one house are alike. */
function random(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a * 1664525 + 1013904223) % 4294967296;
    return a / 4294967296;
  };
}
/** Rows of 65 mm bricks with 10 mm joints; one picture covers 0.52 × 0.3 m of a wall. */
export const brickTexture = (): CanvasTexture =>
  canvasTexture(256, (c) => {
    c.fillStyle = '#d3cabd';
    c.fillRect(0, 0, 256, 256);
    const next = random(7);
    const shades = ['#b9694a', '#ad6041', '#c07556', '#b36a4c'];
    for (let row = 0; row < 4; row++)
      for (let i = -1; i < 2; i++) {
        const [x, y] = [i * 128 + (row % 2 ? 64 : 0) + 3, row * 64 + 5];
        c.fillStyle = shades[(row * 3 + i + 4) % 4] as string;
        c.fillRect(x, y, 123, 56);
        // The two halves of a brick that crosses the edge must match, so the grain goes only on whole ones.
        if (x < 0 || x > 133) continue;
        for (let k = 0; k < 40; k++) {
          c.fillStyle = next() > 0.5 ? 'rgba(255,235,220,.10)' : 'rgba(60,20,10,.12)';
          c.fillRect(x + 4 + next() * 108, y + 3 + next() * 46, 3 + next() * 5, 2 + next() * 3);
        }
      }
  });
/** White with grain: it is multiplied by the colour of the material. */
export const grainTexture = (strength: number, spots: number, large: number, seed: number): CanvasTexture =>
  canvasTexture(256, (c) => {
    c.fillStyle = '#fff';
    c.fillRect(0, 0, 256, 256);
    const next = random(seed);
    for (let k = 0; k < spots; k++) {
      const [x, y, r] = [next() * 256, next() * 256, 0.6 + next() * large];
      c.fillStyle = next() > 0.35 ? `rgba(0,0,0,${(strength * next()).toFixed(3)})` : `rgba(255,255,255,${(strength * 2 * next()).toFixed(3)})`;
      for (const dx of [-256, 0, 256])
        for (const dy of [-256, 0, 256]) {
          if (x + dx + r < 0 || x + dx - r > 256 || y + dy + r < 0 || y + dy - r > 256) continue;
          c.beginPath();
          c.arc(x + dx, y + dy, r, 0, 7);
          c.fill();
        }
    }
  });

/** Lays a picture on a box in its real size: `wide` × `high` metres for one repeat. */
export function realSize(geometry: BufferGeometry, at: Vector3, wide: number, high = wide, base = 0): void {
  const { position, normal, uv } = geometry.attributes;
  if (!position || !normal || !uv) return;
  for (let i = 0; i < position.count; i++) {
    const side = Math.abs(normal.getX(i)) > 0.5;
    const flat = Math.abs(normal.getY(i)) > 0.5;
    const along = side ? position.getZ(i) + at.z : position.getX(i) + at.x;
    const up = flat ? position.getZ(i) + at.z : position.getY(i) + at.y - base;
    uv.setXY(i, along / wide, up / high);
  }
}

const PHOTOS = `${import.meta.env.BASE_URL}uy-rejasi/catalog/materials/`;
/** Name of the photo and the metres it covers. */
const PHOTO = { laminate: ['laminate_floor_02', 1.6] } as const;
export type Photo = keyof typeof PHOTO;
export const photoSize = (name: Photo): number => PHOTO[name][1];
/** A photo that did not load is not a reason to have no picture: the colour alone stays. */
export async function loadPhotos(names: Photo[]): Promise<Partial<Record<Photo, Texture>>> {
  const loader = new TextureLoader();
  const list = await Promise.all(
    names.map(async (name) => {
      const texture = await loader.loadAsync(`${PHOTOS}${PHOTO[name][0]}_diff.jpg`).catch(() => null);
      if (!texture) return [];
      texture.wrapS = texture.wrapT = RepeatWrapping;
      texture.colorSpace = SRGBColorSpace;
      texture.anisotropy = 8;
      return [[name, texture] as const];
    }),
  );
  return Object.fromEntries(list.flat());
}
export const matte = (color: string, map?: Texture, roughness = 0.9): MeshStandardMaterial => new MeshStandardMaterial({ color, roughness, ...(map && { map }) });
/** Light grain that runs up the picture; it is multiplied by the colour of the wood. */
export const woodTexture = (): CanvasTexture =>
  canvasTexture(256, (c) => {
    c.fillStyle = '#fff';
    c.fillRect(0, 0, 256, 256);
    const next = random(11);
    for (let k = 0; k < 150; k++) {
      const [x, wave, w] = [next() * 256, next() * 3, 0.4 + next() * 2.2];
      c.strokeStyle = `rgba(70,35,10,${(0.04 + next() * 0.14).toFixed(3)})`;
      c.lineWidth = w;
      c.beginPath();
      // Whole waves, so that the ends meet.
      for (let y = 0; y <= 256; y += 8) c.lineTo(x + Math.sin((y / 256) * 2 * Math.PI) * wave, y);
      c.stroke();
    }
  });
/** Metal tiles: waves of 0.2 m and rows of 0.35 m; one picture covers 1 × 1.05 m. White, for the colour of the roof. */
export const roofTexture = (): CanvasTexture =>
  canvasTexture(256, (c) => {
    for (let x = 0; x < 256; x++) {
      const light = 206 + Math.round(48 * Math.cos((x / 256) * 5 * 2 * Math.PI));
      c.fillStyle = `rgb(${light},${light},${light})`;
      c.fillRect(x, 0, 1, 256);
    }
    for (let row = 0; row < 3; row++) {
      c.fillStyle = 'rgba(0,0,0,.4)';
      c.fillRect(0, (row * 256) / 3, 256, 4);
      c.fillStyle = 'rgba(255,255,255,.25)';
      c.fillRect(0, (row * 256) / 3 + 4, 256, 5);
    }
  });
