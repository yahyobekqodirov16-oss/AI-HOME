/** Names of the 3D pictures of the building stages: made on the phone, printed by the server. */
import type { House } from './house-maker.js';

export const STAGE_PICTURES = ['yer', 'qazish', 'poydevor', 'devor1', 'devor2', 'yopma', 'tom'] as const;
export type StagePicture = (typeof STAGE_PICTURES)[number];
export const stagePictureIds = (house: House): StagePicture[] => STAGE_PICTURES.filter((id) => id !== 'devor2' || house.floors.length > 1);
