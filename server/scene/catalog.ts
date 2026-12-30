/**
 * All pictures of one catalog: what each shows, from where, and in which light. The program in render/ draws them one by
 * one; the PDF puts the numbers over them. Both get everything from the same house, so nothing can differ.
 */
import { Box3, Color, Mesh, MeshStandardMaterial, PlaneGeometry, Vector3 } from 'three';
import { roomNumber } from '../../shared/drawing.js';
import { details, type Detail } from '../../shared/house-details.js';
import { PLINTH, SLAB, type House, type HouseSpace } from '../../shared/house-maker.js';
import { gapsOf } from '../../shared/house-norms.js';
import { stagePictureIds, type StagePicture } from '../../shared/stage-pictures.js';
import type { CatalogPart } from '../../shared/domain.js';
import { planOf } from '../../shared/buildings.js';
import { isBuilding, sized, type Building } from '../../shared/yard-things.js';
import { makeYard } from '../../shared/yard.js';
import { detailModel } from '../../src/three/house-details.js';
import { stageModel } from '../../src/three/house-stages.js';
import { aim, stageOf } from './models.js';
import { floorStage, roomShot, sideOf } from './rooms.js';
import { project, type Camera, type SceneFile } from './stage.js';
import { buildingStage, plotStage, sunWay } from './yard.js';

export type CatalogScope = CatalogPart;
type Shot = { w: number; h: number; spp: number; camera: Camera } & Partial<SceneFile>;
/** A number over a picture: places in shares of its width and height. */
export interface PictureMark {
  text: string;
  from: [number, number];
  to?: [number, number];
}
/** Pictures of one scene: it is built once and drawn from several places. */
export interface PictureSet {
  id: string;
  pictures: string[];
  make: () => { scene: SceneFile; shots: Record<string, Shot> };
}
/** The yard from its five places, then every building of it by itself. */
export const yardPictures = (house: House): string[] => ['muqova', 'kocha', 'tepa', 'orqa', 'dam', ...makeYard(house).sheds.flatMap((s) => (isBuilding(s.kind) ? [`bino-${s.kind}`] : []))];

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

function yardShots(house: House, at: (x: number, up: number, y: number) => [number, number, number]): Record<string, Shot> {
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
  const seat = yard.sheds.find((s) => s.kind === 'ayvoncha') ?? { x: W * 0.3, y: D * 0.8, w: 3000, d: 3000, h: 2600 };
  const inner = seat.x + seat.w / 2 > W / 2 ? -1 : 1;
  return {
    muqova: shot([side * 0.72, 0.11, 1], home, 56, 0.86, { w: 2100, h: 1485 }),
    kocha: shot([side * 0.62, 0.02, 1], [p(0, 0, D), p(W, 0, D), p(0, 2600, D), p(W, 2600, D), p(own.x + own.w / 2, top, own.y + own.d / 2)], 58, 0.93),
    tepa: shot([side * 0.5, 1.05, 1], [...box(0, 0, W, D + yard.street.garden + yard.street.walk, 0), p(own.x + own.w / 2, top, own.y + own.d / 2)], 38, 0.94, { blades: 650_000 }),
    orqa: shot([side * 0.62, 0.42, -1], home, 54, 0.84),
    ...Object.fromEntries(
      yard.sheds.flatMap((s) => {
        if (!isBuilding(s.kind)) return [];
        const low = s.kind === 'hovuz';
        const to = s.x + s.w / 2 > W / 2 ? -1 : 1;
        const frame = box(s.x - 300, s.y, s.x + s.w + 300, s.y + s.d + 600, low ? 300 : s.h + 200);
        const [cx, cy] = [s.x + s.w / 2, s.y + s.d / 2];
        const tall = [{ ...own, h: top }, ...yard.sheds.filter((k) => k !== s && k.kind !== 'so‘ri' && k.kind !== 'hovuz')];
        /** Whether something stands between the camera and the building, or the camera is inside something. */
        const open = ({ camera }: Shot) => {
          const zero = at(0, 0, 0);
          const eye = [(camera.from[0] - zero[0]) * 1000, (camera.from[2] - zero[2]) * 1000] as const;
          return Array.from({ length: 24 }, (_, i) => (i + 1) / 24).every((k) => {
            const [x, y] = [cx + (eye[0] - cx) * k, cy + (eye[1] - cy) * k];
            const high = 1000 + (camera.from[1] * 1000 - 1000) * k;
            // Outside the plot is fine only when looking over the fence.
            if ((x < 300 || x > W - 300 || y < 300 || y > D - 300) && high < 2900) return false;
            return tall.every((r) => x < r.x - 400 || x > r.x + r.w + 400 || y < r.y - 400 || y > r.y + r.d + 400 || high > r.h + 400);
          });
        };
        const up = low ? 0.6 : 0.2;
        const turns: [number, number][] = [[to * 0.55, 1], [-to * 0.55, 1], [to, 0.5], [-to, 0.5], [to * 0.15, 1], [to, 0.1], [-to, 0.1]];
        // Low and from afar looks best; in a crowded yard from nearer with a wider lens, then from higher.
        const shots = [up, 0.45, 0.8, 1.2, 2].flatMap((rise) => [50, 66].flatMap((fov) => turns.map(([x, z]) => shot([x, rise, z], frame, fov, 0.84, { w: 1600, h: 1000 }))));
        return [[`bino-${s.kind}`, shots.find(open) ?? shot([to * 0.2, 3, 1], frame, 50, 0.84, { w: 1600, h: 1000 })]];
      }),
    ),
    dam: shot([inner * 0.3, 0.16, 1], box(seat.x, seat.y, seat.x + seat.w, seat.y + seat.d, seat.h), 52, 0.8),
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
function stagePicture(house: House, id: StagePicture): { model: ReturnType<typeof stageModel>; shot: Shot } {
  const model = stageModel(house, id);
  const [w, h] = [1500, 860];
  const sun: [number, number] = [model.way[0] - 0.9, 1];
  // The block of soil around a trench has edges: all of it has to be in the picture.
  const soil = id === 'qazish' || id === 'poydevor' ? new Box3().setFromObject(model.group) : null;
  const frame = soil ? [0, 1, 2, 3, 4, 5, 6, 7].map((k) => new Vector3(k & 1 ? soil.max.x : soil.min.x, k & 2 ? soil.max.y : soil.min.y, k & 4 ? soil.max.z : soil.min.z)) : model.frame;
  return { model, shot: { w, h, spp: 48, camera: aim(frame, model.way, w, h, 30, 0.9), sun, contrast: 1.2, clear: true, key: 0.3 } };
}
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
        pictures: [`bosqich-${id}`],
        make: () => {
          const { model, shot } = stagePicture(house, id);
          return { scene: stageOf(model.group).shot(shot), shots: { [`bosqich-${id}`]: shot } };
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
    for (const id of stagePictureIds(house)) {
      const { model, shot } = stagePicture(house, id);
      list[`bosqich-${id}`] = flat(model.marks, shot);
    }
  for (const d of details(house, partsOf(scope))) {
    const { model, shot } = detailPicture(house, d);
    list[`qism-${d.id}`] = flat(model.marks, shot);
  }
  return list;
}
