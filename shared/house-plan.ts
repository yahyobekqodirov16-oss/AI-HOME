/** Rooms drawn in the house plan editor (vendor/floorcery), turned into the answers a bathroom catalog starts from. */
import type { FixtureKind, Placed, ProjectInput } from './domain.js';
import { snapToWall } from './room-plan.js';

/** What the editor's window.aiHomePlan.rooms() gives, in millimetres. y grows downwards. */
export interface HouseRoom {
  id: string;
  name: string;
  use: string | null;
  height: number;
  poly: [number, number][];
  /** Every door of the floor, not only this room's. */
  doors: { x: number; y: number; width: number; height: number | null }[];
  items: { type: string; x: number; y: number }[];
}
export interface HouseBath extends Pick<ProjectInput, 'length' | 'width' | 'height' | 'wet'> {
  doorWidth?: number;
  doorHeight?: number;
  doorAt?: number;
  layout?: Placed[];
  /** False for an L-shaped room: the sizes are then those of the rectangle around it. */
  rectangular: boolean;
}

const KINDS: Record<string, FixtureKind> = {
  shower: 'dush',
  showertray: 'dush',
  bathtub: 'vanna',
  toilet: 'unitaz',
  bidettoilet: 'unitaz',
  vanity: 'rakovina',
};
/** A door stands inside the wall, so its middle is this far from the room at most. */
const WALL = 400;
const metres = (mm: number) => Math.round(mm / 10) / 100;

export const isBath = (room: HouseRoom): boolean => room.use === 'bathroom' || room.use === 'toilet';

export function bathOf(room: HouseRoom): HouseBath {
  const xs = room.poly.map(([x]) => x);
  const ys = room.poly.map(([, y]) => y);
  const [x0, y0] = [Math.min(...xs), Math.min(...ys)];
  const [a, b] = [Math.max(...xs) - x0, Math.max(...ys) - y0];
  const area = Math.abs(
    room.poly.reduce((sum, [x, y], i) => {
      const [nx, ny] = room.poly[(i + 1) % room.poly.length] ?? [x, y];
      return sum + x * ny - nx * y;
    }, 0) / 2,
  );
  const [W, H] = [Math.max(a, b), Math.min(a, b)];

  // The door of this room: the nearest one that stands in one of its walls.
  const door = room.doors
    .flatMap((d) => {
      const [x, y] = [d.x - x0, d.y - y0];
      const along = x >= 0 && x <= a;
      const across = y >= 0 && y <= b;
      return [
        along && { d, side: 'bottom' as const, far: Math.abs(y - b) },
        along && { d, side: 'top' as const, far: Math.abs(y) },
        across && { d, side: 'left' as const, far: Math.abs(x) },
        across && { d, side: 'right' as const, far: Math.abs(x - a) },
      ].filter((s) => s !== false);
    })
    .filter((s) => s.far <= WALL)
    .sort((p, q) => p.far - q.far)[0];

  // Our drawing has the door in the bottom wall, so the room is turned, never mirrored.
  const turn = (x: number, y: number) => {
    if (door?.side === 'top') return { x: a - x, y: b - y };
    if (door?.side === 'left') return { x: y, y: a - x };
    if (door?.side === 'right') return { x: b - y, y: x };
    return { x, y };
  };
  const wall = door && (door.side === 'top' || door.side === 'bottom' ? a : b);
  /** Our drawing also has the door in a long wall. When it is in a short one, the app places everything itself. */
  const same = wall !== undefined && wall >= W - 10;

  const found = new Map<FixtureKind, Placed>();
  for (const item of room.items) {
    const kind = KINDS[item.type];
    if (!kind || found.has(kind)) continue;
    const { x, y } = turn(item.x - x0, item.y - y0);
    found.set(kind, snapToWall(kind, { x: x / 1000, y: y / 1000 }, W / 1000, H / 1000));
  }
  const wet = found.has('vanna') && !found.has('dush') && W >= 1700 ? 'vanna' : 'dush';
  const layout = [wet, 'unitaz', 'rakovina'].map((kind) => found.get(kind as FixtureKind)).filter((p) => p !== undefined);

  const doorWidth = door && metres(door.d.width);
  return {
    length: metres(W),
    width: metres(H),
    height: metres(room.height),
    wet,
    rectangular: a * b > 0 && area / (a * b) > 0.95,
    ...(door && doorWidth && { doorWidth }),
    ...(door?.d.height && { doorHeight: metres(door.d.height) }),
    ...(door && same && { doorAt: Math.max(0, metres(turn(door.d.x - x0, door.d.y - y0).x - door.d.width / 2)) }),
    ...(same && layout.length === 3 && { layout }),
  };
}
