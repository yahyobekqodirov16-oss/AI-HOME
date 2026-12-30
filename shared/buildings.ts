/**
 * The buildings of the yard, each complete by itself: walls with openings, drawings with sizes, blocks for 3D on the
 * phone and for the render, and what it takes to build. All of it comes from one description, so nothing can differ.
 */
import { formatNumber } from './format.js';
import { box, chain, fit, metres, sizeText, type Shape, type Sheet } from './drawing.js';
import { barWeight, bricks } from './house-stages.js';
import { THINGS, type Building } from './yard-things.js';

type Side = 'old' | 'orqa' | 'chap' | 'ong';
/** In a wall, from its left end as it is drawn on the plan (left to right, top to bottom). */
export interface Hole {
  side: Side;
  kind: 'darvoza' | 'eshik' | 'deraza';
  at: number;
  width: number;
  sill: number;
  height: number;
}
/** What is inside, seen from above; `h` is given to what is also seen in 3D. */
interface Fitting {
  name: string;
  x: number;
  y: number;
  w: number;
  d: number;
  h: number;
  look: string;
}
export interface BuildingPlan {
  kind: Building;
  name: string;
  w: number;
  d: number;
  h: number;
  /** 0: open on all sides. */
  wall: number;
  holes: Hole[];
  fittings: Fitting[];
  note: string;
}
/** Depth of the pool under the ground and the thickness of its concrete. */
export const POOL = { depth: 1500, wall: 200, bedding: 100, water: 150, bar: 12, step: 200 } as const;
const FOOTING = { width: 400, depth: 700 } as const;
const BELT = 200;
const OVER = 300;

export function planOf(kind: Building, w: number, d: number): BuildingPlan {
  const { name, h } = THINGS[kind];
  const base = { kind, name, w, d, h, wall: 250, note: '' };
  const hole = (side: Side, what: Hole['kind'], middle: number, width: number, sill: number, height: number): Hole => ({ side, kind: what, at: Math.round(middle - width / 2), width, sill, height });
  const t = 250;
  if (kind === 'garaj') {
    const gate = w >= 6000 ? 4800 : 3000;
    return {
      ...base,
      holes: [hole('old', 'darvoza', w / 2, gate, 0, 2300), hole('orqa', 'deraza', w / 2, 1200, 1500, 600)],
      fittings: [
        ...(w >= 6000 ? [w / 2 - 1250, w / 2 + 1250] : [w / 2]).map((x) => ({ name: 'Mashina', x: x - 900, y: d - t - 5000, w: 1800, d: 4500, h: 0, look: 'dark' })),
        { name: 'Javon', x: t, y: t, w: Math.min(1200, w / 4), d: 450, h: 1800, look: 'accent' },
      ],
      note: w >= 6000 ? '2 ta yengil mashina uchun' : '1 ta yengil mashina uchun',
    };
  }
  if (kind === 'oshxona')
    return {
      ...base,
      holes: [hole('old', 'eshik', t + 750, 900, 0, 2100), hole('old', 'deraza', Math.max(2400, w * 0.66), Math.min(1800, w - 1900 - t), 900, 1200), hole('orqa', 'deraza', w / 2, 1200, 1500, 600)],
      fittings: [
        { name: 'Rakovina', x: w - t - 600, y: t, w: 600, d: 600, h: 850, look: 'white' },
        { name: 'Plita', x: w - t - 1300, y: t, w: 600, d: 600, h: 850, look: 'dark' },
        { name: 'Ish stoli', x: t, y: t, w: Math.max(700, w - 2 * t - 1400), d: 600, h: 850, look: 'accent' },
        ...(d >= 3500 ? [{ name: 'Ovqat stoli', x: w / 2 - 200, y: d - t - 1500, w: 1400, d: 800, h: 750, look: 'accent' }] : []),
      ],
      note: 'Qish-u yoz ishlatsa bo‘ladi, hidi uyga kirmaydi',
    };
  if (kind === 'molxona') {
    const [stall, long] = [1200, 1700];
    const count = Math.max(1, Math.floor((w - 2 * t) / stall));
    return {
      ...base,
      holes: [hole('old', 'eshik', w / 2, 1400, 0, 2100), hole('chap', 'deraza', d / 2, 1000, 1500, 600), hole('ong', 'deraza', d / 2, 1000, 1500, 600)],
      fittings: [
        { name: 'Oxur', x: t, y: t, w: w - 2 * t, d: 600, h: 500, look: 'concrete' },
        ...Array.from({ length: count }, (_, i) => ({ name: 'Mol joyi', x: t + i * stall, y: t + 600, w: stall, d: long, h: 0, look: 'concrete' })),
        { name: 'Go‘ng arig‘i', x: t, y: t + 600 + long, w: w - 2 * t, d: 500, h: 0, look: 'dark' },
      ],
      note: `${count} ta mol sig‘adi: har biriga 1,2 × 1,7 m`,
    };
  }
  if (kind === 'tovuqxona')
    return {
      ...base,
      wall: 120,
      holes: [hole('old', 'eshik', 700, 700, 0, 1800), hole('old', 'deraza', Math.max(1500, w * 0.68), Math.min(900, w - 1200), 900, 600)],
      fittings: [
        { name: 'Qo‘noq', x: 120, y: 120, w: w - 240, d: 700, h: 700, look: 'accent' },
        { name: 'Uya', x: w - 520, y: 900, w: 400, d: Math.min(1200, d - 1300), h: 500, look: 'accent' },
      ],
      note: 'Derazasi yorug‘ tomonga qaratiladi',
    };
  if (kind === 'tandir')
    return {
      ...base,
      wall: 0,
      holes: [],
      fittings: [
        { name: 'Tandir', x: w / 2 - 550, y: d - 1400, w: 1100, d: 1100, h: 900, look: 'earth' },
        { name: 'Stol', x: 150, y: 150, w: w - 300, d: 400, h: 850, look: 'accent' },
      ],
      note: 'Tutuni uy va qo‘shni derazasiga bormaydigan joyga qo‘ying',
    };
  return { ...base, wall: POOL.wall, holes: [], fittings: [{ name: 'Narvon', x: w - 1050, y: d - POOL.wall - 250, w: 490, d: 250, h: 0, look: 'tile' }], note: 'Atrofida 70 sm yo‘lak. Bolalar bor bo‘lsa, to‘siq qo‘ying' };
}

export interface Block {
  look: string;
  x: number;
  up: number;
  y: number;
  w: number;
  h: number;
  d: number;
}
/** Walls as pieces around their holes, then roof, doors and what stands inside. From the ground, in its own corner. */
export function blocksOfBuilding(p: BuildingPlan): Block[] {
  const { w, d, h, wall: t } = p;
  const list: Block[] = [];
  const put = (look: string, x: number, up: number, y: number, bw: number, bh: number, bd: number) => {
    if (bw > 1 && bh > 1 && bd > 1) list.push({ look, x, up, y, w: bw, h: bh, d: bd });
  };
  if (p.kind === 'hovuz') {
    // The water lies a little under the edge; what is deeper is not seen.
    for (const [x, y, bw, bd] of [[0, 0, w, t], [0, d - t, w, t], [0, t, t, d - 2 * t], [w - t, t, t, d - 2 * t]] as const) put('marble', x, -300, y, bw, 390, bd);
    put('poolWater', t, -300, t, w - 2 * t, 300 - POOL.water + 90, d - 2 * t);
    for (const x of [w - 1050, w - 600]) {
      put('steel', x, 90, d - t - 100, 40, 700, 40);
      put('steel', x, 90, d + 200, 40, 700, 40);
      put('steel', x, 750, d - t - 100, 40, 40, t + 340);
    }
    return list;
  }
  const open = t === 0;
  put('concrete', -60, -100, -60, w + 120, 160, d + 120);
  if (open) for (const x of [60, w - 180]) for (const y of [60, d - 180]) put('trim', x, 60, y, 120, h - 60, 120);
  else
    for (const side of ['old', 'orqa', 'chap', 'ong'] as const) {
      const along = side === 'old' || side === 'orqa';
      const [from, to] = along ? [0, w] : [t, d - t];
      const across = side === 'old' ? d - t : side === 'ong' ? w - t : 0;
      const piece = (look: string, a: number, up: number, len: number, high: number, inset = 0, thick = t) =>
        along ? put(look, a, up, across + inset, len, high, thick) : put(look, across + inset, up, a, thick, high, len);
      let at = from;
      for (const q of p.holes.filter((x) => x.side === side).sort((a, b) => a.at - b.at)) {
        const sill = 60 + q.sill;
        const top = sill + q.height;
        piece('wall', at, 60, q.at - at, h - 60);
        piece('wall', q.at, 60, q.width, q.sill);
        piece('wall', q.at, top, q.width, h - top);
        const deep = t / 2 - 30;
        if (q.kind === 'deraza') {
          piece('glass', q.at + 40, sill + 40, q.width - 80, q.height - 80, deep + 25, 10);
          for (const up of [sill, top - 60]) piece('frame', q.at, up, q.width, 60, deep, 60);
          for (const a of [q.at, q.at + q.width / 2 - 30, q.at + q.width - 60]) piece('frame', a, sill, 60, q.height, deep, 60);
        } else {
          piece('gate', q.at, sill, q.width, q.height, deep, 60);
          const outer = side === 'old' ? deep + 60 : deep - 14;
          if (q.kind === 'darvoza') for (let k = 1; k < 5; k++) piece('dark', q.at, sill + (q.height * k) / 5, q.width, 16, outer, 14);
          else piece('steel', q.at + q.width - 130, sill + 1000, 30, 180, outer, 14);
        }
        at = q.at + q.width;
      }
      piece('wall', at, 60, to - at, h - 60);
    }
  put('soffit', -OVER + 30, h, -OVER + 30, w + 2 * OVER - 60, 30, d + 2 * OVER - 60);
  put('roof', -OVER, h + 30, -OVER, w + 2 * OVER, 120, d + 2 * OVER);
  if (p.kind === 'oshxona') put('concrete', w - t - 1200, h, t + 100, 400, 900, 400);
  // Through a gate or an open side these are seen; behind walls they would only make the picture heavier.
  if (open) for (const f of p.fittings) if (f.h && f.name !== 'Tandir') put(f.look, f.x, 60 + f.h - 60, f.y, f.w, 60, f.d), put('trim', f.x + 40, 60, f.y + 40, 80, f.h - 60, f.d - 80), put('trim', f.x + f.w - 120, 60, f.y + 40, 80, f.h - 60, f.d - 80);
  return list;
}

const TEXT = 170;
/** Plan and front side by side, with every size in millimetres. */
export function buildingSheet(p: BuildingPlan): Sheet {
  const { w, d, h, wall: t } = p;
  const pool = p.kind === 'hovuz';
  const shapes: Shape[] = [];
  const label = (x: number, y: number, text: string, size: number, room: number, bold = false) => shapes.push({ t: 'text', x, y, text, size: fit(text, size, room), ink: 'ink', ...(bold && { bold }) });
  shapes.push(box(0, 0, w, d, { fill: t ? 'wall' : 'paper', stroke: 'ink', width: 30 }));
  if (t) shapes.push(box(t, t, w - 2 * t, d - 2 * t, { fill: pool ? '#cfe4ee' : 'paper', stroke: 'ink', width: 12 }));
  if (!t) for (const x of [60, w - 180]) for (const y of [60, d - 180]) shapes.push(box(x, y, 120, 120, { fill: 'wall' }));
  for (const f of p.fittings) {
    shapes.push(box(f.x, f.y, f.w, f.d, { fill: 'floor', stroke: 'soft', width: 12 }));
    label(f.x + f.w / 2, f.y + f.d / 2 + 50, f.name, 150, f.w * 0.92);
  }
  for (const q of p.holes) {
    const along = q.side === 'old' || q.side === 'orqa';
    const across = q.side === 'old' ? d - t : q.side === 'ong' ? w - t : 0;
    const r = along ? { x: q.at, y: across, w: q.width, d: t } : { x: across, y: q.at, w: t, d: q.width };
    shapes.push(box(r.x, r.y, r.w, r.d, { fill: 'paper', stroke: 'ink', width: 12 }));
    if (q.kind === 'deraza') shapes.push(along ? { t: 'line', x1: r.x, y1: r.y + t / 2, x2: r.x + r.w, y2: r.y + t / 2, ink: 'ink', width: 20 } : { t: 'line', x1: r.x + t / 2, y1: r.y, x2: r.x + t / 2, y2: r.y + r.d, ink: 'ink', width: 20 });
    if (q.kind === 'eshik') shapes.push({ t: 'line', x1: r.x, y1: r.y + t, x2: r.x, y2: r.y + t + q.width, ink: 'ink', width: 24 }, { t: 'path', d: `M${r.x} ${r.y + t + q.width}A${q.width} ${q.width} 0 0 0 ${r.x + q.width} ${r.y + t}`, ink: 'soft', width: 12 });
  }
  const doors = (side: Side) => p.holes.filter((q) => q.side === side).sort((a, b) => a.at - b.at).flatMap((q) => [q.at, q.at + q.width]);
  const below = d + (p.holes.some((q) => q.kind === 'eshik') ? 1700 : 500);
  if (doors('old').length) shapes.push(...chain([0, ...doors('old'), w], below, false, TEXT));
  shapes.push(...chain(t ? [0, t, w - t, w] : [0, w], below + 500, false, TEXT), ...chain([0, w], below + 1000, false, TEXT));
  shapes.push(...chain(t ? [0, t, d - t, d] : [0, d], -500, true, TEXT), ...chain([0, d], -1000, true, TEXT));
  label(w / 2, -500, 'Reja', 240, w, true);

  // The front, or for a pool the section, stands on the line of the lower edge of the plan.
  const x0 = w + 2600;
  const ground = Math.max(d, h + 900);
  const line = (x1: number, y: number, x2: number, ink: 'ink' | 'soft' = 'ink') => shapes.push({ t: 'line', x1, y1: y, x2, y2: y, ink, width: 30 });
  if (pool) {
    const top = ground - POOL.depth - 500;
    const deep = POOL.depth + POOL.wall;
    shapes.push(box(x0 - 900, top, w + 1800, deep + POOL.bedding + 200, { fill: 'ground' }), box(x0 - 200, top + deep, w + 400, POOL.bedding, { fill: '#d8c8a4', stroke: 'soft', width: 10 }), box(x0, top - 90, w, deep + 90, { fill: 'wall', stroke: 'ink', width: 20 }), box(x0 + t, top - 90, w - 2 * t, POOL.depth + 90, { fill: 'paper' }), box(x0 + t, top + POOL.water - 90, w - 2 * t, POOL.depth + 90 - POOL.water, { fill: '#cfe4ee' }));
    line(x0 - 900, top, x0);
    line(x0 + w, top, x0 + w + 900);
    shapes.push(...chain([top, top + POOL.depth, top + deep, top + deep + POOL.bedding], x0 - 1200, true, TEXT), ...chain([x0, x0 + t, x0 + w - t, x0 + w], top + deep + POOL.bedding + 800, false, TEXT));
    label(x0 + w / 2, top - 700, 'Kesim', 240, w, true);
  } else {
    shapes.push(box(x0, ground - h, w, h, { fill: t ? 'floor' : 'paper', stroke: 'ink', width: 24 }));
    if (!t) for (const x of [60, w - 180]) shapes.push(box(x0 + x, ground - h, 120, h, { fill: 'wall' }));
    for (const q of p.holes.filter((x) => x.side === 'old')) {
      shapes.push(box(x0 + q.at, ground - q.sill - q.height, q.width, q.height, { fill: q.kind === 'deraza' ? 'glass' : 'paper', stroke: 'ink', width: 20 }));
      if (q.kind === 'darvoza') for (let k = 1; k < 5; k++) line(x0 + q.at, ground - (q.height * k) / 5, x0 + q.at + q.width, 'soft');
    }
    shapes.push(box(x0 - OVER, ground - h - 150, w + 2 * OVER, 150, { fill: 'wall', stroke: 'ink', width: 20 }));
    line(x0 - 900, ground, x0 + w + 900);
    const high = p.holes.filter((q) => q.side === 'old' && q.kind !== 'deraza')[0];
    shapes.push(...chain([ground - h - 150, ground - h, ...(high ? [ground - high.height] : []), ground], x0 - 800, true, TEXT), ...chain([x0, x0 + w], ground + 700, false, TEXT));
    label(x0 + w / 2, ground - h - 500, 'Old ko‘rinish', 240, w, true);
  }
  const low = Math.max(below + 1300, ground + 1200);
  return { name: `${p.name}, ${sizeText(w, d)}`, x: -1500, y: -1000, w: x0 + w + 2700, h: low + 1100, shapes };
}

export interface BuildLine {
  name: string;
  value: string;
  how: string;
}
/** What it takes to build one. Areas and volumes come from the drawing, thicknesses are usual ones. */
export function buildingAmounts(p: BuildingPlan): BuildLine[] {
  const m = (mm: number) => mm / 1000;
  const f = (x: number, digits = 1) => formatNumber(x, digits);
  const [w, d, h, t] = [p.w, p.d, p.h, p.wall].map(m) as [number, number, number, number];
  if (p.kind === 'hovuz') {
    const [iw, id, deep] = [w - 2 * t, d - 2 * t, m(POOL.depth)];
    const inner = iw * id + 2 * (iw + id) * deep;
    const floor = w * d * t;
    const walls = (2 * (w + d) - 4 * t) * t * deep;
    const pit = (w + 1) * (d + 1) * (deep + t + m(POOL.bedding));
    // Two nets of bars, each with bars both ways.
    const steel = (inner * 2 * 2 * 1.1 * barWeight(POOL.bar)) / m(POOL.step);
    return [
      { name: 'Qaziladigan tuproq', value: `${f(pit)} m³`, how: 'Har tomondan 0,5 m ish joyi bilan' },
      { name: 'Shag‘al yostiq, 10 sm', value: `${f((w + 0.4) * (d + 0.4) * m(POOL.bedding))} m³`, how: 'Zichlangan' },
      { name: 'Beton', value: `${f(floor + walls)} m³`, how: 'Tagi va devori 20 sm, suv o‘tkazmaydigan beton' },
      { name: 'Armatura Ø12', value: `${f(steel, 0)} kg`, how: 'Ikki qavat to‘r, har 20 sm, 10% ulash' },
      { name: 'Gidroizolyatsiya', value: `${f(inner * 2)} m²`, how: `${f(inner)} m² yuza, ikki qavat` },
      { name: 'Plitka', value: `${f(inner * 1.1)} m²`, how: '10% zaxira, basseyn yelimi bilan' },
      { name: 'Suv', value: `${f(iw * id * (deep - m(POOL.water)))} m³`, how: 'Chetidan 15 sm past' },
      { name: 'Nasos va filtr', value: '1 to‘plam', how: 'Quvvatini suv hajmiga qarab sotuvchi tanlaydi' },
    ];
  }
  const roof = (w + 0.6) * (d + 0.6);
  const cover: BuildLine[] = [
    { name: 'Tom to‘sini, 50 × 150', value: `${f((Math.ceil((w + 0.6) / 0.7) + 1) * (d + 0.6) * 1.1)} m`, how: 'Har 70 sm, 10% zaxira' },
    { name: 'Profnastil', value: `${f(roof * 1.15)} m²`, how: `Tom ${f(roof)} m², ustma-ust 15%` },
  ];
  if (!p.wall)
    return [
      { name: 'Maydoncha betoni, 10 sm', value: `${f((w + 0.12) * (d + 0.12) * 0.1)} m³`, how: 'Ostida 10 sm shag‘al' },
      { name: 'Ustun, 120 × 120', value: `${f(4 * h)} m`, how: '4 ta' },
      ...cover,
      { name: 'Tayyor tandir', value: '1 dona', how: 'Diametri 1,1 m gacha' },
      { name: 'O‘tga chidamli g‘isht va loy', value: 'joyida', how: 'Tandir atrofini o‘rash uchun, usta aytadi' },
    ];
  const ring = 2 * (w + d) - 4 * t;
  const holes = p.holes.reduce((a, q) => a + m(q.width) * m(q.height), 0);
  const wall = ring * (h - m(BELT)) - holes;
  const inside = (w - 2 * t) * (d - 2 * t);
  const strip = ring * m(FOOTING.width) * m(FOOTING.depth);
  const count = (kind: Hole['kind']) => p.holes.filter((q) => q.kind === kind);
  const openings = (['darvoza', 'eshik', 'deraza'] as const).flatMap((kind) =>
    [...new Map(count(kind).map((q) => [`${q.width}x${q.height}`, q])).values()].map((q) => ({
      name: { darvoza: 'Garaj darvozasi', eshik: 'Eshik', deraza: 'Deraza' }[kind],
      value: `${f(m(q.width))} × ${f(m(q.height))} m`,
      how: `${count(kind).filter((x) => x.width === q.width && x.height === q.height).length} dona`,
    })),
  );
  return [
    { name: 'Poydevor xandag‘i', value: `${f(strip)} m³`, how: `${f(ring)} m × 0,4 × 0,7 m` },
    { name: 'Poydevor betoni', value: `${f(strip)} m³`, how: 'Xandaq to‘liq quyiladi' },
    { name: 'Pol betoni, 10 sm', value: `${f(inside * 0.1)} m³`, how: `Ichi ${f(inside)} m², ostida 10 sm shag‘al` },
    { name: `G‘isht, devor ${p.wall} mm`, value: `${f(bricks(wall, p.wall), 0)} dona`, how: `${f(wall)} m² devor, 5% zaxira` },
    { name: 'Zilzila belbog‘i betoni', value: `${f(ring * t * m(BELT), 2)} m³`, how: 'Devor ustida aylanma, 20 sm' },
    { name: 'Belbog‘ armaturasi Ø12', value: `${f(ring * 4 * 1.1 * barWeight(12), 0)} kg`, how: '4 ta sim, 10% ulash' },
    ...cover,
    { name: 'Suvoq', value: `${f(wall * 2)} m²`, how: 'Ichi va tashi' },
    ...openings,
  ];
}
export const buildingFacts = (p: BuildingPlan): string => `${sizeText(p.w, p.d)}, ${p.kind === 'hovuz' ? 'chuqurligi' : 'balandligi'} ${metres(p.h, 1)} m`;
