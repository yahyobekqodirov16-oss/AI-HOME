import type { EstimateLine, Level, ProjectInput } from '../../shared/domain.js';
import { roomPlan } from '../../shared/room-plan.js';
import { loadModels, modelNames } from './fixtures.js';
import { showRoom } from './room-scene.js';

/** The furnished room as a picture for the PDF. */
export async function roomPicture(input: ProjectInput, level: Level, lines: EstimateLine[]): Promise<string> {
  const host = document.createElement('div');
  Object.assign(host.style, { position: 'fixed', left: '-2000px', top: '0', width: '760px', height: '440px' });
  document.body.append(host);
  try {
    const kinds = roomPlan(input).fixtures.map((f) => f.kind);
    const models = await loadModels(modelNames(kinds, level, input));
    const view = showRoom(host, { input, level, lines, models, background: '#ffffff' });
    try {
      return view.picture();
    } finally {
      view.close();
    }
  } finally {
    host.remove();
  }
}
