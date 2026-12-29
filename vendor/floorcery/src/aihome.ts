/** Added for AI HOME: lets the Mini App around this editor read what the customer drew. */
import { levelProjects } from './architecture/core/levels.ts';
import { projectCeilingHeight } from './architecture/core/projectHeights.ts';
import { projectRooms } from './insights/geometry.ts';
import { furnitureInRoom, inferRoomUse } from './insights/roomUse.ts';
import { getEditorHost } from './services/editorHost.ts';
import { flushPlan } from './services/planSession.ts';
import { translateName } from './i18n/index.ts';

/** Millimetres everywhere, as in the plan. The same shape is described in the Mini App's shared/house-plan.ts. */
export type AiHomeRoom = {
  id: string;
  name: string;
  use: string | null;
  height: number;
  poly: [number, number][];
  /** All doors of the floor: which of them open into the room is decided by the Mini App. */
  doors: { x: number; y: number; width: number; height: number | null }[];
  items: { type: string; x: number; y: number }[];
};

async function rooms(): Promise<AiHomeRoom[]> {
  const host = await getEditorHost();
  return levelProjects(host.getProject()).flatMap(({ project }) => {
    const furniture = project.furniture ?? [];
    const { doors: built = [], slides = [] } = project.architecture ?? {};
    const doors = [
      ...built.map((d) => ({ rect: d.rect, width: d.len, height: d.height ?? null })),
      ...slides.map(({ rect }) => ({
        rect,
        width: Math.max(Math.abs(rect[2] - rect[0]), Math.abs(rect[3] - rect[1])),
        height: null,
      })),
    ].map(({ rect, width, height }) => ({ x: (rect[0] + rect[2]) / 2, y: (rect[1] + rect[3]) / 2, width, height }));
    for (const f of furniture)
      if (/^door/.test(f.type)) doors.push({ x: f.cx, y: f.cy, width: f.w, height: f.h ?? null });
    return projectRooms(project).map((room) => ({
      id: room.id,
      name: translateName(room.name),
      use: inferRoomUse(room, furniture, room.settings).use,
      height: projectCeilingHeight(project.architecture, project.demolished),
      poly: room.poly,
      doors,
      items: furnitureInRoom(room, furniture).map((f) => ({ type: f.type, x: f.cx, y: f.cy })),
    }));
  });
}

export type AiHomePlan = { rooms: () => Promise<AiHomeRoom[]>; save: () => Promise<boolean> };
declare global {
  interface Window {
    aiHomePlan?: AiHomePlan;
  }
}
/** Appears only when the editor works: the Mini App waits for it. */
export async function startAiHome(): Promise<void> {
  await getEditorHost();
  window.aiHomePlan = { rooms, save: flushPlan };
}
