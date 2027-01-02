/** Tables of the house catalog: rooms, finishes, openings and material quantities, all counted from the same house. */
import { calculateWith, CALCULATORS, type CalcLine } from './calculators.js';
import { FLOORS, WALLS, by, lookOf } from './house-look.js';
import { frontLook, wallLook, areaText, roomNumber, sizeText, wallTop } from './drawing.js';
import { PLINTH, SLAB, WALL, type House, type HouseFloor, type HouseSpace } from './house-maker.js';
import type { FinishId } from './outside-look.js';
import { bricks, masonry, mortar, pitchedRoof } from './house-stages.js';
import { faces, footprint, perimeter, type FaceSide } from './house-shape.js';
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
  /** `Laminat`, `Parket` or `Plitka`: what is counted for it. */
  floorKind: 'Laminat' | 'Parket' | 'Plitka';
  wallFinish: string;
  /** `Bo‘yoq` with its colour, `Plitka` to the ceiling, or a facing over the plaster. */
  wallKind: 'Bo‘yoq' | 'Plitka' | 'Qoplama';
}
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
/** What the customer has chosen for the floor and the walls of this room. */
function finishOf(house: House, room: HouseSpace): Pick<RoomRow, 'floorFinish' | 'floorKind' | 'wallFinish' | 'wallKind'> {
  const look = lookOf(house.input, room);
  const floor = by(FLOORS, look.floor);
  const wall = by(WALLS, look.wall);
  const own = { floorFinish: floor.name, floorKind: floor.kind };
  if (room.use === 'bathroom') return { ...own, wallFinish: 'Plitka', wallKind: 'Plitka' };
  if ('map' in wall) return { ...own, wallFinish: `${wall.name} ko‘rinishli qoplama`, wallKind: 'Qoplama' };
  return { ...own, wallFinish: `Bo‘yoq, ${wall.name.toLowerCase()}`, wallKind: 'Bo‘yoq' };
}
/** Stairs that open into this room from its yard side, in a house of a free outline. */
export const flightsInto = (floor: HouseFloor, room: HouseSpace): HouseSpace[] =>
  floor.rooms.filter((r) => r.use === 'stairs' && r !== room && room.use === 'hallway' && Math.abs(room.y - r.y - r.d - WALL.middle) < 5 && r.x < room.x + room.w && r.x + r.w > room.x);
export interface Turn {
  room: HouseSpace;
  side: 'orqa' | 'ong' | 'old' | 'chap';
  from: number;
  to: number;
}
/** Where a passage is open to another passage: two that meet at a turn have no wall between them. */
export const turnsOf = (floor: HouseFloor, room: HouseSpace): Turn[] =>
  !room.id.startsWith('yolak')
    ? []
    : floor.rooms.filter((r) => r !== room && r.id.startsWith('yolak')).flatMap((r): Turn[] => {
        const near = (p: number, q: number) => Math.abs(p - q) < 2;
        const [x1, x2] = [Math.max(room.x, r.x), Math.min(room.x + room.w, r.x + r.w)];
        const [y1, y2] = [Math.max(room.y, r.y), Math.min(room.y + room.d, r.y + r.d)];
        const side = y2 - y1 > 2 ? (near(r.x, room.x + room.w) ? 'ong' : near(r.x + r.w, room.x) ? 'chap' : null) : x2 - x1 > 2 ? (near(r.y, room.y + room.d) ? 'old' : near(r.y + r.d, room.y) ? 'orqa' : null) : null;
        return side ? [{ room: r, side, ...(side === 'ong' || side === 'chap' ? { from: y1, to: y2 } : { from: x1, to: x2 }) }] : [];
      });
export function roomRows(house: House): RoomRow[] {
  const { ceiling } = house.tall;
  return house.floors.flatMap((floor, f) =>
    floor.rooms.map((room, i) => {
      // Stairs are open to the corridor, so one of their walls is not there, nor the piece of the corridor wall.
      const stairs = room.use === 'stairs' ? room.w : 0;
      const corridor = house.ring ? sum(flightsInto(floor, room).map((r) => r.w)) : room.id.startsWith('yolak') ? sum(floor.rooms.filter((r) => r.use === 'stairs').map((r) => r.w)) : 0;
      const wall = m2((2 * (room.w + room.d) - stairs - corridor - sum(turnsOf(floor, room).map((t) => t.to - t.from))) * ceiling) - holes(floor, room);
      return {
        id: room.id,
        number: roomNumber(f, i),
        name: room.name,
        size: sizeText(room.w, room.d),
        floor: m2(room.w * room.d),
        walls: wall,
        ...finishOf(house, room),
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
  const { ceiling } = house.tall;
  const net = (floor: HouseFloor, thickness: number) => {
    const walls = floor.walls.filter((w) => w.thickness === thickness);
    const ids = new Set(walls.map((w) => w.id));
    // Corners of the outer walls are counted once: the middle line of the ring is exactly that.
    const length = sum(walls.map((w) => Math.abs(w.x2 - w.x1) + Math.abs(w.y2 - w.y1)));
    return m2(length * ceiling) - sum(floor.gaps.filter((g) => ids.has(g.wall)).map((g) => m2(g.width * g.height)));
  };
  const total = (thickness: number) => sum(house.floors.map((f) => net(f, thickness)));
  const outside = sum(house.floors.flatMap((f) => f.gaps.filter((g) => g.kind !== 'door').map((g) => m2(g.width * g.height))));
  return {
    living: sum(roomRows(house).map((r) => r.floor)),
    built: m2(footprint(house)),
    outerWall: total(WALL.outer),
    middleWall: total(WALL.middle),
    partWall: total(WALL.part),
    facade: m2(perimeter(house) * wallTop(house)) - outside,
  };
}

/** Laminate and parquet: 7% goes into cuts, parquet laid as a herringbone needs 10%. */
function boards(kind: 'Laminat' | 'Parket', floor: number): QuantityLine[] {
  if (!floor) return [];
  const area = floor * (kind === 'Parket' ? 1.1 : 1.07);
  return [{ name: `${kind}, ${kind === 'Parket' ? 10 : 7}% zaxira`, value: area, unit: 'm²', digits: 1, packs: kind === 'Laminat' ? `${Math.ceil(area / 2)} × quti (2 m²)` : '' }];
}
const facing = (name: string, walls: number): QuantityLine => ({ name: `${name}, 10% zaxira`, value: walls * 1.1, unit: 'm²', digits: 1, packs: '' });

/** Walls and finishes. Foundation, slabs, reinforcement and the roof are in house-stages.ts. */
export function quantities(house: House): QuantityGroup[] {
  const areas = houseAreas(house);
  const rooms = roomRows(house);
  const of = (kind: RoomRow['floorKind']) => rooms.filter((r) => r.floorKind === kind);
  const tiled = of('Plitka');
  const bathWall = sum(rooms.filter((r) => r.wallKind === 'Plitka').map((r) => r.walls));
  const plastered = sum(rooms.map((r) => r.walls)) - bathWall;
  const faced = rooms.filter((r) => r.wallKind === 'Qoplama');
  const painted = plastered - sum(faced.map((r) => r.walls));
  const ceiling = sum(rooms.map((r) => r.floor));
  // The same walls as in the building stages: lintels and concrete cores are not brick.
  const own = masonry(house);
  const walls = [
    ['Tashqi devor, 38 sm', sum(own.map((f) => f.outer)), WALL.outer],
    ['Ichki devor, 25 sm', sum(own.map((f) => f.middle)), WALL.middle],
    ['Pardevor, 12 sm', sum(own.map((f) => f.part)), WALL.part],
  ] as const;
  const tile = sum(tiled.map((r) => r.floor)) + bathWall;
  const glue = run('yelim', { area: tile });
  const look = frontLook(house);
  const facades = [...finishAreas(house)];
  return [
    {
      name: 'Devorlar',
      about: 'G‘isht 250×120×65 mm. Eshik, deraza va beton qismlar ayirilgan, 5% zaxira qo‘shilgan.',
      lines: [
        ...walls.map(([name, area, thickness]) => ({
          name: `${name} (${areaText(area * 1e6)})`,
          value: bricks(area, thickness),
          unit: 'dona',
          digits: 0,
          packs: '',
        })),
        { name: 'Terish qorishmasi', value: sum(walls.map(([, area, t]) => mortar(area, t))), unit: 'm³', digits: 1, packs: '' },
      ],
    },
    {
      name: 'Ichki pardoz',
      about: 'Suvoq 15 mm, bo‘yoq 2 qavat, siz tanlagan pol va devor bo‘yicha, zaxirasi bilan.',
      lines: [
        pick(run('suvoq', { area: plastered }), 'Gipsli bo‘lsa', 'Gipsli suvoq'),
        pick(run('suvoq', { area: bathWall }), 'Sementli bo‘lsa', 'Sementli suvoq, hammom'),
        pick(run('boyoq', { area: painted + ceiling }), 'Bo‘yoq', 'Devor va shift bo‘yog‘i'),
        pick(run('styajka', { area: ceiling }), 'Qorishma', 'Pol styajkasi, 40 mm'),
        ...(['Laminat', 'Parket'] as const).flatMap((kind) => boards(kind, sum(of(kind).map((r) => r.floor)))),
        ...[...new Set(faced.map((r) => r.wallFinish))].map((name) => facing(name, sum(faced.filter((r) => r.wallFinish === name).map((r) => r.walls)))),
        pick(run('plitka', { area: tile }), 'Zaxira bilan maydon', 'Plitka, pol va hammom devori'),
        pick(glue, 'Yelim', 'Plitka yelimi'),
      ],
    },
    {
      name: 'Tashqi pardoz',
      about: `${look.finish}. Fasad maydoni ${areaText(areas.facade * 1e6)}, eshik va derazasiz.`,
      lines: facades.flatMap(([finish, area]) => facadeLines(finish, area, facades.length > 1)),
    },
  ];
}
/** What one finish of the outside needs; `part`: it is not the only one. */
function facadeLines(finish: FinishId, area: number, part: boolean): QuantityLine[] {
  const where = part ? ` (${areaText(area * 1e6)})` : '';
  const line = (name: string, value: number, unit: string, digits = 1): QuantityLine => ({ name: name + where, value, unit, digits, packs: '' });
  if (finish === 'gisht') return [line(part ? 'Pardoz g‘isht uchun maydon' : 'Fasad maydoni, pardoz g‘isht uchun', area, 'm²')];
  if (finish === 'yogoch') return [line('Fasad taxtasi (planken), 10% zaxira', area * 1.1, 'm²'), line('Taxta ostidagi reyka 50 × 50, har 600 mm', (area / 0.6) * 1.1, 'm', 0), line('Shamoldan himoya plyonkasi', area * 1.15, 'm²')];
  if (finish === 'tosh') return [line('Travertin plita, 10% zaxira', area * 1.1, 'm²'), pick(run('suvoq', { area, layer: 20 }), 'Sementli bo‘lsa', `Tosh ostiga sementli suvoq, 20 mm${where}`)];
  return [pick(run('suvoq', { area, layer: 20 }), 'Sementli bo‘lsa', `Sementli suvoq, 20 mm${where}`), { ...pick(run('boyoq', { area }), 'Bo‘yoq', `Fasad bo‘yog‘i, 2 qavat${where}`), packs: '' }];
}
/** Square metres of every finish of the outside without windows and doors, storey by storey and side by side. */
export function finishAreas(house: House): Map<FinishId, number> {
  const list = new Map<FinishId, number>();
  const high = house.tall.ceiling + SLAB;
  house.floors.forEach((floor, i) => {
    for (const f of faces(house)) {
      const open = sum(floor.gaps.filter((g) => g.wall === f.id).map((g) => m2(g.width * g.height)));
      const { finish } = wallLook(house, i, f.side);
      list.set(finish, (list.get(finish) ?? 0) + m2((f.to - f.from) * high) - open);
    }
  });
  return list;
}
/** What one room needs for its finish. */
export function roomFinish(house: House, row: RoomRow): QuantityLine[] {
  const floor = house.floors.find((f) => f.rooms.some((r) => r.id === row.id)) as HouseFloor;
  const room = floor.rooms.find((r) => r.id === row.id) as HouseSpace;
  const inside = (g: { x: number }) => g.x > room.x && g.x < room.x + room.w;
  const edge = (g: { y: number }) => Math.abs(g.y - room.y) < WALL.outer || Math.abs(g.y - room.y - room.d) < WALL.outer;
  const doors = sum(floor.gaps.filter((g) => g.kind !== 'window' && inside(g) && edge(g)).map((g) => g.width));
  const wet = row.wallKind === 'Plitka';
  const list: QuantityLine[] = [pick(run('styajka', { area: row.floor }), 'Qorishma', 'Pol styajkasi, 40 mm')];
  if (row.floorKind !== 'Plitka') {
    list.push(
      ...boards(row.floorKind, row.floor),
      { name: 'Plintus', value: (2 * (room.w + room.d) - doors) / 1000, unit: 'm', digits: 1, packs: '' },
    );
  }
  const tile = (row.floorKind === 'Plitka' ? row.floor : 0) + (wet ? row.walls : 0);
  if (tile)
    list.push(
      pick(run('plitka', { area: tile }), 'Zaxira bilan maydon', wet ? 'Plitka, pol va devor' : 'Plitka, pol'),
      pick(run('yelim', { area: tile }), 'Yelim', 'Plitka yelimi'),
    );
  if (wet) list.push(pick(run('suvoq', { area: row.walls }), 'Sementli bo‘lsa', 'Sementli suvoq'));
  else list.push(pick(run('suvoq', { area: row.walls }), 'Gipsli bo‘lsa', 'Gipsli suvoq, 15 mm'));
  const plain = row.wallKind === 'Bo‘yoq';
  if (row.wallKind === 'Qoplama') list.push(facing(row.wallFinish, row.walls));
  list.push(pick(run('boyoq', { area: (plain ? row.walls : 0) + row.floor }), 'Bo‘yoq', plain ? 'Devor va shift bo‘yog‘i' : 'Shift bo‘yog‘i'));
  return list;
}

export interface FacadeRow {
  name: string;
  /** Metres and square metres. */
  width: number;
  whole: number;
  holes: number;
  net: number;
  plinth: number;
}
/** Every side of the house for the outside finish. */
export function facadeRows(house: House): FacadeRow[] {
  return (
    [
      ['Old', 'old'],
      ['Orqa', 'orqa'],
      ['O‘ng yon', 'ong'],
      ['Chap yon', 'chap'],
    ] as const satisfies readonly (readonly [string, FaceSide])[]
  ).map(([name, side]) => {
    const walls = faces(house).filter((x) => x.side === side);
    const width = sum(walls.map((x) => x.to - x.from));
    const own = house.floors.flatMap((f) => f.gaps.filter((g) => walls.some((x) => x.id === g.wall)));
    const whole = m2(width * wallTop(house));
    const open = sum(own.map((g) => m2(g.width * g.height)));
    return { name, width: width / 1000, whole, holes: open, net: whole - open, plinth: m2(width * PLINTH) };
  });
}
/** What the outside needs besides the finish of the walls. */
export function outsideExtras(house: House): QuantityLine[] {
  const windows = house.floors.flatMap((f) => f.gaps.filter((g) => g.kind === 'window'));
  const plinth = sum(facadeRows(house).map((r) => r.plinth));
  const roof = pitchedRoof(house);
  return [
    { name: 'Sokol pardozi', value: plinth, unit: 'm²', digits: 1, packs: '' },
    { name: 'Tashqi deraza tokchasi (otliv)', value: sum(windows.map((g) => g.width + 100)) / 1000, unit: 'm', digits: 1, packs: `${windows.length} dona` },
    {
      name: 'Deraza va eshik yonbag‘ri (otkos), 200 mm',
      value: sum(house.floors.flatMap((f) => f.gaps.filter((g) => g.kind !== 'door').map((g) => m2((g.width + 2 * g.height) * 200)))),
      unit: 'm²',
      digits: 1,
      packs: '',
    },
    { name: 'Uy atrofi beton yo‘lagi, 1 m', value: m2((perimeter(house) + 4000) * 1000), unit: 'm²', digits: 1, packs: '' },
    ...(roof?.gable ? [{ name: 'Fronton pardozi', value: roof.gable, unit: 'm²', digits: 1, packs: `${roof.gableCount} ta` }] : []),
  ];
}
export const FOR_ENGINEER =
  'Poydevor, armatura, plita va tom o‘lchamlari odatiy boshlang‘ich qiymat: tuproq tekshirilgach, ularni litsenziyali muhandis hisoblab tasdiqlaydi. Elektr, suv va isitish joylashuvi katalogda bor, hisobi va gaz loyihasi yo‘q.';
