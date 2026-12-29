import { useRef, useState } from 'react';
import { Outlet, useOutletContext, useParams } from 'react-router-dom';
import type { Level, Project } from '../../../shared/domain.js';
import { api } from '../../api/client.js';
import { Failed, Loading } from '../../components/ui.js';
import { useAsync } from '../../hooks/useAsync.js';

interface ProjectState {
  project: Project;
  level: Level;
  pickLevel: (level: Level) => void;
  /** Resolves once the server knows the chosen level: the PDF and a request for a call both use it. */
  saveLevel: () => Promise<void>;
}

function Loaded({ project }: { project: Project }) {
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
    // Nothing depends on it yet; sending the PDF tries again and shows the error.
    saveLevel().catch(() => undefined);
  };
  return <Outlet context={{ project, level, pickLevel, saveLevel } satisfies ProjectState} />;
}

/** Loads the catalog once for its main screen and every list under it. */
export function ProjectData() {
  const { id = '' } = useParams();
  const { data, error, reload } = useAsync(() => api.project(id), id);
  if (error) return <Failed text={error} onRetry={reload} />;
  if (!data) return <Loading />;
  return <Loaded key={data.id} project={data} />;
}

export const useProject = () => useOutletContext<ProjectState>();
