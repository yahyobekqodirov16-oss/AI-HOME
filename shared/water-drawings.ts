/** The same house in the rain twice: without a paved strip around it and with one. Simple on purpose: it is for the customer. */
import type { Ink, Shape, Sheet } from './drawing.js';
import { BRICK, CONCRETE, SOIL, STEEL, line, text } from './stage-drawings.js';

const WATER: Ink = '#3b8fc4';
const poly = (points: [number, number][], fill: Ink, stroke?: Ink, width = 14): Shape => ({ t: 'poly', points, fill, ...(stroke && { stroke, width }) });
const arrow = (points: [number, number][]): Shape[] => {
  const [a, b] = points.slice(-2) as [[number, number], [number, number]];
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const [dx, dy] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
  return [
    ...points.slice(1).map((p, i): Shape => line((points[i] as [number, number])[0], (points[i] as [number, number])[1], p[0], p[1], WATER, 46)),
    poly([[b[0] + dx * 200, b[1] + dy * 200], [b[0] - dy * 120, b[1] + dx * 120], [b[0] + dy * 120, b[1] - dx * 120]], WATER),
  ];
};

export function rainSheet(paved: boolean): Sheet {
  // The house without a strip has sunk on one side.
  const sink = (x: number) => (paved ? 0 : Math.max(0, (x + 3000) / 3000) * 170);
  const p = (x: number, y: number): [number, number] => [x, y + sink(x)];
  const quad = (x1: number, y1: number, x2: number, y2: number): [number, number][] => [p(x1, y1), p(x2, y1), p(x2, y2), p(x1, y2)];
  const shapes: Shape[] = [
    poly([[-3300, 0], [3300, 0], [3300, 1900], [-3300, 1900]], SOIL),
    // Ground that has taken in the water.
    ...(paved ? [] : [poly([[-760, 0], [1100, 0], [1350, 700], [900, 1500], [-300, 1650], [-1150, 1300], [-1000, 600]], '#a9c4d3')]),
    poly(quad(-3300, -300, -200, -140), CONCRETE, 'ink'),
    poly(quad(-200, -300, 200, 800), CONCRETE, 'ink'),
    poly(quad(-420, 800, 420, 1150), CONCRETE, 'ink'),
    poly(quad(-190, -2800, 190, -300), BRICK, 'ink'),
    poly([p(-3300, -4250), p(700, -2850), p(700, -2690), p(-3300, -4060)], '#8a4a38', 'ink'),
    text(-2300, -2300, 'Uy ichi', 210, 'soft'),
  ];
  for (let i = 0; i < 9; i++) for (let k = 0; k < 2; k++) shapes.push(line(900 + i * 270, -4100 + (i % 3) * 210 + k * 620, 840 + i * 270, -3860 + (i % 3) * 210 + k * 620, WATER, 22));
  if (paved) {
    shapes.push(
      poly([[200, -95], [1700, -50], [1700, 60], [200, 15]], CONCRETE, 'ink'),
      poly([[2050, 0], [2150, 360], [2650, 360], [2750, 0]], 'paper', 'ink'),
      poly([[2100, 180], [2150, 360], [2650, 360], [2700, 180]], WATER),
      // Gutter and pipe.
      poly([[690, -2760], [900, -2760], [900, -2600], [690, -2600]], '#d9d9d6', 'ink'),
      ...arrow([[-900, -3560], [450, -3090]]),
      ...arrow([[560, -2560], [560, -420]]),
      ...arrow([[760, -260], [1650, -230]]),
      text(900, -640, 'Otmostka', 230, 'ink', { bold: true, anchor: 'start' }),
      line(1250, -580, 1250, -75, 'ink', 16),
      text(2400, 700, 'Ariq', 220, 'ink', { bold: true }),
      text(-1900, 1650, 'Tuproq quruq, uy joyida', 210, 'ink', { bold: true }),
    );
  } else {
    shapes.push(
      poly([[200, 0], [1500, 0], [1350, 110], [900, 170], [420, 150]], WATER),
      ...arrow([[-900, -3420], [450, -2920]]),
      ...arrow([[850, -2500], [850, -240]]),
      ...arrow([[520, 260], [520, 900]]),
      { t: 'path', d: 'M -160 -620 L -30 -900 L -120 -1180 L 60 -1500 L -40 -1800 L 120 -2150', ink: STEEL, width: 50 },
      text(-420, -1250, 'Devor yorilgan', 220, STEEL, { bold: true, anchor: 'end' }),
      text(1550, 480, 'Suv devor tagiga', 200, 'ink', { bold: true, anchor: 'start' }),
      text(1550, 740, 'shimilgan', 200, 'ink', { bold: true, anchor: 'start' }),
      text(-1750, 1780, 'Tuproq bo‘shagan, uy cho‘kkan', 200, 'ink', { bold: true }),
    );
  }
  return { name: paved ? 'Otmostka bor' : 'Otmostka yo‘q', x: -3300, y: -4350, w: 6600, h: 6300, shapes };
}
