/** Sky, sun and grass for every outdoor view: soft light from all sides, and glass that has something to reflect. */
import { ACESFilmicToneMapping, BackSide, CanvasTexture, Color, Fog, Mesh, MeshBasicMaterial, MeshStandardMaterial, PMREMGenerator, RepeatWrapping, SRGBColorSpace, Scene, SphereGeometry, type Texture, type WebGLRenderer } from 'three';

const HORIZON = '#e6eef0';
function skyTexture(): Texture {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [512, 512];
  const c = canvas.getContext('2d') as CanvasRenderingContext2D;
  const sky = c.createLinearGradient(0, 0, 0, 512);
  // The horizon is in the middle of the picture; below it the ground throws its light back.
  for (const [at, color] of [[0, '#5f97c9'], [0.3, '#9cc3df'], [0.46, '#dbe8ee'], [0.5, HORIZON], [0.52, '#b9bfa4'], [1, '#8a9170']] as const) sky.addColorStop(at, color);
  c.fillStyle = sky;
  c.fillRect(0, 0, 512, 512);
  // Thin clouds, the same every time.
  let seed = 5;
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 26; i++) {
    const [x, y, r] = [next() * 512, 130 + next() * 90, 16 + next() * 40];
    for (const dx of [-512, 0, 512]) {
      const puff = c.createRadialGradient(0, 0, 0, 0, 0, r);
      puff.addColorStop(0, 'rgba(255,255,255,.32)');
      puff.addColorStop(1, 'rgba(255,255,255,0)');
      c.save();
      c.translate(x + dx, y);
      c.scale(2.4, 0.42);
      c.fillStyle = puff;
      c.fillRect(-r, -r, 2 * r, 2 * r);
      c.restore();
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}
/** Grass seen from a few metres: blades run together into light and dark spots. */
export function grassTexture(): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const c = canvas.getContext('2d') as CanvasRenderingContext2D;
  c.fillStyle = '#e9ecd9';
  c.fillRect(0, 0, 256, 256);
  let seed = 9;
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 5200; i++) {
    const [x, y] = [next() * 256, next() * 256];
    c.strokeStyle = next() > 0.5 ? `rgba(70,95,30,${0.08 + next() * 0.22})` : `rgba(255,255,220,${0.05 + next() * 0.25})`;
    c.lineWidth = 0.6 + next();
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + next() * 4 - 2, y - 2 - next() * 5);
    c.stroke();
  }
  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** `far`: metres to where the ground melts into the sky. */
export function daylight(renderer: WebGLRenderer, scene: Scene, far: number): () => void {
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  const sky = skyTexture();
  const dome = new Mesh(new SphereGeometry(far * 6, 32, 16), new MeshBasicMaterial({ map: sky, side: BackSide, fog: false, toneMapped: false, depthWrite: false }));
  scene.add(dome);
  scene.background = new Color(HORIZON);
  scene.fog = new Fog(HORIZON, far * 0.9, far * 4);
  const maker = new PMREMGenerator(renderer);
  const small = new Scene();
  small.add(new Mesh(new SphereGeometry(10, 32, 16), new MeshBasicMaterial({ map: sky, side: BackSide, toneMapped: false })));
  const light = maker.fromScene(small, 0, 0.1, 100);
  scene.environment = light.texture;
  scene.environmentIntensity = 0.75;
  maker.dispose();
  return () => {
    light.dispose();
    sky.dispose();
  };
}
/** Window glass: dark behind, the sky on top. */
export const glass = () => new MeshStandardMaterial({ color: '#6f93a6', roughness: 0.06, metalness: 0.5, envMapIntensity: 1.7 });
