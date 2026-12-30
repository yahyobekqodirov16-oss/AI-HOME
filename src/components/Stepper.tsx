import { Minus, Plus } from 'lucide-react';
import { useState } from 'react';
import { formatNumber } from '../../shared/format.js';
import { metres } from '../../shared/drawing.js';

/** A number that can be typed: what is written counts when the field is left or Enter is pressed. */
export function NumberInput({ name, text, onText, id }: { name: string; text: string; onText: (value: number) => void; id?: string }) {
  const [typed, setTyped] = useState<string | null>(null);
  const done = () => {
    const value = Number((typed ?? '').replace(',', '.').replace(/[^\d.]/g, '') || NaN);
    setTyped(null);
    if (typed !== null && Number.isFinite(value) && typed !== text) onText(value);
  };
  return (
    <input
      id={id}
      type="text"
      className="number"
      inputMode="decimal"
      autoComplete="off"
      enterKeyHint="done"
      aria-label={name}
      value={typed ?? text}
      size={Math.max(3, (typed ?? text).length)}
      onFocus={(e) => e.target.select()}
      onChange={(e) => setTyped(e.target.value)}
      onBlur={done}
      onKeyDown={(e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        e.currentTarget.blur();
      }}
    />
  );
}

interface Props {
  name: string;
  about?: string | undefined;
  /** Millimetres; with `count` pieces. */
  value: number;
  step?: number;
  digits?: number;
  range?: readonly [number, number];
  count?: boolean;
  /** Stands beside a drawing: one over the other, without the name. */
  bare?: 'beside' | 'under';
  onChange: (value: number) => void;
}
/** Minus and plus for a little more or less, the number itself for the exact one. */
export function Stepper({ name, about, value, step = 100, digits = 1, range = [0, Infinity], count, bare, onChange }: Props) {
  const [least, most] = range;
  const set = (next: number) => onChange(Math.max(least, Math.min(most, next)));
  const control = (
    <span className={bare === 'beside' ? 'size-set upright' : 'size-set'}>
      <button type="button" aria-label={`${name}: kamaytirish`} disabled={value <= least} onClick={() => set(Math.ceil(value / step - 1.001) * step)}>
        <Minus size={18} aria-hidden="true" />
      </button>
      {count ? (
        <output>{value}</output>
      ) : (
        <span className="with-unit">
          <NumberInput name={`${name}, metr`} text={digits ? metres(value, digits) : formatNumber(value / 1000)} onText={(m) => set(Math.round(m > 200 ? m : m * 1000))} />m
        </span>
      )}
      <button type="button" aria-label={`${name}: oshirish`} disabled={value >= most} onClick={() => set(Math.floor(value / step + 1.001) * step)}>
        <Plus size={18} aria-hidden="true" />
      </button>
    </span>
  );
  if (bare) return control;
  return (
    <div className="between">
      <span className="row-text">
        <b>{name}</b>
        {about && <span className="muted">{about}</span>}
      </span>
      {control}
    </div>
  );
}
