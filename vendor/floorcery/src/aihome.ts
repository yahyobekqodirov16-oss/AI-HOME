/** Added for AI HOME: lets the Mini App around this editor read what the customer drew. */
import { levelProjects } from './architecture/core/levels.ts';
import { projectCeilingHeight } from './architecture/core/projectHeights.ts';
import { projectRooms } from './insights/geometry.ts';
import { furnitureInRoom, inferRoomUse } from './insights/roomUse.ts';
import { getEditorHost } from './services/editorHost.ts';
import { flushPlan } from './services/planSession.ts';
import type { Project } from './types/project.ts';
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
/** Only looks: nothing here is saved, so a house made by the Mini App never touches the customer's own plans. */
export type AiHomeViewer = {
  view: (way: 'orbit' | 'top' | 'walk') => void;
  level: (id: string) => void;
  /** The whole floor with room names and sizes, for the catalog. */
  picture: (level: string) => Promise<string>;
  /** One room close up. The floor has to be shown already by picture(). */
  roomPicture: (room: string) => Promise<string>;
};
declare global {
  interface Window {
    aiHomePlan?: AiHomePlan;
    aiHomeViewer?: AiHomeViewer;
    /** Set by the Mini App around this frame, in the project format of the editor. */
    aiHomeHouse?: Project;
  }
}
/** The house to show when the frame was opened with ?korish. */
export const houseToShow = (): Project | undefined =>
  new URLSearchParams(location.search).has('korish') ? window.parent.aiHomeHouse : undefined;

export async function startViewer(): Promise<void> {
  const host = await getEditorHost();
  await host.setView('3d');
  if (new URLSearchParams(location.search).has('yengil'))
    window.dispatchEvent(new CustomEvent('floorplan:studio-3d', { detail: { quality: 'low' } }));
  const press = (selector: string) => document.querySelector<HTMLElement>(selector)?.click();
  const settled = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  window.aiHomeViewer = {
    view: (way) => {
      press(`#modes3d [data-mode="${way === 'walk' ? 'walk' : 'orbit'}"]`);
      if (way !== 'walk') press(way === 'top' ? '#vTop' : '#vIso');
    },
    level: (id) => void host.setActiveLevel(id, { silent: true }),
    picture: async (level) => {
      press('#modes3d [data-mode="orbit"]');
      host.setActiveLevel(level, { silent: true });
      // Furniture models of the floor load after it is shown.
      await settled(1500);
      await host.frameCapture();
      await settled(150);
      return host.capture();
    },
    roomPicture: async (roomId) => {
      if (!(await host.frameCapture({ roomId }))) throw new Error(`No room: ${roomId}`);
      await settled(60);
      return host.capture();
    },
  };
}
/** Appears only when the editor works: the Mini App waits for it. */
export async function startAiHome(): Promise<void> {
  await getEditorHost();
  window.aiHomePlan = { rooms, save: flushPlan };
}
