import { useEffect, useRef, useState } from 'react';
import type { z } from 'zod';
import { formatNumber } from '../../shared/format.js';
import type { ProjectInput } from '../../shared/domain.js';
import { rememberCity } from '../lib/city.js';
import { useSession } from '../lib/session.js';
import { OTHER_SIZES, ROOM_SIZES, isSize, type Draft, type SizeKey } from '../lib/sizes.js';
import { RoomDrawing } from './RoomDrawing.js';

const SIZE_NAMES: Record<SizeKey, string> = {
  length: 'Uzunlik',
  width: 'Kenglik',
  height: 'Balandlik',
  doorWidth: 'Eshik eni',
  doorHeight: 'Eshik bo‘yi',
};
const ORDER = [...ROOM_SIZES, 'city', ...OTHER_SIZES] as const;

export interface SizeProblem {
  key: SizeKey | 'city' | null;
  text: string;
}
/** Names the topmost field first, as the customer reads the screen. */
export function firstProblem(error: z.ZodError): SizeProblem {
  const place = (key: unknown) => ORDER.findIndex((k) => k === key);
  const issue = [...error.issues].sort((a, b) => place(a.path[0]) - place(b.path[0]))[0];
  const key = issue?.path[0];
  return { key: isSize(key) || key === 'city' ? key : null, text: issue?.message ?? 'Ma’lumotlarni tekshiring' };
}

/** Room sizes: the same first question whether the customer or the AI makes the catalog. */
export function SizeCard({
  draft,
  problem,
  room,
  onChange,
}: {
  draft: Draft;
  problem: SizeProblem | null;
  /** Set once the sizes are right; then the drawing appears. */
  room: ProjectInput | null;
  onChange: (key: SizeKey | 'city', value: string) => void;
}) {
  const { config } = useSession();
  const [open, setOpen] = useState(false);
  const card = useRef<HTMLDivElement>(null);
  // The field can be under the closed "height and door" part, so wait until it is drawn.
  useEffect(() => {
    if (problem?.key) card.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [problem]);
  // A mistake must never stay under the closed part.
  const more = open || OTHER_SIZES.some((k) => k === problem?.key);
  const field = (key: SizeKey) => (
    <label key={key} className="field">
      {SIZE_NAMES[key]}
      <span className="unit">
        <input
          inputMode="decimal"
          autoComplete="off"
          value={draft[key]}
          aria-invalid={problem?.key === key}
          placeholder={key === 'length' ? 'masalan 2,5' : key === 'width' ? 'masalan 1,7' : ''}
          onChange={(e) => {
            if (more) setOpen(true);
            onChange(key, e.target.value);
          }}
        />
        <span aria-hidden="true">m</span>
      </span>
      {problem?.key === key && <span className="error">{problem.text}</span>}
    </label>
  );
  return (
    <>
      <div ref={card} className="card stack">
        <div className="fields">{ROOM_SIZES.map(field)}</div>
        {(config.cities.length !== 1 || draft.city !== config.cities[0]?.name) && (
          <label className="field">
            Qaysi shahar narxlari
            <select
              value={draft.city}
              aria-invalid={problem?.key === 'city'}
              onChange={(e) => {
                rememberCity(e.target.value);
                onChange('city', e.target.value);
              }}
            >
              <option value="">Tanlang</option>
              {draft.city && !config.cities.some((c) => c.name === draft.city) && (
                <option value={draft.city}>{draft.city}</option>
              )}
              {config.cities.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                  {c.isDemo ? ' (namuna)' : ''}
                </option>
              ))}
            </select>
          </label>
        )}
        {more ? (
          <div className="fields">{OTHER_SIZES.map(field)}</div>
        ) : (
          <button type="button" className="link" onClick={() => setOpen(true)}>
            <span className="muted">
              Balandlik {draft.height} m, eshik {draft.doorWidth} × {draft.doorHeight} m
            </span>
            O‘zgartirish
          </button>
        )}
      </div>
      {room && (
        <div className="card">
          <RoomDrawing input={room} />
          <p className="muted centered">
            Pol {formatNumber(room.length * room.width, 1)} m². Narxlar: {room.city}
          </p>
        </div>
      )}
    </>
  );
}

export const Progress = ({ step, of }: { step: number; of: number }) => (
  <div className="progress" role="img" aria-label={`${of} qadamdan ${step}-qadam`}>
    {Array.from({ length: of }, (_, i) => (
      <i key={i} className={i < step ? 'done' : ''} />
    ))}
  </div>
);
