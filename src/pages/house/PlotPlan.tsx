import { useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { metres, placeOnPlot, plotOutline } from '../../../shared/drawing.js';
import type { House, StreetSide } from '../../../shared/house-maker.js';
import type { Corner } from '../../../shared/plot-shape.js';

/** A drawing with the sizes standing beside the sides they belong to. */
export function Sided({ children, left, under, leftName, underName }: { children: ReactNode; left: ReactNode; under: ReactNode; leftName: string; underName: string }) {
  return (
    <div className="sided card">
      <div className="sided-left">
        <span>{leftName}</span>
        {left}
      </div>
      <div className="sided-main">{children}</div>
      <div className="sided-under">
        <span>{underName}</span>
        {under}
      </div>
    </div>
  );
}

const NORTH: Record<StreetSide, number> = { janub: 0, shimol: 180, garb: 90, sharq: -90 };
/** The plot as it lies: the street below, the house under the finger. */
export function PlotPlan({ house, w, d, street, corners, onHome }: { house: House | null; w: number; d: number; street: StreetSide | null; corners?: Corner[] | undefined; onHome?: (home: { x: number; y: number }) => void }) {
  const svg = useRef<SVGSVGElement>(null);
  const [home, setHome] = useState<{ x: number; y: number } | null>(null);
  const drag = useRef<{ dx: number; dy: number } | null>(null);
  const shown = house && home ? { ...house, input: { ...house.input, yard: { ...house.input.yard, home } } } : house;
  const place = shown && placeOnPlot(shown);
  // A long narrow plot still has to leave the screen some room.
  const u = Math.max(w / 220, d / 260);
  const edge = corners ? `M${corners.join('L')}Z` : `M0 0H${w}V${d}H0Z`;
  const [road, pad] = [34 * u, 8 * u];
  const point = (event: PointerEvent) => {
    const matrix = svg.current?.getScreenCTM()?.inverse();
    return matrix ? new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix) : { x: 0, y: 0 };
  };
  const line = (x1: number, y1: number, x2: number, y2: number) => {
    const long = Math.hypot(x2 - x1, y2 - y1);
    if (long < 14 * u) return null;
    const upright = x1 === x2;
    const text = `${metres(long, 1)} m`;
    const [cx, cy] = [(x1 + x2) / 2, (y1 + y2) / 2];
    const wide = text.length * 6.2 * u;
    const turned = !upright && long < wide + 6 * u;
    return (
      <g key={`${x1} ${y1} ${x2} ${y2}`} className="dim on" strokeWidth={1.2 * u}>
        <line x1={x1} y1={y1} x2={x2} y2={y2} />
        {(upright ? [[x1, y1], [x2, y2]] : [[x1, y1], [x2, y2]]).map(([x = 0, y = 0]) => (
          <line key={`${x} ${y}`} x1={x - 3 * u} y1={y + 3 * u} x2={x + 3 * u} y2={y - 3 * u} />
        ))}
        <g transform={turned ? `rotate(-90 ${cx} ${cy})` : undefined}>
          <rect x={cx - wide / 2} y={cy - 7 * u} width={wide} height={14 * u} rx={4 * u} className="tag" />
          <text x={cx} y={cy + 4 * u} fontSize={11 * u} fontWeight={600}>
            {text}
          </text>
        </g>
      </g>
    );
  };
  return (
    <svg
      ref={svg}
      className="plot-plan"
      viewBox={`${-pad} ${-pad} ${w + 2 * pad} ${d + road + 2 * pad}`}
      role="group"
      aria-label="Yer va uy joylashuvi"
      onPointerMove={(event) => {
        const now = drag.current;
        if (!now) return;
        const p = point(event);
        const to = (v: number) => Math.max(0, Math.round(v / 100) * 100);
        setHome({ x: to(p.x - now.dx), y: to(p.y - now.dy) });
      }}
      onPointerUp={() => {
        if (drag.current && home && place) onHome?.({ x: place.x, y: place.y });
        drag.current = null;
        setHome(null);
      }}
      onPointerCancel={() => ((drag.current = null), setHome(null))}
    >
      <defs>
        <pattern id="yer-metr" width="5000" height="5000" patternUnits="userSpaceOnUse">
          <path d="M5000 0H0V5000" fill="none" stroke="var(--ink)" strokeOpacity={0.08} strokeWidth={u} />
        </pattern>
      </defs>
      <rect x={-pad} y={d} width={w + 2 * pad} height={road} className="road" />
      <line x1={-pad} x2={w + pad} y1={d + road / 2} y2={d + road / 2} className="road-line" strokeWidth={1.5 * u} strokeDasharray={`${9 * u} ${7 * u}`} />
      <text x={w / 2} y={d + road - 5 * u} fontSize={10 * u} className="soft">
        Ko‘cha
      </text>
      <path d={edge} fill="var(--ground)" />
      <path d={edge} strokeLinejoin="round" fill="url(#yer-metr)" stroke="var(--wall)" strokeWidth={2.5 * u} />
      {street && (
        <g transform={`translate(${w - 17 * u} ${17 * u}) rotate(${NORTH[street]})`} className="north">
          <circle r={12 * u} />
          <path d={`M0 ${-9 * u}L${4 * u} ${4 * u}L0 ${1.5 * u}L${-4 * u} ${4 * u}Z`} />
        </g>
      )}
      {shown && place && (
        <>
          <g
            className={onHome ? 'handle' : undefined}
            role={onHome ? 'button' : undefined}
            aria-label={onHome ? 'Uyni surish' : undefined}
            onPointerDown={(event) => {
              if (!onHome) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              const p = point(event);
              drag.current = { dx: p.x - place.x, dy: p.y - place.y };
            }}
          >
            <polygon points={plotOutline(shown).map((p) => p.join()).join(' ')} className="home" strokeWidth={2.5 * u} />
            <text x={place.x + place.w / 2} y={place.y + place.d * (shown.notches.length && !shown.sideways ? 0.66 : 0.5)} fontSize={13 * u} fontWeight={700}>
              Uy
            </text>
            {onHome && (
              <path
                transform={`translate(${place.x + place.w / 2} ${place.y + place.d * (shown.notches.length && !shown.sideways ? 0.66 : 0.5) + 13 * u}) scale(${u})`}
                d="M-9 0H9M0-9V9M-9 0l3-3M-9 0l3 3M9 0l-3-3M9 0l-3 3M0-9l-3 3M0-9l3 3M0 9l-3-3M0 9l3-3"
                stroke="var(--accent)"
                strokeWidth={1.6}
                fill="none"
              />
            )}
          </g>
          {line(0, place.y + place.d * 0.3, place.x, place.y + place.d * 0.3)}
          {line(place.x + place.w, place.y + place.d * 0.3, w, place.y + place.d * 0.3)}
          {line(place.x + place.w * 0.3, 0, place.x + place.w * 0.3, place.y)}
          {line(place.x + place.w * 0.3, place.y + place.d, place.x + place.w * 0.3, d)}
        </>
      )}
    </svg>
  );
}
