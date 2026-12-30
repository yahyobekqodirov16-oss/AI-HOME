/** Every part of the house alone in 3D: windows, doors, stairs, floors and the wall, made from the sizes in shared/house-details.ts. */
import { BoxGeometry, Color, ExtrudeGeometry, Group, Mesh, MeshStandardMaterial, PlaneGeometry, Shape, Vector3, type Material, type Texture } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { FRONT_LOOK } from '../../shared/drawing.js';
import { LAYER_INK } from '../../shared/detail-drawings.js';
import { DOOR, ENTRY, FRAME, RAIL_STEP, details, doorParts, sashes, windowParts, type Detail, type LayerLook } from '../../shared/house-details.js';
import { ENTRY_STEPS, FLIGHT, RISE, STAIR, type House } from '../../shared/house-maker.js';
import { formatNumber } from '../../shared/format.js';
import { StillCamera, type Mark3D, type Shot } from './still.js';
import { brickTexture, grainTexture, loadPhotos, matte, photoSize, realSize, woodTexture, type Photo } from './surfaces.js';

const m = (mm: number) => mm / 1000;
const v = (x: number, up: number, z: number) => new Vector3(m(x), m(up), m(z));
type Maps = Partial<Record<Photo, Texture>> & Record<'brick' | 'fine' | 'rough' | 'grain', Texture>;
type Paint = { material: Material; size?: number | [number, number] };

/** One part on the table: millimetres, x to the right, up from the ground, z towards the one who looks. */
class Part {
  readonly group = new Group();
  readonly marks: Mark3D[] = [];
  readonly frame: Vector3[] = [];
  constructor(readonly maps: Maps) {}
  box(x: number, up: number, z: number, w: number, h: number, d: number, paint: Paint, round = 0, to: Group = this.group): Mesh {
    const r = Math.min(m(round), m(Math.min(w, h, d)) * 0.45);
    const geometry = round ? new RoundedBoxGeometry(m(w), m(h), m(d), 2, r) : new BoxGeometry(m(w), m(h), m(d));
    const mesh = new Mesh(geometry, paint.material);
    mesh.position.copy(v(x + w / 2, up + h / 2, z + d / 2));
    if (paint.size) realSize(geometry, mesh.position, ...(typeof paint.size === 'number' ? ([paint.size, paint.size] as const) : paint.size));
    mesh.castShadow = mesh.receiveShadow = true;
    to.add(mesh);
    return mesh;
  }
  /** A side view pulled out in width: `points` are [along, up], it goes along z from `z`. */
  pulled(points: [number, number][], z: number, wide: number, paint: Paint): void {
    const shape = new Shape();
    points.forEach(([x, up], i) => (i ? shape.lineTo(m(x), m(up)) : shape.moveTo(m(x), m(up))));
    const mesh = new Mesh(new ExtrudeGeometry(shape, { depth: m(wide), bevelEnabled: false }), paint.material);
    mesh.position.z = m(z);
    mesh.castShadow = mesh.receiveShadow = true;
    this.group.add(mesh);
  }
  size(text: string, from: Vector3, to: Vector3): void {
    this.marks.push({ text, from, to });
    this.frame.push(from, to);
  }
  note(text: string, from: Vector3): void {
    this.marks.push({ text, from });
  }
  see(...points: Vector3[]): void {
    this.frame.push(...points);
  }
}
const plastic = (): Paint => ({ material: new MeshStandardMaterial({ color: '#f4f4f1', roughness: 0.35 }) });
const metal = (color = '#a9adb1', roughness = 0.3): Paint => ({ material: new MeshStandardMaterial({ color, roughness, metalness: 0.85 }) });
const dark: () => Paint = () => ({ material: matte('#2b2c2e') });

function windowPart(b: Part, d: Detail): Shot['way'] {
  if (!d.type) throw new Error('No size');
  const p = windowParts(d.type);
  const white = plastic();
  const rubber = dark();
  const steel = metal();
  const glass: Paint = { material: new MeshStandardMaterial({ color: '#cfe6f0', roughness: 0.03, metalness: 0.1, transparent: true, opacity: 0.32, envMapIntensity: 3 }) };
  const { w, h, leaf } = p;
  const [deep, face] = [FRAME.depth, FRAME.face];
  /** Four profiles around a hole. */
  const ring = (x: number, up: number, z: number, rw: number, rh: number, bar: number, thick: number, paint: Paint, to: Group) => {
    b.box(x, up, z, bar, rh, thick, paint, 6, to);
    b.box(x + rw - bar, up, z, bar, rh, thick, paint, 6, to);
    b.box(x + bar - 3, up, z, rw - 2 * bar + 6, bar, thick, paint, 6, to);
    b.box(x + bar - 3, up + rh - bar, z, rw - 2 * bar + 6, bar, thick, paint, 6, to);
  };
  const base = 60;
  ring(0, base, 0, w, h, face, deep, white, b.group);
  for (let i = 1; i < p.count; i++) b.box(i * leaf - 40, base + face - 5, 0, 80, h - 2 * face + 10, deep, white, 6);
  // Seen from inside, so left and right change places.
  const list = sashes(d.type).toReversed();
  list.forEach((own, i) => {
    const node = new Group();
    const inset = 40;
    const [x0, sw, sh] = [i * leaf + inset, leaf - 2 * inset, h - 2 * inset];
    const bar = FRAME.sash - inset + 22;
    const hinge = own.hinge === 'right' ? 'left' : own.hinge === 'left' ? 'right' : null;
    const open = hinge && (p.count === 1 || !own.tilts);
    const px = hinge === 'right' ? x0 + sw : x0;
    node.position.copy(v(px, base + inset, deep));
    if (open) node.rotation.y = hinge === 'right' ? 0.62 : -0.62;
    b.group.add(node);
    const from = hinge === 'right' ? -sw : 0;
    const z = own.hinge ? -45 : -52;
    ring(from, 0, z, sw, sh, bar, 62, white, node);
    ring(from + bar - 4, bar - 4, z + 14, sw - 2 * bar + 8, sh - 2 * bar + 8, 7, 34, rubber, node);
    b.box(from + bar, bar, z + 18, sw - 2 * bar, sh - 2 * bar, 24, glass, 0, node);
    if (hinge) {
      const hx = hinge === 'right' ? from + bar / 2 : from + sw - bar / 2;
      b.box(hx - 14, sh / 2 - 35, z + 62, 28, 70, 10, steel, 4, node);
      b.box(hx - 9, sh / 2 - 125, z + 72, 18, 130, 16, steel, 6, node);
      for (const y of [90, sh - 150]) b.box(px === x0 ? -14 : -6, y, z + 50, 20, 70, 20, white, 5, node);
    }
  });
  b.box(-50, base - FRAME.boardThick, deep, w + 100, FRAME.boardThick, p.board, white, 8);
  b.box(-20, 0, 0, w + 40, base - FRAME.boardThick, deep + p.inner, { material: matte('#d9d6ce', b.maps.fine), size: 1.4 }, 2);
  b.see(v(-50, 0, 0), v(w + 50, base + h, 0), v(-50, 0, deep + p.board), v(w + 50, 0, deep + p.board), v(-50, base + h, 0));
  b.size(`${Math.round(w)} mm`, v(0, base + h + 90, 35), v(w, base + h + 90, 35));
  b.size(`${Math.round(h)} mm`, v(-150, base, 35), v(-150, base + h, 35));
  if (p.count > 1) b.size(`${Math.round(leaf)} mm`, v(0, base + h - 110, deep + 30), v(leaf, base + h - 110, deep + 30));
  b.size(`Tokcha ${p.board} mm`, v(w + 90, base, deep), v(w + 90, base, deep + p.board));
  return [-0.42, 0.34, 1];
}

function doorPart(b: Part, d: Detail): Shot['way'] {
  if (!d.type) throw new Error('No size');
  const p = doorParts(d.type);
  const { w, h, leaf, leafHeight: tall, box: bar, boxDepth: deep, thick, under } = p;
  const wood: Paint = { material: new MeshStandardMaterial({ color: '#d9bd95', map: b.maps.grain, roughness: 0.45 }), size: [0.35, 2.2] };
  const steel = metal();
  const frame = p.entry ? metal('#4b4e52', 0.5) : wood;
  const skin = p.entry ? ({ material: new MeshStandardMaterial({ color: '#5b4335', map: b.maps.grain, roughness: 0.4 }), size: [0.35, 2.2] } as Paint) : wood;
  const x0 = bar + (p.entry ? 0 : DOOR.clear);
  b.box(0, 0, 0, bar, h, deep, frame, 3);
  b.box(w - bar, 0, 0, bar, h, deep, frame, 3);
  b.box(bar - 2, h - bar, 0, w - 2 * bar + 4, bar, deep, frame, 3);
  if (p.entry) b.box(bar - 2, 0, 0, w - 2 * bar + 4, ENTRY.threshold, deep, steel, 3);
  else {
    // The casing and the boards that cover the rest of the wall.
    const [c, t] = [DOOR.casing, DOOR.casingThick];
    for (const x of [bar - c, w - bar]) b.box(x, 0, deep, c, h - bar + c, t, wood, 4);
    b.box(bar, h - bar, deep, w - 2 * bar, c, t, wood, 4);
    const rest = p.wall - deep;
    for (const x of [bar - 14, w - bar + 2]) b.box(x, 0, -rest, 12, h - bar, rest, wood);
    b.box(bar - 14, h - bar, -rest, w - 2 * bar + 28, 12, rest, wood);
  }
  // The leaf turns towards the one who looks.
  const node = new Group();
  node.position.copy(v(x0, p.entry ? ENTRY.threshold : under, deep));
  node.rotation.y = -0.5;
  b.group.add(node);
  b.box(0, 0, -thick, leaf, tall, thick, skin, 4, node);
  if (p.entry) {
    for (let k = 1; k < 7; k++) b.box(60, (tall * k) / 7, -2, leaf - 120, 8, 5, steel, 0, node);
  } else
    for (const [a, part] of [[0.08, 0.42], [0.56, 0.36]] as const) {
      const [px, py, pw, ph] = [leaf * 0.16, tall * a, leaf * 0.68, tall * part];
      for (const [x, y, bw, bh] of [[px, py, pw, 18], [px, py + ph - 18, pw, 18], [px, py, 18, ph], [px + pw - 18, py, 18, ph]] as const) b.box(x, y, -3, bw, bh, 13, wood, 5, node);
    }
  const hy = p.handle - (p.entry ? ENTRY.threshold : under);
  b.box(leaf - 95, hy - 80, 0, 44, p.entry ? 260 : 160, 8, steel, 4, node);
  b.box(leaf - 185, hy - 10, 38, 130, 20, 18, steel, 8, node);
  b.box(leaf - 82, hy - 9, 6, 18, 18, 40, steel, 6, node);
  for (const y of [200, tall - 300]) b.box(-10, y, -6, 18, 100, 18, steel, 6, node);
  const edge = Math.cos(0.5) * leaf;
  const out = Math.sin(0.5) * leaf;
  b.see(v(-60, 0, -100), v(w + 60, h, 0), v(-60, h, 0), v(x0 + edge, 0, deep + out), v(w + 60, 0, 0));
  b.size(`${Math.round(w)} mm`, v(0, h + 130, deep), v(w, h + 130, deep));
  b.size(`${Math.round(h)} mm`, v(w + 170, 0, deep), v(w + 170, h, deep));
  const at = (along: number, up: number) => v(x0 + Math.cos(0.5) * along, up, deep + Math.sin(0.5) * along + 30);
  b.size(`Tavaqa ${leaf} mm`, at(0, h * 0.5), at(leaf, h * 0.5));
  b.size(`${tall} mm`, at(leaf + 40, under), at(leaf + 40, under + tall));
  return [0.3, 0.36, 1];
}

/** Points of a flight from the side, [along, up], as on the drawing of the section. */
function flight(count: number): [number, number][] {
  const lean = Math.hypot(1, RISE / STAIR.going) * STAIR.slab;
  const points: [number, number][] = [[0, 0]];
  for (let i = 1; i <= count; i++) {
    points.push([(i - 1) * STAIR.going, i * RISE]);
    points.push([i * STAIR.going, i * RISE]);
  }
  const end = count * STAIR.going;
  points.push([end, count * RISE - lean], [(lean / RISE) * STAIR.going, 0]);
  return points;
}
const tilePaint = (b: Part): Paint => ({ material: new MeshStandardMaterial({ color: '#d5d3cd', roughness: 0.38, map: b.maps.fine }), size: 0.9 });
const concretePaint = (b: Part): Paint => ({ material: matte('#cbc7bd', b.maps.fine), size: 1.2 });

function stairsPart(b: Part): Shot['way'] {
  const n = FLIGHT - 1;
  const run = n * STAIR.going;
  const [B, G, L] = [STAIR.width, STAIR.gap, STAIR.landing];
  const all = 2 * B + G;
  const mid = FLIGHT * RISE;
  const concrete = concretePaint(b);
  const tile = tilePaint(b);
  const steel = metal('#3b3d40', 0.45);
  const wood: Paint = { material: new MeshStandardMaterial({ color: '#b98a55', map: b.maps.grain, roughness: 0.5 }), size: [2.2, 0.3] };
  // The first flight is the nearer one and goes up to the right.
  b.pulled(flight(n), B + G, B, concrete);
  const upper = new Part(b.maps);
  upper.pulled(flight(n), 0, B, concrete);
  const back = upper.group;
  back.rotation.y = Math.PI;
  back.position.copy(v(run, mid, B));
  b.group.add(back);
  b.box(run, mid - STAIR.slab, 0, L, STAIR.slab, all, concrete);
  b.box(run, mid - 2, 0, L, 12, all, tile);
  // The floor of the upper storey, where the second flight ends.
  b.box(-600, 2 * mid - 300, 0, 600, 300, B, concrete);
  b.box(-600, 2 * mid - 2, 0, 600, 12, B, tile);
  for (let i = 1; i <= n; i++) {
    b.box((i - 1) * STAIR.going - 15, i * RISE - 2, B + G, STAIR.going + 15, 12, B, tile);
    b.box(run - i * STAIR.going, mid + i * RISE - 2, 0, STAIR.going + 15, 12, B, tile);
  }
  /** A handrail straight between two points, with its posts. */
  const rail = (x1: number, up1: number, x2: number, up2: number, z: number) => {
    const long = Math.hypot(x2 - x1, up2 - up1);
    const bar = b.box(-long / 2, -25, -25, long, 50, 50, wood, 14);
    bar.position.copy(v((x1 + x2) / 2, (up1 + up2) / 2 + STAIR.rail, z));
    bar.rotation.z = Math.atan2(up2 - up1, x2 - x1);
    const posts = Math.floor(Math.abs(x2 - x1) / RAIL_STEP);
    for (let i = 0; i <= posts; i++) {
      const x = x1 + ((x2 - x1) * i) / posts;
      const up = up1 + ((up2 - up1) * i) / posts;
      const foot = up - RISE;
      b.box(x - 7, foot, z - 7, 14, STAIR.rail + RISE, 14, steel);
    }
  };
  rail(20, RISE, run - 20, n * RISE + RISE, B + G - 30);
  rail(run - 20, mid + RISE, 20, 2 * mid, B - 30);
  const near = all + 160;
  b.see(v(-300, 0, all), v(run + L, 0, all), v(0, 2 * mid + STAIR.rail, B), v(run + L, mid, 0));
  b.size(`${n} × ${STAIR.going} = ${run} mm`, v(0, 0, near), v(run, 0, near));
  b.size(`Maydoncha ${L} mm`, v(run, mid + 12, all + 60), v(run + L, mid + 12, all + 60));
  b.size(`Marsh eni ${B} mm`, v(-90, 0, B + G), v(-90, 0, all));
  b.size(`${Math.round(mid)} mm`, v(run + L + 120, 0, all), v(run + L + 120, mid, all));
  b.size(`To‘siq ${STAIR.rail} mm`, v(run * 0.1, RISE, B + G), v(run * 0.1, RISE + STAIR.rail, B + G));
  b.size(`Jami ${Math.round(2 * mid)} mm`, v(-760, 0, B), v(-760, 2 * mid, B));
  return [-0.5, 0.42, 1];
}
function stepPart(b: Part): Shot['way'] {
  const wide = 620;
  const g = STAIR.going;
  const steel = metal('#3b3d40', 0.45);
  b.pulled(flight(3).map(([x, up]): [number, number] => [x, up]), 0, wide, concretePaint(b));
  const tile = tilePaint(b);
  const glue: Paint = { material: matte('#8f8a80') };
  for (let i = 1; i <= 3; i++) {
    // The tile ends before the glue, and the glue before the concrete, so that each is seen.
    b.box((i - 1) * g - 12, i * RISE, 90, g + 12, 8, wide - 90, glue);
    b.box((i - 1) * g - 20, i * RISE + 8, 190, g + 8, 10, wide - 190, tile, 3);
    b.box((i - 1) * g - 20, (i - 1) * RISE + (i > 1 ? 18 : 0), 190, 10, RISE - (i > 1 ? 10 : -8), wide - 190, tile, 2);
  }
  const top = 520;
  for (let i = 0; i < 7; i++) {
    const x = 60 + i * RAIL_STEP;
    const k = Math.min(3, Math.floor(x / g) + 1);
    b.box(x - 8, k * RISE + 18, wide - 60, 16, top + (x / g) * RISE + RISE - k * RISE, 16, steel, 4);
  }
  const depth = STAIR.slab;
  b.see(v(-60, 0, wide), v(3 * g, 3 * RISE + top, wide), v(3 * g, 0, wide), v(-60, RISE + top, wide), v(3 * g, 3 * RISE, 0));
  b.size(`${g} mm`, v(0, RISE + 18, wide + 50), v(g, RISE + 18, wide + 50));
  b.size(`${formatNumber(RISE, 1)} mm`, v(-70, 0, wide), v(-70, RISE, wide));
  b.size(`${RAIL_STEP} mm`, v(60 + 2 * RAIL_STEP, 3 * RISE + top * 0.45, wide - 50), v(60 + 3 * RAIL_STEP, 3 * RISE + top * 0.45, wide - 50));
  b.note('Plitka 10 mm', v(0.45 * g, RISE + 18, 300));
  b.note('Yelim 8 mm', v(0.45 * g, RISE + 8, 135));
  b.note(`To‘siq ustigacha ${STAIR.rail} mm`, v(60 + 6 * RAIL_STEP, 3 * RISE + top + RISE, wide - 50));
  b.note(`Beton plita ${depth} mm`, v(2.6 * g, 1.75 * RISE, wide));
  return [-0.55, 0.5, 1];
}
function entrancePart(b: Part, house: House): Shot['way'] {
  const { going, rise, landing, side } = ENTRY_STEPS;
  const deep = house.porch ? 900 : landing;
  const wide = house.porch ? 1500 : (house.floors[0]?.gaps.find((g) => g.kind === 'entry')?.width ?? 1000) + 2 * side;
  const grow = side - 100;
  const concrete = concretePaint(b);
  const tile = tilePaint(b);
  for (let i = 0; i < 3; i++) {
    const up = (2 - i) * rise;
    const [x, w, d] = [-grow * i, wide + 2 * grow * i, deep + going * i];
    b.box(x, up, 0, w, rise - 12, d, concrete);
    b.box(x - 12, up + rise - 12, 0, w + 24, 12, d + 12, tile, 3);
  }
  const front = deep + 2 * going;
  b.see(v(-2 * grow, 0, front), v(wide + 2 * grow, 3 * rise, 0), v(wide + 2 * grow, 0, front), v(-2 * grow, 3 * rise, 0));
  b.size(`${wide} mm`, v(0, 3 * rise, -90), v(wide, 3 * rise, -90));
  b.size(`${going} mm`, v(wide + 2 * grow + 90, 0, deep + going), v(wide + 2 * grow + 90, 0, front));
  b.size(`${rise} mm`, v(wide / 2, 0, front + 30), v(wide / 2, rise, front + 30));
  b.size(`${3 * rise} mm`, v(-2 * grow - 120, 0, 0), v(-2 * grow - 120, 3 * rise, 0));
  if (!house.porch) b.size(`Maydoncha ${landing} mm`, v(wide * 0.75, 3 * rise + 5, 0), v(wide * 0.75, 3 * rise + 5, deep));
  else b.note(`Ayvon, ${house.porch} mm`, v(wide * 0.75, 3 * rise, deep / 2));
  return [0.55, 0.62, 1];
}

function layerPaint(b: Part, look: LayerLook, house: House): Paint {
  const color = String(LAYER_INK[look]);
  if (look === 'laminate' && b.maps.laminate) return { material: new MeshStandardMaterial({ map: b.maps.laminate, roughness: 0.5 }), size: photoSize('laminate') };
  if (look === 'tile') return tilePaint(b);
  if (look === 'brick') return { material: matte('#ffffff', b.maps.brick), size: [0.52, 0.3] };
  if (look === 'paint') return { material: matte(String(FRONT_LOOK[house.input.front].wall), b.maps.fine), size: 0.8 };
  if (look === 'gravel' || look === 'soil' || look === 'fill') return { material: matte(color, b.maps.rough), size: 0.5 };
  if (look === 'seal') return { material: new MeshStandardMaterial({ color, roughness: 0.35 }) };
  return { material: matte(color, b.maps.fine), size: 0.9 };
}
/** Layers of a floor as a staircase: each one reaches a little further than the one above. */
function floorPart(b: Part, d: Detail, house: House): Shot['way'] {
  const layers = d.layers ?? [];
  const [W, D] = [1500, 900];
  // Thin layers are shown thicker than they are; the numbers are the real ones.
  const thick = layers.map((x) => (x.thick < 5 ? 14 : Math.max(24, Math.min(x.thick, 150))));
  let up = thick.reduce((a, t) => a + t, 0);
  const high = up;
  layers.forEach((x, i) => {
    const t = thick[i] ?? 0;
    up -= t;
    const w = W * (0.34 + (0.66 * (i + 1)) / layers.length);
    b.box(0, up, 0, w, t, D, layerPaint(b, x.look, house), 0);
    if (x.look === 'tile')
      for (let k = 600; k < Math.max(w, D); k += 600) {
        const joint: Paint = { material: matte('#8d8a83') };
        if (k < w) b.box(k, up + t - 1, 0, 4, 2, D, joint);
        if (k < D) b.box(0, up + t - 1, k, w, 2, 4, joint);
      }
    b.note(`${i + 1}. ${x.thick} mm`, v(i ? w - (W * 0.66) / layers.length / 2 : w * 0.45, up + t, D * (i % 2 ? 0.3 : 0.72)));
  });
  b.see(v(0, 0, D), v(W, 0, D), v(0, high + 60, 0), v(W, 0, 0), v(0, high, D));
  return [0.55, 0.75, 1];
}
function wallPart(b: Part, d: Detail, house: House): Shot['way'] {
  const layers = d.layers ?? [];
  const H = 1050;
  const W = 1500;
  let z = 0;
  const brick = layers.findIndex((x) => x.look === 'brick');
  // From the room to the yard, the yard is nearer to the one who looks.
  layers.toReversed().forEach((x, k) => {
    const i = layers.length - 1 - k;
    const t = x.look === 'brick' ? x.thick : x.thick < 5 ? 10 : 26;
    const out = Math.abs(brick - i);
    const outside = i < brick;
    const w = outside ? W * (1 - 0.3 * out) : W;
    const high = outside ? H - out * 120 : H;
    b.box(0, 0, z, w, high, t, layerPaint(b, x.look, house));
    b.note(`${i + 1}. ${x.thick} mm`, i <= brick ? v(w - W * 0.13, H * (0.5 + 0.1 * out), z + t) : v(W * (0.2 + 0.28 * out), H, z + t / 2));
    z += t;
  });
  b.size(`G‘isht ${layers[brick]?.thick} mm`, v(W + 70, 0, 36), v(W + 70, 0, 416));
  b.see(v(0, 0, z), v(W, 0, z), v(0, H, 0), v(W, H, 0), v(0, H, z));
  return [0.5, 0.5, 1];
}

/** All details of the catalog as JPEG pictures, by the id of the detail. */
export async function detailPictures(house: House, scope: 'uy' | 'interyer' | 'eksteryer'): Promise<Record<string, string>> {
  const camera = new StillCamera(1200, 640, 1100);
  const photos = await loadPhotos(['laminate']);
  const maps: Maps = { ...photos, brick: brickTexture(), fine: grainTexture(0.07, 2600, 1.1, 3), rough: grainTexture(0.3, 1500, 6, 5), grain: woodTexture() };
  const background = new Color('#c9cdd1');
  const result: Record<string, string> = {};
  try {
    for (const d of details(house, scope)) {
      const b = new Part(maps);
      const way =
        d.kind === 'window'
          ? windowPart(b, d)
          : d.kind === 'door'
            ? doorPart(b, d)
            : d.kind === 'stairs'
              ? stairsPart(b)
              : d.kind === 'step'
                ? stepPart(b)
                : d.kind === 'entrance'
                  ? entrancePart(b, house)
                  : d.kind === 'floor'
                    ? floorPart(b, d, house)
                    : wallPart(b, d, house);
      // An empty table: nothing stands beside the part.
      const ground = new Mesh(new PlaneGeometry(400, 400), matte('#c3c8cc', undefined, 1));
      ground.rotation.x = -Math.PI / 2;
      ground.position.y = -0.001;
      ground.receiveShadow = true;
      b.group.add(ground);
      result[d.id] = await camera.jpeg({ model: b.group, frame: b.frame, way, marks: b.marks, background, fov: 24, fill: 0.84 }, 0.82);
      b.group.traverse((x) => {
        if (!(x instanceof Mesh)) return;
        x.geometry.dispose();
        (x.material as Material).dispose();
      });
    }
  } finally {
    for (const map of Object.values(maps)) map?.dispose();
    camera.close();
  }
  return result;
}
