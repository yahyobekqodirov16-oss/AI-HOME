/**
 * Our house as a project of the drawing program OpenPlan3D (MIT, github.com/laanlabs/openPlan3D). It counts in
 * centimetres and keeps the look of every room in the same file, so what the customer chooses on the phone is what the
 * computer draws later.
 */
import { SLAB, type House, type HouseFloor, type HouseSpace } from './house-maker.js';
import { flightsInto, turnsOf } from './house-lists.js';
import { DOORS, FLOORS, RUGS, SOFTS, WALLS, WOODS, by, lookOf, frameOf, openingsLook } from './house-look.js';

const cm = (mm: number) => mm / 10;
const BATH = { id: 'devor-hammom', color: '#e8e6df', map: 'grey_tiles', size: 1.8 };
const LEAF: Record<(typeof DOORS)[number]['id'], string> = { silliq: 'slab', panel: 'victorian', oynali: 'glazed' };

/** Walls as lines that meet in the middle of each other: the program finds rooms by closed lines. */
function centred(house: House, floor: HouseFloor) {
  const half = floor.walls.find((w) => w.outer)!.thickness / 2;
  const across = floor.walls.filter((w) => w.y1 === w.y2).map((w) => w.y1);
  const reach = (y: number) => [-half, house.d + half, ...across].reduce((a, b) => (Math.abs(b - y) < Math.abs(a - y) ? b : a));
  const upright = [-half, house.w + half, ...floor.walls.filter((w) => w.x1 === w.x2).map((w) => w.x1)];
  const reachX = (x: number) => upright.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a));
  return floor.walls.map((w) =>
    w.outer ? w : w.x1 === w.x2 ? { ...w, y1: reach(w.y1), y2: reach(w.y2) } : { ...w, x1: reachX(w.x1), x2: reachX(w.x2) },
  );
}
type Line = ReturnType<typeof centred>[number];
/** The program counts the side of a door from the way its wall is drawn. */
const flipped = (w: Line, into: HouseFloor['gaps'][number]['into']) => {
  const [dx, dy] = ({ up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] } as const)[into ?? 'up'];
  return dy * (w.x2 - w.x1) - dx * (w.y2 - w.y1) > 0;
};

/** Walls along the sides of a room. Half a wall of slack: rooms are measured clear, walls by their middle. */
function around(room: HouseSpace, walls: Line[]): string[] {
  const near = (a: number, b: number, t: number) => Math.abs(a - b) <= t / 2 + 1;
  const overlap = (a1: number, a2: number, b1: number, b2: number) => Math.min(Math.max(a1, a2), b2) - Math.max(Math.min(a1, a2), b1) > 200;
  return walls
    .filter((w) =>
      w.x1 === w.x2
        ? (near(w.x1, room.x, w.thickness) || near(w.x1, room.x + room.w, w.thickness)) && overlap(w.y1, w.y2, room.y, room.y + room.d)
        : (near(w.y1, room.y, w.thickness) || near(w.y1, room.y + room.d, w.thickness)) && overlap(w.x1, w.x2, room.x, room.x + room.w),
    )
    .map((w) => w.id);
}

/** Things of the storey, with the wood, cloth and carpet of their room. */
function pieces(house: House, floor: HouseFloor) {
  return floor.items
    .filter((item) => item.type !== 'stair-u')
    .map((item) => {
      const room = floor.rooms.find((r) => item.x >= r.x && item.x <= r.x + r.w && item.y >= r.y && item.y <= r.y + r.d) as HouseSpace;
      const look = lookOf(house.input, room);
      const [side, at] = item.turn % 180 ? [item.x, item.y] : [item.y, item.x];
      const window = floor.gaps.some(
        (g) => g.kind === 'window' && Math.abs((g.vertical ? g.x : g.y) - side) < 700 && g.vertical === (item.turn % 180 !== 0) && Math.abs((g.vertical ? g.y : g.x) - at) < (g.width + item.w) / 2,
      );
      return { ...item, wood: by(WOODS, item.wood ?? look.wood).color, soft: by(SOFTS, item.soft ?? look.soft).color, rug: by(RUGS, look.rug).colors, clear: !window };
    });
}

/** `aiHome` is read by our viewer only (vendor/openplan3d/src/viewer.ts); the rest is a plain project of the program. */
export function openPlan(house: House, name = 'Uyim'): Record<string, unknown> {
  const { ceiling, steps } = house.tall;
  const { door, doorColor } = openingsLook(house.input);
  const floors = house.floors.map((floor, level) => {
    const own = (id: string) => `q${level + 1}-${id}`;
    const walls = centred(house, floor);
    const wallOf = new Map(walls.map((w) => [w.id, w]));
    const top = level === house.floors.length - 1;
    const opening = (g: HouseFloor['gaps'][number]) => {
      const w = wallOf.get(g.wall)!;
      const length = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
      const position = Math.hypot(g.x - w.x1, g.y - w.y1) / length;
      return { id: own(g.id), wallId: own(g.wall), position, width: cm(g.width), height: cm(g.height) };
    };
    // A passage with turns is one room too; its first part stands for all of them.
    const turned = (r: HouseSpace): HouseSpace[] => {
      const all = [r];
      for (const p of all) for (const t of turnsOf(floor, p)) if (!all.includes(t.room)) all.push(t.room);
      return floor.rooms.filter((q) => all.includes(q));
    };
    // Stairs have no wall to the corridor: for the program they are one room.
    const stairs = floor.rooms.find((r) => r.use === 'stairs');
    const rooms = floor.rooms
      .filter((r) => r !== stairs && !turned(r).slice(1).includes(r))
      .map((r) => {
        const look = lookOf(house.input, r);
        const parts = turned(r);
        const open = stairs && parts.some((p) => (house.ring ? flightsInto(floor, p).length > 0 : p.id.startsWith('yolak')));
        const ids = new Set([...parts.flatMap((p) => around(p, walls)), ...(open ? around(stairs, walls) : [])]);
        return {
          id: own(r.id),
          name: r.name,
          walls: [...ids].map(own),
          area: Math.round(parts.reduce((all, p) => all + p.w * p.d, 0) / 1e4) / 100,
          floorTexture: `pol-${look.floor}`,
          // A bathroom is tiled whatever its walls would be.
          wallColor: r.use === 'bathroom' ? BATH.color : by(WALLS, look.wall).color,
        };
      });
    return {
      id: own('qavat'),
      name: `${level + 1}-qavat`,
      level,
      elevation: cm(level * (ceiling + SLAB)),
      slabThickness: cm(SLAB),
      walls: walls.map((w) => ({
        id: own(w.id),
        start: { x: cm(w.x1), y: cm(w.y1) },
        end: { x: cm(w.x2), y: cm(w.y2) },
        thickness: cm(w.thickness),
        height: cm(ceiling),
      })),
      rooms,
      doors: floor.gaps
        .filter((g) => g.kind !== 'window')
        .map((g) => ({
          ...opening(g),
          type: 'single',
          swingDirection: 'left',
          flipSide: flipped(wallOf.get(g.wall)!, g.into),
          leafStyle: g.kind === 'entry' ? 'victorian' : LEAF[door],
          frameColor: g.kind === 'entry' ? '#553522' : doorColor.color,
        })),
      windows: floor.gaps.filter((g) => g.kind === 'window').map((g) => ({ ...opening(g), sillHeight: cm(g.sill), type: 'casement' })),
      furniture: [],
      stairs: floor.items
        .filter((x) => x.type === 'stair-u')
        .map((x) => ({
          id: own(x.id),
          position: { x: cm(x.x), y: cm(x.y) },
          rotation: x.turn,
          width: cm(x.w),
          depth: cm(x.d),
          riserCount: steps,
          direction: 'up',
          stairType: 'u-shaped',
          height: cm(ceiling + SLAB),
        })),
      columns: [],
      guides: [],
      measurements: [],
      annotations: [],
      textAnnotations: [],
      groups: [],
      ...(top && { roof: { shape: (['flat', 'hip', 'gable'] as const).find((k) => k === house.roof.kind) ?? 'gable', pitch: Math.min(45, Math.round((Math.atan(house.roof.slope) * 180) / Math.PI)), overhang: cm(house.roof.eaves) } }),
    };
  });
  const area = (r: HouseSpace) => ({ name: r.name, x: cm(r.x), y: cm(r.y), w: cm(r.w), d: cm(r.d) });
  return {
    id: 'uyim',
    name,
    floors,
    activeFloorId: floors[0]!.id,
    createdAt: new Date(0).toISOString(),
    updatedAt: new Date(0).toISOString(),
    aiHome: {
      finishes: [BATH, ...WALLS.map((x) => ({ ...x, id: `devor-${x.id}` })), ...FLOORS.map((x) => ({ ...x, id: `pol-${x.id}` }))],
      frame: frameOf(house.input).color,
      floors: house.floors.map((floor, i) => ({
        rooms: floor.rooms.map(area),
        outer: floor.walls.filter((w) => w.outer).map((w) => `q${i + 1}-${w.id}`),
        pieces: pieces(house, floor),
      })),
    },
  };
}
