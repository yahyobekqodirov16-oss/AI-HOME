/** Carpets as flat coloured pieces, so the phone and the drawing computer lay the very same one. Our own drawing. */
export interface CarpetPiece {
  color: string;
  /** Millimetres from the middle, x along the long side. */
  points: [number, number][];
}
type Colors = readonly [string, string, string | null, string | null];

const box = (x: number, y: number, w: number, d: number): [number, number][] => [[x - w / 2, y - d / 2], [x + w / 2, y - d / 2], [x + w / 2, y + d / 2], [x - w / 2, y + d / 2]];
const ring = (x: number, y: number, w: number, d: number, n: number, turn = 0): [number, number][] =>
  Array.from({ length: n }, (_, i) => {
    const a = ((i + turn) / n) * Math.PI * 2;
    return [x + (Math.cos(a) * w) / 2, y + (Math.sin(a) * d) / 2];
  });

/** From the ground up: every piece lies over the ones before it. */
export function carpet(w: number, d: number, [ground, edge, figure, small]: Colors): CarpetPiece[] {
  const list: CarpetPiece[] = [
    { color: edge, points: box(0, 0, w, d) },
    { color: ground, points: box(0, 0, w - 100, d - 100) },
  ];
  if (!figure || !small) return list;
  const add = (color: string, points: [number, number][]) => list.push({ color, points });
  const band = Math.min(260, d * 0.16);
  add(figure, box(0, 0, w - 130, d - 130));
  add(edge, box(0, 0, w - 150, d - 150));
  // Diamonds along the border.
  const row = (from: number, to: number, at: number, along: boolean) => {
    const n = Math.max(2, Math.round((to - from) / (band * 1.15)));
    const step = (to - from) / n;
    for (let i = 0; i < n; i++) {
      const a = from + step * (i + 0.5);
      const [x, y] = along ? [a, at] : [at, a];
      add(i % 2 ? figure : small, ring(x, y, band * 0.62, band * 0.62, 4));
      add(ground, ring(x, y, band * 0.28, band * 0.28, 4));
    }
  };
  const [ex, ey] = [w / 2 - 75 - band / 2, d / 2 - 75 - band / 2];
  for (const s of [-1, 1]) {
    row(-w / 2 + 75 + band, w / 2 - 75 - band, s * ey, true);
    row(-d / 2 + 75, d / 2 - 75, s * ex, false);
  }
  const [iw, id] = [w - 150 - 2 * band, d - 150 - 2 * band];
  add(figure, box(0, 0, iw, id));
  add(ground, box(0, 0, iw - 26, id - 26));
  // The big eight-sided figures of the region, one or two rows of them.
  const rows = id > 1500 ? 2 : 1;
  const size = Math.min((id / rows) * 0.82, 760);
  const columns = Math.max(1, Math.floor(iw / (size * 1.12)));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < columns; c++) {
      const [x, y] = [((c + 0.5) / columns - 0.5) * iw, ((r + 0.5) / rows - 0.5) * id];
      add(small, ring(x, y, size, size, 8, 0.5));
      add(edge, ring(x, y, size * 0.92, size * 0.92, 8, 0.5));
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 2;
        add(k % 2 ? figure : small, ring(x + Math.cos(a) * size * 0.27, y + Math.sin(a) * size * 0.27, size * 0.24, size * 0.24, 4));
      }
      add(figure, ring(x, y, size * 0.34, size * 0.34, 8, 0.5));
      add(ground, ring(x, y, size * 0.2, size * 0.2, 4));
      if (c < columns - 1) for (const s of [-1, 1]) add(small, ring(x + iw / columns / 2, y + s * size * 0.36, size * 0.13, size * 0.13, 4));
    }
  return list;
}
