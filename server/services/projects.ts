import { and, desc, eq, sql } from 'drizzle-orm';
import type { AiDesign, AiNotes, Level, Project, ProjectInput } from '../../shared/domain.js';
import type { Database } from '../db/client.js';
import { projects } from '../db/schema.js';
import { sameSums } from '../../shared/estimate.js';
import { calculate } from './catalog.js';

type Row = typeof projects.$inferSelect;
export const MAX_PHOTOS = 3;

export function toProject(row: Row): Project {
  return {
    id: row.id,
    input: row.input,
    result: row.result,
    photoCount: row.photoFileIds.length,
    aiNotes: row.aiNotes,
    aiDesign: row.aiDesign,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
const own = (id: string, userId: number) => and(eq(projects.id, id), eq(projects.userId, userId));

export async function listProjects(db: Database, userId: number): Promise<Project[]> {
  const rows = await db.select().from(projects).where(eq(projects.userId, userId)).orderBy(desc(projects.createdAt)).limit(30);
  return rows.map(toProject);
}
export async function findProject(db: Database, id: string, userId: number): Promise<Row | undefined> {
  return db.query.projects.findFirst({ where: own(id, userId) });
}
/** The catalog that photos sent to the bot belong to: the one chosen, changed or made last. */
export async function photoProject(db: Database, userId: number): Promise<Row | undefined> {
  return db.query.projects.findFirst({ where: eq(projects.userId, userId), orderBy: desc(projects.updatedAt) });
}
export async function choosePhotoProject(db: Database, id: string, userId: number): Promise<boolean> {
  const rows = await db.update(projects).set({ updatedAt: new Date() }).where(own(id, userId)).returning({ id: projects.id });
  return rows.length > 0;
}
/** Whether calculating the same room today would give other sums. */
export async function isOutdated(db: Database, project: Pick<Project, 'input' | 'result'>): Promise<boolean> {
  try {
    return !sameSums(project.result, await calculate(db, project.input));
  } catch {
    // The city has no prices any more: the old ones are all there is to show.
    return false;
  }
}
export async function createProject(
  db: Database,
  userId: number,
  input: ProjectInput,
  aiDesign: AiDesign | null = null,
): Promise<Project> {
  const [row] = await db
    .insert(projects)
    .values({ userId, input, aiDesign, result: await calculate(db, input) })
    .returning();
  if (!row) throw new Error('Failed to save project');
  return toProject(row);
}
export async function updateProject(db: Database, id: string, userId: number, input: ProjectInput): Promise<Project | undefined> {
  const [row] = await db
    .update(projects)
    .set({ input, result: await calculate(db, input), updatedAt: new Date() })
    .where(own(id, userId))
    .returning();
  return row && toProject(row);
}
/** All levels are calculated already, so choosing another one recalculates nothing. */
export async function setLevel(db: Database, id: string, userId: number, level: Level): Promise<boolean> {
  const rows = await db
    .update(projects)
    .set({ input: sql`jsonb_set(${projects.input}, '{level}', ${JSON.stringify(level)}::jsonb)` })
    .where(own(id, userId))
    .returning({ id: projects.id });
  return rows.length > 0;
}
export async function deleteProject(db: Database, id: string, userId: number): Promise<boolean> {
  return (await db.delete(projects).where(own(id, userId)).returning({ id: projects.id })).length > 0;
}
/** Returns the new photo count, or null when the project already has the maximum. */
export async function addPhoto(db: Database, id: string, fileId: string): Promise<number | null> {
  const [row] = await db
    .update(projects)
    .set({ photoFileIds: sql`array_append(${projects.photoFileIds}, ${fileId})` })
    .where(and(eq(projects.id, id), sql`cardinality(${projects.photoFileIds}) < ${MAX_PHOTOS}`))
    .returning({ photos: projects.photoFileIds });
  return row ? row.photos.length : null;
}
export async function clearPhotos(db: Database, id: string, userId: number): Promise<void> {
  await db.update(projects).set({ photoFileIds: [], aiNotes: null }).where(own(id, userId));
}
export async function saveNotes(db: Database, id: string, notes: AiNotes): Promise<void> {
  await db.update(projects).set({ aiNotes: notes }).where(eq(projects.id, id));
}
