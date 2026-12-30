import { THINGS, isBuilding } from '../../shared/yard-things.js';

/** Rooms and buildings that were made by themselves, kept on this phone. */
export const ROOM_NAMES = { mehmonxona: 'Mehmonxona', yotoqxona: 'Yotoqxona', oshxona: 'Oshxona', 'ish-xonasi': 'Ish xonasi' } as const;
export type RoomKind = keyof typeof ROOM_NAMES;
export const roomKey = (kind: RoomKind) => `ai-home:xona:${kind}`;
export const buildingKey = (kind: string) => `ai-home:bino:${kind}`;

export function savedParts(): { to: string; name: string; about: string }[] {
  try {
    const rooms = (Object.keys(ROOM_NAMES) as RoomKind[]).filter((k) => localStorage.getItem(roomKey(k)));
    const buildings = Object.keys(THINGS).filter((k) => isBuilding(k) && localStorage.getItem(buildingKey(k)));
    return [
      ...rooms.map((k) => ({ to: `/room/${k}`, name: ROOM_NAMES[k], about: 'Alohida xona' })),
      ...buildings.map((k) => ({ to: `/building/${k}`, name: THINGS[k as keyof typeof THINGS].name, about: 'Alohida bino' })),
    ];
  } catch {
    return [];
  }
}
