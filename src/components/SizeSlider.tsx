import { Minus, Plus } from 'lucide-react';
import { useId, type CSSProperties } from 'react';
import { metres } from '../../shared/drawing.js';
import { NumberInput } from './Stepper.js';

/** A size in millimetres: a finger for a rough one, minus and plus for the exact one. */
export function SizeSlider({ name, value, range: [least, most], step = 100, digits = 1, onChange }: { name: string; value: number; range: readonly [number, number]; step?: number; digits?: number; onChange: (value: number) => void }) {
  const id = useId();
  const set = (next: number) => onChange(Math.max(least, Math.min(most, Math.round(next / step) * step)));
  /** A typed number is kept to the centimetre, unless the thing itself comes in larger steps. */
  const snap = (mm: number) => Math.round(mm / (step > 100 ? step : 10)) * (step > 100 ? step : 10);
  const part = most > least ? ((value - least) / (most - least)) * 100 : 0;
  return (
    <div className="size">
      <label htmlFor={id}>{name}</label>
      <span className="size-set">
        <button type="button" aria-label={`${name}: kamaytirish`} disabled={value <= least} onClick={() => set(value - step)}>
          <Minus size={18} aria-hidden="true" />
        </button>
        <span className="with-unit">
          <NumberInput name={`${name}, metr`} text={metres(value, digits)} onText={(m) => onChange(Math.max(least, Math.min(most, snap(m > 200 ? m : m * 1000))))} />m
        </span>
        <button type="button" aria-label={`${name}: oshirish`} disabled={value >= most} onClick={() => set(value + step)}>
          <Plus size={18} aria-hidden="true" />
        </button>
      </span>
      <input id={id} type="range" min={least} max={most} step={step} value={value} disabled={most - least < step} aria-valuetext={`${metres(value, digits)} metr`} style={{ '--part': `${part}%` } as CSSProperties} onChange={(e) => set(Number(e.target.value))} />
    </div>
  );
}
