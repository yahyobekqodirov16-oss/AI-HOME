import { desc, eq } from 'drizzle-orm';
import type { z } from 'zod';
import type { Lead, LeadStatus, leadInput, Project } from '../../shared/domain.js';
import type { Database } from '../db/client.js';
import { leads, projects, users } from '../db/schema.js';
import { toProject } from './projects.js';

export async function createLead(
  db: Database,
  userId: number,
  projectId: string | null,
  input: z.output<typeof leadInput>,
): Promise<void> {
  await db.insert(leads).values({ userId, projectId, ...input });
}

export async function listLeads(db: Database): Promise<Lead[]> {
  const rows = await db
    .select({ lead: leads, firstName: users.firstName, username: users.username, input: projects.input, result: projects.result })
    .from(leads)
    .innerJoin(users, eq(leads.userId, users.telegramId))
    .leftJoin(projects, eq(leads.projectId, projects.id))
    .orderBy(desc(leads.createdAt))
    .limit(100);
  return rows.map(({ lead, firstName, username, input, result }) => ({
    id: lead.id,
    firstName,
    username,
    phone: lead.phone,
    note: lead.note,
    status: lead.status,
    project: input && result ? { input, total: result.levels[input.level].total } : null,
    createdAt: lead.createdAt.toISOString(),
  }));
}

export async function leadProject(db: Database, leadId: string): Promise<Project | null> {
  const [row] = await db
    .select({ project: projects })
    .from(leads)
    .innerJoin(projects, eq(leads.projectId, projects.id))
    .where(eq(leads.id, leadId));
  return row ? toProject(row.project) : null;
}

export async function setLeadStatus(db: Database, id: string, status: LeadStatus): Promise<boolean> {
  return (await db.update(leads).set({ status }).where(eq(leads.id, id)).returning({ id: leads.id })).length > 0;
}
