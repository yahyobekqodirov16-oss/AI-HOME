import { useEffect, useRef, useState } from 'react';
import type { EstimateLine, Level, ProjectInput } from '../../shared/domain.js';
import { roomPlan } from '../../shared/room-plan.js';
import { loadModels, modelNames } from '../three/fixtures.js';
import { showRoom, type OnMove, type RoomView } from '../three/room-scene.js';

interface Props {
  input: ProjectInput;
  level: Level;
  lines: EstimateLine[];
  /** Lets the customer drag fixtures. */
  onMove?: OnMove;
}

/** Loaded on demand: three.js is larger than the rest of the app together. */
export default function Room3D({ input, level, lines, onMove }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<RoomView | null>(null);
  const move = useRef(onMove);
  move.current = onMove;
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const canMove = onMove !== undefined;
  // A room of another size needs another camera, so the view starts again; everything else changes in place.
  const room = [input.length, input.width, input.height].join();

  useEffect(
    () => () => {
      view.current?.close();
      view.current = null;
    },
    [room, canMove],
  );
  useEffect(() => {
    const box = host.current;
    if (!box) return;
    let gone = false;
    const kinds = roomPlan(input).fixtures.map((f) => f.kind);
    loadModels(modelNames(kinds, level, input))
      .then((models) => {
        if (gone) return;
        const options = { input, level, lines, models, background: getComputedStyle(box).backgroundColor };
        if (view.current) view.current.update(options);
        else view.current = showRoom(box, options, canMove ? (...at) => move.current?.(...at) : undefined);
        setState('ready');
      })
      .catch((error: unknown) => {
        console.error('3D view failed:', error);
        if (!gone && !view.current) setState('failed');
      });
    return () => {
      gone = true;
    };
  }, [input, level, lines, room, canMove]);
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
        <p className="muted hint">
          {state === 'loading'
            ? '3D ko‘rinish yuklanmoqda…'
            : canMove
              ? 'Jihozni ushlab suring. Shakllar namuna.'
              : 'Yonga surib aylantiring, ikki barmoq bilan yaqinlashtiring. Jihozlar shakli namuna.'}
        </p>
      )}
    </>
  );
}
