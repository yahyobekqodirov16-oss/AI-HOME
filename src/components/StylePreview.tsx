import type { Style } from '../../shared/domain.js';

/** Small illustration of a style: two walls, floor, mirror, basin and tap. */
export function StylePreview({ style }: { style: Style }) {
  const joints = [20, 40, 60];
  return (
    <svg viewBox="0 0 160 110" aria-hidden="true">
      <rect width="160" height="82" fill={style.wall} />
      <rect width="58" height="82" fill={style.accent} />
      {joints.map((y) => (
        <line key={y} x1="0" x2="160" y1={y} y2={y} stroke="#000" strokeOpacity=".07" />
      ))}
      {[29, 58, 92, 126].map((x) => (
        <line key={x} x1={x} x2={x} y1="0" y2="82" stroke="#000" strokeOpacity=".07" />
      ))}
      <rect y="82" width="160" height="28" fill={style.floor} />
      <path d="M40 110 58 82M80 110V82M120 110 102 82" stroke="#000" strokeOpacity=".08" />
      <rect x="92" y="12" width="40" height="32" rx="4" fill="#dfeaf0" stroke={style.metal} strokeWidth="2.5" />
      <path d="M112 58v-6h8" fill="none" stroke={style.metal} strokeWidth="3" strokeLinecap="round" />
      <path d="M86 60h52l-5 11H91z" fill="#fff" stroke="#000" strokeOpacity=".15" />
      <path d="M22 78V22h16v6" fill="none" stroke={style.metal} strokeWidth="3" strokeLinecap="round" />
      <path d="M31 30h14l3 5H28z" fill={style.metal} />
    </svg>
  );
}
