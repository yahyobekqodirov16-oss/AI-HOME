/** Schematic top view of the room, in metres. Shared by the Mini App (SVG) and the PDF. */
import { RULES } from './estimate.js';
import { BATH_LENGTH, type FixtureKind, type Placed, type ProjectInput, type WallSide } from './domain.js';

export type { FixtureKind, WallSide };

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Fixture extends Box {
  kind: FixtureKind;
  /** The wall behind the fixture. */
  wall: WallSide;
  label: string;
}
export interface RoomPlan {
  /** Horizontal side is always the longer one. */
  width: number;
  height: number;
  door: { x: number; width: number };
  fixtures: Fixture[];
  /** False when not everything could be placed without overlap. */
  fits: boolean;
  /** Fixtures that stand on something else or in front of the door. */
  clashes: FixtureKind[];
}

const overlaps = (a: Box, b: Box): boolean =>
  a.x < b.x + b.w - 1e-6 && b.x < a.x + a.w - 1e-6 && a.y < b.y + b.h - 1e-6 && b.y < a.y + a.h - 1e-6;

/** All places against a wall: far wall first, then the sides, then the door wall. */
function* alongWalls(W: number, H: number, along: number, depth: number): Generator<Box & { front: Box; wall: WallSide }> {
  const step = 0.05;
  const clear = 0.55;
  for (let x = 0; x + along <= W + 1e-6; x += step)
    yield { x, y: 0, w: along, h: depth, front: { x, y: depth, w: along, h: clear }, wall: 'top' as const };
  for (let y = 0; y + along <= H + 1e-6; y += step)
    yield { x: 0, y, w: depth, h: along, front: { x: depth, y, w: clear, h: along }, wall: 'left' as const };
  for (let y = 0; y + along <= H + 1e-6; y += step)
    yield { x: W - depth, y, w: depth, h: along, front: { x: W - depth - clear, y, w: clear, h: along }, wall: 'right' as const };
  for (let x = 0; x + along <= W + 1e-6; x += step)
    yield {
      x,
      y: H - depth,
      w: along,
      h: depth,
      front: { x, y: H - depth - clear, w: along, h: clear },
      wall: 'bottom' as const,
    };
}

/** Size along the wall and out of the wall. */
const SIZES: Record<FixtureKind, { along: number; depth: number; label: string }> = {
  dush: { along: RULES.shower.along, depth: RULES.shower.across, label: 'Dush' },
  vanna: { along: BATH_LENGTH, depth: RULES.bath.across, label: 'Vanna' },
  unitaz: { along: 0.4, depth: 0.65, label: 'Unitaz' },
  rakovina: { along: 0.6, depth: 0.45, label: 'Rakovina' },
};
const wallLength = (wall: WallSide, W: number, H: number) => (wall === 'top' || wall === 'bottom' ? W : H);
const between = (value: number, max: number) => Math.min(Math.max(0, value), Math.max(0, max));

function standing({ kind, wall, at }: Placed, W: number, H: number): Fixture {
  const { along, depth, label } = SIZES[kind];
  const x = between(at, wallLength(wall, W, H) - along);
  const box =
    wall === 'top' || wall === 'bottom'
      ? { x, y: wall === 'top' ? 0 : H - depth, w: along, h: depth }
      : { x: wall === 'left' ? 0 : W - depth, y: x, w: depth, h: along };
  return { ...box, kind, wall, label };
}

/** The place against the nearest wall for a fixture whose centre is dragged to this point. */
export function snapToWall(kind: FixtureKind, point: { x: number; y: number }, W: number, H: number): Placed {
  const { along } = SIZES[kind];
  const walls = (
    [
      ['top', point.y, point.x],
      ['bottom', H - point.y, point.x],
      ['left', point.x, point.y],
      ['right', W - point.x, point.y],
    ] as const
  ).filter(([wall]) => wallLength(wall, W, H) >= along - 1e-6);
  const [wall, , along0] = walls.reduce((a, b) => (b[1] < a[1] ? b : a), walls[0] ?? (['top', 0, point.x] as const));
  const at = between(along0 - along / 2, wallLength(wall, W, H) - along);
  return { kind, wall, at: Math.round(at * 20) / 20 };
}

/** The fixtures as the customer can move them, whether they moved any before or not. */
export function layoutOf(plan: RoomPlan): Placed[] {
  return plan.fixtures.map(({ kind, wall, x, y }) => ({
    kind,
    wall,
    at: Math.round((wall === 'top' || wall === 'bottom' ? x : y) * 100) / 100,
  }));
}

/** What the customer arranged by hand; null when it does not describe this room. */
function ownPlan(input: ProjectInput, W: number, H: number, door: RoomPlan['door'], entry: Box): RoomPlan | null {
  const wanted: FixtureKind[] = [input.wet, 'unitaz', 'rakovina'];
  const placed = wanted.map((kind) => input.layout?.find((p) => p.kind === kind));
  if (!placed.every((p) => p !== undefined)) return null;
  const fixtures = placed.map((p) => standing(p, W, H));
  const clashes = fixtures
    .filter((f) => overlaps(f, entry) || fixtures.some((g) => g !== f && overlaps(f, g)))
    .map((f) => f.kind);
  return { width: W, height: H, door, fixtures, clashes, fits: clashes.length === 0 };
}

export function roomPlan(input: ProjectInput): RoomPlan {
  const W = Math.max(input.length, input.width);
  const H = Math.min(input.length, input.width);
  const doorX = input.doorAt === undefined ? Math.max(0, W - input.doorWidth - 0.15) : between(input.doorAt, W - input.doorWidth);
  const door = { x: doorX, width: Math.min(input.doorWidth, W) };
  const entry: Box = { x: door.x, y: Math.max(0, H - 0.6), w: door.width, h: 0.6 };

  const own = input.layout && ownPlan(input, W, H, door, entry);
  if (own) return own;

  const wetBoxes: (Box & { wall: WallSide })[] = [];
  if (input.wet === 'dush') {
    wetBoxes.push({ x: 0, y: 0, w: RULES.shower.along, h: RULES.shower.across, wall: 'top' });
  } else {
    const { along, across } = RULES.bath;
    if (H >= along) wetBoxes.push({ x: 0, y: 0, w: across, h: along, wall: 'left' });
    if (W >= along) wetBoxes.push({ x: 0, y: 0, w: along, h: across, wall: 'top' });
  }
  const inside = (b: Box): boolean => b.x >= -1e-6 && b.y >= -1e-6 && b.x + b.w <= W + 1e-6 && b.y + b.h <= H + 1e-6;
  const wetKind = input.wet;
  const wetLabel = input.wet === 'dush' ? 'Dush' : 'Vanna';

  for (const wet of wetBoxes) {
    if (!inside(wet) || overlaps(wet, entry)) continue;
    for (const toilet of alongWalls(W, H, 0.4, 0.65)) {
      const free = { x: toilet.x - 0.15, y: toilet.y, w: toilet.w + 0.3, h: toilet.h };
      if (overlaps(free, wet) || overlaps(toilet, entry)) continue;
      if (!inside(toilet.front) || overlaps(toilet.front, wet)) continue;
      for (const basin of alongWalls(W, H, 0.6, 0.45)) {
        if (overlaps(basin, wet) || overlaps(basin, entry) || overlaps(basin, free)) continue;
        if (overlaps(basin, toilet.front) || !inside(basin.front)) continue;
        if (overlaps(basin.front, wet) || overlaps(basin.front, toilet)) continue;
        const strip = ({ x, y, w, h, wall }: Box & { wall: WallSide }) => ({ x, y, w, h, wall });
        return {
          width: W,
          height: H,
          door,
          fits: true,
          clashes: [],
          fixtures: [
            { ...wet, kind: wetKind, label: wetLabel },
            { ...strip(toilet), kind: 'unitaz', label: 'Unitaz' },
            { ...strip(basin), kind: 'rakovina', label: 'Rakovina' },
          ],
        };
      }
    }
  }
  const only = wetBoxes.find((b) => inside(b));
  return {
    width: W,
    height: H,
    door,
    fits: false,
    clashes: [],
    fixtures: only ? [{ ...only, kind: wetKind, label: wetLabel }] : [],
  };
}

/** A complete arrangement to start from: the planned one, or everything along the walls when that did not fit. */
export function startLayout(input: ProjectInput): Placed[] {
  const planned = layoutOf(roomPlan(input));
  const all: Placed[] = [
    { kind: input.wet, wall: Math.max(input.length, input.width) >= SIZES[input.wet].along ? 'top' : 'left', at: 0 },
    { kind: 'unitaz', wall: 'left', at: 10 },
    { kind: 'rakovina', wall: 'top', at: 10 },
  ];
  const W = Math.max(input.length, input.width);
  const H = Math.min(input.length, input.width);
  return all.map((p) => {
    const { wall, at } = planned.find((x) => x.kind === p.kind) ?? p;
    const { x, y } = standing({ kind: p.kind, wall, at }, W, H);
    return { kind: p.kind, wall, at: wall === 'top' || wall === 'bottom' ? x : y };
  });
}
