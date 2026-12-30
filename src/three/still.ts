/**
 * Pictures for the catalog. One picture is many renders of the same scene added together: the sun moves a little between
 * them and the light of the sky comes from every side, so shadows are soft and corners are dark as in a photograph.
 * It needs only what every phone can do, and it stops when the time for a picture is over.
 */
import {
  AdditiveBlending,
  AmbientLight,
  CanvasTexture,
  Color,
  DirectionalLight,
  HalfFloatType,
  Mesh,
  NeutralToneMapping,
  NoBlending,
  OrthographicCamera,
  PCFShadowMap,
  PMREMGenerator,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  Vector3,
  WebGLRenderTarget,
  WebGLRenderer,
  type Object3D,
  type Texture,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export interface Mark3D {
  text: string;
  from: Vector3;
  /** With an end it is a size line, without one a note at a point. */
  to?: Vector3;
}
export interface Shot {
  model: Object3D;
  /** What has to be in the picture. */
  frame: Vector3[];
  /** From the middle of the frame towards the camera. */
  way: [number, number, number];
  marks?: Mark3D[];
  background: Color | Texture;
  /** The low side of the picture may be cut closer when nothing is written there. */
  fill?: number;
  fov?: number;
}
/** Points spread evenly, good after any number of them. */
const spread = (i: number): [number, number] => [(0.5 + i * 0.7548776662466927) % 1, (0.5 + i * 0.5698402909980532) % 1];

const COPY = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
export class StillCamera {
  private readonly renderer = new WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
  private readonly one: WebGLRenderTarget;
  private readonly sum: WebGLRenderTarget;
  private readonly quad = new Mesh(new PlaneGeometry(2, 2));
  private readonly flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly stage = new Scene();
  private readonly light: Texture;
  private readonly canvas = document.createElement('canvas');
  private readonly add = new ShaderMaterial({
    uniforms: { map: { value: null } },
    vertexShader: COPY,
    fragmentShader: 'uniform sampler2D map; varying vec2 vUv; void main() { gl_FragColor = texture2D(map, vUv); }',
    blending: AdditiveBlending,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  private readonly show = new ShaderMaterial({
    uniforms: { map: { value: null }, share: { value: 1 } },
    vertexShader: COPY,
    fragmentShader:
      'uniform sampler2D map; uniform float share; varying vec2 vUv; void main() { gl_FragColor = vec4(texture2D(map, vUv).rgb * share, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
    blending: NoBlending,
    depthTest: false,
    depthWrite: false,
  });
  /** `time`: milliseconds for one picture. */
  constructor(
    readonly w: number,
    readonly h: number,
    private readonly time = 1500,
  ) {
    const { renderer } = this;
    renderer.setSize(w, h, false);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    renderer.toneMapping = NeutralToneMapping;
    renderer.toneMappingExposure = 0.94;
    const target = () => new WebGLRenderTarget(w, h, { type: HalfFloatType, samples: 0 });
    this.one = target();
    this.sum = target();
    this.stage.add(this.quad);
    this.quad.frustumCulled = false;
    const room = new PMREMGenerator(renderer);
    const environment = new RoomEnvironment();
    this.light = room.fromScene(environment, 0.04).texture;
    environment.dispose();
    room.dispose();
    [this.canvas.width, this.canvas.height] = [w, h];
  }

  /** Stands as near as the whole frame fits. */
  private aim(shot: Shot): { camera: PerspectiveCamera; middle: Vector3; reach: number; offset: [number, number] } {
    const { w, h } = this;
    const middle = shot.frame.reduce((a, p) => a.add(p), new Vector3()).multiplyScalar(1 / shot.frame.length);
    const reach = Math.max(...shot.frame.map((p) => p.distanceTo(middle)));
    const camera = new PerspectiveCamera(shot.fov ?? 30, w / h, reach * 0.05, reach * 400);
    const toward = new Vector3(...shot.way).normalize();
    const fill = shot.fill ?? 0.9;
    let offset: [number, number] = [0, 0];
    const stand = (away: number) => {
      camera.clearViewOffset();
      camera.position.copy(middle).addScaledVector(toward, away);
      camera.lookAt(middle);
      camera.updateMatrixWorld();
      const seen = shot.frame.map((p) => p.clone().project(camera));
      const [xs, ys] = [seen.map((q) => q.x), seen.map((q) => q.y)];
      const [left, right, low, high] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      offset = [((left + right) / 4) * w, (-(low + high) / 4 - 0.02) * h];
      return right - left < 2 * fill && high - low < 1.9 * fill;
    };
    let away = reach;
    while (!stand(away) && away < reach * 12) away *= 1.03;
    return { camera, middle, reach, offset };
  }

  private pass(material: ShaderMaterial, map: Texture, to: WebGLRenderTarget | null): void {
    if (material.uniforms.map) material.uniforms.map.value = map;
    this.quad.material = material;
    this.renderer.setRenderTarget(to);
    this.renderer.render(this.stage, this.flat);
  }

  /** The finished picture without its numbers. */
  async take(shot: Shot): Promise<{ canvas: HTMLCanvasElement; place: (p: Vector3) => [number, number] }> {
    const { renderer, w, h } = this;
    const { camera, middle, reach, offset } = this.aim(shot);
    const scene = new Scene();
    scene.background = shot.background;
    scene.environment = this.light;
    scene.environmentIntensity = 0.22;
    // What bounces from the ground and the walls into the deepest corners.
    scene.add(shot.model, new AmbientLight('#ffffff', 0.35));
    const lamp = (color: string, size: number) => {
      const light = new DirectionalLight(color, 0);
      light.castShadow = true;
      light.shadow.mapSize.set(size, size);
      light.shadow.bias = -0.0004;
      light.shadow.normalBias = reach * 0.0018;
      Object.assign(light.shadow.camera, { left: -reach * 1.5, right: reach * 1.5, top: reach * 1.5, bottom: -reach * 1.5, near: reach * 0.1, far: reach * 9 });
      light.target.position.copy(middle);
      scene.add(light, light.target);
      return light;
    };
    const [sun, sky] = [lamp('#fff7ea', 2048), lamp('#e9f1ff', 1024)];
    const side = new Vector3().crossVectors(new Vector3(0, 1, 0), new Vector3(shot.way[0], 0, shot.way[2])).normalize();
    // Over the left shoulder of the one who looks: the front is lit and its shadow is seen.
    const noon = new Vector3(shot.way[0], 0, shot.way[2]).normalize().multiplyScalar(0.55).addScaledVector(side, -0.75).add(new Vector3(0, 1.15, 0)).normalize();
    renderer.setClearColor('#000', 1);
    renderer.setRenderTarget(this.sum);
    renderer.clear();
    const began = performance.now();
    let count = 0;
    try {
      for (; count < 64 && (count < 12 || performance.now() - began < this.time); count++) {
        const [a, b] = spread(count);
        const [turn, around] = [Math.sqrt(a) * 0.045, b * 2 * Math.PI];
        const direction = noon.clone().add(new Vector3(Math.cos(around) * turn, 0, Math.sin(around) * turn)).normalize();
        sun.position.copy(middle).addScaledVector(direction, reach * 4);
        sun.intensity = 2.7;
        // The whole sky, more often from above.
        const high = 0.12 + 0.88 * a;
        const flat = Math.sqrt(1 - high * high);
        sky.position.copy(middle).add(new Vector3(Math.cos(around) * flat, high, Math.sin(around) * flat).multiplyScalar(reach * 4));
        sky.intensity = 2.6;
        // Half a pixel to and fro: edges become smooth.
        const [jx, jy] = spread(count + 500);
        camera.setViewOffset(w, h, offset[0] + jx - 0.5, offset[1] + jy - 0.5, w, h);
        renderer.setRenderTarget(this.one);
        renderer.autoClear = true;
        renderer.render(scene, camera);
        renderer.autoClear = false;
        this.pass(this.add, this.one.texture, this.sum);
        // The phone stays able to answer a touch.
        if (count % 8 === 7) await new Promise((resolve) => setTimeout(resolve, 0));
      }
      if (this.show.uniforms.share) this.show.uniforms.share.value = 1 / count;
      this.pass(this.show, this.sum.texture, null);
      (this.canvas.getContext('2d') as CanvasRenderingContext2D).drawImage(renderer.domElement, 0, 0);
    } finally {
      renderer.autoClear = true;
      renderer.setRenderTarget(null);
      sun.shadow.map?.dispose();
      sky.shadow.map?.dispose();
    }
    camera.setViewOffset(w, h, offset[0], offset[1], w, h);
    return {
      canvas: this.canvas,
      place: (p) => {
        const q = p.clone().project(camera);
        return [((q.x + 1) / 2) * w, ((1 - q.y) / 2) * h];
      },
    };
  }
  async jpeg(shot: Shot, quality = 0.84): Promise<string> {
    const { canvas, place } = await this.take(shot);
    writeMarks(canvas.getContext('2d') as CanvasRenderingContext2D, shot.marks ?? [], place, this.w, this.h);
    return canvas.toDataURL('image/jpeg', quality);
  }
  close(): void {
    for (const x of [this.one, this.sum, this.add, this.show, this.light, this.quad.geometry]) x.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}

/** A clear day, lighter towards the ground. */
export function skyBackground(): CanvasTexture {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [4, 256];
  const c = canvas.getContext('2d') as CanvasRenderingContext2D;
  const fade = c.createLinearGradient(0, 0, 0, 256);
  for (const [at, color] of [[0, '#8fb6d8'], [0.55, '#c9dcea'], [1, '#eef0ea']] as const) fade.addColorStop(at, color);
  c.fillStyle = fade;
  c.fillRect(0, 0, 4, 256);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** Numbers are written over the finished picture, so that they stay sharp. */
function writeMarks(c: CanvasRenderingContext2D, marks: Mark3D[], place: (p: Vector3) => [number, number], w: number, h: number): void {
  const size = Math.round(w * 0.0165);
  c.font = `600 ${size}px "Noto Sans", "Segoe UI", Roboto, sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineWidth = size / 8;
  c.strokeStyle = c.fillStyle = '#111';
  const taken: [number, number, number, number][] = [];
  const labels: [string, number, number, number, number][] = [];
  for (const mark of marks) {
    const [ax, ay] = place(mark.from);
    const wide = c.measureText(mark.text).width + size * 0.9;
    const high = size * 1.55;
    let [x, y] = [ax, ay - size * 3];
    if (mark.to) {
      const [bx, by] = place(mark.to);
      c.beginPath();
      c.moveTo(ax, ay);
      c.lineTo(bx, by);
      c.stroke();
      for (const [px, py] of [[ax, ay], [bx, by]] as const) {
        c.beginPath();
        c.moveTo(px - size * 0.4, py + size * 0.4);
        c.lineTo(px + size * 0.4, py - size * 0.4);
        c.stroke();
      }
      [x, y] = [(ax + bx) / 2, (ay + by) / 2];
    }
    const [sx, sy] = [x, y];
    const fits = () => {
      x = Math.min(w - wide / 2 - 4, Math.max(wide / 2 + 4, x));
      y = Math.min(h - high / 2 - 4, Math.max(high / 2 + 4, y));
      return taken.every(([l, t, r, u]) => x + wide / 2 < l || x - wide / 2 > r || y + high / 2 < t || y - high / 2 > u);
    };
    // Up and down in turns until it covers no other number.
    for (let i = 1; !fits() && i < 40; i++) [x, y] = [sx, sy + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * size * 0.8];
    if (!mark.to || Math.abs(y - sy) > size) {
      c.beginPath();
      c.moveTo(mark.to ? sx : ax, mark.to ? sy : ay);
      c.lineTo(x, y);
      c.stroke();
    }
    if (!mark.to) {
      c.beginPath();
      c.arc(ax, ay, size * 0.28, 0, 7);
      c.fill();
    }
    taken.push([x - wide / 2 - 3, y - high / 2 - 3, x + wide / 2 + 3, y + high / 2 + 3]);
    labels.push([mark.text, x, y, wide, high]);
  }
  for (const [words, x, y, wide, high] of labels) {
    c.fillStyle = '#fff';
    c.fillRect(x - wide / 2, y - high / 2, wide, high);
    c.lineWidth = 1;
    c.strokeRect(x - wide / 2, y - high / 2, wide, high);
    c.fillStyle = '#111';
    c.fillText(words, x, y + size * 0.05);
  }
}
