import { ArrowLeft } from 'lucide-react';
import { useMemo, useState } from 'react';
import { sizeText } from '../../../shared/drawing.js';
import { PIECES, modelsOf, type ModelId, type PieceType } from '../../../shared/house-look.js';
import { TINTS, readyIn, type Tint } from '../../../shared/ready-models.js';

export const PICTURE = (type: string, model?: string) =>
  `${import.meta.env.BASE_URL}mebel/${type}${model ? `-${model}` : ''}.webp`;
export const READY_PICTURE = (id: string) => `${import.meta.env.BASE_URL}mebel3d/${id}.webp`;
export type Body = { model: ModelId } | { ready: string };
const PAGE = 18;
const SIZES = ['Kichik', 'O‘rta', 'Katta'] as const;

/** Every body of one kind of furniture: the ones that take the colours of the room first, then finished ones with colour and size filters. */
export function Models({
  type,
  room,
  value,
  onPick,
  onBack,
}: {
  type: PieceType;
  room: { w: number; d: number };
  value?: string;
  onPick: (body: Body) => void;
  onBack: () => void;
}) {
  const [tint, setTint] = useState<Tint | null>(null);
  const [size, setSize] = useState<number | null>(null);
  const [shown, setShown] = useState(PAGE);
  // What is longer than the room can never stand in it.
  const all = useMemo(
    () =>
      readyIn(type).filter(
        (r) => Math.max(r.w, r.d) <= Math.max(room.w, room.d) && Math.min(r.w, r.d) <= Math.min(room.w, room.d),
      ),
    [type, room.w, room.d],
  );
  const steps = useMemo(() => {
    const wide = all.map((r) => r.w).sort((a, b) => a - b);
    return [wide[Math.floor(wide.length / 3)] ?? 0, wide[Math.floor((wide.length * 2) / 3)] ?? 0] as const;
  }, [all]);
  const sizeOf = (w: number) => (w < steps[0] ? 0 : w < steps[1] ? 1 : 2);
  const tints = TINTS.filter((t) => all.some((r) => r.tint === t.id));
  const list = all.filter((r) => (!tint || r.tint === tint) && (size === null || sizeOf(r.w) === size));
  const own = tint || size !== null ? [] : modelsOf(type);
  return (
    <div className="stack models">
      <div className="with-back">
        <button type="button" className="round-button" aria-label="Orqaga" onClick={onBack}>
          <ArrowLeft size={20} aria-hidden="true" />
        </button>
        <span className="row-text">
          <b>{PIECES[type].name}</b>
          <span className="muted">{modelsOf(type).length + all.length} ta model</span>
        </span>
      </div>
      {tints.length > 1 && (
        <div className="dots" role="group" aria-label="Rangi">
          <span>Rangi</span>
          {tints.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-label={t.name}
              aria-pressed={tint === t.id}
              onClick={() => (setTint(tint === t.id ? null : t.id), setShown(PAGE))}
            >
              <i style={{ background: t.color }} />
            </button>
          ))}
        </div>
      )}
      {all.length > 11 && (
        <div className="chips line" role="group" aria-label="Kattaligi">
          {SIZES.map((name, i) => (
            <button
              key={name}
              type="button"
              className="chip"
              aria-pressed={size === i}
              onClick={() => (setSize(size === i ? null : i), setShown(PAGE))}
            >
              {name}
            </button>
          ))}
        </div>
      )}
      <div className="model-grid">
        {own.map((m) => (
          <button
            key={m.id}
            type="button"
            className="picture-card"
            aria-pressed={value === m.id}
            onClick={() => onPick({ model: m.id })}
          >
            <img src={PICTURE(type, m.id)} alt="" width="104" height="78" loading="lazy" />
            {m.name}
          </button>
        ))}
        {list.slice(0, shown).map((r) => (
          <button
            key={r.id}
            type="button"
            className="picture-card"
            aria-pressed={value === r.id}
            onClick={() => onPick({ ready: r.id })}
          >
            <img src={READY_PICTURE(r.id)} alt="" width="104" height="78" loading="lazy" />
            {PIECES[type].name} {r.n}
            <small className="muted">{sizeText(r.w, r.d)}</small>
          </button>
        ))}
      </div>
      {!own.length && !list.length && <p className="muted">Bunday rang va kattalikda model yo‘q.</p>}
      {list.length > shown && (
        <button type="button" className="link" onClick={() => setShown(shown + PAGE)}>
          Yana ko‘rsatish ({list.length - shown} ta)
        </button>
      )}
      {all.length > 0 && (
        <p className="muted">
          3D modellar: Amazon Berkeley Objects,{' '}
          <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">
            CC BY 4.0
          </a>
          , yengillashtirilgan.
        </p>
      )}
    </div>
  );
}
