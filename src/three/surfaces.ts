/** Materials that look like themselves: brick in its real size, plaster, concrete and earth with their grain, and the CC0 photos of Poly Haven for floors. */
import { CanvasTexture, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, Texture, type BufferGeometry, type Vector3 } from 'three';

/** The server has no canvas: there the name is enough, the catalog program puts a photo in its place. */
const canvasTexture = (name: string, size: number, paint: (c: CanvasRenderingContext2D) => void): Texture => {
  if (typeof document === 'undefined') return Object.assign(new Texture(), { name });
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
export const brickTexture = (): Texture =>
  canvasTexture('brick', 256, (c) => {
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
export const grainTexture = (strength: number, spots: number, large: number, seed: number): Texture =>
  canvasTexture(large > 2 ? 'rough' : 'fine', 256, (c) => {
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

/** Name of the photo and the metres it covers. */
const PHOTO = { laminate: ['laminate_floor_02', 1.6] } as const;
export type Photo = keyof typeof PHOTO;
export const photoSize = (name: Photo): number => PHOTO[name][1];
export const matte = (color: string, map?: Texture, roughness = 0.9): MeshStandardMaterial => new MeshStandardMaterial({ color, roughness, ...(map && { map }) });
/** Light grain that runs up the picture; it is multiplied by the colour of the wood. */
export const woodTexture = (): Texture =>
  canvasTexture('wood', 256, (c) => {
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
export const roofTexture = (): Texture =>
  canvasTexture('roof', 256, (c) => {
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

/** One picture for every view of the page: a house that changes under the finger must not paint its bricks again. */
const kept = new Map<string, Texture>();
const keep = (name: string, make: () => Texture): Texture => {
  const known = kept.get(name);
  if (known) return known;
  const made = make();
  made.userData.kept = true;
  kept.set(name, made);
  return made;
};
const grey = (v: number) => `rgb(${v},${v},${v})`;
/** Light pictures of a wall finish, to be multiplied by its colour, and the metres one of them covers. */
export function wallPicture(finish: 'boyoq' | 'gisht' | 'tosh' | 'yogoch', own: boolean): { map: Texture; wide: number; high: number } {
  if (finish === 'gisht' && own) return { map: keep('brick', brickTexture), wide: 0.52, high: 0.3 };
  if (finish === 'gisht')
    return {
      wide: 0.52,
      high: 0.3,
      map: keep('brick-light', () =>
        canvasTexture('brick', 256, (c) => {
          c.fillStyle = '#ffffff';
          c.fillRect(0, 0, 256, 256);
          const shades = [226, 212, 233, 219];
          for (let row = 0; row < 4; row++)
            for (let i = -1; i < 2; i++) {
              c.fillStyle = grey(shades[(row * 3 + i + 4) % 4]!);
              c.fillRect(i * 128 + (row % 2 ? 64 : 0) + 3, row * 64 + 5, 123, 56);
            }
        }),
      ),
    };
  if (finish === 'tosh')
    return {
      wide: 1.2,
      high: 1.2,
      map: keep('stone', () =>
        canvasTexture('stone', 512, (c) => {
          const next = random(21);
          for (let row = 0; row < 2; row++)
            for (let i = -1; i < 2; i++) {
              const x = i * 256 + (row ? 128 : 0);
              c.fillStyle = grey(236 + Math.round(((row * 2 + i + 3) % 3) * 8));
              c.fillRect(x, row * 256, 256, 256);
            }
          for (let k = 0; k < 420; k++) {
            c.fillStyle = `rgba(90,60,30,${(0.02 + next() * 0.07).toFixed(3)})`;
            c.fillRect(next() * 480, next() * 510, 10 + next() * 60, 1 + next() * 2);
          }
          c.fillStyle = 'rgba(60,45,30,.45)';
          for (const y of [0, 256]) c.fillRect(0, y, 512, 4);
          c.fillRect(0, 0, 4, 256);
          c.fillRect(256, 0, 4, 256);
          c.fillRect(128, 256, 4, 256);
          c.fillRect(384, 256, 4, 256);
        }),
      ),
    };
  if (finish === 'yogoch')
    return {
      wide: 0.6,
      high: 2.4,
      map: keep('planks', () =>
        canvasTexture('planks', 256, (c) => {
          const next = random(5);
          [244, 226, 250, 234].forEach((v, i) => {
            c.fillStyle = grey(v);
            c.fillRect(i * 64, 0, 64, 256);
            for (let k = 0; k < 16; k++) {
              c.fillStyle = `rgba(60,30,10,${(0.03 + next() * 0.09).toFixed(3)})`;
              c.fillRect(i * 64 + 4 + next() * 54, 0, 0.6 + next() * 1.6, 256);
            }
            c.fillStyle = 'rgba(0,0,0,.55)';
            c.fillRect(i * 64, 0, 4, 256);
          });
        }),
      ),
    };
  return { map: keep('fine', () => grainTexture(0.07, 2600, 1.1, 3)), wide: 1.6, high: 1.6 };
}
/** What a roof is covered with, light, to be multiplied by its colour; one picture covers `wide` along the eave and `high` up the slope. */
export function coverPicture(cover: 'cherepitsa' | 'profnastil' | 'falts' | 'sopol' | 'bitum' | 'shifer'): { map: Texture; wide: number; high: number } {
  const columns = (c: CanvasRenderingContext2D, light: (t: number) => number) => {
    for (let x = 0; x < 256; x++) {
      c.fillStyle = grey(Math.round(light(x / 256)));
      c.fillRect(x, 0, 1, 256);
    }
  };
  const rows = (c: CanvasRenderingContext2D, n: number) => {
    for (let row = 0; row < n; row++) {
      c.fillStyle = 'rgba(0,0,0,.4)';
      c.fillRect(0, (row * 256) / n, 256, 4);
      c.fillStyle = 'rgba(255,255,255,.25)';
      c.fillRect(0, (row * 256) / n + 4, 256, 5);
    }
  };
  if (cover === 'profnastil') return { wide: 1, high: 1, map: keep(cover, () => canvasTexture('roof', 256, (c) => columns(c, (t) => { const k = (t * 5) % 1; return k < 0.5 ? 250 : k < 0.6 ? 150 : k < 0.9 ? 205 : 235; }))) };
  if (cover === 'falts') return { wide: 1.06, high: 1.06, map: keep(cover, () => canvasTexture('roof', 256, (c) => columns(c, (t) => { const k = (t * 2) % 1; return k < 0.02 ? 255 : k < 0.055 ? 105 : 232; }))) };
  if (cover === 'shifer') return { wide: 1.05, high: 1.6, map: keep(cover, () => canvasTexture('roof', 256, (c) => { columns(c, (t) => 214 + 40 * Math.cos(t * 7 * 2 * Math.PI)); rows(c, 1); })) };
  if (cover === 'sopol')
    return {
      wide: 0.9,
      high: 1.02,
      map: keep(cover, () =>
        canvasTexture('roof', 256, (c) => {
          c.fillStyle = grey(200);
          c.fillRect(0, 0, 256, 256);
          const next = random(9);
          for (let row = 0; row < 3; row++)
            for (let i = 0; i < 4; i++) {
              const [x, y, h] = [i * 64, (row * 256) / 3, 256 / 3];
              const tone = 215 + next() * 40;
              for (let k = 0; k < 64; k++) {
                c.fillStyle = grey(Math.round(tone * (0.68 + 0.32 * Math.sin((k / 63) * Math.PI))));
                c.fillRect(x + k, y, 1, h);
              }
              c.fillStyle = 'rgba(0,0,0,.45)';
              c.fillRect(x, y, 64, 6);
            }
        }),
      ),
    };
  if (cover === 'bitum')
    return {
      wide: 1,
      high: 0.85,
      map: keep(cover, () =>
        canvasTexture('roof', 256, (c) => {
          const next = random(13);
          for (let row = 0; row < 4; row++)
            for (let i = -1; i < 6; i++) {
              c.fillStyle = grey(Math.round(190 + next() * 60));
              c.fillRect(i * 51.2 + (row % 2 ? 25.6 : 0), row * 64, 49, 61);
            }
          for (let k = 0; k < 2600; k++) {
            c.fillStyle = next() > 0.5 ? 'rgba(0,0,0,.16)' : 'rgba(255,255,255,.2)';
            c.fillRect(next() * 256, next() * 256, 1.4, 1.4);
          }
        }),
      ),
    };
  return { wide: 1, high: 1.05, map: keep('cherepitsa', roofTexture) };
}
