import { Minus, Plus } from 'lucide-react';
import { useId, type CSSProperties } from 'react';
import { metres } from '../../shared/drawing.js';

/** A size in millimetres: a finger for a rough one, minus and plus for the exact one. */
export function SizeSlider({ name, value, range: [least, most], step = 100, digits = 1, onChange }: { name: string; value: number; range: readonly [number, number]; step?: number; digits?: number; onChange: (value: number) => void }) {
  const id = useId();
  const set = (next: number) => onChange(Math.max(least, Math.min(most, Math.round(next / step) * step)));
  const part = most > least ? ((value - least) / (most - least)) * 100 : 0;
  return (
    <div className="size">
      <label htmlFor={id}>{name}</label>
      <span className="size-set">
        <button type="button" aria-label={`${name}: kamaytirish`} disabled={value <= least} onClick={() => set(value - step)}>
          <Minus size={18} aria-hidden="true" />
        </button>
        <output htmlFor={id}>{metres(value, digits)} m</output>
        <button type="button" aria-label={`${name}: oshirish`} disabled={value >= most} onClick={() => set(value + step)}>
          <Plus size={18} aria-hidden="true" />
        </button>
      </span>
      <input id={id} type="range" min={least} max={most} step={step} value={value} disabled={most - least < step} aria-valuetext={`${metres(value, digits)} metr`} style={{ '--part': `${part}%` } as CSSProperties} onChange={(e) => set(Number(e.target.value))} />
    </div>
  );
}

/** The box of a house or a room with its three sizes, in the proportions that were chosen. */
export function SizeBox({ w, d, h }: { w: number; d: number; h: number }) {
  const k = 150 / (w + d);
  const [a, b, c] = [w * k, d * k, Math.max(26, h * k * 1.6)];
  const [cos, sin] = [0.87, 0.42];
  // Three corners of the floor: front, left end of the width, right end of the length.
  const front = [150 + ((a - b) * cos) / 2, 118] as const;
  const left = [front[0] - a * cos, front[1] - a * sin] as const;
  const right = [front[0] + b * cos, front[1] - b * sin] as const;
  const back = [left[0] + b * cos, left[1] - b * sin] as const;
  const up = ([x, y]: readonly [number, number]) => `${x},${y - c}`;
  const at = ([x, y]: readonly [number, number]) => `${x},${y}`;
  return (
    <svg className="size-box" viewBox="0 0 300 150" role="img" aria-label={`Eni ${metres(w, 1)}, uzunligi ${metres(d, 1)}, balandligi ${metres(h, 1)} metr`}>
      <g className="hidden-lines">
        <polyline points={`${at(left)} ${at(back)} ${at(right)}`} />
        <polyline points={`${at(back)} ${up(back)}`} />
      </g>
      <polygon points={`${at(front)} ${at(left)} ${up(left)} ${up(front)}`} />
      <polygon points={`${at(front)} ${at(right)} ${up(right)} ${up(front)}`} />
      <polygon points={`${up(front)} ${up(left)} ${up(back)} ${up(right)}`} />
      <text x={(front[0] + left[0]) / 2 - 6} y={(front[1] + left[1]) / 2 + 18} textAnchor="end">
        Eni {metres(w, 1)} m
      </text>
      <text x={(front[0] + right[0]) / 2 + 6} y={(front[1] + right[1]) / 2 + 18}>
        Uzunligi {metres(d, 1)} m
      </text>
      <text x={right[0] + 6} y={right[1] - c / 2 + 4}>
        {metres(h, 1)} m
      </text>
    </svg>
  );
}
