import { styleById, type ProjectInput } from '../../shared/domain.js';
import { formatNumber } from '../../shared/format.js';
import { roomPlan } from '../../shared/room-plan.js';

/** Dimensioned top view. Drawn in centimetres so text sizes stay readable. */
export function RoomDrawing({ input }: { input: ProjectInput }) {
  const plan = roomPlan(input);
  const style = styleById(input.style);
  const k = 300 / Math.max(plan.width, plan.height);
  const w = plan.width * k;
  const h = plan.height * k;
  const text = { fill: 'currentColor', fontSize: 13, textAnchor: 'middle' as const };
  const door = { x: plan.door.x * k, w: plan.door.width * k };
  return (
    <svg
      className="plan"
      viewBox={`-30 -30 ${w + 90} ${h + 62}`}
      role="img"
      aria-label={`Xona chizmasi, ${plan.width} × ${plan.height} m`}
    >
      <rect width={w} height={h} fill={style.floor} fillOpacity={0.45} stroke="currentColor" strokeWidth={5} />
      <line x1={door.x} x2={door.x + door.w} y1={h} y2={h} stroke="var(--tgui--section_bg_color)" strokeWidth={6} />
      {plan.fixtures.map((f) => (
        <g key={f.kind}>
          <rect x={f.x * k} y={f.y * k} width={f.w * k} height={f.h * k} rx={4} fill="#fff" stroke="#39464d" strokeWidth={1.5} />
          <text
            x={(f.x + f.w / 2) * k}
            y={(f.y + f.h / 2) * k + 4}
            textAnchor="middle"
            fontSize={Math.min(13, Math.max(10, (f.w * k) / 4))}
            fill="#1f2a30"
          >
            {f.label}
          </text>
        </g>
      ))}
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
