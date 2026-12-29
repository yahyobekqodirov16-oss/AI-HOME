import { useRef, type PointerEvent } from 'react';
import { lookOf, type FixtureKind, type ProjectInput } from '../../shared/domain.js';
import { formatNumber } from '../../shared/format.js';
import { roomPlan } from '../../shared/room-plan.js';

/** Dimensioned top view. Drawn in centimetres so text sizes stay readable. */
export function RoomDrawing({
  input,
  onMove,
}: {
  input: ProjectInput;
  onMove?: (kind: FixtureKind, point: { x: number; y: number }) => void;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const held = useRef<{ kind: FixtureKind; dx: number; dy: number } | null>(null);
  const plan = roomPlan(input);
  const look = lookOf(input);
  const k = 300 / Math.max(plan.width, plan.height);
  const w = plan.width * k;
  const h = plan.height * k;
  const text = { fill: 'currentColor', fontSize: 13, textAnchor: 'middle' as const };
  const door = { x: plan.door.x * k, w: plan.door.width * k };

  /** The point under the finger, in metres. */
  const point = (event: PointerEvent) => {
    const matrix = svg.current?.getScreenCTM();
    if (!matrix) return null;
    const at = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    return { x: at.x / k, y: at.y / k };
  };
  const take = (event: PointerEvent<SVGGElement>, kind: FixtureKind) => {
    const at = point(event);
    const f = plan.fixtures.find((x) => x.kind === kind);
    if (!onMove || !at || !f) return;
    held.current = { kind, dx: f.x + f.w / 2 - at.x, dy: f.y + f.h / 2 - at.y };
    svg.current?.setPointerCapture(event.pointerId);
  };
  const drag = (event: PointerEvent) => {
    const at = held.current && point(event);
    if (at && held.current) onMove?.(held.current.kind, { x: at.x + held.current.dx, y: at.y + held.current.dy });
  };
  const drop = () => {
    held.current = null;
  };
  return (
    <svg
      ref={svg}
      className={onMove ? 'plan movable' : 'plan'}
      viewBox={`-30 -30 ${w + 90} ${h + 62}`}
      role="img"
      aria-label={`Xona chizmasi, ${plan.width} × ${plan.height} m`}
      onPointerMove={drag}
      onPointerUp={drop}
      onPointerCancel={drop}
    >
      <rect width={w} height={h} fill={look.floor} fillOpacity={0.45} stroke="currentColor" strokeWidth={5} />
      <line x1={door.x} x2={door.x + door.w} y1={h} y2={h} stroke="var(--surface)" strokeWidth={6} />
      <path
        d={`M${door.x} ${h}V${h - door.w}A${door.w} ${door.w} 0 0 1 ${door.x + door.w} ${h}`}
        fill="none"
        stroke="var(--brand)"
        strokeWidth={1.5}
        strokeDasharray="4 4"
      />
      {plan.fixtures.map((f) => {
        const clash = plan.clashes.includes(f.kind);
        return (
          <g key={f.kind} onPointerDown={(e) => take(e, f.kind)}>
            <rect
              x={f.x * k}
              y={f.y * k}
              width={f.w * k}
              height={f.h * k}
              rx={4}
              fill={clash ? '#fbe8e9' : '#fff'}
              stroke={clash ? '#b3222f' : '#39464d'}
              strokeWidth={clash ? 3 : 1.5}
            />
            <text
              x={(f.x + f.w / 2) * k}
              y={(f.y + f.h / 2) * k + 4}
              textAnchor="middle"
              fontSize={Math.min(13, Math.max(10, (f.w * k) / 4))}
              fill="#12282d"
            >
              {f.label}
            </text>
          </g>
        );
      })}
      <text x={w / 2} y={-12} {...text}>
        {formatNumber(plan.width, 2)} m
      </text>
      <text x={w + 10} y={h / 2 + 4} {...text} textAnchor="start">
        {formatNumber(plan.height, 2)} m
      </text>
      <text x={door.x + door.w / 2} y={h + 22} {...text}>
        Eshik
      </text>
    </svg>
  );
}
