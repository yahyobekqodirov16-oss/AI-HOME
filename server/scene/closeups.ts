/**
 * Places of the building site from near: a trench cut across, the steel before concrete, bricks of a corner. Each is a small
 * model of its own that faces the camera, so its sizes are not slanted and every number stands beside what it measures.
 * Sizes come from house-stages.ts, the same as in the drawings.
 */
import { columns, metres } from '../../shared/drawing.js';
import { PLINTH, WALL, type House, type HouseFloor, type HouseGap } from '../../shared/house-maker.js';
import { BASE, BELT, CORE, FLAT, LINTEL, MESH, PLATE, ROW, TIMBER, battenOf, carriers, cores, flatRoof, padBarCount, padWidth, pitchedRoof, trenchWidth } from '../../shared/house-stages.js';
import type { StagePicture } from '../../shared/stage-pictures.js';
import { APRON } from '../../shared/yard-things.js';
import type { Stage, Look } from './stage.js';

/** Right, up, towards the viewer, in millimetres. */
export type Spot = [x: number, up: number, y: number];
export interface SpotMark {
  text: string;
  from: Spot;
  to?: Spot;
  /** What a size line measures: thin lines lead from there to its ends. */
  near?: [Spot, Spot];
  /** Where the words of a note stand; without it, on the place itself. */
  at?: Spot;
}
export interface CloseUp {
  id: string;
  stage: StagePicture | 'suv';
  title: string;
  /** What it is and why, for someone who has never built. */
  plain: string;
  way: Spot;
  marks: SpotMark[];
  build: (st: Stage) => void;
}

/** Their materials. */
export const CLOSE_LOOKS: Record<string, Look> = {
  soil: { map: 'brown_mud', color: '#b0946c', size: 1.4 },
  topsoil: { map: 'brown_mud', color: '#5f4a32', size: 1.1 },
  sand: { map: 'coast_sand_01', color: '#e0cc98', size: 0.8 },
  gravel: { map: 'gravel_floor', size: 0.9 },
  concrete: { map: 'concrete_wall_008', color: '#c4c1b8', size: 1.8 },
  fresh: { map: 'concrete_wall_008', color: '#9f9c95', size: 1.8 },
  brickA: { color: '#b4664a', rough: 0.9 },
  brickB: { color: '#a85b41', rough: 0.9 },
  brickC: { color: '#bf7354', rough: 0.9 },
  mortar: { color: '#cfcabd', rough: 0.95 },
  steel: { color: '#a33a29', rough: 0.55 },
  wood: { map: 'oak_veneer_01', color: '#cf9f5f', size: 1.1, turn: true, roughK: 0.9 },
  batten: { map: 'oak_veneer_01', color: '#e2c48c', size: 0.9, turn: true, roughK: 0.9 },
  rope: { color: '#c4281c', rough: 0.8 },
  tar: { color: '#26282a', rough: 0.7 },
  wool: { color: '#eadb8a', rough: 1 },
  glass: { kind: 'glass', color: '#eef6f5' },
  frame: { color: '#f4f3ee', rough: 0.4 },
  metal: { color: '#8d3f32', rough: 0.45 },
  gutter: { color: '#e9e9e6', rough: 0.4 },
  water: { color: '#4f9fd0', rough: 0.15 },
  arrow: { color: '#1565c0', rough: 0.6 },
  grass: { map: 'leafy_grass', size: 1.2 },
};

const { outer, middle, part } = WALL;
const JOINT = 10;
const BRICK = { l: 250, w: 120, h: 65 } as const;
const kind = (i: number) => `brick${'ABCAACB'[((i * 5) % 7 + 7) % 7]}`;
/** Rows of real bricks on the face of a wall that looks at the viewer; behind them the wall is one piece of mortar. */
function bricks(st: Stage, x0: number, x1: number, up: number, rows: number, back: number, thick: number, seed = 0): void {
  if (x1 - x0 < 1 || rows < 1) return;
  st.box('mortar', x0 + 3, up, back - thick + 3, x1 - x0 - 6, rows * ROW - 3, thick - 6);
  for (let r = 0; r < rows; r++) {
    const y = up + r * ROW + JOINT / 2;
    // Every other row begins with a half, so that no joint stands over another.
    for (let x = x0 - (r % 2 ? 130 : 0), i = 0; x < x1; x += BRICK.l + JOINT, i++) {
      const [a, b] = [Math.max(x, x0), Math.min(x + BRICK.l, x1)];
      if (b - a < 30) continue;
      st.box(kind(r * 3 + i + seed), a, y, back - BRICK.w, b - a, BRICK.h, BRICK.w, 3);
      if (thick > BRICK.w + JOINT) st.box(kind(r * 4 + i + seed + 2), a, y, back - thick, b - a, BRICK.h, BRICK.w, 3);
    }
    // The cut ends of the wall show bricks too.
    if (thick > BRICK.w + JOINT)
      for (const end of [x0, x1 - 60]) for (let z = back - thick + BRICK.w + JOINT; z < back - BRICK.w - 40; z += BRICK.w + JOINT) st.box(kind(r + z), end, y, z, 60, BRICK.h, Math.min(BRICK.w, back - BRICK.w - JOINT - z), 3);
  }
}
/** Rings with a bar in each corner, along x or up. */
function cage(st: Stage, along: 'x' | 'up', from: number, to: number, a: [number, number], b: [number, number], bar: number, ring: number, step: number, first = 80): void {
  const p = (t: number, i: number, j: number): Spot => (along === 'x' ? [t, a[i] as number, b[j] as number] : [a[i] as number, t, b[j] as number]);
  for (const i of [0, 1]) for (const j of [0, 1]) st.rod('steel', p(from, i, j), p(to, i, j), bar / 2);
  for (let t = from + first; t < to - 20; t += step)
    for (const [i, j, k, l] of [[0, 0, 1, 0], [1, 0, 1, 1], [1, 1, 0, 1], [0, 1, 0, 0]] as const) st.rod('steel', p(t, i, j), p(t, k, l), ring / 2, ring / 2, 8);
}
/** A size that stands off the thing by `off`. */
const size = (text: string, a: Spot, b: Spot, off: Spot): SpotMark => ({
  text,
  from: [a[0] + off[0], a[1] + off[1], a[2] + off[2]],
  to: [b[0] + off[0], b[1] + off[1], b[2] + off[2]],
  near: [a, b],
});
const note = (text: string, from: Spot, at: Spot): SpotMark => ({ text, from, at });
const mm = (x: number) => `${Math.round(x)} mm`;
/** Seen a little from the right and from above: deep enough to be a thing, straight enough to read a size. */
const FACE: Spot = [0.3, 0.3, 1];
const DEEP = 1100;

function ground(): CloseUp[] {
  return [
    {
      id: 'qoziq',
      stage: 'yer',
      title: 'Uyning burchagi qanday belgilanadi',
      plain: 'Qoziqlar uydan tashqarida turadi, ular orasiga ip tortiladi. Ikki ip kesishgan joy uyning burchagi: devorning o‘rtasi shu nuqtadan o‘tadi.',
      way: [0.5, 0.75, 1],
      build: (st) => {
        st.box('soil', -1100, -160, -1500, 2700, 160, 2700);
        for (const [x, y, wide] of [[-700, 0, 0], [0, 700, 1]] as const) {
          for (const s of [-200, 200]) st.box('wood', x + (wide ? s : 0) - 35, 0, y + (wide ? 0 : s) - 35, 70, 620, 70);
          if (wide) st.box('batten', x - 290, 440, y + 35, 580, 110, 30);
          else st.box('batten', x - 65, 440, y - 290, 30, 110, 580);
        }
        st.rod('rope', [-700, 555, 0], [1600, 555, 0], 8);
        st.rod('rope', [0, 562, 700], [0, 562, -1500], 8);
        st.rod('steel', [0, 0, 0], [0, 555, 0], 4);
        st.ball('steel', [0, 8, 0], 26);
      },
      marks: [
        note('Uyning burchagi', [0, 20, 0], [620, 30, 520]),
        size('Qoziq burchakdan 700 mm', [-700, 0, 0], [0, 0, 0], [0, 0, 1050]),
        note('O‘q ipi', [900, 555, 0], [980, 860, 0]),
      ],
    },
  ];
}
function digging(house: House): CloseUp[] {
  const tw = trenchWidth(house);
  const [side, low, strip] = [700, -BASE.depth, -BASE.topsoil];
  const right = tw / 2 + 750;
  return [
    {
      id: 'xandaq',
      stage: 'qazish',
      title: 'Xandaqning kesimi',
      plain: `Avval ${BASE.topsoil} mm qora tuproq olinadi, keyin xandaq qaziladi. Tagiga ${BASE.bedding} mm qum-shag‘al solib shibbalanadi. Chuqurlik hovli sathidan o‘lchanadi.`,
      way: FACE,
      build: (st) => {
        st.box('soil', -tw / 2 - side, low - 250, -DEEP, tw + side + 750, 250, DEEP);
        st.box('soil', -tw / 2 - side, low, -DEEP, side, -low + strip, DEEP);
        st.box('soil', tw / 2, low, -DEEP, 750, -low + strip, DEEP);
        // What is left of the black soil outside the cleared place.
        st.box('topsoil', right - 380, strip, -DEEP, 380, -strip, DEEP);
        st.box('sand', -tw / 2, low, -DEEP, tw, BASE.bedding, DEEP);
      },
      marks: [
        size(`Eni ${mm(tw)}`, [-tw / 2, strip, 0], [tw / 2, strip, 0], [0, 230, 0]),
        size(`Chuqurligi ${mm(BASE.depth)}`, [right, 0, 0], [right, low, 0], [260, 0, 0]),
        size(`Qora tuproq ${mm(BASE.topsoil)}`, [right - 380, 0, 0], [right - 380, strip, 0], [-120, 0, 0]),
        size(`Yostiq ${mm(BASE.bedding)}`, [-tw / 2, low + BASE.bedding, 0], [-tw / 2, low, 0], [-120, 0, 0]),
      ],
    },
    ...(columns(house).length
      ? [
          {
            id: 'ustun-chuquri',
            stage: 'qazish' as const,
            title: `Ayvon ustuni chuquri, ${columns(house).length} ta`,
            plain: 'Ayvonning har ustuni tagida alohida chuqur bo‘ladi. Chuqurligi devor xandag‘i bilan bir xil.',
            way: [0.35, 0.95, 1] as Spot,
            build: (st: Stage) => {
              const [half, edge] = [450, 1000];
              st.box('soil', -edge, low - 150, -edge, 2 * edge, 150, 2 * edge);
              const h = strip - low;
              st.box('soil', -edge, low, -edge, 2 * edge, h, edge - half);
              st.box('soil', -edge, low, half, 2 * edge, h, edge - half);
              st.box('soil', -edge, low, -half, edge - half, h, 2 * half);
              st.box('soil', half, low, -half, edge - half, h, 2 * half);
              st.box('sand', -half, low, -half, 2 * half, BASE.bedding, 2 * half);
            },
            marks: [size('900 mm', [-450, strip, 450], [450, strip, 450], [0, 0, 260]), size('900 mm', [450, strip, -450], [450, strip, 450], [260, 0, 0]), note(`Chuqurligi ${mm(BASE.depth)}`, [-150, low + 100, -200], [-150, strip, -760])],
          },
        ]
      : []),
  ];
}
function footing(house: House): CloseUp[] {
  const pw = padWidth(house);
  const low = -BASE.depth + BASE.bedding;
  const pad = low + BASE.padHeight;
  const [h, s] = [pw / 2, BASE.stemOuter / 2];
  const stem = PLINTH - pad;
  const count = padBarCount(house);
  const bars = Array.from({ length: count }, (_, i) => -h + 60 + ((pw - 120) * i) / (count - 1));
  const inner = s - 45;
  return [
    {
      id: 'tovon',
      stage: 'poydevor',
      title: 'Poydevorning kesimi: tovon va tasma',
      plain: 'Pastdagi keng qismi tovon: uy og‘irligini yerga yoyadi. Ustidagi tik qismi tasma: devor shuning ustiga teriladi.',
      way: FACE,
      build: (st) => {
        const wide = h + 520;
        st.box('soil', -wide, low - BASE.bedding - 180, -DEEP, 2 * wide, 180, DEEP);
        st.box('sand', -h - BASE.margin, low - BASE.bedding, -DEEP, pw + 2 * BASE.margin, BASE.bedding, DEEP);
        for (const x of [-wide, h + BASE.margin]) st.box('soil', x, low - BASE.bedding, -DEEP, wide - h - BASE.margin, BASE.depth, DEEP);
        st.box('concrete', -h, low, -DEEP, pw, BASE.padHeight, DEEP);
        st.box('fresh', -s, pad, -DEEP, 2 * s, stem, DEEP);
      },
      marks: [
        size(`Tasma eni ${mm(BASE.stemOuter)}`, [-s, PLINTH, 0], [s, PLINTH, 0], [0, 170, 0]),
        size(`Tasma ${mm(stem)}`, [s, PLINTH, 0], [s, pad, 0], [h + 640 - s, 0, 0]),
        size(`Tovon ${mm(BASE.padHeight)}`, [h, pad, 0], [h, low, 0], [640, 0, 0]),
        size(`Tovon eni ${mm(pw)}`, [-h, low, 0], [h, low, 0], [0, -BASE.bedding - 330, 0]),
        note('Hovli sathi', [-h - 350, 0, 0], [-h - 330, 230, 0]),
        note(`Yostiq ${mm(BASE.bedding)}`, [-h - 60, low - 50, 0], [-h - 420, low + 330, 0]),
      ],
    },
    {
      id: 'armatura',
      stage: 'poydevor',
      title: 'Poydevor ichidagi temir, beton quyishdan oldin',
      plain: `Tovon tagida to‘r: ${count} ta Ø12 uzunasiga, Ø10 har 200 mm ko‘ndalangiga. Tasmada 4 ta Ø12, ularni Ø8 xomut har 300 mm da ushlab turadi. Beton quyilgach ko‘rinmaydi, shuning uchun suratga oling.`,
      way: [0.5, 0.42, 1],
      build: (st) => {
        const long = 1500;
        st.box('sand', 0, low - BASE.bedding, -pw, long, BASE.bedding, pw);
        const z = (x: number) => x - h;
        for (const x of bars) st.rod('steel', [0, low + 60, z(x)], [long, low + 60, z(x)], 6);
        for (let x = 80; x < long; x += 200) st.rod('steel', [x, low + 45, z(-h + 40)], [x, low + 45, z(h - 40)], 5);
        cage(st, 'x', 0, long, [low + 90, PLINTH - 45], [z(-inner), z(inner)], 12, 8, 300, 150);
        for (let x = 200; x < long; x += 500) for (const y of [-h + 60, h - 90]) st.box('concrete', x, low, z(y), 60, 40, 60);
      },
      marks: [
        size('Xomut orasi 300 mm', [450, PLINTH - 45, z0(inner, h)], [750, PLINTH - 45, z0(inner, h)], [0, 200, 0]),
        size('To‘r orasi 200 mm', [880, low + 45, z0(h - 40, h)], [1080, low + 45, z0(h - 40, h)], [0, -240, 0]),
        note('4 ta Ø12', [1500, PLINTH - 45, z0(inner, h)], [1700, PLINTH + 120, 0]),
        note('Beton taglik 40 mm', [230, low + 20, 0], [180, low - 240, 0]),
      ],
    },
    ...(columns(house).length
      ? [
          {
            id: 'ustun-osti',
            stage: 'poydevor' as const,
            title: 'Ayvon ustuni osti',
            plain: 'Har ustun ostida o‘z tovoni bor. U devor poydevoridan alohida turadi.',
            way: FACE,
            build: (st: Stage) => {
              st.box('sand', -450, low - BASE.bedding, -750, 900, BASE.bedding, 900);
              st.box('concrete', -300, low, -600, 600, BASE.padHeight, 600);
              st.box('fresh', -150, pad, -450, 300, stem, 300);
            },
            marks: [size('300 × 300 mm', [-150, PLINTH, -150], [150, PLINTH, -150], [0, 150, 0]), size(mm(stem), [150, PLINTH, -150], [150, pad, -150], [420, 0, 0]), size(mm(BASE.padHeight), [300, pad, 0], [300, low, 0], [270, 0, 0]), size('600 × 600 mm', [-300, low, 0], [300, low, 0], [0, -BASE.bedding - 170, 0])],
          },
        ]
      : []),
  ];
}
/** The steel of the foundation stands with its front at zero. */
const z0 = (across: number, half: number) => across - half;

const onStreet = (g: HouseGap) => g.wall === 'janub' || g.wall === 'old1';
function walls(house: House): CloseUp[] {
  const { ceiling } = house.tall;
  const list: CloseUp[] = [];
  const gap = house.floors.flatMap((f: HouseFloor) => f.gaps).filter((g: HouseGap) => g.kind === 'window' && g.height > 1000).sort((a, b) => Number(onStreet(b)) - Number(onStreet(a)) || b.width - a.width)[0];
  if (gap) {
    const embed = gap.width > 1500 ? 350 : 250;
    const [w, head] = [gap.width / 2, gap.sill + gap.height];
    const edge = w + embed + 330;
    const over = Math.max(0, Math.floor((ceiling - head - LINTEL.height) / ROW));
    list.push({
      id: 'deraza-joyi',
      stage: 'devor1',
      title: 'Deraza joyi va peremichka',
      plain: `Peremichka: deraza ustidagi temir-beton to‘sin. U tepadagi g‘ishtni ushlab turadi va har tomonda devorga ${embed} mm kirib turadi.`,
      way: [0.18, 0.12, 1],
      build: (st) => {
        const row = (h: number) => Math.round(h / ROW);
        bricks(st, -edge, edge, 0, row(gap.sill), 0, outer);
        for (const [a, b, k] of [[-edge, -w, 1], [w, edge, 4]] as const) bricks(st, a, b, gap.sill, row(gap.height), 0, outer, k);
        for (const [a, b] of [[-edge, -w - embed], [w + embed, edge]] as const) bricks(st, a, b, head, LINTEL.height / ROW, 0, outer, 2);
        st.box('fresh', -w - embed, head, -outer, 2 * (w + embed), LINTEL.height, outer + 6);
        bricks(st, -edge, edge, head + LINTEL.height, over, 0, outer, 3);
      },
      marks: [
        size(`Eni ${mm(gap.width)}`, [-w, gap.sill, 0], [w, gap.sill, 0], [0, 260, 0]),
        size(`Bo‘yi ${mm(gap.height)}`, [-w, gap.sill, 0], [-w, head, 0], [w * 0.5, 0, 0]),
        size(`Poldan ${mm(gap.sill)}`, [edge, 0, 0], [edge, gap.sill, 0], [240, 0, 0]),
        size(`Peremichka ${LINTEL.height} mm`, [edge, head, 0], [edge, head + LINTEL.height, 0], [240, 0, 0]),
        size(`Kirishi ${mm(embed)}`, [-w - embed, head, 0], [-w, head, 0], [0, -170, 0]),
      ],
    });
  }
  list.push(
    {
      id: 'gisht',
      stage: 'devor1',
      title: 'Tashqi devor: g‘isht qanday teriladi',
      plain: `Devor qalinligi bir yarim g‘isht. Har qator ${ROW} mm: g‘isht 65 mm va choki 10 mm. Har ${MESH.rows} qatorda burchakka temir to‘r qo‘yiladi.`,
      way: [0.75, 0.5, 1],
      build: (st) => {
        const rows = MESH.rows;
        const long = 900;
        st.box('concrete', -long, -160, -outer - 10, long + 10, 160, outer + 20);
        for (let r = 0; r < rows; r++) {
          const y = r * ROW + JOINT / 2;
          st.box('mortar', -long + 4, r * ROW, -outer + 4, long - 8, ROW - 6, outer - 8);
          // One row has its long bricks outside, the next one inside.
          const [longAt, shortAt] = r % 2 ? [-BRICK.w, -outer] : [-outer, -BRICK.l];
          for (let x = 0, i = 0; x < long; x += BRICK.l + JOINT, i++) st.box(kind(r * 3 + i), -Math.min(long, x + BRICK.l), y, longAt, Math.min(BRICK.l, long - x), BRICK.h, BRICK.w, 3);
          for (let x = 0, i = 0; x < long; x += BRICK.w + JOINT, i++) st.box(kind(r * 2 + i + 3), -Math.min(long, x + BRICK.w), y, shortAt, Math.min(BRICK.w, long - x), BRICK.h, BRICK.l, 3);
        }
        const top = rows * ROW;
        for (const y of [-60, -outer + 60]) st.rod('steel', [-long - 120, top + 2, y], [-20, top + 2, y], MESH.bar / 2);
        for (let x = -long; x < 0; x += 250) st.rod('steel', [x + 40, top + 4, -40], [x + 40, top + 4, -outer + 40], 3);
      },
      marks: [
        size(`Qalinligi ${outer} mm`, [0, 0, 0], [0, 0, -outer], [230, -100, 0]),
        size(`${MESH.rows} qator = ${MESH.rows * ROW} mm`, [-900, 0, 0], [-900, MESH.rows * ROW, 0], [-170, 0, 0]),
        size(`Bir qator ${ROW} mm`, [0, 3 * ROW, 0], [0, 4 * ROW, 0], [150, 0, 90]),
        note(`To‘r 2 ta Ø${MESH.bar}`, [-450, MESH.rows * ROW, -60], [-500, MESH.rows * ROW + 230, -60]),
      ],
    },
    {
      id: 'uch-devor',
      stage: 'devor1',
      title: 'Uch xil devor qalinligi',
      plain: 'Tashqi va ichki asosiy devor yopmani ko‘taradi, ularni keyin buzib bo‘lmaydi. Pardevor faqat xonani ajratadi.',
      way: [0.12, 0.75, 1],
      build: (st) => {
        let x = 0;
        for (const [thick, k] of [[outer, 0], [middle, 3], [part, 5]] as const) {
          st.inside(x, 0, 0, 90, () => bricks(st, -700, 0, 0, 8, 0, thick, k));
          x += thick + 520;
        }
        st.box('concrete', -150, -90, -760, outer + middle + part + 2 * 520 + 300, 90, 860);
      },
      marks: [
        size(`Tashqi ${outer} mm`, [0, 600, 0], [outer, 600, 0], [0, 130, 0]),
        size(`Ichki ${middle} mm`, [outer + 520, 600, 0], [outer + 520 + middle, 600, 0], [0, 130, 0]),
        size(`Pardevor ${part} mm`, [outer + middle + 1040, 600, 0], [outer + middle + 1040 + part, 600, 0], [0, 130, 0]),
      ],
    },
  );
  const post = cores(house)[0];
  if (post)
    list.push({
      id: 'ozak',
      stage: 'devor1',
      title: 'Burchakdagi temir-beton o‘zak',
      plain: `G‘isht orasida qoldirilgan joyga temir qo‘yib beton quyiladi. Zilzilada devorni ushlab turadi. 4 ta Ø${CORE.bar}, xomut Ø${CORE.ring} har ${CORE.ringStep} mm.`,
      way: [0.75, 0.5, 1],
      build: (st) => {
        const rows = 8;
        const [w, d] = [post.w, post.d];
        st.box('concrete', -w - 700, -120, -d - 700, w + 710, 120, d + 710);
        bricks(st, -w - 700, -w, 0, rows, 0, d);
        // The other wall goes back from the corner; its outside looks to the right.
        st.inside(0, 0, 0, -90, () => bricks(st, d, d + 700, 0, rows, 0, w, 2));
        st.box('fresh', -w, 0, -d, w, rows * ROW * 0.6, d);
        cage(st, 'up', 0, rows * ROW + 500, [-w + 45, -45], [-d + 45, -45], CORE.bar, CORE.ring, CORE.ringStep, 150);
      },
      marks: [
        size(mm(post.w), [-post.w, 0, 0], [0, 0, 0], [0, -230, 0]),
        size(mm(post.d), [0, 0, 0], [0, 0, -post.d], [230, -120, 0]),
        size(`Xomut orasi ${CORE.ringStep} mm`, [-45, 750, -45], [-45, 950, -45], [200, 0, 0]),
        note('Beton quyiladi', [-60, rows0 * 0.6, 0], [420, 250, 0]),
      ],
    });
  return list;
}
const rows0 = 8 * ROW;

function plate(): CloseUp[] {
  const top = BELT.height;
  return [
    {
      id: 'belbog',
      stage: 'yopma',
      title: 'Belbog‘ va plitaning kesimi',
      plain: 'Belbog‘: hamma devor ustidan aylanib o‘tadigan temir-beton kamar, zilzilada uyni yaxlit ushlaydi. Plita: xona ustidagi beton yopma. Ikkalasi birga quyiladi.',
      way: FACE,
      build: (st) => {
        const long = 900;
        st.inside(0, 0, 0, 0, () => bricks(st, 0, outer, -6 * ROW, 6, 0, outer, 1));
        for (let r = 0; r < 6; r++) for (let z = outer; z < DEEP; z += BRICK.l + JOINT) for (const x of [0, outer - BRICK.w]) st.box(kind(r + z), x, (r - 6) * ROW + 5, -Math.min(DEEP, z + BRICK.l), BRICK.w, BRICK.h, Math.min(BRICK.l, DEEP - z), 3);
        st.box('mortar', 4, -6 * ROW, -DEEP + 4, outer - 8, 6 * ROW - 4, DEEP - outer);
        st.box('fresh', 0, 0, -DEEP, outer, top, DEEP);
        st.box('concrete', outer, 0, -DEEP, long, PLATE.thickness, DEEP);
        // Ends of the bars in the cut.
        for (const x of [50, outer - 50]) for (const y of [50, top - 50]) st.rod('steel', [x, y, -20], [x, y, 5], BELT.bar);
        for (const [a, b] of [[[50, 50], [outer - 50, 50]], [[outer - 50, 50], [outer - 50, top - 50]], [[outer - 50, top - 50], [50, top - 50]], [[50, top - 50], [50, 50]]] as [number, number][][]) st.rod('steel', [...(a as [number, number]), 2] as Spot, [...(b as [number, number]), 2] as Spot, 4);
        st.rod('steel', [outer - 60, 30, 2], [outer + long, 30, 2], 5);
        for (let x = outer + 100; x < outer + long; x += PLATE.step) st.rod('steel', [x, 42, -20], [x, 42, 6], 8);
      },
      marks: [
        size(`Belbog‘ eni ${mm(outer)}`, [0, top, 0], [outer, top, 0], [0, 150, 0]),
        size(`Belbog‘ ${mm(top)}`, [0, 0, 0], [0, top, 0], [-150, 0, 0]),
        size(`Plita ${mm(PLATE.thickness)}`, [outer + 900, 0, 0], [outer + 900, PLATE.thickness, 0], [150, 0, 0]),
        note(`4 ta Ø${BELT.bar}`, [outer - 50, 50, 0], [outer + 260, -230, 0]),
      ],
    },
    {
      id: 'tor',
      stage: 'yopma',
      title: 'Plita ichidagi to‘r, tepadan',
      plain: `Ø${PLATE.bar} temir ikki tomonga ham har ${PLATE.step} mm da qo‘yiladi. Rasmda betonning bir qismi quyilgan, qolgan joyida to‘r ko‘rinib turibdi.`,
      way: [0, 1, 0.12],
      build: (st) => {
        const [w, d] = [1600, 1200];
        st.box('batten', 0, -20, -d, w, 20, d);
        for (let x = 100; x < w; x += PLATE.step) st.rod('steel', [x, 30, 0], [x, 30, -d], PLATE.bar / 2);
        for (let y = 100; y < d; y += PLATE.step) st.rod('steel', [0, 40, -y], [w, 40, -y], PLATE.bar / 2);
        st.box('concrete', 0, 0, -d, w * 0.36, PLATE.thickness, d);
      },
      marks: [size(`${PLATE.step} mm`, [900, 40, 0], [1100, 40, 0], [0, 0, 150]), size(`${PLATE.step} mm`, [1600, 40, -500], [1600, 40, -700], [150, 0, 0]), note('Quyilgan beton', [290, 160, -600], [290, 160, -600])],
    },
  ];
}
function roof(house: House): CloseUp[] {
  const pitched = pitchedRoof(house);
  if (!pitched) {
    const flat = flatRoof(house);
    const p = FLAT.parapetWidth;
    const long = 1700;
    const layers: [string, number, number, string][] = [
      ['concrete', PLATE.thickness, 1, `Plita ${PLATE.thickness} mm`],
      ['wool', FLAT.insulation, 0.76, `Issiqlik qatlami ${FLAT.insulation} mm`],
      ['gravel', FLAT.screed + 40, 0.52, `Nishab styajkasi ${FLAT.screed}–${FLAT.screed + flat.fall} mm`],
      ['tar', 14, 0.28, 'Suv o‘tkazmaydigan qatlam'],
    ];
    let up = 0;
    const tops = layers.map(([, h]) => (up += h));
    const high = BELT.height + house.roof.height;
    return [
      {
        id: 'tekis-tom',
        stage: 'tom',
        title: 'Tekis tomning qatlamlari',
        plain: 'Qatlamlar pastdan tepaga shu tartibda yotqiziladi. Rasmda har biri keyingisidan uzunroq qoldirilgan, shunda hammasi ko‘rinadi.',
        way: [0.35, 0.5, 1],
        build: (st) => {
          st.box('fresh', -p, 0, -DEEP, p, BELT.height, DEEP);
          bricks(st, -p, 0, BELT.height, Math.round(house.roof.height / ROW), 0, p);
          st.box('brickA', -p + 2, BELT.height, -DEEP, p - 4, Math.round(house.roof.height / ROW) * ROW, DEEP - p);
          st.box('metal', -p - 40, BELT.height + Math.round(house.roof.height / ROW) * ROW, -DEEP, p + 80, 40, DEEP + 30);
          layers.forEach(([look, h, part_], i) => st.box(look, 0, (tops[i] as number) - h, -DEEP, long * part_, h, DEEP));
        },
        marks: [
          ...layers.map(([, , part_, words], i) => note(words, [long * part_ - 160, tops[i] as number, -60], [long + 520, (tops[i] as number) - 160 + i * 190, 0])),
          size(`Parapet ${mm(house.roof.height)}`, [-p, BELT.height, 0], [-p, high, 0], [-200, 0, 0]),
        ],
      },
    ];
  }
  const { slope } = pitched;
  const eaves = house.roof.eaves;
  const k = Math.hypot(1, slope);
  const thick = TIMBER.rafter[1] * k;
  const long = 1050;
  /** From the lower to the upper edge of a rafter, square to it. */
  const cut = [(TIMBER.rafter[1] * slope) / k, TIMBER.rafter[1] / k] as const;
  /** Under the rafter, by the distance from the outer face of the wall. */
  const under = (x: number) => 150 + (x - outer / 2) * slope;
  return [
    {
      id: 'stropil-osti',
      stage: 'tom',
      title: 'Stropil devorga qanday tayanadi',
      plain: `Mauerlat: belbog‘ga ankerlab qo‘yilgan yog‘och. Stropil shunga tayanadi va devordan ${eaves} mm tashqariga chiqadi, yomg‘ir devorga tegmaydi.`,
      way: [0.18, 0.2, 1],
      build: (st) => {
        const depth = 760;
        st.inside(0, 0, 0, 0, () => bricks(st, 0, outer, -BELT.height - 4 * ROW, 4, 0, outer, 1));
        st.box('brickA', 2, -BELT.height - 4 * ROW, -depth, outer - 4, 4 * ROW, depth - outer);
        st.box('fresh', 0, -BELT.height, -depth, outer, BELT.height, depth);
        st.box('concrete', outer, -BELT.height, -depth, long - outer, PLATE.thickness, depth);
        st.box('wood', outer / 2 - 75, 0, -depth, 150, 150, depth);
        for (const z of [-60, -660]) {
          const at = [[-eaves, under(-eaves)], [long, under(long)], [long - cut[0], under(long) + cut[1]], [-eaves, under(-eaves) + thick]] as [number, number][];
          st.inside(0, 0, z, 0, () => st.profile('wood', at, 50));
        }
        for (let x = -eaves + 40; x < long; x += battenOf(house) / k) st.tilted('batten', [x, under(x) + thick + 18, -330], [100, 32, depth - 60], [0, 0, Math.atan(slope)]);
      },
      marks: [
        size(`Bostirma ${mm(eaves)}`, [-eaves, under(-eaves), 0], [0, under(-eaves), 0], [0, -260, 0]),
        size('Mauerlat 150 × 150 mm', [outer / 2 - 75, 0, 0], [outer / 2 - 75, 150, 0], [-330, 0, 0]),
        size(`Stropil ${TIMBER.rafter.join(' × ')} mm`, [long, under(long), 0], [long - cut[0], under(long) + cut[1], 0], [130, 130 * slope, 0]),
      ],
    },
    {
      id: 'obreshetka',
      stage: 'tom',
      title: 'Stropil va obreshetka orasi, tepadan',
      plain: `Obreshetka: stropil ustiga ko‘ndalang qoqiladigan taxta, tom qoplamasi shunga mahkamlanadi. Stropil orasi ${TIMBER.step} mm dan oshmaydi.`,
      way: [0, 1, 0.12],
      build: (st) => {
        const [w, d] = [2 * TIMBER.step + 300, 1500];
        for (let i = 0; i < 3; i++) st.box('wood', 125 + i * TIMBER.step, -200, -d, 50, 200, d);
        for (let y = 100; y < d; y += battenOf(house)) st.box('batten', 0, 0, -y - 100, w, 32, 100);
      },
      marks: [size(`Stropil orasi ${mm(TIMBER.step)} gacha`, [150, 0, 0], [150 + TIMBER.step, 0, 0], [0, 0, 170]), size(`${battenOf(house)} mm`, [2 * TIMBER.step + 300, 32, -150], [2 * TIMBER.step + 300, 32, -150 - battenOf(house)], [170, 0, 0])],
    },
  ];
}
/** Rain from the roof to the ditch, past the foundation. */
export function waterCloseUp(): CloseUp {
  const { width, slope, base, edge } = APRON;
  const s = BASE.stemOuter / 2;
  const fall = width * slope;
  const [wall, out] = [edge + fall, edge];
  const end = s + width;
  const low = -BASE.depth + BASE.bedding;
  const top = PLINTH + 14 * ROW;
  return {
    id: 'suv',
    stage: 'suv',
    title: 'Otmostka',
    plain: '',
    way: [0.34, 0.46, 1],
    build: (st) => {
      const d = 1700;
      const left = -900;
      const far = end + 1500;
      const tilt = Math.atan(slope);
      st.box('soil', left, low - 350, -d, far - left, 350, d);
      st.box('soil', left, low, -d, -300 - left, -low, d);
      st.box('soil', 300, low + BASE.padHeight, -d, end + 260 - 300, -low - BASE.padHeight, d);
      st.box('soil', 300, low, -d, end + 260 - 300, BASE.padHeight, d);
      st.box('soil', s, low + BASE.padHeight, -d, 300 - s, -low - BASE.padHeight, d);
      st.box('soil', -300, low + BASE.padHeight, -d, 300 - s, -low - BASE.padHeight, d);
      st.box('concrete', -300, low, -d, 600, BASE.padHeight, d + 4);
      st.box('fresh', -s, low + BASE.padHeight, -d, 2 * s, PLINTH - low - BASE.padHeight, d + 4);
      st.box('concrete', left, PLINTH - 160, -d, -s - left, 160, d);
      st.box('gravel', left, 0, -d, -s - left, PLINTH - 160, d);
      bricks(st, -outer / 2, outer / 2, PLINTH, 14, 0, outer, 1);
      for (let r = 0; r < 14; r++) for (let z = outer; z < d; z += BRICK.l + JOINT) st.box(kind(r * 2 + z), outer / 2 - BRICK.w, PLINTH + r * ROW + 5, -Math.min(d, z + BRICK.l), BRICK.w, BRICK.h, Math.min(BRICK.l, d - z), 3);
      st.box('mortar', -outer / 2, PLINTH, -d, outer - 4, 14 * ROW, d - outer);
      // The strip itself, with its packed ground.
      st.tilted('gravel', [(s + end) / 2, (wall + out) / 2 - 80 - base / 2, -d / 2], [width, base, d + 4], [0, 0, -tilt]);
      st.tilted('concrete', [(s + end) / 2, (wall + out) / 2 - 40, -d / 2], [width, 80, d + 8], [0, 0, -tilt]);
      // The yard, the ditch and its water.
      st.box('grass', end, -30, -d, 260, 34, d);
      st.box('soil', end + 260, low, -d, 560, -low - 330, d);
      st.box('concrete', end + 260, -330, -d, 60, 340, d + 4);
      st.box('concrete', end + 760, -330, -d, 60, 340, d + 4);
      st.box('water', end + 320, -330, -d, 440, 170, d + 2);
      st.box('soil', end + 820, low, -d, far - end - 820, -low - 30, d);
      st.box('grass', end + 820, -30, -d, far - end - 820, 34, d);
      // A pipe from the roof lets its water out on the strip, away from the wall.
      const pipe = -d * 0.6;
      st.rod('gutter', [outer / 2 + 80, wall + 260, pipe], [outer / 2 + 80, top + 40, pipe], 45, 45, 24);
      st.rod('gutter', [outer / 2 + 80, wall + 270, pipe], [outer / 2 + 330, wall + 90, pipe], 45, 45, 24);
      st.tilted('water', [(outer / 2 + 300 + end) / 2, (wall + out) / 2 + 3, pipe], [end - outer / 2 - 300, 5, 150], [0, 0, -tilt]);
      // Which way the water goes.
      for (const z of [-260, -620]) {
        const on = (x: number) => wall - (x - s) * slope + 8;
        const [a, b] = [s + 350, end - 330];
        st.tilted('arrow', [(a + b) / 2, on((a + b) / 2), z], [b - a, 6, 55], [0, 0, -tilt]);
        st.faces('arrow', [[b, on(b) + 4, z - 95], [b, on(b) + 4, z + 95], [b + 230, on(b + 230) + 4, z]]);
      }
    },
    marks: [
      note('Uy devori', [-outer / 2, top - 350, 0], [-900, top - 100, 0]),
      note('Tomdan tushadigan quvur', [outer / 2 + 125, top - 420, -1020], [outer / 2 + 1150, top - 380, -1020]),
      size(`Otmostka eni ${metres(width, 1)} m`, [s, wall, 0], [end, out, 0], [0, 330, 0]),
      note('Ariq', [end + 540, -160, 0], [end + 900, 420, 0]),
      note('Poydevor quruq qoladi', [0, low + 480, 0], [900, low + 260, 0]),
    ],
  };
}

export function closeUps(house: House): CloseUp[] {
  return [...ground(), ...digging(house), ...footing(house), ...walls(house), ...plate(), ...roof(house)];
}

/** Where each of them is in the whole house, by the plan: a number stands there in the picture of the stage. */
export function placeOf(house: House, id: string): Spot {
  const o = outer;
  const { ceiling } = house.tall;
  const { lines } = carriers(house);
  const [left, right, front] = [-o / 2, house.w + o / 2, house.d + o / 2];
  const wall = PLINTH + ceiling;
  const top = PLINTH + house.floors.length * (ceiling + BELT.height);
  const posts = columns(house);
  const post = house.d + o + house.porch - 200;
  const window = (house.floors[0] as HouseFloor).gaps.filter((g) => onStreet(g) && g.kind === 'window').sort((a, b) => b.width - a.width)[0];
  const roofed = pitchedRoof(house);
  const slope = roofed ? roofed.slope * (roofed.parts[0]?.run ?? 0) : 0;
  const places: Record<string, Spot> = {
    qoziq: [left, 550, front],
    xandaq: [house.w * 0.35, -BASE.topsoil, front + trenchWidth(house) / 2],
    'ustun-chuquri': [posts.at(-1) ?? 0, -BASE.topsoil, post],
    tovon: [house.w * 0.25, PLINTH, front],
    armatura: [house.w * 0.8, PLINTH / 2, front],
    'ustun-osti': [posts[0] ?? 0, PLINTH, post],
    'deraza-joyi': [window?.x ?? house.w * 0.3, PLINTH + (window ? window.sill + window.height : 1500), house.d + o],
    gisht: [house.w + o, PLINTH + ceiling * 0.6, house.d * 0.35],
    'uch-devor': [house.w * 0.5, wall, lines[0] ?? house.d / 2],
    ozak: [right, wall, front],
    belbog: [house.w * 0.15, top, front],
    tor: [house.w * 0.7, top, ((lines.at(-1) ?? 0) + house.d) / 2],
    'stropil-osti': [house.w * 0.62, top + 200, front + house.roof.eaves],
    obreshetka: [house.w * 0.24, top + slope * 0.4 + 250, front - (roofed?.parts[0]?.run ?? 0) * 0.4 + house.roof.eaves],
    'tekis-tom': [house.w * 0.3, top + 100, house.d * 0.5],
  };
  return places[id] ?? [0, 0, 0];
}
