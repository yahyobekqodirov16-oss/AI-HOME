/**
 * All pictures of one catalog: what each shows, from where, and in which light. The program in render/ draws them one by
 * one; the PDF puts the numbers over them. Both get everything from the same house, so nothing can differ.
 */
import { Color, Mesh, MeshStandardMaterial, PlaneGeometry, Vector3 } from 'three';
import { roomNumber } from '../../shared/drawing.js';
import { details, type Detail } from '../../shared/house-details.js';
import { PLINTH, SLAB, type House, type HouseSpace } from '../../shared/house-maker.js';
import { gapsOf } from '../../shared/house-norms.js';
import { stagePictureIds, type StagePicture } from '../../shared/stage-pictures.js';
import type { CatalogPart } from '../../shared/domain.js';
import { planOf } from '../../shared/buildings.js';
import { isBuilding, sized, type Building } from '../../shared/yard-things.js';
import { CAR_FORMS } from '../../shared/car-shape.js';
import { makeYard, type Yard, type YardCar } from '../../shared/yard.js';
import { detailModel } from '../../src/three/house-details.js';
import { stageModel } from '../../src/three/house-stages.js';
import { aim, stageOf } from './models.js';
import { CELL, LETTERS, OVERVIEW, TOP, WATER_WIDE, type PictureMark } from './picture-sizes.js';
import { floorStage, roomShot, sideOf } from './rooms.js';
import { CLOSE_LOOKS, closeUps, placeOf, waterCloseUp, type CloseUp } from './closeups.js';
import { Stage, project, type Camera, type SceneFile } from './stage.js';
import { buildingStage, plotStage, sunWay } from './yard.js';

export type CatalogScope = CatalogPart;
interface Box {
  x: number;
  y: number;
  w: number;
  d: number;
}
type Shot = { w: number; h: number; spp: number; camera: Camera } & Partial<SceneFile>;
/** Pictures of one scene: it is built once and drawn from several places. */
export interface PictureSet {
  id: string;
  pictures: string[];
  make: () => { scene: SceneFile; shots: Record<string, Shot> };
}
type Tall = Box & { h: number };
const carBox = (c: YardCar): Tall => ({ x: c.x - CAR_FORMS[c.body].w / 2, y: c.y - CAR_FORMS[c.body].l / 2, w: CAR_FORMS[c.body].w, d: CAR_FORMS[c.body].l, h: CAR_FORMS[c.body].h });
const outside = (yard: Yard): Tall[] => yard.cars.filter((c) => c.place !== 'garaj').map(carBox);
const meets = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.d && b.y < a.y + a.d;
/** What the picture of the smaller things shows: the side of the house where most of them stand, with the cars there. */
function goods(yard: Yard): Tall | null {
  const own = yard.house;
  const sides: ((t: Box) => boolean)[] = [(t) => t.y >= own.y + own.d, (t) => t.y + t.d <= own.y, (t) => t.x >= own.x + own.w, (t) => t.x + t.w <= own.x];
  const count = (extras: Tall[], cars: Tall[]) => extras.length * 10 + cars.length;
  const groups = sides.map((on) => ({ extras: yard.extras.filter(on), cars: outside(yard).filter(on) }));
  const most = groups.reduce((a, b) => (count(b.extras, b.cars) > count(a.extras, a.cars) ? b : a));
  const all = [...most.extras, ...most.cars];
  if (!all.length) return null;
  const [x, y] = [Math.min(...all.map((a) => a.x)), Math.min(...all.map((a) => a.y))];
  return { x, y, w: Math.max(...all.map((a) => a.x + a.w)) - x, d: Math.max(...all.map((a) => a.y + a.d)) - y, h: Math.max(...all.map((a) => a.h)) };
}
/** The yard from its five places, its smaller things, then every building of it by itself. */
export const yardPictures = (house: House): string[] => ['muqova', 'kocha', 'tepa', 'orqa', 'dam', ...(goods(makeYard(house)) ? ['jihoz'] : []), ...makeYard(house).sheds.flatMap((s) => (isBuilding(s.kind) ? [`bino-${s.kind}`] : []))];

const HOURS = ['peshin', 'oqshom', 'tong'] as const;
/** The hour of the day when the sun lights what is in the picture. `way`: from the thing towards the light, on the plot. */
function bestSun(house: House, way: [number, number]): [number, number] {
  const street = house.input.street ?? 'janub';
  const long = Math.hypot(...way);
  const good = (s: [number, number]) => {
    const k = (s[0] * way[0] + s[1] * way[1]) / long;
    // Straight light is flat: a little from the side is best.
    return k > 0.92 ? 0.92 - (k - 0.92) * 4 : k;
  };
  return HOURS.map((h) => sunWay(street, h)).reduce((a, b) => (good(b) > good(a) ? b : a));
}

/** The cameras of the pictures of the yard; exported for the tests. */
export function yardShots(house: House, at: (x: number, up: number, y: number) => [number, number, number]): Record<string, Shot> {
  const yard = makeYard(house);
  const { W, D } = yard;
  const own = yard.house;
  const p = (x: number, up: number, y: number) => new Vector3(...at(x, up, y));
  // The camera stands on the side with more free ground.
  const side = own.x + own.w / 2 <= W / 2 ? 1 : -1;
  const top = PLINTH + house.floors.length * (house.tall.ceiling + SLAB) + house.roof.height;
  const box = (x0: number, y0: number, x1: number, y1: number, high: number, low = 0) => [x0, x1].flatMap((x) => [y0, y1].flatMap((y) => [p(x, low, y), p(x, high, y)]));
  const home = box(own.x, own.y, own.x + own.w, own.y + own.d, top - house.roof.height * 0.5);
  const big = { w: 1920, h: 1080, spp: 64 };
  const shot = (way: [number, number, number], frame: Vector3[], fov: number, fill: number, more: Partial<Shot> = {}): Shot => {
    const camera = aim(frame, way, more.w ?? big.w, more.h ?? big.h, fov, fill);
    camera.from[1] = Math.max(1.7, camera.from[1]);
    return { ...big, camera, sun: bestSun(house, [way[0], way[2]]), blades: 420_000, ...more };
  };
  const seat = yard.sheds.find((s) => s.kind === 'ayvoncha') ?? (own.y > 2600 ? { x: W * 0.25, y: 700, w: W * 0.5, d: own.y - 1700, h: 1500 } : { x: W * 0.25, y: own.y + own.d + 700, w: W * 0.5, d: Math.max(600, D - own.y - own.d - 1700), h: 1500 });
  const walls = [{ ...own, h: top }, ...yard.sheds.filter((k) => k.kind !== 'so‘ri' && k.kind !== 'hovuz')];
  // Smaller things too: a camera must not stand in them or look through a car.
  const small: Tall[] = [...yard.extras, ...outside(yard)];
  /** Whether the thing is seen: nothing stands between it and the camera, and the camera is not inside something. */
  const seen = (thing: Box, { camera }: Shot, things: Tall[]) => {
    const zero = at(0, 0, 0);
    const eye = [(camera.from[0] - zero[0]) * 1000, (camera.from[2] - zero[2]) * 1000] as const;
    const others = things.filter((k) => k === walls[0] || !meets(k, thing));
    // Its middle and its two sides: a wall must not hide a half of it.
    return [0.15, 0.5, 0.85].every((part) => {
      const [cx, cy] = [thing.x + thing.w * part, thing.y + thing.d / 2];
      return Array.from({ length: 48 }, (_, i) => (i + 1) / 48).every((k) => {
        const [x, y] = [cx + (eye[0] - cx) * k, cy + (eye[1] - cy) * k];
        const high = 1000 + (camera.from[1] * 1000 - 1000) * k;
        // Outside the plot is fine only when looking over the fence.
        if ((x < 300 || x > W - 300 || y < 300 || y > D - 300) && high < 2900) return false;
        return others.every((r) => x < r.x - 400 || x > r.x + r.w + 400 || y < r.y - 400 || y > r.y + r.d + 400 || high > r.h + 400);
      });
    });
  };
  /** One thing of the yard: low and from afar looks best; in a crowded yard from nearer with a wider lens, then from higher. */
  const thingShot = (thing: Box & { h: number }, low: boolean, fill: number, size: { w: number; h: number }): Shot => {
    const to = thing.x + thing.w / 2 > W / 2 ? -1 : 1;
    const frame = box(thing.x - 300, thing.y, thing.x + thing.w + 300, thing.y + thing.d + 600, low ? 300 : thing.h + 200);
    const turns: [number, number][] = [[to * 0.55, 1], [-to * 0.55, 1], [to, 0.5], [-to, 0.5], [to * 0.15, 1], [to, 0.1], [-to, 0.1], [to, -0.5], [-to, -0.5], [to * 0.55, -1], [-to * 0.55, -1]];
    // Where nothing else is possible, a car may cover a corner of it.
    for (const things of [[...walls, ...small], walls])
      for (const rise of [low ? 0.6 : 0.2, 0.45, 0.8, 1.2, 2])
        for (const fov of [50, 66])
          for (const [x, z] of turns) {
            const one = shot([x, rise, z], frame, fov, fill, size);
            if (seen(thing, one, things)) return one;
          }
    return shot([to * 0.2, 3, 1], frame, 50, fill, size);
  };
  const group = goods(yard);
  return {
    muqova: shot([side * 0.72, 0.24, 1], home, 56, 0.86, { w: 2100, h: 1485 }),
    kocha: shot([side * 0.62, 0.02, 1], [p(0, 0, D), p(W, 0, D), p(0, 2600, D), p(W, 2600, D), p(own.x + own.w / 2, top, own.y + own.d / 2)], 58, 0.93),
    tepa: shot([side * 0.5, 1.05, 1], [...box(0, 0, W, D + yard.street.garden + yard.street.walk, 0), p(own.x + own.w / 2, top, own.y + own.d / 2)], 38, 0.94, { blades: 650_000 }),
    orqa: shot([side * 0.62, 0.42, -1], home, 54, 0.84),
    ...Object.fromEntries(yard.sheds.flatMap((s) => (isBuilding(s.kind) ? [[`bino-${s.kind}`, thingShot(s, s.kind === 'hovuz', 0.84, { w: 1600, h: 1000 })]] : []))),
    dam: thingShot(seat, false, 0.8, big),
    ...(group && { jihoz: thingShot(group, false, 0.88, big) }),
  };
}

const roomSize = { w: 1500, h: 940, spp: 72 };
/** The sun for a room, in the directions of the house itself. */
function roomSun(house: House, floor: number, room: HouseSpace): [number, number] {
  const window = gapsOf(house.floors[floor] as House['floors'][number], room).find((g) => g.kind !== 'door');
  const out = window ? ({ yuqori: [0.4, -1], quyi: [0.4, 1], chap: [-1, 0.4], ong: [1, 0.4] } as const)[sideOf(room, window)] : ([0.4, 1] as const);
  // A sideways house is turned a quarter: its left is the yard behind.
  const [x, z] = house.sideways ? [-out[1], out[0]] : out;
  const [sx, sz] = bestSun(house, [x, z]);
  return house.sideways ? [sz, -sx] : [sx, sz];
}

const flat = (list: { text: string; from: Vector3; to?: Vector3 }[], shot: Shot): PictureMark[] => {
  const place = project(shot.camera, shot.w, shot.h);
  return list.map(({ text, from, to }) => ({ text, from: place(from.toArray()), ...(to && { to: place(to.toArray()) }) }));
};
interface Placed {
  text: string;
  from: Vector3;
  to?: Vector3;
  near?: [Vector3, Vector3];
  at?: Vector3;
}
/** Half a label, in shares of a picture that the page prints `cell` points wide. */
function half(text: string, cell: number, ratio: number): [number, number] {
  const lines = text.split('\n');
  return [(Math.max(...lines.map((x) => x.length)) * LETTERS * 0.56 + 6) / 2 / cell, (LETTERS * (0.28 + 1.28 * lines.length)) / 2 / cell / ratio];
}
/** The camera from which the thing and all its labels are in the picture, as large as they can be, and where every label stands. */
function framed(solid: Vector3[], list: Placed[], way: [number, number, number], w: number, h: number, fov: number, cell: number): { camera: Camera; marks: PictureMark[] } {
  const ratio = h / w;
  const own = [...solid, ...list.flatMap((m) => [m.from, m.to, m.at].filter((x): x is Vector3 => Boolean(x)))];
  const look = (camera: Camera) => {
    const place = project(camera, w, h);
    const on = (p: Vector3) => place(p.toArray());
    const marks = list.map((m): PictureMark => {
      const from = on(m.from);
      if (!m.to || !m.near) return { text: m.text, from, ...(m.at && { at: on(m.at) }) };
      const [to, near] = [on(m.to), [on(m.near[0]), on(m.near[1])] as [[number, number], [number, number]]];
      // The words stand beyond the line, on the side away from the thing, so that the line stays whole.
      const [dx, dy] = [from[0] - near[0][0], (from[1] - near[0][1]) * ratio];
      const [hx, hy] = half(m.text, cell, ratio);
      const side = Math.abs(dx) > Math.abs(dy);
      const at: [number, number] = [(from[0] + to[0]) / 2 + (side ? Math.sign(dx) * (hx + 5 / cell) : 0), (from[1] + to[1]) / 2 + (side ? 0 : Math.sign(dy) * (hy + 5 / cell / ratio))];
      return { text: m.text, from, to, near, at };
    });
    return marks;
  };
  let camera = aim(own, way, w, h, fov, 0.96);
  // A label has its size on paper, not in metres: its corners are put into the scene and the camera steps back until they fit.
  for (let i = 0; i < 6; i++) {
    const [from, to] = [new Vector3(...camera.from), new Vector3(...camera.to)];
    const ahead = to.clone().sub(from);
    const k = 2 * ahead.length() * Math.tan((fov * Math.PI) / 360);
    ahead.normalize();
    const right = ahead.clone().cross(Math.abs(ahead.y) > 0.999 ? new Vector3(0, 0, -1) : new Vector3(0, 1, 0)).normalize();
    const top = right.clone().cross(ahead);
    const corners = look(camera).flatMap(({ text, from: f, at: [x, y] = f }) => {
      const [hx, hy] = half(text, cell, ratio);
      return [-1, 1].map((s) => to.clone().addScaledVector(right, (x + s * hx - 0.5) * k).addScaledVector(top, (0.5 - y - s * hy) * k * ratio));
    });
    camera = aim([...own, ...corners], way, w, h, fov, 0.96);
  }
  return { camera, marks: look(camera) };
}
const LIGHT = { contrast: 1.2, clear: true, key: 0.34 } as const;
/** A stage twice: at an angle with numbers of the places that follow from near, and from straight above with the sizes. */
function stagePictures(house: House, id: StagePicture): { model: ReturnType<typeof stageModel>; st: Stage; shots: Record<string, Shot>; marks: Record<string, PictureMark[]> } {
  const model = stageModel(house, id);
  const st = stageOf(model.group);
  const solid = st.outline();
  const spots = closeUps(house).filter((c) => c.stage === id).map((c, i): Placed => ({ text: String(i + 1), from: model.at(placeOf(house, c.id)) }));
  const [w, h] = [1500, 960];
  const side = framed(solid, spots, model.way, w, h, 24, OVERVIEW);
  const [tw, th] = [1900, 1088];
  const above = framed(solid, model.marks, [0, 1, 0], tw, th, 5, TOP);
  const name = `bosqich-${id}`;
  return {
    model,
    st,
    shots: {
      [name]: { w, h, spp: 48, camera: side.camera, sun: [model.way[0] - 0.9, 1], ...LIGHT },
      [`${name}-tepa`]: { w: tw, h: th, spp: 48, camera: above.camera, sun: [-0.8, 1], ...LIGHT },
    },
    marks: { [name]: side.marks, [`${name}-tepa`]: above.marks },
  };
}
/** One place of the site from near, on white paper, with its sizes. */
function closePicture(c: CloseUp): { st: Stage; shot: Shot; marks: PictureMark[] } {
  const st = new Stage({ ...CLOSE_LOOKS });
  c.build(st);
  const [w, h, cell] = c.stage === 'suv' ? [1500, 900, WATER_WIDE] : [1200, 980, CELL];
  const own = ([x, up, y]: readonly [number, number, number]) => new Vector3(...st.world(x, up, y));
  const list = c.marks.map((m): Placed => ({ text: m.text, from: own(m.from), ...(m.to && { to: own(m.to) }), ...(m.near && { near: [own(m.near[0]), own(m.near[1])] as [Vector3, Vector3] }), ...(m.at && { at: own(m.at) }) }));
  const { camera, marks } = framed(st.outline(), list, c.way, w, h, 16, cell);
  return { st, shot: { w, h, spp: 64, camera, sun: [-0.7, 1], ...LIGHT }, marks };
}
const closeOnes = (house: House): CloseUp[] => [...closeUps(house), waterCloseUp()];

/** The parts of one room are the inside parts of a house. */
const partsOf = (scope: 'uy' | 'interyer' | 'eksteryer' | 'xona') => (scope === 'xona' ? 'interyer' : scope);
function detailPicture(house: House, d: Detail): { model: ReturnType<typeof detailModel>; shot: Shot } {
  const model = detailModel(house, d);
  const [w, h] = [1300, 860];
  const camera = aim(model.frame, model.way, w, h, 24, 0.84);
  const reach = Math.max(...model.frame.map((p) => p.length())) + 0.5;
  const [cx, , cz] = camera.to;
  // A photographer's table: a large soft light from the left above, a weaker one from the right.
  return {
    model,
    shot: {
      w,
      h,
      spp: 56,
      camera,
      back: '#ffffff',
      light: 0.5,
      lamps: [
        { from: [cx - reach * 1.6, reach * 2.2, cz + reach * 1.5], to: camera.to, w: reach * 1.3, h: reach * 1.3, power: 7 },
        { from: [cx + reach * 2.2, reach * 1.2, cz + reach * 1.8], to: camera.to, w: reach, h: reach * 1.4, power: 1.8, color: '#eef4ff' },
      ],
      contrast: 1.25,
      key: 1.15,
    },
  };
}

/** One building ordered alone: from the front corner, from the other side and from above. */
function buildingSet(house: House, kind: Building): PictureSet {
  const { w, d } = sized(kind, house.input.yard?.things?.[kind] || undefined);
  const pictures = ['bino', 'bino-yon', 'bino-tepa'];
  return {
    id: 'bino',
    pictures,
    make: () => {
      const { h } = planOf(kind, w, d);
      const low = kind === 'hovuz';
      const [x, z, up] = [w / 2000, d / 2000, (low ? 300 : h + 200) / 1000];
      const frame = [-x, x].flatMap((a) => [-z, z].flatMap((c) => [new Vector3(a, 0, c), new Vector3(a, up, c)]));
      const shot = (way: [number, number, number], fov: number, size: [number, number]): Shot => ({ w: size[0], h: size[1], spp: 64, camera: aim(frame, way, size[0], size[1], fov, 0.72), sun: [-0.5, 1], blades: 350_000 });
      const shots: Record<string, Shot> = { bino: shot([0.62, low ? 0.45 : 0.16, 1], 46, [2100, 1485]), 'bino-yon': shot([-0.9, low ? 0.35 : 0.2, 0.8], 46, [1600, 1000]), 'bino-tepa': shot([0.35, 1.3, 1], 34, [1600, 1000]) };
      for (const s of Object.values(shots)) s.camera.from[1] = Math.max(1.6, s.camera.from[1]);
      return { scene: buildingStage(house, kind, w, d).shot(shots.bino!), shots };
    },
  };
}

/** Every scene of the catalog with the names of its pictures. */
export function pictureSets(house: House, scope: CatalogScope = 'uy'): PictureSet[] {
  const sets: PictureSet[] = [];
  if (isBuilding(scope)) return [buildingSet(house, scope)];
  if (scope !== 'interyer' && scope !== 'xona')
    sets.push({
      id: 'hovli',
      pictures: yardPictures(house),
      make: () => {
        const { st, at } = plotStage(house);
        const shots = yardShots(house, at);
        return { scene: st.shot(shots.muqova!), shots };
      },
    });
  if (scope === 'hovli') return sets;
  if (scope !== 'eksteryer')
    house.floors.forEach((floor, i) => {
      const id = `qavat${i + 1}`;
      sets.push({
        id,
        pictures: [id],
        make: () => {
          const deep = house.outerD + (i ? 0 : house.porch) + 700;
          const [w, h] = [1600, Math.round((1600 * deep) / (house.outerW + 700))];
          const z = i ? 0 : house.porch / 2000;
          const fov = 20;
          const camera: Camera = { from: [0, (house.outerW + 700) / 2000 / Math.tan((fov * Math.PI) / 360) + 2, z], to: [0, 0, z], fov };
          const shot: Shot = { w, h, spp: 48, camera, back: '#ffffff', light: 0.8, clear: true, key: 0.32, lamps: [{ from: [-14, 22, -10], to: [0, 0, 0], w: 9, h: 9, power: 9 }] };
          return { scene: floorStage(house, i).shot(shot), shots: { [id]: shot } };
        },
      });
      floor.rooms.forEach((room, k) => {
        const name = `xona${roomNumber(i, k)}`;
        // The only room of a catalog is also its cover.
        const size = scope === 'xona' ? { w: 1900, h: 1190, spp: 84 } : roomSize;
        for (const turned of scope === 'xona' ? [false, true] : [false]) {
          const own = turned ? `${name}-orqa` : name;
          sets.push({
            id: own,
            pictures: [own],
            make: () => {
              const scene = roomShot(house, i, room, size, roomSun(house, i, room), turned);
              return { scene, shots: { [own]: { ...size, camera: scene.camera } } };
            },
          });
        }
      });
    });
  if (scope === 'uy')
    for (const id of stagePictureIds(house))
      sets.push({
        id: `bosqich-${id}`,
        pictures: [`bosqich-${id}`, `bosqich-${id}-tepa`],
        make: () => {
          const { st, shots } = stagePictures(house, id);
          return { scene: st.shot(shots[`bosqich-${id}`]!), shots };
        },
      });
  if (scope === 'uy')
    for (const c of closeOnes(house))
      sets.push({
        id: `yaqin-${c.id}`,
        pictures: [`yaqin-${c.id}`],
        make: () => {
          const { st, shot } = closePicture(c);
          return { scene: st.shot(shot), shots: { [`yaqin-${c.id}`]: shot } };
        },
      });
  for (const d of details(house, partsOf(scope)))
    sets.push({
      id: `qism-${d.id}`,
      pictures: [`qism-${d.id}`],
      make: () => {
        const { model, shot } = detailPicture(house, d);
        const ground = new Mesh(new PlaneGeometry(60, 60), new MeshStandardMaterial({ color: new Color('#d9dcdd'), roughness: 1 }));
        ground.rotation.x = -Math.PI / 2;
        ground.position.y = -0.001;
        model.group.add(ground);
        return { scene: stageOf(model.group).shot(shot), shots: { [`qism-${d.id}`]: shot } };
      },
    });
  return sets;
}
export const pictureIds = (house: House, scope: CatalogScope = 'uy'): string[] => pictureSets(house, scope).flatMap((s) => s.pictures);

/** Sizes that are written over the pictures of the stages and of the parts, by the name of the picture. */
export function pictureMarks(house: House, scope: CatalogScope = 'uy'): Record<string, PictureMark[]> {
  const list: Record<string, PictureMark[]> = {};
  if (scope === 'hovli' || isBuilding(scope)) return list;
  if (scope === 'uy')
    for (const id of stagePictureIds(house)) Object.assign(list, stagePictures(house, id).marks);
  if (scope === 'uy') for (const c of closeOnes(house)) list[`yaqin-${c.id}`] = closePicture(c).marks;
  for (const d of details(house, partsOf(scope))) {
    const { model, shot } = detailPicture(house, d);
    list[`qism-${d.id}`] = flat(model.marks, shot);
  }
  return list;
}
