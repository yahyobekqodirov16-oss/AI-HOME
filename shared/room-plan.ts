/** Schematic top view of the room, in metres. Shared by the Mini App (SVG) and the PDF. */
import { RULES } from './estimate.js';
import type { ProjectInput } from './domain.js';

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export type FixtureKind = 'dush' | 'vanna' | 'unitaz' | 'rakovina';
/** Named as on the drawing: the door is always in the bottom wall. */
export type WallSide = 'top' | 'left' | 'right' | 'bottom';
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

export function roomPlan(input: ProjectInput): RoomPlan {
  const W = Math.max(input.length, input.width);
  const H = Math.min(input.length, input.width);
  const doorX = Math.max(0, W - input.doorWidth - 0.15);
  const door = { x: doorX, width: Math.min(input.doorWidth, W) };
  const entry: Box = { x: door.x, y: Math.max(0, H - 0.6), w: door.width, h: 0.6 };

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
    fixtures: only ? [{ ...only, kind: wetKind, label: wetLabel }] : [],
  };
}
