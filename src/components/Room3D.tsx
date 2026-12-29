import { useEffect, useRef, useState } from 'react';
import type { EstimateLine, Level, ProjectInput } from '../../shared/domain.js';
import { roomPlan } from '../../shared/room-plan.js';
import { loadModels, modelNames } from '../three/fixtures.js';
import { showRoom } from '../three/room-scene.js';

/** Loaded on demand: three.js is larger than the rest of the app together. */
export default function Room3D({ input, level, lines }: { input: ProjectInput; level: Level; lines: EstimateLine[] }) {
  const host = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  useEffect(() => {
    const box = host.current;
    if (!box) return;
    let gone = false;
    let close: (() => void) | undefined;
    setState('loading');
    const names = modelNames(
      roomPlan(input).fixtures.map((f) => f.kind),
      level,
    );
    loadModels(names)
      .then((models) => {
        if (gone) return;
        close = showRoom(box, { input, level, lines, models, background: getComputedStyle(box).backgroundColor });
        setState('ready');
      })
      .catch((error: unknown) => {
        console.error('3D view failed:', error);
        if (!gone) setState('failed');
      });
    return () => {
      gone = true;
      close?.();
    };
  }, [input, level, lines]);
  return (
    <>
      <div
        ref={host}
        className="room3d"
        hidden={state === 'failed'}
        role="img"
        aria-label="Hammomning 3D ko‘rinishi"
        aria-busy={state === 'loading'}
      />
      {state === 'failed' ? (
        <p className="error">3D ko‘rinish ochilmadi. Internetni tekshiring yoki “Chizma” bo‘limidan foydalaning.</p>
      ) : (
        <div className="muted">
          {state === 'loading'
            ? '3D ko‘rinish yuklanmoqda…'
            : 'Yonga surib aylantiring, ikki barmoq bilan yaqinlashtiring. Jihozlar shakli namuna.'}
        </div>
      )}
    </>
  );
}
