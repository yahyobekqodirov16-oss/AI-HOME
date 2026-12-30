/**
 * One part of the house on one sheet and nothing else: from the front, cut from the side and cut from above, each lined
 * up with the others as on real working drawings. Opening signs follow GOST 21.201-2011: the tip points away from the hinges.
 */
import { box, chain, fit, levelMark, metres, opening, type Ink, type OpeningType, type Shape, type Sheet } from './drawing.js';
import { formatNumber } from './format.js';
import { DOOR, FRAME, RAIL_STEP, doorParts, layerText, sashes, windowParts, type Detail, type Layer, type LayerLook } from './house-details.js';
import { ENTRY_STEPS, PLINTH, SLAB, STAIR, WALL, archPoints, archRise, type House, type Tall } from './house-maker.js';
import { LINTEL } from './house-stages.js';
import { BRICK, CONCRETE, SAND, SOIL, STEEL, WOOD, line, note, text } from './stage-drawings.js';

const FOAM: Ink = '#f1dc8a';
const LEAF: Ink = '#dcc5a4';
const METAL: Ink = '#8b9096';
/** The sheet around everything that is drawn, with an even margin. */
function sheet(name: string, shapes: Shape[], pad: number): Sheet {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  const see = (x: number, y: number) => {
    [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
  };
  for (const s of shapes) {
    if (s.t === 'poly') for (const [x, y] of s.points) see(x, y);
    if (s.t === 'line') {
      see(s.x1, s.y1);
      see(s.x2, s.y2);
    }
    if (s.t === 'circle') {
      see(s.x - s.r, s.y - s.r);
      see(s.x + s.r, s.y + s.r);
    }
    if (s.t === 'text') {
      const long = s.text.length * s.size * 0.6;
      const [a, b] = s.anchor === 'start' ? [0, long] : s.anchor === 'end' ? [-long, 0] : [-long / 2, long / 2];
      if (s.turned) {
        see(s.x - s.size, s.y + a);
        see(s.x, s.y + b);
      } else {
        see(s.x + a, s.y - s.size);
        see(s.x + b, s.y + s.size * 0.3);
      }
    }
  }
  return { name, x: x0 - pad, y: y0 - pad, w: x1 - x0 + 2 * pad, h: y1 - y0 + 2 * pad, shapes };
}
const title = (x: number, y: number, words: string, s: number) => text(x, y, words, s * 1.1, 'ink', { bold: true, anchor: 'start' });

/** From outside, cut from the side, cut from above. */
export function windowSheet(type: OpeningType): Sheet {
  const { width: W, height: H } = type;
  const p = windowParts(type);
  const o = WALL.outer;
  const s = Math.max(W + 900, H + 900) / 34;
  const w = s / 14;
  const g = FRAME.gap;
  const shapes: Shape[] = [];
  const ink = (width = w) => ({ stroke: 'ink' as Ink, width });
  // From outside; the bottom of the opening is at zero.
  shapes.push(title(0, -H - s * 7.6, 'Tashqaridan', s));
  shapes.push(box(0, -H, W, H, { fill: FOAM, ...ink(w * 2) }), box(g, -H + g, p.w, p.h, { fill: 'paper', ...ink() }));
  sashes(type).forEach(({ hinge, tilts }, i) => {
    const x = g + i * p.leaf;
    const [gx, gy] = [x + FRAME.sash, -H + g + FRAME.sash];
    const [gw, gh] = p.glass;
    shapes.push(box(x, -H + g, p.leaf, p.h, ink(w * 1.4)), box(x + 45, -H + g + 45, p.leaf - 90, p.h - 90, ink(w * 0.7)), box(gx, gy, gw, gh, { fill: 'glass', ...ink() }));
    if (hinge) {
      const [from, to] = hinge === 'left' ? [gx, gx + gw] : [gx + gw, gx];
      shapes.push(line(from, gy, to, gy + gh / 2, 'soft', w, true), line(from, gy + gh, to, gy + gh / 2, 'soft', w, true));
    }
    if (tilts) shapes.push(line(gx, gy + gh, gx + gw / 2, gy, 'soft', w, true), line(gx + gw, gy + gh, gx + gw / 2, gy, 'soft', w, true));
    if (!hinge) shapes.push(line(gx + gw / 2 - s, gy + gh / 2, gx + gw / 2 + s, gy + gh / 2, 'soft', w), line(gx + gw / 2, gy + gh / 2 - s, gx + gw / 2, gy + gh / 2 + s, 'soft', w));
  });
  if (type.arch) {
    // The corners over the arch are laid with brick under the straight lintel.
    const top = archPoints(type).map(([a, up]): [number, number] => [W / 2 + a, -H + archRise(type) - up]);
    const mid = Math.floor(top.length / 2);
    for (const [corner, side] of [[[0, -H], top.slice(0, mid + 1)], [[W, -H], top.slice(mid)]] as [[number, number], [number, number][]][]) shapes.push({ t: 'poly', points: [corner, ...side], fill: BRICK, ...ink(w * 1.2) });
  }
  shapes.push(box(-50, 0, W + 100, 25, { fill: METAL, ...ink() }));
  shapes.push(
    ...chain([g, ...Array.from({ length: p.count }, (_, i) => g + (i + 1) * p.leaf)], -H - s * 2.2, false, s),
    ...chain([0, W], -H - s * 4.8, false, s),
    ...chain([-H, -H + g, -g, 0], -s * 2.2, true, s),
    ...chain([-H, 0], -s * 4.8, true, s),
  );
  // Cut from the side: outside on the left.
  const cx = W + s * 7;
  const [up, down] = [Math.min(LINTEL.height, 225), 260];
  shapes.push(title(cx, -H - s * 7.6, 'Yon kesim', s));
  shapes.push(box(cx, -H - up, o, up, { fill: CONCRETE, ...ink(w * 1.4) }), box(cx, 0, o, down, { fill: BRICK, ...ink(w * 1.4) }));
  const fx = cx + FRAME.inset;
  shapes.push(box(fx, -H, FRAME.depth, H, { fill: FOAM }));
  for (const y of [-H + g, -g - FRAME.sash]) shapes.push(box(fx, y, FRAME.depth, FRAME.sash, { fill: 'paper', ...ink() }));
  for (const x of [fx + 18, fx + 34, fx + 50]) shapes.push(box(x, -H + g + FRAME.sash - 12, 5, p.glass[1] + 24, { fill: 'glass', ...ink(w * 0.5) }));
  shapes.push(box(fx + FRAME.depth, -FRAME.boardThick, p.board, FRAME.boardThick, { fill: 'paper', ...ink() }));
  shapes.push({ t: 'poly', points: [[fx, -14], [cx - FRAME.drip, 14], [cx - FRAME.drip, 30], [cx - FRAME.drip + 6, 30], [cx - FRAME.drip + 6, 20], [fx, -4]], fill: METAL, ...ink(w * 0.6) });
  shapes.push(...chain([cx, fx, fx + FRAME.depth, cx + o], down + s * 2.4, false, s), ...chain([cx, cx + o], down + s * 5, false, s));
  const nx = cx + o + FRAME.board + s * 2.2;
  const put = (x: number, y: number, words: string, ty = y) => shapes.push(...note(x, y, nx, ty, words, s));
  put(cx + o - 60, -H - up / 2, `Peremichka, ${LINTEL.height} mm`);
  put(fx + FRAME.depth / 2, -H + 10, `Ko‘pik ${g} mm`, -H + s * 1.2);
  put(fx + 52, -H * 0.62, 'Oyna, 2 kamerali');
  put(fx + FRAME.depth - 8, -H * 0.3, `Rom ${FRAME.depth} mm`);
  put(fx + FRAME.depth + p.board - 20, -12, `Tokcha ${p.board} mm`, -s * 1.4);
  put(cx - FRAME.drip + 4, 24, 'Otliv', s * 1.6);
  put(cx + o - 60, down * 0.75, `Poldan ${type.sill} mm`, Math.max(down * 0.75, s * 4));
  // Cut from above: outside at the bottom.
  const py = down + s * 9;
  shapes.push(title(0, py - s * 1.2, 'Ustidan kesim (pastda: tashqari)', s));
  const side = Math.min(260, W / 3);
  for (const x of [-side, W]) shapes.push(box(x, py, side, o, { fill: BRICK, ...ink(w * 1.4) }));
  const fy = py + p.inner;
  shapes.push(box(0, fy, W, FRAME.depth, { fill: FOAM }), box(0, py, W, p.inner + 0, { fill: 'paper', stroke: 'soft', width: w * 0.6 }));
  for (let i = 0; i < p.count; i++) {
    const x = g + i * p.leaf;
    for (const a of [x, x + p.leaf - FRAME.sash]) shapes.push(box(a, fy, FRAME.sash, FRAME.depth, { fill: 'paper', ...ink() }));
    for (const y of [fy + 18, fy + 34, fy + 50]) shapes.push(box(x + FRAME.sash - 12, y, p.glass[0] + 24, 5, { fill: 'glass', ...ink(w * 0.5) }));
  }
  shapes.push(...chain([py, fy, fy + FRAME.depth, py + o], W + side + s * 3, true, s));
  shapes.push(...chain([0, g, ...Array.from({ length: p.count }, (_, i) => g + FRAME.sash + i * p.leaf).flatMap((a) => [a, a + p.glass[0]]), W - g, W].filter((x, i, all) => i === 0 || x - (all[i - 1] ?? 0) > 1), py + o + s * 2.4, false, s));
  return sheet(`Deraza ${type.mark}`, shapes, s);
}

export function doorSheet(type: OpeningType): Sheet {
  const { width: W, height: H } = type;
  const p = doorParts(type);
  const s = (H + 900) / 36;
  const w = s / 14;
  const ink = (width = w) => ({ stroke: 'ink' as Ink, width });
  const shapes: Shape[] = [];
  const boxTop = -p.under + (p.entry ? 30 : 10) - (p.entry ? 30 + p.leafHeight + p.box : p.leafHeight + DOOR.clear + p.box);
  const top = p.entry ? -H + p.top : boxTop;
  const bottom = p.entry ? -p.top : 0;
  const leafX = p.side + p.box + (p.entry ? 0 : DOOR.clear);
  const leafTop = -p.under - p.leafHeight;
  shapes.push(title(0, -H - s * 7.6, p.entry ? 'Tashqaridan' : 'Yo‘lakdan', s));
  if (!p.entry) shapes.push(box(leafX - DOOR.casing, leafTop - DOOR.casing, p.leaf + 2 * DOOR.casing, p.leafHeight + p.under + DOOR.casing, { fill: '#efe3d0', ...ink() }));
  shapes.push(box(0, -H, W, H, { ...(p.entry && { fill: FOAM }), stroke: 'ink', width: w * 1.6 }));
  if (p.entry) shapes.push(box(p.side, top, p.w, bottom - top, { fill: METAL, ...ink() }));
  shapes.push(box(leafX, leafTop, p.leaf, p.leafHeight, { fill: p.entry ? '#6b5444' : LEAF, ...ink(w * 1.4) }));
  if (!p.entry) for (const [a, b] of [[0.08, 0.36], [0.5, 0.42]] as const) shapes.push(box(leafX + p.leaf * 0.16, leafTop + p.leafHeight * a, p.leaf * 0.68, p.leafHeight * b, ink(w * 0.8)));
  const hx = leafX + p.leaf - 70;
  shapes.push(box(hx - 90, -p.handle - 12, 110, 24, { fill: 'paper', ...ink() }), { t: 'circle', x: hx, y: -p.handle, r: 26, fill: 'paper', ...ink() });
  for (const y of [leafTop + 220, -p.under - 220]) shapes.push(box(leafX - 12, y - 50, 18, 100, { fill: METAL, ...ink(w * 0.7) }));
  const sign: Ink = p.entry ? 'paper' : 'soft';
  shapes.push(line(leafX, leafTop, leafX + p.leaf, leafTop + p.leafHeight / 2, sign, w, true), line(leafX, -p.under, leafX + p.leaf, leafTop + p.leafHeight / 2, sign, w, true));
  shapes.push(line(-s * 2, 0, W + s * 2, 0, 'ink', w * 2.4));
  shapes.push(
    ...chain([0, leafX, leafX + p.leaf, W], -H - s * 2.2, false, s),
    ...chain([0, W], -H - s * 4.8, false, s),
    ...chain([-H, leafTop, -p.under, 0].filter((y, i, all) => i === 0 || y - (all[i - 1] ?? 0) > 1), -s * 3.6, true, s),
    ...chain([-H, 0], -s * 6.4, true, s),
    ...chain([-p.handle, 0], W + s * 3, true, s),
  );
  // Cut from the side: outside or the corridor on the left.
  const cx = W + s * 8;
  const up = LINTEL.height;
  const t = p.wall;
  shapes.push(title(cx, -H - s * 7.6, 'Yon kesim', s));
  shapes.push(box(cx, -H - up, t, up, { fill: CONCRETE, ...ink(w * 1.4) }), box(cx - 60, 0, t + 120, 100, { fill: 'floor', ...ink() }));
  // An inside door stands on the side it opens to, so that the leaf can turn all the way.
  const bx = p.entry ? cx + 60 : cx + t - p.boxDepth;
  shapes.push(box(bx, -H, p.boxDepth, H + top + (p.entry ? 0 : p.box), { fill: FOAM }));
  shapes.push(box(bx, top, p.boxDepth, p.box, { fill: p.entry ? METAL : WOOD, ...ink() }));
  if (p.entry) shapes.push(box(bx, bottom - 30, p.boxDepth, 30, { fill: METAL, ...ink() }));
  else {
    shapes.push(box(cx, top + p.box - 12, t - p.boxDepth, 12, { fill: WOOD, ...ink(w * 0.7) }));
    for (const x of [cx - DOOR.casingThick, cx + t]) shapes.push(box(x, leafTop - DOOR.casing, DOOR.casingThick, DOOR.casing, { fill: LEAF, ...ink(w * 0.7) }));
  }
  const lx = p.entry ? bx + 10 : cx + t - p.thick;
  shapes.push(box(lx, leafTop, p.thick, p.leafHeight, { fill: p.entry ? '#6b5444' : LEAF, ...ink(w * 1.2) }));
  shapes.push(...chain(p.entry ? [cx, bx, bx + p.boxDepth, cx + t] : [cx, bx, cx + t], 100 + s * 2.4, false, s), ...chain([cx, cx + t], 100 + s * 5, false, s));
  const nx = cx + t + s * 2.4;
  const put = (x: number, y: number, words: string, ty = y) => shapes.push(...note(x, y, nx, ty, words, s));
  put(cx + t - 40, -H - up / 2, `Peremichka, ${up} mm`);
  put(bx + p.boxDepth / 2, top + p.box / 2, `Quti ${p.box} × ${p.boxDepth} mm`, leafTop + s * 1.6);
  if (!p.entry) put(cx + 60, top + p.box - 6, `Dobor ${t - p.boxDepth} mm`, leafTop + s * 4);
  put(lx + p.thick - 6, leafTop + p.leafHeight * 0.45, `Tavaqa ${p.thick} mm`);
  put(p.entry ? bx + p.boxDepth - 8 : lx + p.thick / 2, p.entry ? -p.top - 15 : -p.under / 2, p.entry ? `Ostona ${30} mm` : `Tirqish ${p.under} mm`, -s * 1.8);
  // Cut from above with the way the leaf opens.
  const py = 100 + s * 9.4;
  const side = 260;
  shapes.push(title(0, py - s * 1.2, p.entry ? 'Ustidan kesim (tepada: tashqari)' : 'Ustidan kesim (tepada: yo‘lak)', s));
  for (const x of [-side, W]) shapes.push(box(x, py, side, t, { fill: BRICK, ...ink(w * 1.4) }));
  const by = p.entry ? py + 60 : py + t - p.boxDepth;
  for (const x of [p.side, p.side + p.w - p.box]) shapes.push(box(x, by, p.box, p.boxDepth, { fill: p.entry ? METAL : WOOD, ...ink() }));
  shapes.push(box(0, by, p.side, p.boxDepth, { fill: FOAM }), box(W - p.side, by, p.side, p.boxDepth, { fill: FOAM }));
  const hinge = by + p.boxDepth;
  shapes.push(box(leafX, by + (p.entry ? 10 : p.boxDepth - p.thick), p.leaf, p.thick, { fill: 'paper', stroke: 'soft', width: w * 0.7 }));
  shapes.push(box(leafX, hinge, p.thick, p.leaf, { fill: p.entry ? '#6b5444' : LEAF, ...ink() }));
  shapes.push({ t: 'path', d: `M${leafX} ${hinge + p.leaf}A${p.leaf} ${p.leaf} 0 0 0 ${leafX + p.leaf} ${hinge}`, ink: 'soft', width: w });
  shapes.push(text(leafX + p.leaf * 0.45, hinge + p.leaf * 0.42, `Ochilish joyi ${p.leaf} mm`, fit(`Ochilish joyi ${p.leaf} mm`, s, p.leaf * 0.72), 'soft'));
  shapes.push(...chain([py, py + t], W + side + s * 3, true, s), ...chain([0, leafX, leafX + p.leaf, W], hinge + p.leaf + s * 2.6, false, s));
  return sheet(`Eshik ${type.mark}`, shapes, s);
}

/** The stairs from above: up on the left from the corridor, the landing by the outer wall, up again on the right. */
export function stairPlanSheet({ ceiling, perFlight, riser }: Tall): Sheet {
  const RUN = (perFlight - 1) * STAIR.going;
  const s = 95;
  const w = s / 12;
  const [B, G, L] = [STAIR.width, STAIR.gap, STAIR.landing];
  const all = 2 * B + G;
  const D = L + RUN;
  const shapes: Shape[] = [title(0, -s * 10.4, 'Zina rejasi, tepadan', s)];
  const wall = 200;
  shapes.push(box(-50 - wall, -wall, all + 100 + 2 * wall, wall, { fill: BRICK, stroke: 'ink', width: w }), box(-50 - wall, 0, wall, D + 300, { fill: BRICK, stroke: 'ink', width: w }), box(all + 50, 0, wall, D + 300, { fill: BRICK, stroke: 'ink', width: w }));
  const window = { id: '', kind: 'window' as const, wall: '', x: all / 2, y: -wall / 2, width: 900, sill: 1800, height: 600, vertical: false };
  shapes.push(...opening(window, wall));
  shapes.push(box(0, 0, all, L, { fill: 'floor', stroke: 'ink', width: w }), text(all / 2, L * 0.4, `Maydoncha +${metres(perFlight * riser, 3)}`, s, 'ink', { bold: true }));
  for (let i = 0; i < perFlight - 1; i++) {
    const y = L + i * STAIR.going;
    shapes.push(box(0, y, B, STAIR.going, { fill: 'paper', stroke: 'ink', width: w }), box(B + G, y, B, STAIR.going, { fill: 'paper', stroke: 'ink', width: w }));
    shapes.push(text(150, y + STAIR.going / 2 + s / 3, String(perFlight - 1 - i), s * 0.85, 'soft'), text(all - 150, y + STAIR.going / 2 + s / 3, String(perFlight + 1 + i), s * 0.85, 'soft'));
  }
  shapes.push(box(B + 20, L - 60, G - 40, RUN + 60, { fill: METAL, stroke: 'ink', width: w * 0.6 }));
  // The way up.
  const [a, b] = [B / 2, B + G + B / 2];
  shapes.push(line(a, D + 160, a, L / 2 + 120, STEEL, w * 1.6), line(a, L / 2 + 120, b, L / 2 + 120, STEEL, w * 1.6), line(b, L / 2 + 120, b, D - 60, STEEL, w * 1.6));
  shapes.push({ t: 'poly', points: [[b, D + 40], [b - 45, D - 100], [b + 45, D - 100]], fill: STEEL }, { t: 'circle', x: a, y: D + 160, r: 30, fill: STEEL });
  shapes.push(text(a + 70, D + 200, 'Yuqoriga', s, 'ink', { anchor: 'start' }), text(b, D + 200, `+${metres(ceiling + SLAB, 3)}`, s, 'ink'));
  shapes.push(
    ...chain([0, B, B + G, all], -wall - s * 2.6, false, s),
    ...chain([0, all], -wall - s * 5, false, s),
    ...chain([0, L, ...Array.from({ length: perFlight - 1 }, (_, i) => L + (i + 1) * STAIR.going)], -50 - wall - s * 2.4, true, s),
    ...chain([0, L, D], -50 - wall - s * 5, true, s),
    ...chain([0, D], all + 50 + wall + s * 3, true, s),
  );
  return sheet('Zina rejasi', shapes, s);
}
/** One flight cut through, the other one seen behind it. */
export function stairSectionSheet({ ceiling, perFlight, riser }: Tall): Sheet {
  const RUN = (perFlight - 1) * STAIR.going;
  const rise = (n: number) => -n * riser;
  const s = 95;
  const w = s / 12;
  const L = STAIR.landing;
  const D = L + RUN;
  const mid = perFlight * riser;
  const T = STAIR.slab;
  const lean = Math.hypot(1, riser / STAIR.going) * T;
  const shapes: Shape[] = [title(0, -(ceiling + SLAB) - STAIR.rail - s * 3, 'Zina kesimi, yondan', s)];
  // The corridor on the left, the outer wall on the right.
  const E = 700;
  shapes.push(box(-E, 0, E + D, 100, { fill: CONCRETE, stroke: 'ink', width: w }));
  const top = -(ceiling + SLAB);
  shapes.push(box(-E, top, E, 60, { fill: 'floor', stroke: 'ink', width: w * 0.7 }), box(-E, top + 140, E, 160, { fill: CONCRETE, stroke: 'ink', width: w }), box(-E, top + 60, E, 80, { fill: SAND, stroke: 'ink', width: w * 0.7 }));
  shapes.push(box(D, top, WALL.outer, -top + 100, { fill: BRICK, stroke: 'ink', width: w }), box(D - 5, -2400, WALL.outer + 10, 600, { fill: 'glass', stroke: 'ink', width: w }));
  // Behind: the second flight goes back up to the left.
  const back: [number, number][] = [[RUN, rise(perFlight)]];
  for (let i = 1; i <= perFlight; i++) {
    back.push([RUN - (i - 1) * STAIR.going, rise(perFlight + i)]);
    if (i < perFlight) back.push([RUN - i * STAIR.going, rise(perFlight + i)]);
  }
  shapes.push({ t: 'poly', points: [...back, [0, rise(2 * perFlight - 1) + lean], [RUN, rise(perFlight) + lean]], fill: 'floor', stroke: 'soft', width: w });
  shapes.push(box(RUN, -mid, L, T, { fill: CONCRETE, stroke: 'ink', width: w * 1.4 }));
  // Cut: the first flight up to the right.
  const cut: [number, number][] = [[0, 0]];
  for (let i = 1; i <= perFlight; i++) {
    cut.push([(i - 1) * STAIR.going, rise(i)]);
    if (i < perFlight) cut.push([i * STAIR.going, rise(i)]);
  }
  shapes.push({ t: 'poly', points: [...cut, [RUN, rise(perFlight - 1) + lean], [(lean / riser) * STAIR.going, 0]], fill: CONCRETE, stroke: 'ink', width: w * 1.4 });
  shapes.push(line((lean / riser) * STAIR.going - 60, -10, RUN - 20, rise(perFlight - 1) + lean - 45, STEEL, w * 1.2));
  // Railings are measured straight up from the nose.
  const rail = (x1: number, y1: number, x2: number, y2: number, ink: Ink) => {
    shapes.push(line(x1, y1 - STAIR.rail, x2, y2 - STAIR.rail, ink, w * 3));
    for (let i = 0; i <= 8; i++) {
      const [x, y] = [x1 + ((x2 - x1) * i) / 8, y1 + ((y2 - y1) * i) / 8];
      shapes.push(line(x, y, x, y - STAIR.rail, ink, w));
    }
  };
  rail(130, rise(1), RUN - 130, rise(perFlight - 1), 'ink');
  rail(RUN - 130, rise(perFlight + 1), 130, rise(2 * perFlight - 1), 'soft');
  shapes.push(
    ...chain([0, ...Array.from({ length: perFlight - 1 }, (_, i) => (i + 1) * STAIR.going), D], 100 + s * 2.6, false, s),
    ...chain([0, RUN, D], 100 + s * 5, false, s),
    ...chain([0, -mid, top], -E - s * 2.6, true, s),
    ...chain([rise(perFlight - 1), rise(perFlight - 1) - STAIR.rail], RUN - 130 + s * 2.2, true, s),
  );
  for (const y of [0, mid, -top]) shapes.push(...levelMark(D + WALL.outer + 500, -y, Math.round(y)).map((x): Shape => (x.t === 'text' ? { ...x, size: 130 } : x)));
  shapes.push(text(RUN / 2 + 200, 100 + s * 7.4, `${perFlight} ko‘tarilish × ${formatNumber(riser, 1)} mm = ${Math.round(mid)} mm, ikki marshda ${Math.round(2 * mid)} mm`, s, 'ink'));
  return sheet('Zina kesimi', shapes, s);
}
/** Two steps large enough to see every layer, and the railing on them. */
export function stepSheet({ riser }: Tall): Sheet {
  const s = 26;
  const w = 2;
  const g = STAIR.going;
  const shapes: Shape[] = [title(-60, -3 * riser - STAIR.rail - 90, 'Pog‘ona va to‘siq', s)];
  const T = STAIR.slab * Math.hypot(1, riser / g);
  const rough: [number, number][] = [[-40, 0]];
  for (let i = 0; i < 3; i++) rough.push([i * g, i ? -i * riser : 0], [i * g, -(i + 1) * riser]);
  rough.push([3 * g, -3 * riser], [3 * g, -3 * riser + T], [-40, T - riser * 0]);
  shapes.push({ t: 'poly', points: rough, fill: CONCRETE, stroke: 'ink', width: w });
  for (let i = 0; i < 3; i++) {
    const [x, y] = [i * g, -(i + 1) * riser];
    // Tile and glue lie within the size of the step.
    shapes.push(box(x, y, g, 10, { fill: '#cdb79a', stroke: 'ink', width: 1 }), box(x + 10, y + 10, g - 10, 8, { fill: '#8f8a80' }));
    shapes.push(box(x, y + 10, 10, riser - 10, { fill: '#cdb79a', stroke: 'ink', width: 1 }), box(x + 10, y + 18, 8, riser - 18, { fill: '#8f8a80' }));
    shapes.push({ t: 'circle', x: x + 8, y: y + 8, r: 5, fill: 'ink' });
  }
  shapes.push(line(0, T - 40, 3 * g, -3 * riser + T - 40, STEEL, 9));
  for (let i = 0; i < 8; i++) {
    const x = 60 + i * RAIL_STEP;
    if (x > 3 * g - 10) break;
    const y = -(Math.floor(x / g) + 1) * riser;
    shapes.push(box(x - 8, -(x / g + 1) * riser - STAIR.rail, 16, y + (x / g + 1) * riser + STAIR.rail, { fill: METAL, stroke: 'ink', width: 1 }));
  }
  shapes.push({ t: 'poly', points: [[0, -riser - STAIR.rail - 25], [3 * g, -4 * riser - STAIR.rail - 25], [3 * g, -4 * riser - STAIR.rail + 25], [0, -riser - STAIR.rail + 25]], fill: WOOD, stroke: 'ink', width: w });
  shapes.push(
    ...chain([0, g, 2 * g, 3 * g], T + 60, false, s),
    ...chain([0, -riser, -2 * riser, -3 * riser], -90, true, s).map((x): Shape => (x.t === 'text' ? { ...x, text: formatNumber(riser, 1) } : x)),
    ...chain([-riser, -riser - STAIR.rail], -170, true, s),
    ...chain([60, 60 + RAIL_STEP], -riser - STAIR.rail * 0.55, false, s * 0.9),
  );
  const nx = 3 * g + 90;
  shapes.push(
    ...note(3 * g - 60, -4 * riser - STAIR.rail + 20, nx, -4 * riser - STAIR.rail + 20, 'Tutqich 50 mm', s),
    ...note(60 + 6 * RAIL_STEP, -4 * riser - STAIR.rail * 0.5, nx, -4 * riser - STAIR.rail * 0.5, 'Tirgak 16 mm', s),
    ...note(3 * g - 40, -3 * riser + 5, nx, -3 * riser - 60, 'Plitka 10 mm', s),
    ...note(3 * g - 40, -3 * riser + 14, nx, -3 * riser, 'Yelim 8 mm', s),
    ...note(3 * g - 60, -3 * riser + 90, nx, -3 * riser + 70, `Beton plita ${STAIR.slab} mm`, s),
    ...note(3 * g - 70, -3 * riser + T - 40 + (70 / g) * riser, nx, -3 * riser + 140, 'Armatura, muhandis hisobi', s),
  );
  return sheet('Pog‘ona', shapes, s);
}
/** The steps from the yard: cut from the side and seen from above. */
export function entranceSheet(house: House): Sheet {
  const s = 80;
  const w = s / 12;
  const { going, rise: r, landing, side } = ENTRY_STEPS;
  const deep = house.porch || landing;
  const shown = Math.min(deep, 1100);
  const shapes: Shape[] = [title(-WALL.outer, -s * 9, 'Yon kesim', s)];
  shapes.push(box(-WALL.outer, -s * 6, WALL.outer, s * 6 + PLINTH + 350, { fill: BRICK, stroke: 'ink', width: w }));
  shapes.push(box(0, PLINTH, shown + 2 * going + 700, 350, { fill: SOIL }), box(0, PLINTH, shown + 2 * going, 100, { fill: '#cfc7b4', stroke: 'ink', width: w * 0.7 }));
  shapes.push({ t: 'poly', points: [[0, 0], [shown, 0], [shown, r], [shown + going, r], [shown + going, 2 * r], [shown + 2 * going, 2 * r], [shown + 2 * going, 3 * r], [0, 3 * r]], fill: CONCRETE, stroke: 'ink', width: w * 1.4 });
  shapes.push(line(shown + 2 * going, PLINTH, shown + 2 * going + 700, PLINTH, 'ink', w * 2));
  const at = shown + 2 * going + s * 2.6;
  shapes.push(...chain([0, r, 2 * r, 3 * r], at, true, s * 0.75), ...chain([0, 3 * r], at + s * 2.6, true, s));
  shapes.push(...chain([0, shown, shown + going, shown + 2 * going], -s * 1.8, false, s).map((x): Shape => (x.t === 'text' && x.text === String(shown) ? { ...x, text: String(deep) } : x)));
  shapes.push(...note(shown / 2, 3 * r + 50, shown + 2 * going + s, 3 * r + 210, 'Shag‘al 100 mm, tagi zichlangan tuproq', s));
  shapes.push(text(-WALL.outer - s, -s * 0.3, '0,000', s, 'ink', { anchor: 'end' }), text(-WALL.outer - s, PLINTH - s * 0.3, `−${metres(PLINTH, 3)}`, s, 'ink', { anchor: 'end' }), line(-WALL.outer - s * 4, 0, 0, 0, 'soft', w), line(-WALL.outer - s * 4, PLINTH, -WALL.outer, PLINTH, 'soft', w));
  // From above, the door at the top.
  const entry = house.floors[0]?.gaps.find((g) => g.kind === 'entry');
  const door = entry?.width ?? 1000;
  const py = PLINTH + 350 + s * 9;
  const wide = house.porch ? 1500 : door + 2 * side;
  shapes.push(title(-WALL.outer, py - s * 5.4, 'Tepadan', s));
  const grow = side - 100;
  shapes.push(box(-grow * 2, py, wide + 4 * grow, shown + 2 * going, { fill: 'floor', stroke: 'ink', width: w }), box(-grow, py, wide + 2 * grow, shown + going, { fill: 'paper', stroke: 'ink', width: w }), box(0, py, wide, shown, { fill: 'floor', stroke: 'ink', width: w }));
  shapes.push(box(-grow * 2, py - 200, wide + 4 * grow, 200, { fill: BRICK, stroke: 'ink', width: w }), box((wide - door) / 2, py - 206, door, 212, { fill: 'paper', stroke: 'ink', width: w }));
  shapes.push(text(wide / 2, py - 70, `Eshik ${door}`, s, 'ink'), text(wide / 2, py + shown / 2 + s / 3, house.porch ? `Ayvon, ${metres(deep)} m` : 'Maydoncha', s, 'ink', { bold: true }));
  shapes.push(line(wide / 2, py + shown + 2 * going + s * 1.4, wide / 2, py + shown + 60, STEEL, w * 1.6), { t: 'poly', points: [[wide / 2, py + shown + 10], [wide / 2 - 36, py + shown + 110], [wide / 2 + 36, py + shown + 110]], fill: STEEL });
  shapes.push(...chain([-2 * grow, -grow, 0, wide, wide + grow, wide + 2 * grow], py + shown + 2 * going + s * 3.6, false, s));
  return sheet('Kirish zinasi', shapes, s);
}

export const LAYER_INK: Record<LayerLook, Ink> = {
  laminate: '#c79a63',
  foam: '#a9c5d6',
  level: '#d3d0c9',
  screed: '#b9b5ab',
  tile: '#dfe3e2',
  glue: '#8f8a80',
  seal: '#4f86b5',
  concrete: CONCRETE,
  gravel: '#a9a296',
  soil: '#b79a70',
  fill: '#cf8f63',
  plaster: '#e4ddcd',
  brick: BRICK,
  paint: '#f2efe6',
  facing: '#b4694a',
};
/** Thin layers are drawn thicker than they are, or they would be a line. The numbers are the real ones. */
export const drawnThickness = (x: Layer): number => (x.thick < 5 ? 26 : Math.max(38, Math.min(x.thick * 1.5, 230)));
/** Dots, stones or joints: told apart also on a black and white print. */
function pattern(look: LayerLook, x: number, y: number, w: number, h: number): Shape[] {
  const list: Shape[] = [];
  const dots = (step: number, r: number, ink: Ink) => {
    for (let j = 0; j * step * 0.8 + step * 0.5 < h; j++) for (let i = 0; i * step + step < w; i++) list.push({ t: 'circle', x: x + step * (0.6 + i) + (j % 2 ? step * 0.4 : 0) - r, y: y + step * (0.45 + j * 0.8), r: r * (0.75 + ((i * 7 + j * 3) % 4) * 0.12), fill: ink });
  };
  if (look === 'concrete') dots(34, 5, '#8f8b81');
  if (look === 'gravel') dots(30, 11, '#d6d0c3');
  if (look === 'fill') dots(26, 10, '#a9683f');
  if (look === 'soil') for (let i = 0; i * 50 < w + h; i++) {
    const a = x + i * 50;
    const [x1, x2] = [Math.min(a, x + w), Math.max(a - h, x)];
    list.push(line(x1, y + (a - x1), x2, y + (a - x2), '#8b6f49', 3));
  }
  if (look === 'brick') for (let k = 75; k < h; k += 75) list.push(line(x, y + k, x + w, y + k, 'paper', 5));
  return list;
}
export function floorSheet(d: Detail): Sheet {
  const layers = d.layers ?? [];
  const s = 30;
  const W = 520;
  const shapes: Shape[] = [];
  let y = 0;
  layers.forEach((x, i) => {
    const h = drawnThickness(x);
    // Each layer reaches a little further than the one above it.
    const w = W * (0.42 + (0.58 * (i + 1)) / layers.length);
    shapes.push(box(0, y, w, h, { fill: LAYER_INK[x.look], stroke: 'ink', width: 2 }), ...pattern(x.look, 0, y, w, h));
    y += h;
  });
  const total = y;
  y = 0;
  const step = Math.max(66, total / layers.length);
  layers.forEach((x, i) => {
    const h = drawnThickness(x);
    const w = W * (0.42 + (0.58 * (i + 1)) / layers.length);
    const ty = (i + 0.5) * step;
    shapes.push(line(w - 24, y + h / 2, W + 60, ty, 'ink', 1.6), { t: 'circle', x: w - 24, y: y + h / 2, r: 5, fill: 'ink' });
    shapes.push({ t: 'circle', x: W + 84, y: ty, r: 22, fill: 'paper', stroke: 'ink', width: 2 }, text(W + 84, ty + 9, String(i + 1), s, 'ink', { bold: true }));
    shapes.push(text(W + 124, ty + 9, layerText(x), s, 'ink', { anchor: 'start' }));
    y += h;
  });
  // The whole finish on the left.
  const finish = layers.findIndex((x) => ['concrete', 'fill'].includes(x.look));
  const own = layers.slice(0, finish).reduce((a, x) => a + drawnThickness(x), 0);
  const real = layers.slice(0, finish).reduce((a, x) => a + x.thick, 0);
  shapes.push(...chain([0, own], -60, true, s).map((x): Shape => (x.t === 'text' ? { ...x, text: String(real), size: s } : x)), text(-90, own + s * 1.4, 'pardoz', s * 0.8, 'soft', { anchor: 'end' }));
  shapes.push(line(-150, 0, 0, 0, 'ink', 3), text(-20, -14, d.id.endsWith('-2') ? '2-qavat poli' : '0,000', s, 'ink', { anchor: 'end' }));
  return sheet(d.title, shapes, s);
}
export function wallLayersSheet(d: Detail): Sheet {
  const layers = d.layers ?? [];
  const s = 24;
  const H = 620;
  const shapes: Shape[] = [];
  const thick = (x: Layer) => (x.look === 'brick' ? 380 : x.thick < 5 ? 12 : 26);
  let x = 0;
  layers.forEach((layer, i) => {
    const w = thick(layer);
    shapes.push(box(x, -H, w, H, { fill: LAYER_INK[layer.look], stroke: 'ink', width: 2 }));
    if (layer.look === 'brick') {
      for (let k = 75; k < H; k += 75) shapes.push(line(x, -k, x + w, -k, 'paper', 6));
      for (let row = 0; row * 75 < H; row++) shapes.push(line(x + (row % 2 ? 125 : 255), -Math.min(H, (row + 1) * 75), x + (row % 2 ? 125 : 255), -row * 75, 'paper', 6));
    }
    const ty = -H + 60 + i * 110;
    const outside = x + w < 60;
    const tx = 560;
    shapes.push(line(x + w / 2, outside ? -H - 40 - i * 34 : ty, outside ? tx - 60 : tx - 24, outside ? -H - 40 - i * 34 : ty, 'ink', 1.6), { t: 'circle', x: x + w / 2, y: outside ? -H + 12 : ty, r: 5, fill: 'ink' });
    const ly = outside ? -H - 40 - i * 34 : ty;
    if (outside) shapes.push(line(x + w / 2, -H + 12, x + w / 2, ly, 'ink', 1.6));
    shapes.push(text(outside ? tx - 50 : tx - 14, ly + 8, `${i + 1}. ${layer.name}, ${layer.thick} mm`, s, 'ink', { anchor: 'start' }));
    x += w;
  });
  shapes.push(text(-30, -H / 2, 'Tashqari', s * 1.2, 'ink', { turned: true, bold: true }), text(x + 50, -60, 'Xona ichi', s * 1.2, 'ink', { anchor: 'start', bold: true }));
  const brick = layers.findIndex((l) => l.look === 'brick');
  const from = layers.slice(0, brick).reduce((a, l) => a + thick(l), 0);
  shapes.push(...chain([from, from + 380], 60, false, s));
  return sheet(d.title, shapes, s);
}

/** How to read the drawings: each sign beside what it means, for the customer and in the words of the builder. */
export function legendSheet(): Sheet {
  const s = 100;
  const shapes: Shape[] = [];
  const gap = (kind: 'window' | 'door', x: number, y: number) => ({ id: '', kind, wall: '', x, y, width: 800, sill: 0, height: 0, vertical: false, into: 'up' as const });
  const items: [(x: number, y: number) => Shape[], string, string][] = [
    [(x, y) => [box(x, y - 120, 1500, 240, { fill: 'wall' })], 'Qora qalin chiziq: devor', 'Kesilgan devor, qalinligi o‘z masshtabida'],
    [(x, y) => [box(x, y - 120, 1500, 240, { fill: 'wall' }), ...opening(gap('window', x + 750, y), 240)], 'Devordagi uch chiziq: deraza', 'Deraza teshigi, D belgisi jadvalda'],
    [(x, y) => [box(x, y + 180, 1500, 160, { fill: 'wall' }), ...opening(gap('door', x + 750, y + 260), 160)], 'Yoy: eshik shu tomonga ochiladi', 'Tavaqa va ochilish yoyi, E belgisi jadvalda'],
    [(x, y) => chain([x, x + 700, x + 1500], y + 60, false, 200), 'Sonli chiziq: ikki chiziqcha orasi', 'O‘lcham zanjiri, hamma joyda millimetr'],
    [(x, y) => levelMark(x + 500, y + 80, 2700), 'Uchburchak: balandlik, metrda', 'Sath belgisi, 0,000: 1-qavat tayyor poli'],
    [(x, y) => [{ t: 'circle', x: x + 750, y, r: 230, fill: 'paper', stroke: 'ink', width: 16 }, text(x + 750, y + 90, 'A', 260)], 'Doiradagi harf yoki son', 'Devor o‘qi: poydevordan tomgacha bitta chiziq'],
    [(x, y) => [box(x + 350, y - 330, 800, 660, { fill: 'glass', stroke: 'ink', width: 20 }), line(x + 350, y - 330, x + 1150, y, 'soft', 14, true), line(x + 350, y + 330, x + 1150, y, 'soft', 14, true)], 'Uchburchak uchi tutqich tomonda', 'Osma tomoni ro‘parada, uzuq chiziq: ichkariga ochiladi'],
    [(x, y) => [box(x + 350, y - 330, 800, 660, { fill: 'glass', stroke: 'ink', width: 20 }), line(x + 350, y + 330, x + 750, y - 330, 'soft', 14, true), line(x + 1150, y + 330, x + 750, y - 330, 'soft', 14, true)], 'Uchi tepada: tepasi qiya ochiladi', 'Qiya ochilish, osmasi pastda'],
    [(x, y) => [...Array.from({ length: 6 }, (_, i) => box(x + i * 240, y - 250, 240, 500, { fill: 'paper', stroke: 'ink', width: 14 })), line(x + 80, y, x + 1300, y, STEEL, 24), { t: 'poly', points: [[x + 1430, y], [x + 1270, y - 70], [x + 1270, y + 70]], fill: STEEL }], 'Strelka: zina shu tomonga ko‘tariladi', 'Marsh, har katak bitta pog‘ona'],
    [(x, y) => [box(x, y - 230, 1500, 460, { fill: CONCRETE, stroke: 'ink', width: 14 }), ...pattern('concrete', x, y - 230, 1500, 460).map((q): Shape => (q.t === 'circle' ? { ...q, r: 14 } : q)).filter((_, i) => i % 9 === 0)], 'Kulrang, nuqtali: beton', 'Yaxlit beton yoki temir-beton'],
    [(x, y) => [box(x, y - 230, 1500, 460, { fill: BRICK, stroke: 'ink', width: 14 }), ...[-115, 0, 115].map((k) => line(x, y + k, x + 1500, y + k, 'paper', 16))], 'Qizg‘ish, chiziqli: g‘isht', 'G‘isht terim, qatori 75 mm'],
    [(x, y) => [line(x, y - 90, x + 1500, y - 90, STEEL, 34), line(x, y + 90, x + 1500, y + 90, STEEL, 34)], 'Qizil chiziq: temir', 'Armatura, Ø belgisi diametri, mm'],
  ];
  items.forEach(([draw, plain, master], i) => {
    const [x, y] = [i % 2 ? 8200 : 0, Math.floor(i / 2) * 1050];
    shapes.push(...draw(x, y), text(x + 2000, y - 40, plain, 230, 'ink', { bold: true, anchor: 'start' }), text(x + 2000, y + 230, master, 190, 'soft', { anchor: 'start' }));
  });
  return sheet('Chizma qanday o‘qiladi', shapes, s);
}

export function detailSheets(house: House, d: Detail): Sheet[] {
  if (d.kind === 'window' && d.type) return [windowSheet(d.type)];
  if (d.kind === 'door' && d.type) return [doorSheet(d.type)];
  if (d.kind === 'stairs') return [stairPlanSheet(house.tall), stairSectionSheet(house.tall)];
  if (d.kind === 'step') return [stepSheet(house.tall)];
  if (d.kind === 'entrance') return [entranceSheet(house)];
  if (d.kind === 'floor') return [floorSheet(d)];
  return [wallLayersSheet(d)];
}
