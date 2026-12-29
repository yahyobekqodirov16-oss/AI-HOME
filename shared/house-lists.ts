/** Tables of the house catalog: rooms, finishes, openings and material quantities, all counted from the same house. */
import { calculateWith, CALCULATORS, type CalcLine } from './calculators.js';
import { FRONT_LOOK, areaText, roomNumber, sizeText, wallTop } from './drawing.js';
import { CEILING, WALL, type House, type HouseFloor, type HouseSpace, type RoomUse } from './house-maker.js';
import { RAW_MATERIALS } from './raw-materials.js';

export interface RoomRow {
  id: string;
  number: string;
  name: string;
  size: string;
  /** Square metres. */
  floor: number;
  walls: number;
  floorFinish: string;
  wallFinish: string;
}
type Finish = 'laminat' | 'plitka';
const FLOOR: Record<RoomUse, Finish> = {
  bedroom: 'laminat',
  living: 'laminat',
  office: 'laminat',
  kitchen: 'plitka',
  hallway: 'plitka',
  stairs: 'plitka',
  storage: 'plitka',
  bathroom: 'plitka',
};
const m2 = (mm2: number) => mm2 / 1e6;
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);

/** Openings in the walls of a room, both its own door and the windows. */
function holes(floor: HouseFloor, room: HouseSpace): number {
  const reach = WALL.outer;
  return sum(
    floor.gaps
      .filter((g) => {
        const inX = g.x >= room.x - (g.vertical ? reach : 0) && g.x <= room.x + room.w + (g.vertical ? reach : 0);
        const inY = g.y >= room.y - (g.vertical ? 0 : reach) && g.y <= room.y + room.d + (g.vertical ? 0 : reach);
        return inX && inY;
      })
      .map((g) => m2(g.width * g.height)),
  );
}
export function roomRows(house: House): RoomRow[] {
  return house.floors.flatMap((floor, f) =>
    floor.rooms.map((room, i) => {
      // Stairs are open to the corridor, so one of their walls is not there, nor the piece of the corridor wall.
      const stairs = room.use === 'stairs' ? room.w : 0;
      const corridor = room.id.startsWith('yolak') ? sum(floor.rooms.filter((r) => r.use === 'stairs').map((r) => r.w)) : 0;
      const wall = m2((2 * (room.w + room.d) - stairs - corridor) * CEILING) - holes(floor, room);
      return {
        id: room.id,
        number: roomNumber(f, i),
        name: room.name,
        size: sizeText(room.w, room.d),
        floor: m2(room.w * room.d),
        walls: wall,
        floorFinish: FLOOR[room.use] === 'laminat' ? 'Laminat' : 'Plitka',
        wallFinish: room.use === 'bathroom' ? 'Plitka' : 'Suvoq, bo‘yoq yoki oboy',
      };
    }),
  );
}

export interface QuantityLine {
  name: string;
  /** Exact need with the usual reserve. */
  value: number;
  unit: string;
  digits: number;
  /** What to ask for in a shop. */
  packs: string;
}
export interface QuantityGroup {
  name: string;
  about: string;
  lines: QuantityLine[];
}

function run(id: string, values: Record<string, number>): CalcLine[] {
  const calculator = CALCULATORS.find((c) => c.id === id);
  if (!calculator) throw new Error(`No calculator: ${id}`);
  const all = { ...Object.fromEntries(calculator.fields.map((x) => [x.key, x.value])), ...values };
  const result = calculateWith(calculator, all);
  if ('error' in result) throw new Error(`${id}: ${result.error}`);
  return result.lines;
}
const pick = (lines: CalcLine[], label: string, name = label): QuantityLine => {
  const line = lines.find((l) => l.label === label);
  if (!line) throw new Error(`No line: ${label}`);
  const material = RAW_MATERIALS.find((m) => m.id === line.materialId);
  return {
    name,
    value: line.value,
    unit: line.unit,
    digits: line.digits ?? 0,
    packs: material && material.packSize > 1 ? `${Math.ceil(line.value / material.packSize)} × ${material.packName}` : '',
  };
};

export interface HouseAreas {
  living: number;
  built: number;
  outerWall: number;
  middleWall: number;
  partWall: number;
  facade: number;
}
export function houseAreas(house: House): HouseAreas {
  const net = (floor: HouseFloor, thickness: number) => {
    const walls = floor.walls.filter((w) => w.thickness === thickness);
    const ids = new Set(walls.map((w) => w.id));
    // Corners of the outer walls are counted once: the middle line of the ring is exactly that.
    const length = sum(walls.map((w) => Math.abs(w.x2 - w.x1) + Math.abs(w.y2 - w.y1)));
    return m2(length * CEILING) - sum(floor.gaps.filter((g) => ids.has(g.wall)).map((g) => m2(g.width * g.height)));
  };
  const total = (thickness: number) => sum(house.floors.map((f) => net(f, thickness)));
  const outside = sum(house.floors.flatMap((f) => f.gaps.filter((g) => g.kind !== 'door').map((g) => m2(g.width * g.height))));
  return {
    living: sum(roomRows(house).map((r) => r.floor)),
    built: m2(house.outerW * house.outerD),
    outerWall: total(WALL.outer),
    middleWall: total(WALL.middle),
    partWall: total(WALL.part),
    facade: m2(2 * (house.outerW + house.outerD) * wallTop(house)) - outside,
  };
}

/** Walls and finishes only: foundation, slabs, reinforcement and roof structure are for an engineer to calculate. */
export function quantities(house: House): QuantityGroup[] {
  const areas = houseAreas(house);
  const rooms = roomRows(house);
  const of = (finish: string) => rooms.filter((r) => r.floorFinish === finish);
  const laminate = of('Laminat');
  const tiled = of('Plitka');
  const bathWall = sum(rooms.filter((r) => r.wallFinish === 'Plitka').map((r) => r.walls));
  const painted = sum(rooms.map((r) => r.walls)) - bathWall;
  const ceiling = sum(rooms.map((r) => r.floor));
  // The calculator takes a wall one metre long: only the area matters.
  const brick = (area: number, rows: number) => run('gisht', { length: 10, height: area / 10, rows });
  const walls = [brick(areas.outerWall, 3), brick(areas.middleWall, 2), brick(areas.partWall, 1)] as const;
  const mortar = sum(walls.map((w) => pick(w, 'Qorishma').value));
  const tile = sum(tiled.map((r) => r.floor)) + bathWall;
  const glue = run('yelim', { area: tile });
  const look = FRONT_LOOK[house.input.front];
  const brickFront = house.input.front === 'gishtli';
  return [
    {
      name: 'Devorlar',
      about: 'G‘isht 250×120×65 mm. Eshik va deraza o‘rni ayirilgan, 5% zaxira qo‘shilgan.',
      lines: [
        pick(walls[0], 'G‘isht', `Tashqi devor, 38 sm (${areaText(areas.outerWall * 1e6)})`),
        pick(walls[1], 'G‘isht', `Ichki devor, 25 sm (${areaText(areas.middleWall * 1e6)})`),
        pick(walls[2], 'G‘isht', `Pardevor, 12 sm (${areaText(areas.partWall * 1e6)})`),
        { name: 'Terish qorishmasi', value: mortar, unit: 'm³', digits: 1, packs: '' },
      ],
    },
    {
      name: 'Ichki pardoz',
      about: 'Suvoq 15 mm, bo‘yoq 2 qavat, plitka va laminat zaxirasi bilan.',
      lines: [
        pick(run('suvoq', { area: painted }), 'Gipsli bo‘lsa', 'Gipsli suvoq'),
        pick(run('suvoq', { area: bathWall }), 'Sementli bo‘lsa', 'Sementli suvoq, hammom'),
        pick(run('boyoq', { area: painted + ceiling }), 'Bo‘yoq', 'Devor va shift bo‘yog‘i'),
        pick(run('styajka', { area: ceiling }), 'Qorishma', 'Pol styajkasi, 40 mm'),
        {
          name: 'Laminat',
          value: sum(laminate.map((r) => r.floor)) * 1.07,
          unit: 'm²',
          digits: 1,
          packs: `${Math.ceil((sum(laminate.map((r) => r.floor)) * 1.07) / 2)} × quti (2 m²)`,
        },
        pick(run('plitka', { area: tile }), 'Zaxira bilan maydon', 'Plitka, pol va hammom devori'),
        pick(glue, 'Yelim', 'Plitka yelimi'),
      ],
    },
    {
      name: 'Tashqi pardoz',
      about: `${look.finish}. Fasad maydoni ${areaText(areas.facade * 1e6)}, eshik va derazasiz.`,
      lines: brickFront
        ? [{ name: 'Fasad maydoni, pardoz g‘isht uchun', value: areas.facade, unit: 'm²', digits: 1, packs: '' }]
        : [
            pick(run('suvoq', { area: areas.facade, layer: 20 }), 'Sementli bo‘lsa', 'Sementli suvoq, 20 mm'),
            { ...pick(run('boyoq', { area: areas.facade }), 'Bo‘yoq', 'Fasad bo‘yog‘i, 2 qavat'), packs: '' },
          ],
    },
  ];
}
export const FOR_ENGINEER =
  'Poydevor, qavatlararo plita, armatura, tom konstruksiyasi, gaz va elektr bu hisobga kirmagan: ularni litsenziyali muhandis hisoblaydi.';
