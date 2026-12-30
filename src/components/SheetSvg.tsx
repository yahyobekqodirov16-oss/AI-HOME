import { useState } from 'react';
import type { Ink, Shape, Sheet } from '../../shared/drawing.js';

const INK: Partial<Record<Ink, string>> = {
  ink: 'var(--ink)',
  soft: 'var(--muted)',
  line: 'var(--line)',
  wall: 'var(--wall)',
  paper: 'var(--sheet)',
  floor: 'var(--field)',
  glass: 'var(--glass)',
  ground: 'var(--ground)',
};
const color = (ink: Ink | undefined) => (ink ? (INK[ink] ?? ink) : 'none');

export function drawShape(s: Shape, i: number) {
  if (s.t === 'poly')
    return (
      <polygon
        key={i}
        points={s.points.map((p) => p.join()).join(' ')}
        fill={color(s.fill)}
        stroke={color(s.stroke)}
        strokeWidth={s.width}
      />
    );
  if (s.t === 'line')
    return (
      <line
        key={i}
        x1={s.x1}
        y1={s.y1}
        x2={s.x2}
        y2={s.y2}
        stroke={color(s.ink)}
        strokeWidth={s.width}
        strokeDasharray={s.dash ? `${s.width * 6.4} ${s.width * 4.3}` : undefined}
      />
    );
  if (s.t === 'path') return <path key={i} d={s.d} fill="none" stroke={color(s.ink)} strokeWidth={s.width} />;
  if (s.t === 'circle')
    return <circle key={i} cx={s.x} cy={s.y} r={s.r} fill={color(s.fill)} stroke={color(s.stroke)} strokeWidth={s.width} />;
  return (
    <text
      key={i}
      x={s.x}
      y={s.y}
      fontSize={s.size}
      fontWeight={s.bold ? 700 : 500}
      fill={color(s.ink)}
      textAnchor={s.anchor ?? 'middle'}
      transform={s.turned ? `rotate(-90 ${s.x} ${s.y})` : undefined}
    >
      {s.text}
    </text>
  );
}

export const SheetSvg = ({ sheet, wide }: { sheet: Sheet; wide?: number }) => (
  <svg
    viewBox={`${sheet.x} ${sheet.y} ${sheet.w} ${sheet.h}`}
    role="img"
    aria-label={sheet.name}
    style={{ display: 'block', width: wide ?? '100%', maxWidth: 'none' }}
  >
    {sheet.shapes.map(drawShape)}
  </svg>
);

/** A drawing on its own card. The numbers on a phone are small, so one tap makes it large enough to read and move. */
export function SheetCard({ sheet, note }: { sheet: Sheet; note?: string }) {
  const [large, setLarge] = useState(false);
  return (
    <figure className="sheet">
      <div className="sheet-paper" tabIndex={large ? 0 : undefined}>
        <SheetSvg sheet={sheet} {...(large && { wide: Math.max(900, sheet.w / 14) })} />
      </div>
      <figcaption>
        <span className="muted">{note}</span>
        <button type="button" className="chip" aria-pressed={large} onClick={() => setLarge(!large)}>
          {large ? 'Kichraytirish' : 'Kattalashtirish'}
        </button>
      </figcaption>
    </figure>
  );
}
