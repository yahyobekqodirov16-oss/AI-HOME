import { useRef, useState } from 'react';
import { Outlet, useOutletContext, useParams } from 'react-router-dom';
import type { Level, Project, ProjectInput } from '../../../shared/domain.js';
import { api } from '../../api/client.js';
import { Failed, Loading } from '../../components/ui.js';
import { useAsync } from '../../hooks/useAsync.js';

interface ProjectState {
  project: Project;
  level: Level;
  pickLevel: (level: Level) => void;
  /** Resolves once the server knows the chosen level: the PDF and a request for a call both use it. */
  saveLevel: () => Promise<void>;
  /** Calculates the catalog again with these answers and today's prices. */
  saveInput: (input: ProjectInput) => Promise<void>;
  /** A customer's catalog opened by an admin: nothing in it can be changed. */
  readOnly: boolean;
}

function Loaded({ project: loaded, readOnly = false }: { project: Project; readOnly?: boolean }) {
  const [project, setProject] = useState(loaded);
  const [level, setLevel] = useState(project.input.level);
  const wanted = useRef(level);
  const saved = useRef(level);
  const queue = useRef<Promise<void>>(Promise.resolve());
  // One at a time, so that quick taps cannot reach the server in the wrong order.
  const saveLevel = () => {
    const work = queue.current.then(async () => {
      const next = wanted.current;
      if (next === saved.current) return;
      await api.setLevel(project.id, next);
      saved.current = next;
    });
    queue.current = work.catch(() => undefined);
    return work;
  };
  const pickLevel = (next: Level) => {
    wanted.current = next;
    setLevel(next);
    if (readOnly) return;
    // Nothing depends on it yet; sending the PDF tries again and shows the error.
    saveLevel().catch(() => undefined);
  };
  const saveInput = async (input: ProjectInput) => {
    // A level still on its way must not arrive after this and undo it.
    await queue.current;
    const next = await api.updateProject(project.id, input);
    wanted.current = saved.current = next.input.level;
    setLevel(next.input.level);
    setProject(next);
  };
  return <Outlet context={{ project, level, pickLevel, saveLevel, saveInput, readOnly } satisfies ProjectState} />;
}

/** Loads the catalog once for its main screen and every list under it. */
export function ProjectData() {
  const { id = '' } = useParams();
  const { data, error, reload } = useAsync(() => api.project(id), id);
  if (error) return <Failed text={error} onRetry={reload} />;
  if (!data) return <Loading />;
  return <Loaded key={data.id} project={data} />;
}

export function LeadProjectData() {
  const { id = '' } = useParams();
  const { data, error, reload } = useAsync(() => api.leadProject(id), id);
  if (error) return <Failed text={error} onRetry={reload} />;
  if (!data) return <Loading />;
  return <Loaded key={data.id} project={data} readOnly />;
}

export const useProject = () => useOutletContext<ProjectState>();
