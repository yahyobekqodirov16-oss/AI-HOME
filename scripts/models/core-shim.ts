/** The three helpers of @pascal-app/core that the shapes need, without the editor around them. */
import { z } from 'zod';

export const objectId = (prefix: string) => z.string().default(`${prefix}_1`);
export const nodeType = <T extends string>(type: T) => z.literal(type).default(type);
export const BaseNode = z.object({
  object: z.literal('node').default('node'),
  id: z.string().default('node_1'),
  type: z.string().default('node'),
  name: z.string().optional(),
  parentId: z.string().nullable().default(null),
  visible: z.boolean().default(true),
  metadata: z.unknown().optional(),
});
const unused = () => {
  throw new Error('Not available outside the Pascal editor');
};
export const WallNode = BaseNode;
export const LevelNode = BaseNode;
export const getEffectiveNode = unused;
export const useScene = unused;
export const useLiveNodeOverrides = unused;
export const isCurvedWall = unused;
export const isNativeWall = unused;
export const collectLevelWallSegments = unused;
export const WALL_SNAP_DISTANCE_M = 0;
export const getFloorStackedPosition = unused;
export const getFloorPlacedElevation = unused;
export const getWallBaseElevationForNodes = unused;
export const getWallEffectiveHeightForNodes = unused;
export const nearestWallSegment = unused;
export const findLevelAncestorId = unused;
