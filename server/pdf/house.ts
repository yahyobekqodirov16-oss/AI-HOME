/**
 * The catalog of a house: the finished house first, then the contents, the plot, the plans, every room, pipes and wires,
 * every part close up, and the building from the ground to the roof. Each picture is a drawing or a render of the same
 * house, so all numbers agree. Without renders the pages of drawings stand alone.
 */
import { Circle, Document, Image, Line, Link, Page, Path, Polygon, Rect, Svg, Text, View, renderToBuffer } from '@react-pdf/renderer';
import { createElement as h, type ReactElement, type ReactNode } from 'react';
import {
  frontLook,
  wallLook,
  frontSheet,
  metres,
  openingTypes,
  planSheet,
  sectionSheet,
  type Ink,
  type Sheet,
  type Shape,
} from '../../shared/drawing.js';
import { formatDate, formatNumber } from '../../shared/format.js';
import {
  FOR_ENGINEER,
  facadeRows,
  houseAreas,
  outsideExtras,
  quantities,
  roomFinish,
  roomRows,
  type QuantityLine,
} from '../../shared/house-lists.js';
import { FRONTS, bedroomCount, plotSotix, type House, type HouseFloor } from '../../shared/house-maker.js';
import { BASIS_NAMES, NORM, NORM_URL, cores, lintels, rules, stages, type Basis, type Stage } from '../../shared/house-stages.js';
import {
  apronSection,
  foundationDetail,
  foundationSheet,
  masonrySheet,
  pegSheet,
  plateSheet,
  rafterSheet,
  roofSection,
  roofSheet,
  roomSheet,
  roomWalls,
  trenchSheet,
  wallSection,
  wallSheet,
} from '../../shared/stage-drawings.js';
import { plotWords } from '../../shared/plot-shape.js';
import { ROOF_SIDES, SIDES_BY_NAME, coverOf } from '../../shared/outside-look.js';
import type { StagePicture } from '../../shared/stage-pictures.js';
import { INK, electricSheet, extraItems, extrasSheet, gardenSheet, heatSheet, pipesSheet, plotItems, raySheet, socketSign, sunSheet, waterSheet } from '../../shared/system-drawings.js';
import { PLACE, SIDE_NAME, SYSTEM_RULES, heatRows, placements, streetOf, sunDays, systemRows } from '../../shared/systems.js';
import { checkHouse, forEngineer, mistakes } from '../../shared/house-check.js';
import { SITE_CHECKS, SOURCES, WATER, WEATHER } from '../../shared/site-checks.js';
import type { CatalogPart } from '../../shared/domain.js';
import { buildingAmounts, buildingFacts, buildingSheet, planOf } from '../../shared/buildings.js';
import { APRON, isBuilding, sized, type Building } from '../../shared/yard-things.js';
import { rainSheet } from '../../shared/water-drawings.js';
import { YARD_NORM, makeYard, yardAreas, yardList, yardRules } from '../../shared/yard.js';
import { ROOM_NORM, ROOM_TAKEN, chosenRows, pieceRows, roomAmounts, roomDays, roomOf, roomPoints, roomRules, roomStages, roomWallSheet } from '../../shared/room-project.js';
import { LETTERS, OVERVIEW, WATER_WIDE, type PictureMark } from '../scene/picture-sizes.js';
import { detailSheets, legendSheet } from '../../shared/detail-drawings.js';
import { details, type Detail } from '../../shared/house-details.js';
import { HOME_NORM, HOME_NORM_URL, homeRules, roomChecks } from '../../shared/house-norms.js';
import { styleOf } from '../../shared/house-look.js';
import { closeUps, type CloseUp } from '../scene/closeups.js';
import { muted, rule, s, warn } from './look.js';

/** Renders by their names, as `pictureIds` in server/scene/catalog.ts gives them. */
export interface HousePictures {
  files?: Record<string, Buffer> | undefined;
  /** Sizes written over the renders of stages and parts. */
  marks?: Record<string, PictureMark[]> | undefined;
}
export type { CatalogPart };

/** On white paper. */
export const INKS: Partial<Record<Ink, string>> = {
  ink: '#0a0a0a',
  soft: '#6b6b6b',
  line: '#d0d0d0',
  wall: '#1c1c1c',
  paper: '#ffffff',
  floor: '#efefef',
  glass: '#cfe3ee',
  ground: '#e9eee3',
};
const color = (name: Ink | undefined) => (name ? (INKS[name] ?? name) : 'none');

function draw(shape: Shape, key: number) {
  switch (shape.t) {
    case 'poly':
      return h(Polygon, {
        key,
        points: shape.points.map((p) => p.join(',')).join(' '),
        fill: color(shape.fill),
        stroke: color(shape.stroke),
        strokeWidth: shape.width ?? 0,
      });
    case 'line':
      return h(Line, {
        key,
        x1: shape.x1,
        y1: shape.y1,
        x2: shape.x2,
        y2: shape.y2,
        stroke: color(shape.ink),
        strokeWidth: shape.width,
        ...(shape.dash && { strokeDasharray: `${shape.width * 6.4} ${shape.width * 4.3}` }),
      });
    case 'path':
      return h(Path, { key, d: shape.d, fill: 'none', stroke: color(shape.ink), strokeWidth: shape.width });
    case 'circle':
      return h(Circle, {
        key,
        cx: shape.x,
        cy: shape.y,
        r: shape.r,
        fill: color(shape.fill),
        stroke: color(shape.stroke),
        strokeWidth: shape.width ?? 0,
      });
    case 'text':
      return h(
        Text,
        {
          key,
          x: shape.x,
          y: shape.y,
          fill: color(shape.ink),
          textAnchor: shape.anchor ?? 'middle',
          style: { fontSize: shape.size, fontFamily: 'Noto Sans', fontWeight: shape.bold ? 700 : 400 },
          ...(shape.turned && { transform: `rotate(-90, ${shape.x}, ${shape.y})` }),
        },
        shape.text,
      );
  }
}
/** As large as the place allows. */
function Drawing({ sheet, width, height }: { sheet: Sheet; width: number; height: number }) {
  const k = Math.min(width / sheet.w, height / sheet.h);
  return h(
    View,
    { style: { width, height, alignItems: 'center', justifyContent: 'center' } },
    h(
      Svg,
      { width: sheet.w * k, height: sheet.h * k, viewBox: `${sheet.x} ${sheet.y} ${sheet.w} ${sheet.h}` },
      sheet.shapes.map(draw),
    ),
  );
}

type Column = [title: string, flex: number, number?: 'num'];
function Table({ columns, rows, total, tight }: { columns: Column[]; rows: string[][]; total?: string[]; tight?: boolean }) {
  const cell = tight ? [s.cellRow, { paddingVertical: 1.6, fontSize: 7.5 }] : s.cellRow;
  const cells = (row: string[], bold = false) =>
    row.map((text, i) =>
      h(
        Text,
        {
          key: i,
          style: [{ flex: columns[i]?.[1] ?? 1, paddingRight: 6, paddingLeft: columns[i - 1]?.[2] && !columns[i]?.[2] ? 14 : 0 }, columns[i]?.[2] ? s.num : {}, bold ? { fontWeight: 700 } : {}],
        },
        text,
      ),
    );
  return h(
    View,
    null,
    h(View, { style: tight ? [s.head, { fontSize: 7.5 }] : s.head }, cells(columns.map(([title]) => title))),
    rows.map((row, i) => h(View, { key: i, style: cell, wrap: false }, cells(row))),
    total && h(View, { style: cell }, cells(total, true)),
  );
}

const WIDE = 770;
const Sheets = ({ title, note, id, children }: { title: string; note?: string; id?: string; children?: ReactNode }) =>
  h(
    Page,
    { size: 'A4', orientation: 'landscape', style: [s.page, { paddingTop: 30, paddingBottom: 46 }] },
    h(
      View,
      { style: [s.footer, { borderTopWidth: 0.5, borderTopColor: rule, paddingTop: 5 }], fixed: true },
      h(Text, null, `AI HOME. ${title}. Eskiz loyiha, qurilishdan oldin arxitektor va muhandis tasdiqlaydi.`),
      h(Text, { render: ({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}` }),
    ),
    h(
      View,
      { ...(id && { id }), style: [s.row, { justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 8 }] },
      h(Text, { style: { fontSize: 16, fontWeight: 700 } }, title),
      note && h(Text, { style: s.muted }, note),
    ),
    h(View, { style: s.body }, children),
  );

const KINDS = { entry: 'Kirish eshigi', door: 'Ichki eshik', window: 'Deraza' } as const;
const m2 = (x: number) => `${formatNumber(x, 1)} m²`;

const line = (l: QuantityLine) => [l.name, `${formatNumber(l.value, l.digits)} ${l.unit}`, l.packs];
const BASIS: Record<Basis, string> = { aniq: 'aniq', meyor: 'me’yor', odatiy: 'odatiy' };
const MM = 'Zanjirdagi o‘lchamlar millimetrda';
const FULL = 452;
/** Labels that would cover one another or the line of another size move apart; a thin line leads back to the place each one is about. */
export function placeMarks(marks: readonly PictureMark[], width: number, height: number, size: number) {
  const taken: { x: number; y: number; wide: number; tall: number }[] = [];
  const lines = marks.map((m) => (m.to ? ([m.from[0] * width, m.from[1] * height, m.to[0] * width, m.to[1] * height] as const) : null));
  return marks.map(({ text, from, to, near, at }, own) => {
    const words = text.split('\n');
    const tall = size * (0.28 + 1.28 * words.length);
    const [x1, y1] = [from[0] * width, from[1] * height];
    const [x2, y2] = to ? [to[0] * width, to[1] * height] : [x1, y1];
    const wide = Math.max(...words.map((w) => w.length)) * size * 0.56 + 6;
    const inside = (x: number, y: number): [number, number] => [Math.max(wide / 2 + 2, Math.min(width - wide / 2 - 2, x)), Math.max(tall / 2 + 2, Math.min(height - tall / 2 - 2, y))];
    const free = (x: number, y: number) =>
      taken.every((t) => Math.abs(t.x - x) > (t.wide + wide) / 2 + 3 || Math.abs(t.y - y) > (t.tall + tall) / 2 + 2) &&
      lines.every((l, i) => {
        if (!l || i === own) return true;
        // Points along the other line: none of them may be under these words.
        return Array.from({ length: 41 }, (_, k) => k / 40).every((k) => Math.abs(l[0] + (l[2] - l[0]) * k - x) > wide / 2 + 1 || Math.abs(l[1] + (l[3] - l[1]) * k - y) > tall / 2 + 1);
      });
    const [startX, startY] = inside(at ? at[0] * width : (x1 + x2) / 2, at ? at[1] * height : (y1 + y2) / 2);
    let [x, y] = [startX, startY];
    // Rings around the first place, wider and wider.
    search: for (let ring = 1; !free(x, y) && ring < 40; ring++)
      for (const [dx, dy] of [[0, -1], [0, 1], [-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8], [-1, 0], [1, 0]] as const) {
        const [a, b] = inside(startX + dx * ring * size * 1.1, startY + dy * ring * size * 0.8);
        if (!free(a, b)) continue;
        [x, y] = [a, b];
        break search;
      }
    taken.push({ x, y, wide, tall });
    return { words, to, near: near?.map(([a, b]): [number, number] => [a * width, b * height]), x1, y1, x2, y2, wide, tall, x, y, moved: Math.hypot(x - startX, y - startY) > size * 1.5 || Boolean(at && !to) };
  });
}
/** A render as wide as its place, with its sizes over it as sharp text: first every line, then every label. */
function Render({ pictures, name, width, height }: { pictures: HousePictures; name: string; width: number; height: number }) {
  const data = pictures.files?.[name];
  if (!data) return null;
  const marks = pictures.marks?.[name] ?? [];
  const placed = placeMarks(marks, width, height, LETTERS);
  const stroke = (key: string, x1: number, y1: number, x2: number, y2: number, wide = 0.9, halo = 2.6) => [
    h(Line, { key: `${key}w`, x1, y1, x2, y2, stroke: '#ffffff', strokeWidth: halo }),
    h(Line, { key: `${key}b`, x1, y1, x2, y2, stroke: '#0a0a0a', strokeWidth: wide }),
  ];
  return h(
    View,
    { style: { width, height } },
    h(Image, { src: { data, format: 'jpg' }, style: { width, height, objectFit: 'cover' } }),
    marks.length > 0 &&
      h(
        Svg,
        { width, height, viewBox: `0 0 ${width} ${height}`, style: { position: 'absolute', left: 0, top: 0 } },
        placed.flatMap(({ to, near, x1, y1, x2, y2, x, y, moved }, i) => {
          // Short strokes across both ends, as on a drawing.
          const long = Math.hypot(x2 - x1, y2 - y1) || 1;
          const [tx, ty] = [(-(y2 - y1) / long) * 3, ((x2 - x1) / long) * 3];
          return [
            ...(near ? [stroke(`${i}n`, near[0]![0], near[0]![1], x1, y1, 0.4, 1.2), stroke(`${i}m`, near[1]![0], near[1]![1], x2, y2, 0.4, 1.2)].flat() : []),
            ...(to ? [...stroke(`${i}a`, x1, y1, x2, y2), ...stroke(`${i}s`, x1 - tx, y1 - ty, x1 + tx, y1 + ty), ...stroke(`${i}e`, x2 - tx, y2 - ty, x2 + tx, y2 + ty)] : []),
            ...(moved ? [...stroke(`${i}l`, (x1 + x2) / 2, (y1 + y2) / 2, x, y, 0.6, 2), ...(to ? [] : [h(Circle, { key: `${i}k`, cx: x1, cy: y1, r: 1.9, fill: '#0a0a0a' })])] : []),
          ];
        }),
        placed.flatMap(({ words, x, y, wide, tall }, i): ReactElement[] =>
          /^\d$/.test(words[0] ?? '')
            ? [
                h(Circle, { key: `${i}c`, cx: x, cy: y, r: 9, fill: ACCENT, stroke: '#ffffff', strokeWidth: 1.6 }),
                h(Text, { key: `${i}t`, x, y: y + 4, textAnchor: 'middle', fill: '#ffffff', style: { fontSize: 11, fontFamily: 'Noto Sans', fontWeight: 700 } }, words[0]),
              ]
            : [
                h(Rect, { key: `${i}r`, x: x - wide / 2, y: y - tall / 2, width: wide, height: tall, rx: 2, fill: '#ffffff', stroke: '#0a0a0a', strokeWidth: 0.4 }),
                ...words.map((w, k) => h(Text, { key: `${i}t${k}`, x, y: y - tall / 2 + LETTERS * (1.14 + 1.28 * k), textAnchor: 'middle', fill: '#0a0a0a', style: { fontSize: LETTERS, fontFamily: 'Noto Sans', fontWeight: k ? 400 : 700 } }, w)),
              ],
        ),
      ),
  );
}
const ACCENT = '#0b6e7f';
const has = (pictures: HousePictures, name: string) => Boolean(pictures.files?.[name]);
/** A render on a page of its own. */
const full = (pictures: HousePictures, name: string, height = FULL) => h(Render, { pictures, name, width: WIDE, height });
const Heading = ({ children }: { children?: ReactNode }) => h(Text, { style: { fontSize: 10, fontWeight: 700, marginBottom: 3 } }, children);

interface CatalogPage {
  part: string;
  title: string;
  note?: string;
  /** The second page of the same thing is not in the contents. */
  more?: boolean;
  body: ReactNode;
}
const PART = {
  look: 'Uy tashqaridan',
  plot: 'Yer, hovli va ko‘cha',
  yard: 'Hovlidagi binolar',
  plans: 'Qavat rejalari',
  inside: 'Interyer, xonama-xona',
  systems: 'Isitish, suv, havo va elektr',
  outside: 'Fasad va kesim',
  details: 'Har bir qism yaqindan',
  build: 'Qurilish, bosqichma-bosqich',
  sums: 'Material va tekshirish',
  room: 'Xona tayyor holda',
  plan: 'Reja va mebel',
  walls: 'Devorlar va simlar',
  finish: 'Pardoz va material',
  work: 'Ish tartibi va tekshirish',
} as const;

const PICTURE_OF: Record<Stage['id'], StagePicture> = {
  yer: 'yer',
  qazish: 'qazish',
  poydevor: 'poydevor',
  devor: 'devor1',
  yopma: 'yopma',
  tom: 'tom',
};
/** The page a stage begins with: its 3D picture, sizes with their source, amounts and the order of work. */
function StageStart({ stage }: { stage: Stage }) {
  return h(
    View,
    null,
    h(
      View,
      { style: [s.row, { gap: 14 }] },
      h(
        View,
        { style: { width: 440 } },
        h(Table, {
          tight: true,
          columns: [
            ['O‘lcham', 1.5],
            ['Qiymati', 1.9],
            ['Manba', 0.55],
          ],
          rows: stage.sizes.map((x) => [x.name, x.value, BASIS[x.basis]]),
        }),
      ),
    ),
    h(
      View,
      { style: [s.row, { gap: 14, marginTop: 10 }] },
      h(
        View,
        { style: { width: 440 } },
        h(Heading, null, 'Qancha kerak'),
        h(Table, {
          tight: true,
          columns: [
            ['Ish yoki material', 1.6],
            ['Miqdori', 0.8, 'num'],
            ['   Qanday chiqdi', 2],
          ],
          rows: stage.amounts.map((a) => [a.name, `${formatNumber(a.value, a.digits)} ${a.unit}`, `   ${a.how}`]),
        }),
      ),
      h(
        View,
        { style: { flex: 1 } },
        h(Heading, null, 'Ish tartibi va tekshirish'),
        stage.steps.map((text, i) =>
          h(
            View,
            { key: i, style: [s.row, { marginBottom: 4 }] },
            h(Text, { style: { width: 14, fontWeight: 700 } }, String(i + 1)),
            h(Text, { style: { flex: 1, fontSize: 8.5 } }, text),
          ),
        ),
      ),
    ),
  );
}

const two = (left: Sheet, right: Sheet, height = FULL) =>
  h(
    View,
    { style: [s.row, { gap: 10 }] },
    h(Drawing, { sheet: left, width: 380, height }),
    h(Drawing, { sheet: right, width: 380, height }),
  );
const one = (sheet: Sheet, height = FULL) => h(Drawing, { sheet, width: WIDE, height });

function stagePages(house: House, pictures: HousePictures): CatalogPage[] {
  const many = house.floors.length > 1;
  const part = PART.build;
  const rafters = rafterSheet(house);
  const drawings: Record<Stage['id'], Omit<CatalogPage, 'part'>[]> = {
    yer: [
      {
        title: 'Belgilash chizmasi',
        note: MM,
        body: beside(
          pegSheet(house),
          500,
          h(
            View,
            { style: { paddingTop: 20 } },
            [
              ['Doiradagi raqam va harf', 'O‘q nomi. O‘q: devorning o‘rtasidan o‘tadigan chiziq. Keyingi chizmalarda ham shu nomlar.'],
              ['Qora nuqtalar', 'Uyning to‘rt burchagi. Shu yerda iplar kesishadi.'],
              ['Qizil punktir', 'Diagonallar. Ikkalasi teng chiqsa, burchaklar to‘g‘ri. Teng bo‘lmasa, qoziqlarni suring.'],
              ...(house.porch ? [['Kulrang joy', `Ayvon, eni ${metres(house.porch)} m. Uyning o‘zi ${metres(house.outerW)} × ${metres(house.outerD)} m, ayvon bilan ${metres(house.outerW)} × ${metres(house.outerD + house.porch)} m.`]] : []),
            ].map(([a, b]) => h(View, { key: a, style: { marginBottom: 12 } }, h(Text, { style: { fontSize: 10.5, fontWeight: 700, marginBottom: 2 } }, a), h(Text, { style: { fontSize: 9.5 } }, b))),
          ),
        ),
      },
    ],
    qazish: [{ title: 'Xandaq rejasi', note: MM, body: one(trenchSheet(house)) }],
    poydevor: [
      { title: 'Poydevor rejasi', note: MM, body: one(foundationSheet(house)) },
      { title: 'Poydevor kesimi', note: MM, body: one(foundationDetail(house)) },
    ],
    devor: [
      ...(has(pictures, 'bosqich-devor2-tepa')
        ? [{ title: '2-qavat devorlari: tepadan', note: 'To‘g‘ri tepadan qaralgan', body: full(pictures, 'bosqich-devor2-tepa', 441) }]
        : []),
      ...house.floors.map((_, i) => ({
        title: many ? `Terish rejasi, ${i + 1}-qavat` : 'Terish rejasi',
        note: `${MM}. P: peremichka${cores(house).length ? ', qizil: temir-beton o‘zak' : ''}, doira: burchak to‘ri`,
        body: one(masonrySheet(house, i)),
      })),
      { title: 'Devor kesimi, qator-qator', note: MM, body: one(wallSection(house)) },
      {
        title: 'Eshik, deraza va peremichkalar',
        body: h(
          View,
          null,
          h(Table, {
            columns: [
              ['Belgisi', 0.8],
              ['Turi', 2],
              ['Eni', 1, 'num'],
              ['Balandligi', 1, 'num'],
              ['Poldan', 1, 'num'],
              ['Soni', 0.8, 'num'],
              ['Jami maydon', 1.2, 'num'],
            ],
            rows: openingTypes(house).map((t) => [
              t.mark,
              KINDS[t.kind],
              `${t.width} mm`,
              `${t.height} mm`,
              `${t.sill} mm`,
              `${t.count} dona`,
              m2((t.width * t.height * t.count) / 1e6),
            ]),
            tight: true,
          }),
          h(Text, { style: { marginTop: 4, marginBottom: 12, color: warn, fontSize: 8 } }, 'Bular devordagi teshik o‘lchami. Rom va eshikni buyurtma berishdan oldin teshikni joyida o‘lchating.'),
          h(Heading, null, 'Yaxlit temir-beton peremichkalar'),
          h(Table, {
            columns: [
              ['Belgisi', 0.8],
              ['Teshik eni', 1, 'num'],
              ['Uzunligi', 1, 'num'],
              ['Devorga kirishi', 1.2, 'num'],
              ['Kesimi', 1.2, 'num'],
              ['Soni', 0.8, 'num'],
              ['Beton, hammasi', 1.2, 'num'],
            ],
            rows: lintels(house).map((l) => [
              l.mark,
              `${l.opening} mm`,
              `${l.length} mm`,
              `2 × ${l.embed} mm`,
              `${l.thickness} × 225 mm`,
              `${l.count} dona`,
              `${formatNumber((l.length * l.thickness * 225 * l.count) / 1e9, 2)} m³`,
            ]),
            tight: true,
          }),
        ),
      },
    ],
    yopma: house.floors.map((_, i) => ({
      title: many ? `Belbog‘ va plita, ${i + 1}-qavat ustida` : 'Belbog‘ va plita rejasi',
      note: `${MM}. Qizil: belbog‘`,
      body: one(plateSheet(house, i)),
    })),
    tom: [
      { title: 'Tom rejasi', note: MM, body: one(roofSheet(house)) },
      ...(rafters ? [{ title: 'Stropil rejasi', note: MM, body: one(rafters) }] : []),
      { title: 'Tom kesimi', note: MM, body: one(roofSection(house)) },
    ],
  };
  return stages(house).flatMap((stage, i) => {
    const name = `bosqich-${PICTURE_OF[stage.id]}`;
    const title = `${i + 1}-bosqich. ${stage.name}`;
    const shown = has(pictures, name);
    // The same numbers as on the picture, also when one of them did not come out.
    const close = closeUps(house).filter((c) => c.stage === PICTURE_OF[stage.id]).map((c, n) => ({ ...c, n: n + 1 })).filter((c) => has(pictures, `yaqin-${c.id}`));
    const above = `${name}-tepa`;
    return [
      ...(shown ? [{ part, title, note: 'Umumiy ko‘rinish. O‘lchamlar keyingi betlarda', body: h(StageOverview, { pictures, name, close }) }] : []),
      ...(has(pictures, above) ? [{ part, title: `${title}: tepadan`, more: true, note: 'To‘g‘ri tepadan qaralgan, hamma o‘lcham shu yerda', body: full(pictures, above, 441) }] : []),
      ...pairs(close).map((list): CatalogPage => ({ part, title: `${title}: yaqindan`, more: true, note: 'Raqamlar umumiy rasmdagi joyni bildiradi', body: h(CloseTwo, { pictures, list }) })),
      { part, title: shown ? `${title}: miqdor va ish tartibi` : title, more: shown, note: 'O‘lchamlar, miqdor, tekshirish', body: h(StageStart, { stage }) },
      ...drawings[stage.id].map((page) => ({ part, ...page })),
    ];
  });
}
type Numbered = CloseUp & { n: number };
const pairs = <T,>(list: T[]): T[][] => Array.from({ length: Math.ceil(list.length / 2) }, (_, i) => list.slice(i * 2, i * 2 + 2));
const Badge = ({ n }: { n: number }) =>
  h(View, { style: { width: 17, height: 17, borderRadius: 9, backgroundColor: ACCENT, alignItems: 'center', justifyContent: 'center', marginRight: 7 } }, h(Text, { style: { fontSize: 9.5, fontWeight: 700, color: '#ffffff' } }, String(n)));
/** The whole of a stage at an angle: only numbers on it, and beside it what stands under each number. */
function StageOverview({ pictures, name, close }: { pictures: HousePictures; name: string; close: Numbered[] }) {
  return h(
    View,
    { style: [s.row, { gap: 22 }] },
    h(View, { style: { width: OVERVIEW, paddingTop: 30 } }, h(Render, { pictures, name, width: OVERVIEW, height: OVERVIEW * 0.64 })),
    h(
      View,
      { style: { flex: 1, paddingTop: 30 } },
      close.map((c) => h(View, { key: c.id, style: [s.row, { marginBottom: 14 }] }, h(Badge, { n: c.n }), h(View, { style: { flex: 1 } }, h(Text, { style: { fontSize: 10.5, fontWeight: 700, marginBottom: 2 } }, c.title), h(Text, { style: { fontSize: 9 } }, c.plain)))),
    ),
  );
}
/** Two places from near, each with its own words under it. */
function CloseTwo({ pictures, list }: { pictures: HousePictures; list: Numbered[] }) {
  return h(
    View,
    { style: [s.row, { gap: 10, justifyContent: list.length > 1 ? 'space-between' : 'center' }] },
    list.map((c) =>
      h(
        View,
        { key: c.id, style: { width: 380 } },
        h(View, { style: [s.row, { alignItems: 'center', height: 24 }] }, h(Badge, { n: c.n }), h(Text, { style: { flex: 1, fontSize: 11.5, fontWeight: 700 } }, c.title)),
        h(Render, { pictures, name: `yaqin-${c.id}`, width: 380, height: 380 * (980 / 1200) }),
        h(Text, { style: { fontSize: 10, marginTop: 10, paddingHorizontal: 6 } }, c.plain),
      ),
    ),
  );
}

/** What the master and the customer look at together, water, weather: what books and real cases say, with their sources. */
function sitePages(house: House, pictures: HousePictures): CatalogPage[] {
  const part = PART.build;
  const source = (...ids: (keyof typeof SOURCES)[]) =>
    h(
      View,
      { style: { marginTop: 8 } },
      ids.map((id) => h(Link, { key: id, src: SOURCES[id].url, style: { fontSize: 7.5, color: muted } }, `Manba: ${SOURCES[id].name}`)),
    );
  const mark = () => h(View, { style: { width: 9, height: 9, borderWidth: 0.8, borderColor: '#12282d', marginRight: 6, marginTop: 1 } });
  const names = new Map(stages(house).map((x) => [x.id, x.name]));
  const half = (list: typeof SITE_CHECKS, from: number) =>
    h(
      View,
      { style: [s.row, { gap: 18, alignItems: 'flex-start' }] },
      list.map((c, i) =>
        h(
          View,
          { key: c.id, style: { flex: 1 } },
          h(Heading, null, `${from + i + 1}. ${names.get(c.id)}`),
          c.look.map((text) => h(View, { key: text, style: [s.row, { marginBottom: 7 }] }, mark(), h(Text, { style: { flex: 1, fontSize: 9 } }, text))),
          h(Text, { style: { fontWeight: 700, marginTop: 8 } }, 'Rasmga oling'),
          h(Text, { style: { fontSize: 9 } }, c.photo),
          h(Text, { style: { fontWeight: 700, marginTop: 8, color: warn } }, 'To‘xtash kerak'),
          h(Text, { style: { fontSize: 9 } }, c.stop),
          h(Text, { style: { marginTop: 22, fontSize: 8.5 } }, 'Sana: ______________'),
          h(Text, { style: { marginTop: 14, fontSize: 8.5 } }, 'Usta: ______________'),
          h(Text, { style: { marginTop: 14, fontSize: 8.5 } }, 'Buyurtmachi: __________'),
        ),
      ),
    );
  const note = 'Bosqich yopilishidan oldin birga ko‘rib belgilang';
  return [
    { part, title: 'Tekshiruv varaqasi: yer, xandaq, poydevor', note, body: h(View, null, half(SITE_CHECKS.slice(0, 3), 0), source('norm', 'hot')) },
    { part, title: 'Tekshiruv varaqasi: devor, yopma, tom', note, body: h(View, null, half(SITE_CHECKS.slice(3), 3), source('norm')) },
    {
      part,
      title: 'Otmostka: yomg‘ir suvi uy tagiga kirmasin',
      note: 'Uy atrofidagi beton yo‘lak',
      body: h(
        View,
        { style: [s.row, { gap: 20 }] },
        h(
          View,
          { style: { width: WATER_WIDE } },
          has(pictures, 'yaqin-suv') ? h(Render, { pictures, name: 'yaqin-suv', width: WATER_WIDE, height: WATER_WIDE * 0.6 }) : h(Drawing, { sheet: apronSection(), width: WATER_WIDE, height: 312 }),
          h(Text, { style: { fontSize: 9, marginTop: 8 } }, 'Uyning bir burchagi kesib ko‘rsatilgan. Ko‘k chiziqlar: suv qayoqqa oqadi.'),
        ),
        h(
          View,
          { style: { flex: 1, paddingTop: 14 } },
          h(Heading, null, 'Otmostka nima?'),
          h(Text, { style: { fontSize: 10.5, marginBottom: 14 } }, `Uyni aylanib chiqadigan, eni ${metres(APRON.width, 1)} m beton yo‘lak. Yomg‘ir va qor suvini devordan uzoqqa oqizadi.`),
          h(Heading, null, 'Suv qanday ketadi'),
          [
            'Tomdagi suv tarnovga yig‘iladi va quvurdan pastga tushadi.',
            `Otmostka uydan tashqariga qiya: devor yonida ${Math.round(APRON.width * APRON.slope)} mm baland.`,
            'Suv shu qiyalikdan oqib, ariqqa tushadi. Devor tagi quruq qoladi.',
          ].map((t, i) => h(View, { key: i, style: [s.row, { marginBottom: 6 }] }, h(Text, { style: { width: 16, fontWeight: 700, fontSize: 10.5 } }, String(i + 1)), h(Text, { style: { flex: 1, fontSize: 10.5 } }, t))),
          h(View, { style: { marginTop: 10 } }, h(Heading, null, 'Qachon qilinadi')),
          h(Text, { style: { fontSize: 10.5 } }, 'Tom yopilib, tarnov osilgandan keyin.'),
        ),
      ),
    },
    {
      part,
      title: 'Otmostka bo‘lmasa nima bo‘ladi',
      more: true,
      note: 'Chapda otmostkasiz uy, o‘ngda otmostkali uy',
      body: h(
        View,
        null,
        h(
          View,
          { style: [s.row, { gap: 14 }] },
          ([[false, 'Otmostka yo‘q: suv poydevor tagiga kiradi', warn], [true, 'Otmostka bor: suv ariqqa ketadi', '#2e7d5b']] as const).map(([paved, words, tint]) =>
            h(View, { key: words, style: { width: 378 } }, h(Text, { style: { fontSize: 11.5, fontWeight: 700, color: tint, marginBottom: 5 } }, words), h(Drawing, { sheet: rainSheet(paved), width: 378, height: 360 })),
          ),
        ),
        h(Text, { style: { marginTop: 8, fontSize: 8.5 } }, 'Sharqiy O‘zbekistonda cho‘kuvchan lyoss tuproq uchraydi: ivisa bo‘shashadi va uy cho‘kadi. Rishtonda 2019-yilda topshirilgan uylarda pol 5–10 sm cho‘kkani, devorlar yorilgani yozilgan; sababi aniq tasdiqlanmagan, quruvchi poydevorga suv tushganini aytgan.'),
        h(View, { style: [s.row, { gap: 16 }] }, source('loess'), source('rishton')),
      ),
    },
    {
      part,
      title: 'Otmostka o‘lchamlari, usta uchun',
      more: true,
      note: MM,
      body: h(
        View,
        null,
        h(Drawing, { sheet: apronSection(), width: WIDE, height: 262 }),
        h(Table, { tight: true, columns: [['Nima', 1], ['Qanday bo‘ladi', 3.3]], rows: WATER.map((w) => [w.what, w.how]) }),
        source('water'),
      ),
    },
    {
      part,
      title: 'Betonni issiq va sovuqda quyish',
      note: 'Poydevor, belbog‘ va plita uchun',
      body: h(
        View,
        null,
        h(
          View,
          { style: [s.row, { gap: 28, alignItems: 'flex-start' }] },
          WEATHER.map((w) =>
            h(
              View,
              { key: w.name, style: { flex: 1 } },
              h(Heading, null, w.name),
              h(Text, { style: [s.muted, { marginBottom: 6 }] }, w.when),
              w.rules.map((text, i) => h(View, { key: text, style: [s.row, { marginBottom: 7 }] }, h(Text, { style: { width: 16, fontWeight: 700 } }, String(i + 1)), h(Text, { style: { flex: 1 } }, text))),
            ),
          ),
        ),
        source('hot', 'cold'),
      ),
    },
  ];
}

function roomPages(house: House, pictures: HousePictures): CatalogPage[] {
  const { ceiling } = house.tall;
  const rows = roomRows(house);
  const part = PART.inside;
  return [
    {
      part,
      title: 'Hamma xona bitta jadvalda',
      body: h(
        View,
        null,
        h(Table, {
          columns: [
            ['№', 0.5],
            ['Xona', 2],
            ['O‘lchami', 1.5],
            ['Pol', 1, 'num'],
            ['Devor', 1, 'num'],
            ['   Pol pardozi', 1.4],
            ['Devor pardozi', 2],
          ],
          rows: rows.map((r) => [r.number, r.name, r.size, m2(r.floor), m2(r.walls), `   ${r.floorFinish}`, r.wallFinish]),
          total: ['', 'Jami', '', m2(rows.reduce((a, r) => a + r.floor, 0)), m2(rows.reduce((a, r) => a + r.walls, 0)), '', ''],
        }),
        h(Text, { style: [s.muted, { marginTop: 8 }] }, 'Devor maydonidan eshik va deraza ayirilgan. Keyingi betlarda har xona alohida: reja, to‘rtta devor va material.'),
      ),
    },
    ...rows.flatMap((row): CatalogPage[] => {
      const floor = house.floors[Number(row.number[0]) - 1] as HouseFloor;
      const room = floor.rooms.find((r) => r.id === row.id) as HouseFloor['rooms'][number];
      const walls = roomWalls(house, floor, room);
      const name = `xona${row.number}`;
      const long = room.w > 7000;
      const wet = row.wallKind === 'Plitka';
      const plan = (height: number, width: number) => h(Drawing, { sheet: roomSheet(floor, room), width, height });
      const wall = (i: number, width: number, height: number) => {
        const own = walls[i];
        return own && h(Drawing, { sheet: wallSheet(own, wet, house.tall.ceiling), width, height });
      };
      const table = h(Table, {
        tight: true,
        columns: [
          ['Pardoz materiali', 1.9],
          ['Kerak', 0.9, 'num'],
          ['Olish', 1.3, 'num'],
        ],
        rows: roomFinish(house, row).map(line),
      });
      const facts = `${row.size}, pol ${m2(row.floor)}, devor ${m2(row.walls)}, shift ${metres(ceiling)} m`;
      const title = `${row.number}. ${row.name}`;
      const drawn: CatalogPage = {
        part,
        title: has(pictures, name) ? `${title}: reja, devorlar, material` : title,
        more: has(pictures, name),
        note: MM,
        body: long
          ? h(
              View,
              null,
              plan(150, WIDE),
              h(View, { style: [s.row, { gap: 10, marginTop: 4 }] }, wall(0, 380, 130), wall(2, 380, 130)),
              h(View, { style: [s.row, { gap: 14, marginTop: 8, alignItems: 'flex-start' }] }, wall(1, 170, 150), wall(3, 170, 150), h(View, { style: { flex: 1 } }, table)),
            )
          : h(
              View,
              { style: [s.row, { gap: 14 }] },
              h(View, { style: { width: 330 } }, plan(440, 330)),
              h(
                View,
                { style: { flex: 1 } },
                h(View, { style: [s.row, { gap: 8 }] }, wall(0, 205, 150), wall(1, 205, 150)),
                h(View, { style: [s.row, { gap: 8, marginTop: 4 }] }, wall(2, 205, 150), wall(3, 205, 150)),
                h(View, { style: { marginTop: 8 } }, table),
              ),
            ),
      };
      return [...(has(pictures, name) ? [{ part, title, note: facts, body: full(pictures, name) }] : []), drawn];
    }),
  ];
}

/** One part of the house on its own page: 3D, drawing, what each size means, and what the builder checks. */
function detailPages(house: House, pictures: HousePictures, scope: 'uy' | 'interyer' | 'eksteryer'): CatalogPage[] {
  const part = PART.details;
  return details(house, scope).flatMap((d: Detail): CatalogPage[] => {
    const name = `qism-${d.id}`;
    const sheets = detailSheets(house, d);
    const [first] = sheets;
    const layered = d.layers !== undefined;
    const table = h(Table, {
      tight: true,
      columns: [
        [layered ? 'Qatlam' : 'O‘lcham', 1.25],
        ['Qiymati', 1.15],
        ['Oddiy qilib aytganda', 1.9],
        ['Manba', 0.55],
      ],
      rows: d.rows.map((r, i) => [layered ? `${i + 1}. ${r.name}` : r.name, r.value, r.plain, BASIS[r.basis]]),
    });
    // A long list of rooms does not fit beside the title.
    const where = d.note.length > 90 && h(Text, { style: { marginTop: 5, fontSize: 7.5 } }, d.note.slice(d.note.indexOf('.') + 2));
    const work = h(
      View,
      { style: { marginTop: 7 } },
      h(Heading, null, 'Usta uchun'),
      d.steps.map((words, i) =>
        h(View, { key: i, style: [s.row, { marginBottom: 2.5 }] }, h(Text, { style: { width: 12, fontWeight: 700, fontSize: 7.5 } }, String(i + 1)), h(Text, { style: { flex: 1, fontSize: 7.5 } }, words)),
      ),
    );
    const own = { part, title: d.title, note: d.note.length > 90 ? d.note.slice(0, d.note.indexOf('.')) : d.note };
    const drawing: CatalogPage = {
      part,
      title: sheets.length > 1 ? `${d.title}: reja va kesim` : `${d.title}: chizma`,
      more: true,
      note: MM,
      body: sheets.length > 1 ? two(sheets[0] as Sheet, sheets[1] as Sheet) : h(View, { style: [s.row, { gap: 14 }] }, h(View, { style: { width: 330 } }, table, where, work), h(Drawing, { sheet: first as Sheet, width: 426, height: FULL })),
    };
    if (!has(pictures, name) && sheets.length === 1) return [{ ...drawing, ...own, more: false }];
    return [
      {
        ...own,
        body: h(
          View,
          { style: [s.row, { gap: 16 }] },
          h(
            View,
            { style: { width: 470 } },
            has(pictures, name) ? h(Render, { pictures, name, width: 470, height: 311 }) : h(Drawing, { sheet: first as Sheet, width: 470, height: 311 }),
            sheets.length > 1 ? null : where,
            work,
          ),
          h(View, { style: { flex: 1 } }, table),
        ),
      },
      sheets.length > 1 ? drawing : { ...drawing, body: one(first as Sheet) },
    ];
  });
}

/** The norm for homes beside this house: every room, then heights, doors and stairs. */
function normPages(house: House): CatalogPage[] {
  const part = PART.sums;
  const many = house.floors.length > 1;
  const note = `${HOME_NORM}, turar joy obyektlarini loyihalash`;
  const verdict = (fits: boolean) => (fits ? 'Me’yorda' : 'Me’yordan kichik');
  const source = h(Text, { style: [s.muted, { marginTop: 6, fontSize: 8 }] }, `Me’yor matni: ${HOME_NORM_URL}. U ko‘p kvartirali uy va hovli uylar uchun birga yozilgan, bu yerda qulaylik o‘lchovi sifatida olindi.`);
  const checks = roomChecks(house);
  return [
    {
      part,
      title: 'Xonalar uy-joy me’yori bilan',
      note,
      body: h(
        View,
        null,
        h(Table, {
          tight: true,
          columns: [
            ['Xona', 1.7],
            ['Maydoni', 0.9, 'num'],
            ['Kamida', 0.8, 'num'],
            ['Eni', 0.8, 'num'],
            ['Kamida', 0.8, 'num'],
            ['Deraza polga nisbatan', 1.3, 'num'],
            ['Kamida', 0.7, 'num'],
            ['   Band', 1],
            ['Natija', 1],
          ],
          rows: checks.map((c) => [
            many ? `${c.name}, ${c.floor + 1}-qavat` : c.name,
            m2(c.area),
            c.leastArea ? m2(c.leastArea) : '',
            `${metres(c.width)} m`,
            c.leastWidth ? `${metres(c.leastWidth)} m` : '',
            c.light ? `1:${formatNumber(c.light, 1)}` : '',
            c.light ? '1:10' : '',
            c.clause ? `   ${c.clause}` : '',
            c.clause ? verdict(c.fits) : 'Talab yo‘q',
          ]),
        }),
        h(Text, { style: { marginTop: 10 } }, 'Deraza 1:10 degani: 10 m² polga kamida 1 m² deraza. 1:7 bo‘lsa, xona me’yordan yorug‘roq.'),
        checks.every((c) => c.fits) ? null : h(Text, { style: { marginTop: 4, color: warn } }, 'Yer kichik bo‘lgani uchun ba’zi xonalar me’yordan kichik chiqdi. Xona sonini kamaytirsangiz, qolganlari kattalashadi.'),
        source,
      ),
    },
    {
      part,
      title: 'Balandlik, eshik va zina me’yor bilan',
      note,
      body: h(
        View,
        null,
        h(Table, {
          columns: [
            ['Qoida', 2.2],
            ['Me’yor', 1.6],
            ['Bu uyda', 1.1],
            ['Nima uchun kerak', 2.2],
            ['Natija', 0.9],
          ],
          rows: homeRules(house).map((r) => [r.rule, r.norm, r.here, r.plain, verdict(r.fits)]),
        }),
        h(Text, { style: { marginTop: 10, color: warn } }, 'Hovlidagi masofalar “Hovli me’yor bilan” betida. Issiqlik, elektr yuki va yong‘in xavfsizligi bu yerda hisoblanmagan.'),
        source,
      ),
    },
  ];
}

function facadePages(house: House): CatalogPage[] {
  const part = PART.outside;
  const rows = facadeRows(house);
  const note = `${MM}, balandlik belgilari metrda`;
  const sum = (key: 'whole' | 'holes' | 'net' | 'plinth') => rows.reduce((a, r) => a + r[key], 0);
  const finish = quantities(house).find((g) => g.name === 'Tashqi pardoz');
  const look = frontLook(house);
  // Every colour once, with the places it is on.
  const places = new Map<string, string[]>();
  house.floors.forEach((_, i) => ROOF_SIDES.forEach((side) => {
    const { colour } = wallLook(house, i, side);
    places.set(colour, [...(places.get(colour) ?? []), `${house.floors.length > 1 ? `${i + 1}-qavat ` : ''}${SIDES_BY_NAME[side].toLowerCase()}`]);
  }));
  const walls = [...places].map(([code, names]): [string, string] => [names.length === house.floors.length * 4 ? '' : names.join(', '), code]);
  const colours: [string, string][] = [
    ...walls.map(([name, code]): [string, string] => [walls.length > 1 ? `Devor: ${name}` : 'Devor', code]),
    [house.input.outside?.frame ? 'Bezak' : 'Bezak va rom', look.trim],
    ...(house.input.outside?.frame ? [['Deraza romi', house.input.outside.frame] as [string, string]] : []),
    [house.roof.kind === 'flat' ? 'Tom' : `Tom, ${coverOf(house).name.toLowerCase()}`, look.roof],
    ['Sokol', look.plinth],
    ...(house.input.outside?.door ? [['Kirish eshigi', look.door] as [string, string]] : []),
  ];
  return [
    { part, title: 'Old fasad', note, body: one(frontSheet(house, 'old')) },
    { part, title: 'Orqa fasad', note, body: one(frontSheet(house, 'orqa')) },
    { part, title: 'O‘ng yon fasad', note: `${note}. Chap yon shuning ko‘zgudagi aksi`, body: one(frontSheet(house, 'ong')) },
    {
      part,
      title: 'Fasad materiali',
      note: look.finish,
      body: h(
        View,
        null,
        h(Table, {
          columns: [
            ['Tomoni', 1.4],
            ['Uzunligi', 1, 'num'],
            ['Devor yuzi', 1, 'num'],
            ['Eshik va deraza', 1.2, 'num'],
            ['Pardozlanadi', 1.1, 'num'],
            ['Sokol', 0.9, 'num'],
          ],
          rows: rows.map((r) => [r.name, `${formatNumber(r.width, 2)} m`, m2(r.whole), m2(r.holes), m2(r.net), m2(r.plinth)]),
          total: ['Jami', '', m2(sum('whole')), m2(sum('holes')), m2(sum('net')), m2(sum('plinth'))],
        }),
        h(
          View,
          { style: [s.row, { gap: 24, marginTop: 16 }] },
          h(
            View,
            { style: { flex: 1.6 } },
            h(Heading, null, 'Tashqi ishlar uchun kerak'),
            h(Table, {
              columns: [
                ['Material yoki ish', 2.4],
                ['Kerak', 1, 'num'],
                ['Olish', 1.3, 'num'],
              ],
              rows: [...(finish?.lines ?? []), ...outsideExtras(house)].map(line),
            }),
          ),
          h(
            View,
            { style: { flex: 1 } },
            h(Heading, null, 'Ranglar'),
            colours.map(([name, code]) =>
              h(
                View,
                { key: name, style: [s.row, { alignItems: 'center', gap: 8, marginBottom: 5 }] },
                h(View, { style: { width: 34, height: 20, backgroundColor: code, borderWidth: 0.5, borderColor: '#0a0a0a' } }),
                h(Text, { style: { flex: 1 } }, name),
                h(Text, { style: s.muted }, code),
              ),
            ),
            h(Text, { style: [s.muted, { fontSize: 8, marginTop: 4 }] }, 'Ekran va qog‘ozdagi rang farq qiladi. Bo‘yoqni do‘konda namunadan tanlang.'),
          ),
        ),
      ),
    },
  ];
}

const PAPERS = [
  'Tuproq tekshiruvi (geologiya) xulosasi: poydevor turi, eni va chuqurligi shundan chiqadi.',
  'Arxitektor tasdiqlagan loyiha va tuman qurilish bo‘limi ruxsati.',
  'Konstruktor hisobi: poydevor, o‘zak, belbog‘, plita, peremichka va tom.',
  'Elektr, suv, kanalizatsiya va isitish loyihasi: katalogda joylashuvi bor, hisobini muhandis qiladi. Gaz loyihasini gaz idorasi beradi.',
  'Yopiladigan ishlar dalolatnomasi: xandaq tagi, armatura, belbog‘ va gidroizolyatsiya yopilishidan oldin yoziladi.',
];

const RESULT = { mos: 'Mos', qarang: 'Muhandis ko‘radi', xato: 'Xato' } as const;
/** Every amount worked out in full, what the program checked by itself, and what only a person can confirm. */
function checkPages(house: House): CatalogPage[] {
  const part = PART.sums;
  const all = stages(house);
  const sheet = (from: number, to: number) =>
    h(
      View,
      null,
      all.slice(from, to).map((stage, i) =>
        h(
          View,
          { key: stage.id, style: { marginBottom: 6 } },
          h(Heading, null, `${from + i + 1}. ${stage.name}`),
          h(Table, {
            tight: true,
            columns: [['Nima', 1.3], ['Izohi', 2], ['Hisobi, metr va kilogrammda', 3.6], ['Natija', 0.7, 'num']],
            rows: stage.amounts.map((a) => [a.name, a.how, a.calc, `${formatNumber(a.value, a.digits)} ${a.unit}`]),
          }),
        ),
      ),
      small('1 metr armatura: Ø6 0,222 kg, Ø8 0,395 kg, Ø10 0,617 kg, Ø12 0,888 kg. × 1,1 va × 1,05: ulash va zaxira. 0,26 × 0,075: choki bilan bitta g‘isht yuzi.'),
    );
  const note = 'Istalgan qatorni kalkulyatorda qayta hisoblab ko‘ring';
  return [
    { part, title: 'Hisob daftari: yer, xandaq, poydevor', note, body: sheet(0, 3) },
    { part, title: 'Hisob daftari: devor va yopma', note, body: sheet(3, 5) },
    { part, title: 'Hisob daftari: tom', note, body: sheet(5, 6) },
    {
      part,
      title: 'Avtomatik tekshiruv',
      note: 'Katalog yuborilishidan oldin dastur o‘zi tekshirgan',
      body: h(
        View,
        null,
        h(Table, { columns: [['Nima tekshirildi', 1.4], ['Nima bilan solishtirildi', 4], ['Natija', 0.9]], rows: checkHouse(house).map((c) => [c.name, c.how, RESULT[c.result]]) }),
        h(Text, { style: { marginTop: 8, color: warn } }, 'Bu tekshiruv raqamlar va chizmalar bir-biriga mosligini ko‘rsatadi. Uyning mustahkamligini isbotlamaydi: buni konstruktor hisoblaydi.'),
      ),
    },
    {
      part,
      title: 'Muhandis tasdiqlashi shart',
      note: 'Bularsiz qurilish boshlanmaydi',
      body: h(Table, { columns: [['Nima', 1.5], ['Katalogdagi boshlang‘ich qiymat', 3.4], ['Kim tasdiqlaydi', 1.2]], rows: forEngineer(house).map((a) => [a.what, a.here, a.who]) }),
    },
  ];
}

function sumPages(house: House, scope: CatalogPart): CatalogPage[] {
  const part = PART.sums;
  const group = (name: string, about: string, rows: string[][]) =>
    h(
      View,
      { key: name, wrap: false, style: { marginBottom: 7 } },
      h(Heading, null, name),
      h(Table, {
        tight: true,
        columns: [['Material', 2.4], ['Kerak', 1, 'num'], ...(rows[0]?.length === 3 ? [['Olish', 1.3, 'num'] as Column] : [])],
        rows,
      }),
      about ? h(Text, { style: { color: muted, fontSize: 7, marginTop: 2 } }, about) : null,
    );
  const half = (children: ReactNode[]) => h(View, { style: { flex: 1 } }, children);
  const finish = quantities(house).filter((g) => (scope === 'interyer' ? g.name === 'Ichki pardoz' : scope === 'eksteryer' ? g.name === 'Tashqi pardoz' : g.name !== 'Devorlar'));
  const build = stages(house).map((x, i) => group(`${i + 1}. ${x.name}`, '', x.amounts.map((a) => [a.name, `${formatNumber(a.value, a.digits)} ${a.unit}`])));
  const finishes = finish.map((g) => group(g.name, g.about, g.lines.map(line)));
  const pages: CatalogPage[] = [];
  if (scope === 'uy')
    pages.push(
      {
        part,
        title: 'Hamma material, bosqichlar bo‘yicha',
        note: 'Narxsiz: narx do‘kondan so‘raladi',
        body: h(View, { style: [s.row, { gap: 24 }] }, half(build.slice(0, 3)), half(build.slice(3, 5))),
      },
      {
        part,
        title: 'Hamma material, tom va pardoz',
        note: 'Narxsiz: narx do‘kondan so‘raladi',
        body: h(View, { style: [s.row, { gap: 24 }] }, half(build.slice(5)), half(finishes)),
      },
      {
        part,
        title: 'Zilzila me’yori bilan solishtirish',
        note: `${NORM}, 8 ball (Qo‘qon shahri, 1-ilova)`,
        body: h(
          View,
          null,
          h(Table, {
            columns: [
              ['Qoida', 3],
              ['Me’yor', 1.9],
              ['Bu uyda', 1.7],
              ['Natija', 1.3],
            ],
            rows: rules(house).map((r) => [r.rule, r.norm, r.here, r.fits ? 'Me’yor ichida' : 'Muhandis hisoblaydi']),
          }),
          h(
            Text,
            { style: { marginTop: 8, color: warn } },
            'Bu faqat o‘lchamlarni solishtirish. Uyning mustahkamligi hisoblanmagan. Boshqa shahar yoki tumanda ball boshqacha bo‘lishi mumkin.',
          ),
          h(Text, { style: [s.muted, { marginTop: 4, fontSize: 8 }] }, `Me’yor matni: ${NORM_URL}`),
          h(View, { style: { marginTop: 14 } }, h(Heading, null, 'Qurilishdan oldin kerak bo‘ladigan hujjatlar')),
          PAPERS.map((text, i) =>
            h(View, { key: i, style: [s.row, { marginBottom: 4 }] }, h(Text, { style: { width: 16, fontWeight: 700 } }, String(i + 1)), h(Text, { style: { flex: 1 } }, text)),
          ),
        ),
      },
      ...checkPages(house),
    );
  else pages.push({ part, title: 'Hamma material', note: 'Narxsiz: narx do‘kondan so‘raladi', body: h(View, null, finishes) });
  return pages;
}

/** The key of a drawing: a line in its colour, or a sign, and what it means. */
function Key({ lines }: { lines: [ink: Ink, text: string, width?: number, dash?: boolean][] }) {
  return h(
    View,
    { style: { marginBottom: 8 } },
    lines.map(([ink, text, width = 2, dash], i) =>
      h(
        View,
        { key: i, style: [s.row, { alignItems: 'center', gap: 8, marginBottom: 3 }] },
        h(Svg, { width: 26, height: 8, viewBox: '0 0 26 8' }, h(Line, { x1: 0, y1: 4, x2: 26, y2: 4, stroke: color(ink), strokeWidth: width, ...(dash && { strokeDasharray: '5 3' }) })),
        h(Text, { style: { flex: 1, fontSize: 8.5 } }, text),
      ),
    ),
  );
}
const small = (text: string, extra = {}) => h(Text, { style: [s.muted, { fontSize: 8, marginTop: 6 }, extra] }, text);
const beside = (sheet: Sheet, width: number, right: ReactNode, height = FULL) =>
  h(View, { style: [s.row, { gap: 16 }] }, h(Drawing, { sheet, width, height }), h(View, { style: { flex: 1 } }, right));
const degrees = (x: number) => `${formatNumber(x, 0)}°`;

function lookPages(house: House, pictures: HousePictures): CatalogPage[] {
  const part = PART.look;
  const yard = makeYard(house);
  const list: [string, string, string][] = [
    ['kocha', 'Ko‘chadan ko‘rinishi', `Darvoza, ko‘cha bog‘i, yo‘lak va ariq. ${yard.fence.runs.some((x) => x.street && x.kind !== 'yoq') ? `Devor balandligi ko‘cha tomonda ${metres(yard.fence.frontHeight, 1)} m` : 'Ko‘cha tomonda devor yo‘q'}`],
    ['orqa', 'Uyning orqa tomoni', 'Bog‘ tomondan'],
    ['tepa', 'Hovli tepadan', `Butun yer: ${plotWords(house.input)}`],
    ['dam', 'Hovlida dam olish joyi', yard.sheds.filter((x) => x.kind === 'ayvoncha' || x.kind === 'so‘ri').map((x) => x.name).join(', ') || 'Bog‘ tomon'],
    ['jihoz', yard.extras.length ? 'Hovli jihozlari' : 'Mashina joyi', yard.extras.length ? 'Nomi va o‘lchami hovli rejasidan keyingi betda' : 'Mashina rasmi namuna'],
  ];
  return list.flatMap(([name, title, note]) => (has(pictures, name) ? [{ part, title, note, body: full(pictures, name, 433) }] : []));
}

function plotPages(house: House): CatalogPage[] {
  const part = PART.plot;
  const yard = makeYard(house);
  const areas = yardAreas(yard);
  const street = streetOf(house);
  const known = house.input.street !== undefined;
  const window = openingTypes(house).filter((t) => t.kind === 'window').sort((a, b) => b.width - a.width)[0];
  const septic = yard.sewage === 'septik';
  return [
    {
      part,
      title: 'Hovli rejasi',
      note: MM,
      body: beside(
        gardenSheet(house),
        420,
        h(
          View,
          null,
          h(Table, { tight: true, columns: [['№', 0.3], ['Nima', 1.6], ['O‘lchami', 1.3]], rows: plotItems(house).map((i) => [String(i.n), i.name, i.size]) }),
          h(View, { style: { marginTop: 10 } }, h(Heading, null, 'Yer qanday bo‘lingan')),
          h(Table, {
            tight: true,
            columns: [['Qismi', 1.6], ['Maydoni', 1, 'num'], ['Ulushi', 0.8, 'num']],
            rows: ([['Uy va ayvon', areas.house], ['Yo‘l va yo‘laklar', areas.paved], ...(areas.sheds ? [['Xo‘jalik binolari', areas.sheds] as const] : []), ['Ko‘kalam', areas.green]] as const).map(([n, a]) => [n, m2(a), `${formatNumber((a / areas.plot) * 100, 0)} %`]),
            total: ['Butun yer', m2(areas.plot), ''],
          }),
        ),
      ),
    },
    ...(yard.cars.length || yard.extras.length
      ? [
          {
            part,
            title: yard.extras.length ? 'Mashinalar va hovli jihozlari' : 'Mashina qayerda turadi',
            note: 'Har biri rejada o‘z o‘lchamida chizilgan',
            body: beside(
              extrasSheet(house),
              400,
              h(
                View,
                null,
                h(Table, { tight: true, columns: [['№', 0.3], ['Nima', 1.7], ['O‘lchami', 1.1], ['Izoh', 2]], rows: extraItems(house).map((i) => [String(i.n), i.name, i.size, i.about]) }),
                small('Jihozlar tayyor holda olinadi, o‘lchami odatiy qiymat. Mashina rasmi namuna, aniq markani bildirmaydi.'),
              ),
            ),
          },
        ]
      : []),
    {
      part,
      title: 'Quyosh uyga qayerdan tushadi',
      note: `${PLACE.name}, quyosh vaqti bilan`,
      body: h(
        View,
        { style: [s.row, { gap: 16 }] },
        h(
          View,
          { style: { width: 400 } },
          h(Drawing, { sheet: sunSheet(house), width: 400, height: 356 }),
          h(Key, { lines: [[INK.hot, '21-iyun: eng uzun kun', 3], ['#d98a00', '21-mart va 23-sentabr', 3], [INK.cold, '22-dekabr: eng qisqa kun', 3]] }),
          small('Doira cheti ufq, markazi tepa. Nuqta markazga qancha yaqin bo‘lsa, quyosh shuncha baland.', { marginTop: 0 }),
        ),
        h(
          View,
          { style: { flex: 1 } },
          h(Table, {
            tight: true,
            columns: [['Kun', 1.7], ['Tushda balandligi', 1.2, 'num'], ['Kun uzunligi', 1, 'num']],
            rows: sunDays().map((d) => [d.name, degrees(d.noon), `${formatNumber(d.hours, 1)} soat`]),
          }),
          window && h(View, { style: { marginTop: 10 } }, h(Heading, null, 'Janubga qaragan deraza, tush payti'), h(Drawing, { sheet: raySheet(window.sill, window.height, '', house.tall.ceiling), width: 350, height: 225 })),
          h(Text, { style: { marginTop: 4, fontSize: 8.5 } }, 'Shuning uchun janubiy deraza eng qulay: qishda xonani isitadi, yozda tik quyosh deyarli kirmaydi.'),
          h(
            Text,
            { style: { marginTop: 6, fontSize: 8.5, color: known ? muted : warn } },
            known ? `Uyning old tomoni, ya’ni ko‘cha, ${SIDE_NAME[street]}da.` : 'Ko‘cha janub tomonda deb olindi, chunki tomoni aytilmagan. Boshqa tomonda bo‘lsa, ilovada tanlang: rasm va izohlar o‘zgaradi.',
          ),
        ),
      ),
    },
    {
      part,
      title: 'Hovlidagi suv, kanalizatsiya, isitish va elektr',
      note: MM,
      body: beside(
        pipesSheet(house),
        420,
        h(
          View,
          null,
          h(Key, {
            lines: [
              [INK.cold, 'Suv: ko‘chadan uyga va bog‘ jo‘mragiga', 2],
              [INK.sewer, septic ? 'Kanalizatsiya: hammomdan septikka' : 'Kanalizatsiya: hammomdan ko‘cha tarmog‘iga', 3],
              ...(yard.pipes.some((p) => p.kind === 'isitish') ? [[INK.hot, 'Isitish: qozonxonadan uyga', 2] as [Ink, string, number]] : []),
              [INK.power, 'Elektr kabeli', 2, true],
            ],
          }),
          h(Table, { tight: true, columns: [['Quvur', 1.1], ['O‘lchami', 1.6]], rows: [...new Map(yard.pipes.map((p) => [p.name, p])).values()].map((p) => [p.name, p.size]) }),
          h(View, { style: { marginTop: 10 } }, h(Heading, null, 'Usta uchun')),
          [
            'Avval kanalizatsiya, keyin suv va isitish quvuri, oxirida kabel yotqiziladi. Hammasi yo‘lak plitkasidan oldin.',
            'Kanalizatsiya quvuri uydan pastga qiyalanadi: har 1 metrda 2 sm.',
            'Suv quvuri muzlash chuqurligidan pastda bo‘ladi. Chuqurlikni tuman suv idorasi aytadi.',
            'Xandaqni yopishdan oldin quvurni suv bilan sinang va suratga oling.',
            ...(septic ? ['Septik ikki kamerali: birinchisida quyqa cho‘kadi, ikkinchisida suv tinadi. Tuproq suvni shimishini geolog tekshiradi.'] : []),
          ].map((t, i) => h(View, { key: i, style: [s.row, { marginBottom: 3 }] }, h(Text, { style: { width: 13, fontWeight: 700, fontSize: 8.5 } }, String(i + 1)), h(Text, { style: { flex: 1, fontSize: 8.5 } }, t))),
          h(Text, { style: { marginTop: 6, fontSize: 8, color: warn } }, 'Quvur diametrlari odatiy qiymat. Muhandis suv sarfi va tuproqqa qarab tasdiqlaydi.'),
        ),
      ),
    },
    {
      part,
      title: 'Hovli uchun kerakli material va ish',
      note: 'Miqdorlar hovli rejasidan olingan',
      body: h(View, null, h(Table, { columns: [['Ish yoki material', 1.6], ['Miqdori', 1, 'num'], ['   Izoh', 2.4]], rows: yardList(yard).map((l) => [l.name, l.value, `   ${l.how}`]) }), small('Yo‘lak qatlamlari odatiy qiymat. Mashina og‘irligi va tuproqqa qarab muhandis o‘zgartirishi mumkin.')),
    },
    {
      part,
      title: 'Hovli me’yor bilan',
      note: `${YARD_NORM.name}, shaharsozlik me’yori`,
      body: h(
        View,
        null,
        h(Table, { columns: [['Qoida', 2.2], ['Me’yor', 1.8], ['Bu hovlida', 1.1], ['Band', 0.8], ['Natija', 1.1]], rows: yardRules(house, yard).map((r) => [r.rule, r.norm, r.here, r.clause, r.fits ? 'Me’yorda' : 'Yer torlik qiladi']) }),
        h(Text, { style: { marginTop: 10, color: warn } }, 'Septik masofasi uchun alohida band topilmadi: hovli hojatxonasi masofasi olindi. Qurilishdan oldin tuman qurilish bo‘limidan qizil chiziqni, ya’ni ko‘chadan nechta metr chekinishni so‘rang.'),
        small(`Me’yor matni: ${YARD_NORM.url}`),
      ),
    },
  ];
}

/** Every building of the yard: its picture, then the drawing with what it takes. Ordered alone, with two more pictures. */
function buildingPages(house: House, pictures: HousePictures, alone?: Building): CatalogPage[] {
  const part = PART.yard;
  const list = alone
    ? [{ kind: alone, ...sized(alone, house.input.yard?.things?.[alone] || undefined) }]
    : makeYard(house).sheds.flatMap((s) => (isBuilding(s.kind) ? [{ kind: s.kind, w: s.w, d: s.d }] : []));
  return list.flatMap(({ kind, w, d }): CatalogPage[] => {
    const plan = planOf(kind, w, d);
    const facts = buildingFacts(plan);
    const picture = (name: string, title: string): CatalogPage[] => (has(pictures, name) ? [{ part, title, note: facts, body: full(pictures, name, 433) }] : []);
    return [
      ...(alone ? [...picture('bino-yon', `${plan.name}: yon tomondan`), ...picture('bino-tepa', `${plan.name}: tepadan`)] : picture(`bino-${kind}`, plan.name)),
      { part, title: `${plan.name}: chizma`, note: MM, body: h(View, null, h(Drawing, { sheet: buildingSheet(plan), width: FULL * 1.6, height: 395 }), small(`${facts}. ${plan.note}.`)) },
      {
        part,
        title: `${plan.name}: material va ish`,
        note: 'Narxsiz: narx do‘kondan so‘raladi',
        body: h(
          View,
          null,
          h(Table, { columns: [['Ish yoki material', 1.6], ['Miqdori', 1, 'num'], ['   Izoh', 2.4]], rows: buildingAmounts(plan).map((l) => [l.name, l.value, `   ${l.how}`]) }),
          h(Text, { style: { marginTop: 8, color: warn } }, kind === 'hovuz' ? 'Devor va tagining qalinligi, armaturasi odatiy qiymat. Tuproq va yer osti suviga qarab muhandis hisoblaydi.' : 'Poydevor, belbog‘ va tom to‘sini odatiy qiymat. Tuproq va zilzila balliga qarab muhandis tasdiqlaydi.'),
        ),
      },
    ];
  });
}

function planPages(house: House, pictures: HousePictures): CatalogPage[] {
  const rows = roomRows(house);
  const many = house.floors.length > 1;
  const part = PART.plans;
  return [
    ...house.floors.flatMap((_, i): CatalogPage[] => {
      const own = rows.filter((r) => r.number.startsWith(String(i + 1)));
      const name = `qavat${i + 1}`;
      return [
        {
          part,
          title: many ? `${i + 1}-qavat rejasi, mebel bilan` : 'Uy rejasi, mebel bilan',
          note: MM,
          body: beside(
            planSheet(house, i),
            545,
            h(
              View,
              { style: { marginTop: 10 } },
              h(Table, { columns: [['№', 0.6], ['Xona', 1.9], ['Maydon', 1.1, 'num']], rows: own.map((r) => [r.number, r.name, m2(r.floor)]), total: ['', 'Jami', m2(own.reduce((a, r) => a + r.floor, 0))] }),
              small('E: eshik, D: deraza. Doiradagi belgilar: yuk ko‘taruvchi devor o‘qlari.', { marginTop: 10 }),
            ),
            462,
          ),
        },
        ...(has(pictures, name)
          ? [
              {
                part,
                title: many ? `${i + 1}-qavat tepadan, 3D` : 'Uyning ichi tepadan, 3D',
                note: 'Tomi va shifti olingan holda',
                body: h(View, { style: { alignItems: 'center' } }, h(Image, { src: { data: pictures.files?.[name] as Buffer, format: 'jpg' }, style: { width: WIDE, height: FULL, objectFit: 'contain' } })),
              },
            ]
          : []),
      ];
    }),
    ...house.floors.map((_, i): CatalogPage => ({
      part,
      title: many ? `Xonalar nega shunday joylashgan, ${i + 1}-qavat` : 'Xonalar nega shunday joylashgan',
      note: 'Yorug‘lik, tinchlik va qisqa quvur hisobga olingan',
      body: h(Table, {
        columns: [['№', 0.35], ['Xona', 1.1], ['Deraza qayoqqa qaraydi', 1.15], ['Quyosh', 2.4], ['Nega shu yerda', 2.4]],
        rows: placements(house).filter((p) => p.number.startsWith(String(i + 1))).map((p) => [p.number, p.name, p.sides.map((x) => SIDE_NAME[x]).join(' va ') || 'derazasiz', p.sun, p.why]),
      }),
    })),
  ];
}

function systemPages(house: House): CatalogPage[] {
  const part = PART.systems;
  const many = house.floors.length > 1;
  const on = (i: number) => (many ? `, ${i + 1}-qavat` : '');
  const heat = heatRows(house);
  const signs = socketKey();
  return [
    {
      part,
      title: 'Uy qanday isiydi: umumiy hisob',
      note: 'Taxminiy, muhandis hisoblab tasdiqlaydi',
      body: h(
        View,
        { style: [s.row, { gap: 20 }] },
        h(View, { style: { flex: 1.25 } }, h(Table, { tight: true, columns: [['Nima', 1.5], ['Qancha', 1.2], ['Izoh', 2]], rows: systemRows(house).map((r) => [r.name, r.value, r.how]) })),
        h(
          View,
          { style: { flex: 1 } },
          h(Heading, null, 'Me’yor nima deydi'),
          h(Table, { tight: true, columns: [['Qoida', 3], ['Band', 1]], rows: SYSTEM_RULES.map((r) => [r.rule, r.clause]) }),
          small(`${HOME_NORM}: ${HOME_NORM_URL}`),
          h(Text, { style: { marginTop: 8, fontSize: 8.5, color: warn } }, 'Qozon turi va gaz ulanishi gaz idorasi ruxsati bilan. Is gazi hidsiz va xavfli: qozonxonaga alohida mo‘ri, havo teshigi va is gazi datchigi qo‘yiladi.'),
        ),
      ),
    },
    ...house.floors.map((_, i): CatalogPage => ({
      part,
      title: `Isitish: radiator va quvurlar${on(i)}`,
      note: 'Radiator uzunligi millimetrda',
      body: beside(
        heatSheet(house, i),
        500,
        h(
          View,
          null,
          h(Key, { lines: [[INK.hot, 'Issiq suv boradi, Ø16', 2], [INK.cold, 'Sovigan suv qaytadi, Ø16', 2], ['ink', 'K: kollektor, har radiatorning jo‘mragi shu yerda', 5]] }),
          h(Table, {
            tight: true,
            columns: [['№', 0.5], ['Kerak', 0.9, 'num'], ['Beradi', 0.9, 'num'], ['   Radiator', 1.6]],
            rows: heat.filter((r) => r.number.startsWith(String(i + 1))).map((r) => [r.number, `${r.need} Vt`, r.give ? `${r.give} Vt` : '', `   ${r.units}`]),
          }),
          small('Quvurlar pol ichida, issiq qatlam bilan. Har radiatorga alohida juft quvur boradi: bittasi buzilsa, qolgani ishlayveradi.'),
        ),
      ),
    })),
    ...house.floors.map((_, i): CatalogPage => ({
      part,
      title: `Suv, kanalizatsiya va havo${on(i)}`,
      note: 'Quvurlarning joylashuvi',
      body: beside(
        waterSheet(house, i),
        500,
        h(
          View,
          null,
          h(Key, { lines: [[INK.cold, 'Sovuq suv, Ø20', 2], [INK.hot, 'Issiq suv, Ø20', 2], [INK.sewer, 'Kanalizatsiya: yo‘g‘oni Ø110, ingichkasi Ø50', 4], [INK.air, 'V: havo tortadigan kanal, ventilyator bilan', 3]] }),
          h(
            View,
            null,
            [
              'KT: kanalizatsiya tik quvuri, tomdan yuqoriga chiqadi. SQ: sovuq va issiq suv tik quvurlari.',
              'Pol ichidagi quvur tik quvurga qarab qiyalanadi: Ø110 uchun har metrda 2 sm, Ø50 uchun 3 sm.',
              'Unitaz tik quvurga eng yaqin turadi, faqat Ø110 bilan ulanadi.',
              'Oshxona havosi va hammom havosi alohida kanaldan chiqadi. Oynasi ochilmagan paytda ham tortib turadi.',
              'Plitka yopishtirishdan oldin suv quvurini bosim bilan sinang, suratga oling.',
            ].map((t, k) => h(View, { key: k, style: [s.row, { marginBottom: 4 }] }, h(Text, { style: { width: 13, fontWeight: 700, fontSize: 8.5 } }, String(k + 1)), h(Text, { style: { flex: 1, fontSize: 8.5 } }, t))),
          ),
        ),
      ),
    })),
    ...house.floors.map((_, i): CatalogPage => ({
      part,
      title: `Rozetka, kalit va chiroqlar${on(i)}`,
      note: 'Joylari mebelga moslangan',
      body: beside(
        electricSheet(house, i),
        500,
        h(View, null, signs, small('Rozetkalar soni me’yordan kam emas: xonada har 6 m² ga bitta, yo‘lakda har 10 m² ga bitta, oshxonada to‘rtta.'), h(Text, { style: { marginTop: 8, fontSize: 8.5, color: warn } }, 'Sim yo‘g‘onligi, avtomatlar va yerga ulashni elektrik hisoblaydi. Hammom va oshxona liniyasi himoya avtomatiga (UZO) ulanadi.')),
      ),
    })),
  ];
}

/** What each sign of the electric plan is. */
const socketKey = (without: string[] = []) =>
  (
    [
      ['rozetka', 'Rozetka, poldan 0,3 m, stol ustida 1,1 m'],
      ['nam', 'Hammom rozetkasi, IP54'],
      ['plita', 'Elektr plita, 32 A, alohida sim'],
      ['kalit', 'Chiroq kaliti, poldan 0,9 m'],
      ['chiroq', 'Shift chirog‘i'],
    ] as const
  ).filter(([kind]) => !without.includes(kind)).map(([kind, text]) =>
    h(
      View,
      { key: kind, style: [s.row, { alignItems: 'center', gap: 8, marginBottom: 5 }] },
      h(Svg, { width: 22, height: 18, viewBox: '-250 -200 500 410' }, socketSign({ x: 0, y: kind === 'chiroq' ? 0 : -150, edge: 'yuqori', kind }).map(draw)),
      h(Text, { style: { flex: 1, fontSize: 8.5 } }, text),
    ),
  );
/** One room ordered by itself. */
function onlyRoomPages(house: House, pictures: HousePictures): CatalogPage[] {
  const { floor, room, row } = roomOf(house);
  const points = roomPoints(house);
  const { work, dry } = roomDays(house);
  const range = ([a, b]: [number, number]) => (a === b ? `${a} kun` : `${a}–${b} kun`);
  const look = (name: string, title: string, note: string): CatalogPage[] => (has(pictures, name) ? [{ part: PART.room, title, note, body: full(pictures, name, 433) }] : []);
  const cm = (x: number) => `${formatNumber(x / 10, 0)} sm`;
  const walls = (from: number, letters: string) => {
    const own = points.filter((p) => p.wall && letters.includes(p.wall));
    return h(
      View,
      null,
      h(View, { style: [s.row, { gap: 10 }] }, [from, from + 1].map((i) => h(Drawing, { key: i, sheet: roomWallSheet(house, i), width: 380, height: 255 }))),
      h(
        View,
        { style: { marginTop: 8 } },
        own.length
          ? h(Table, {
              tight: true,
              columns: [['Belgi', 0.5], ['Nima', 1.7], ['Devorning chap burchagidan', 1.4, 'num'], ['Poldan', 0.8, 'num'], ['   Izoh', 2.6]],
              rows: own.map((p) => [p.mark, p.name, cm(p.along), cm(p.up), `   ${p.note}`]),
            })
          : h(Text, { style: s.muted }, 'Bu ikki devorda rozetka, kalit va radiator yo‘q.'),
        small('Devorga yuzma-yuz turib, chap burchakdan o‘lchang. Balandlik tayyor poldan. Kulrang shakllar: shu devor oldida turadigan mebel.'),
      ),
    );
  };
  const amounts = roomAmounts(house);
  const verdict = (r: { fits: boolean }) => (r.fits ? 'Joyida' : 'Yetmaydi');
  return [
    ...look('xona101', 'Eshikdan qaraganda', `${row.name}, ${row.size}`),
    ...look('xona101-orqa', 'Derazadan qaraganda', 'Deraza oldidagi mebel rasmda ko‘rsatilmagan'),
    ...(has(pictures, 'qavat1')
      ? [{ part: PART.room, title: 'Tepadan, 3D', note: 'Shifti olingan holda', body: h(View, { style: { alignItems: 'center' } }, h(Image, { src: { data: pictures.files?.qavat1 as Buffer, format: 'jpg' }, style: { width: WIDE, height: FULL, objectFit: 'contain' } })) }]
      : []),
    {
      part: PART.plan,
      title: 'Mebelli reja',
      note: MM,
      body: beside(
        planSheet(house, 0),
        430,
        h(
          View,
          null,
          h(Heading, null, 'Mebel ro‘yxati'),
          h(Table, { tight: true, columns: [['Nima', 1.5], ['Eni × chuqurligi', 1.3], ['Soni', 0.5, 'num'], ['   Rangi va turi', 2.2]], rows: pieceRows(house).map((p) => [p.name, p.size, String(p.count), `   ${p.look}`]) }),
          small('Mebelni buyurtma qilishdan oldin suvoq va pol tugagach xonani qayta o‘lchang: suvoq har devordan 1,5 sm oladi.'),
        ),
      ),
    },
    {
      part: PART.plan,
      title: 'O‘lchamli reja',
      note: MM,
      body: beside(
        roomSheet(floor, room),
        450,
        h(
          View,
          null,
          h(Table, {
            columns: [['Xona', 1.4], ['Qiymati', 1, 'num']],
            rows: [
              ['Eni × bo‘yi', row.size],
              ['Shift balandligi', `${metres(house.tall.ceiling)} m`],
              ['Pol', m2(row.floor)],
              ['Devor, eshik va derazasiz', m2(row.walls)],
              ['Havo hajmi', `${formatNumber((row.floor * house.tall.ceiling) / 1000, 0)} m³`],
              ...floor.gaps.map((g) => [KINDS[g.kind], `${g.width} × ${g.height}`]),
            ],
          }),
          h(View, { style: { marginTop: 14 } }, h(Heading, null, 'Nima deb olindi')),
          ROOM_TAKEN.map((t, i) => h(View, { key: i, style: [s.row, { marginBottom: 4 }] }, h(Text, { style: { width: 13, fontSize: 8.5 } }, '•'), h(Text, { style: { flex: 1, fontSize: 8.5 } }, t))),
        ),
      ),
    },
    { part: PART.walls, title: 'A va B devor', note: MM, body: walls(0, 'AB') },
    { part: PART.walls, title: 'V va G devor', note: MM, body: walls(2, 'VG') },
    {
      part: PART.walls,
      title: 'Rozetka, kalit va chiroq rejada',
      note: 'Joylari mebelga moslangan',
      body: beside(electricSheet(house, 0), 450, h(View, null, socketKey(['nam', ...(room.use === 'kitchen' ? [] : ['plita'])]), small('Aniq masofalar devor chizmalari ostidagi jadvalda.'), h(Text, { style: { marginTop: 8, fontSize: 8.5, color: warn } }, 'Sim yo‘g‘onligi, avtomatlar va yerga ulashni elektrik hisoblaydi.'))),
    },
    {
      part: PART.finish,
      title: 'Tanlangan pardoz va ranglar',
      note: 'Do‘konda namunani kunduzgi yorug‘da solishtiring',
      body: h(
        View,
        null,
        chosenRows(house).map((r) =>
          h(
            View,
            { key: r.what, style: [s.row, { alignItems: 'center', gap: 14, paddingVertical: 6, borderBottomWidth: 0.5, borderBottomColor: rule }] },
            h(View, { style: { width: 54, height: 30, borderRadius: 3, ...(r.color && { backgroundColor: r.color, borderWidth: 0.5, borderColor: rule }) } }),
            h(Text, { style: { width: 120, fontWeight: 700 } }, r.what),
            h(Text, { style: { width: 190 } }, r.name),
            h(Text, { style: [s.muted, { flex: 1 }] }, r.about),
          ),
        ),
        small('Rang bosma va ekranda biroz o‘zgaradi. Bo‘yoqni devorga 50 × 50 sm surtib, quriganidan keyin tanlang.'),
      ),
    },
    {
      part: PART.finish,
      title: 'Kerakli material',
      note: 'Narxsiz: narx do‘kondan so‘raladi',
      body: h(Table, {
        columns: [['Nima', 2], ['Kerak', 0.8, 'num'], ['Olish', 1.1, 'num'], ['   Hisobi', 2.6]],
        rows: amounts.map((l) => [...line(l), `   ${l.how}`]),
      }),
    },
    ...detailPages(house, pictures, 'interyer'),
    {
      part: PART.work,
      title: 'Ish tartibi',
      note: `Ish ${range(work)}, styajka va pol qurishi yana ${dry} kun. Chamalab olingan`,
      body: h(
        View,
        null,
        h(Table, {
          tight: true,
          columns: [['№', 0.25], ['Ish', 1.3], ['Vaqti', 0.9], ['Nima qilinadi', 2.8], ['Qabul qilishda tekshiring', 3]],
          rows: roomStages(house).map((x, i) => [String(i + 1), x.name, `${range(x.days)}${x.dry ? `, qurishi ${x.dry} kun` : ''}`, x.what, x.check]),
        }),
        small('Kunlar bitta xona va 2 ta usta uchun chamalangan. Styajka 28 kun quriydi, shu vaqtda suvoq va shpaklyovka qilinadi. Eski styajka qolsa, muddat ancha qisqaradi.'),
      ),
    },
    {
      part: PART.work,
      title: 'Me’yor va avtomatik tekshiruv',
      note: ROOM_NORM,
      body: h(
        View,
        null,
        h(Table, { tight: true, columns: [['Qoida', 2.2], ['Kerak', 1.8], ['Bu xonada', 1.1], ['Nima uchun', 2.2], ['Natija', 0.7]], rows: roomRules(house).map((r) => [r.rule, r.norm, r.here, r.plain, verdict(r)]) }),
        h(View, { style: { marginTop: 14 } }, h(Heading, null, 'Dastur katalogni yuborishdan oldin o‘zi tekshirgan')),
        h(Table, { tight: true, columns: [['Nima tekshirildi', 1.4], ['Nima bilan solishtirildi', 4], ['Natija', 0.9]], rows: checkHouse(house).map((c) => [c.name, c.how, c.result === 'qarang' ? 'Qarang' : RESULT[c.result]]) }),
        small(`Me’yor matni: ${HOME_NORM_URL}`),
        h(Text, { style: { marginTop: 8, color: warn } }, 'Tekshiruv raqamlar va chizmalar bir-biriga mosligini ko‘rsatadi. Devorning mustahkamligi va elektr yuki hisoblanmagan.'),
      ),
    },
  ];
}

function catalogPages(house: House, pictures: HousePictures, scope: CatalogPart): CatalogPage[] {
  const section: CatalogPage = { part: PART.outside, title: 'Uy kesimi', note: `${MM}, balandlik belgilari metrda`, body: one(sectionSheet(house)) };
  const legend = (part: string): CatalogPage => ({ part, title: 'Chizma qanday o‘qiladi', note: 'Qalin yozuv: hamma uchun, kulrang: usta tilida', body: one(legendSheet()) });
  if (isBuilding(scope)) return buildingPages(house, pictures, scope);
  if (scope === 'hovli') return [...lookPages(house, pictures), legend(PART.plot), ...plotPages(house), ...buildingPages(house, pictures)];
  if (scope === 'xona') return onlyRoomPages(house, pictures);
  const close = detailPages(house, pictures, scope);
  if (scope === 'interyer') return [legend(PART.plans), ...planPages(house, pictures), ...roomPages(house, pictures), ...close, ...normPages(house), ...sumPages(house, scope)];
  if (scope === 'eksteryer')
    return [
      ...lookPages(house, pictures),
      legend(PART.plot),
      ...plotPages(house),
      ...buildingPages(house, pictures),
      ...facadePages(house),
      section,
      { part: PART.outside, title: 'Tom rejasi', note: MM, body: one(roofSheet(house)) },
      ...close,
      ...sumPages(house, scope),
    ];
  return [
    ...lookPages(house, pictures),
    legend(PART.plot),
    ...plotPages(house),
    ...buildingPages(house, pictures),
    ...planPages(house, pictures),
    ...roomPages(house, pictures),
    ...systemPages(house),
    ...facadePages(house),
    section,
    ...close,
    ...stagePages(house, pictures),
    ...sitePages(house, pictures),
    ...normPages(house),
    ...sumPages(house, scope),
  ];
}

const TITLES: Record<CatalogPart, string> = { uy: 'Uyingiz loyihasi, 0 dan tomgacha', interyer: 'Interyer loyihasi', eksteryer: 'Eksteryer loyihasi', hovli: 'Hovli loyihasi', garaj: 'Garaj loyihasi', oshxona: 'Yozgi oshxona loyihasi', molxona: 'Molxona loyihasi', tovuqxona: 'Tovuqxona loyihasi', tandir: 'Tandir joyi loyihasi', hovuz: 'Hovuz loyihasi', xona: 'Xona loyihasi' };
const titleOf = (house: House, scope: CatalogPart) => (scope === 'xona' ? `${roomOf(house).room.name} loyihasi` : TITLES[scope]);

function Contents({ pages, scope, ready }: { pages: CatalogPage[]; scope: CatalogPart; ready: boolean }) {
  const names = [...new Set(pages.map((p) => p.part))];
  const entries = names.flatMap((name, i): { text: string; page?: number }[] => [
    { text: `${i + 1}-qism. ${name}` },
    ...pages.flatMap((p, k) => (p.part === name && !p.more ? [{ text: p.title, page: k + 3 }] : [])),
  ]);
  const columns = entries.length > 84 ? 4 : entries.length > 56 ? 3 : 2;
  const perColumn = Math.max(26, Math.ceil(entries.length / columns));
  const column = (list: typeof entries, key: number) =>
    h(
      View,
      { key, style: { flex: 1 } },
      list.map(({ text, page }, i) =>
        page
          ? h(
              Link,
              { key: i, src: `#bet${page}`, style: { textDecoration: 'none', color: '#0a0a0a' } },
              h(
                View,
                { style: [s.cellRow, { paddingVertical: 1.2, paddingLeft: 10, fontSize: columns > 3 ? 6.6 : columns > 2 ? 7.2 : 8, width: columns > 3 ? 180 : columns > 2 ? 240 : 350 }] },
                h(Text, { style: { flex: 1 } }, text),
                h(Text, { style: { width: 26, textAlign: 'right' } }, String(page)),
              ),
            )
          : h(Text, { key: i, style: { fontWeight: 700, fontSize: columns > 3 ? 8 : 9.5, marginTop: i ? 5 : 0 } }, text),
      ),
    );
  return h(
    View,
    null,
    h(View, { style: [s.row, { gap: columns > 3 ? 16 : columns > 2 ? 20 : 40 }] }, Array.from({ length: columns }, (_, i) => column(entries.slice(i * perColumn, (i + 1) * perColumn), i))),
    scope === 'uy' &&
      h(
        View,
        { style: { marginTop: 8, borderTopWidth: 0.5, borderTopColor: rule, paddingTop: 5 } },
        h(
          Text,
          { style: { fontSize: 7.5 } },
          h(Text, { style: { fontWeight: 700 } }, 'Raqamlar manbasi.  '),
          (['aniq', 'meyor', 'odatiy'] as const).map((b) => `${BASIS[b]}: ${BASIS_NAMES[b]}`).join('.  '),
        ),
      ),
    ready && h(Text, { style: { fontSize: 6.8, marginTop: 6, color: muted } }, 'Tayyor mebel modellari: Amazon Berkeley Objects (Amazon.com), CC BY 4.0, creativecommons.org/licenses/by/4.0. Rasm uchun moslashtirilgan.'),
  );
}

/** The first page: the finished house over the whole sheet and six numbers. */
function Cover({ house, pictures, scope }: { house: House; pictures: HousePictures; scope: CatalogPart }) {
  const { ceiling } = house.tall;
  const { input } = house;
  const areas = houseAreas(house);
  const only = isBuilding(scope) ? planOf(scope, ...(Object.values(sized(scope, input.yard?.things?.[scope] || undefined)) as [number, number])) : null;
  const name = scope === 'xona' ? 'xona101' : scope === 'interyer' ? 'xona105' : only ? 'bino' : scope === 'hovli' ? 'tepa' : 'muqova';
  const src = pictures.files?.[name] ?? pictures.files?.muqova ?? pictures.files?.qavat1;
  const alone = scope === 'xona' ? roomOf(house) : null;
  const yard = makeYard(house);
  const facts: [string, string][] = alone ? [
    [`${metres(alone.room.w)} × ${metres(alone.room.d)} m`, 'Eni va bo‘yi'],
    [m2(alone.row.floor), 'Pol'],
    [`${metres(ceiling)} m`, 'Shift balandligi'],
    [String(alone.floor.items.filter((t) => t.type !== 'rug').length), 'Mebel va jihoz'],
    [`${roomDays(house).work.join('–')} kun`, 'Ish vaqti, qurishidan tashqari'],
  ] : only ? [[`${metres(only.w, 1)} × ${metres(only.d, 1)} m`, 'Tashqi o‘lchami'], [`${metres(only.h, 1)} m`, only.kind === 'hovuz' ? 'Chuqurligi' : 'Balandligi'], [m2((only.w * only.d) / 1e6), 'Egallagan joyi']] : scope === 'hovli' ? [[`${formatNumber(plotSotix(input), 1)} sotix`, `Yer, ${plotWords(input)}`], [m2(yardAreas(yard).green), 'Ko‘kalam'], [m2(yardAreas(yard).paved), 'Yo‘l va yo‘laklar'], [String(yard.sheds.filter((x) => x.kind !== 'so‘ri').length), 'Hovlidagi bino va soyabon'], [String(yard.trees.filter((x) => x.kind !== 'atirgul').length), 'Daraxt']] : [
    [`${formatNumber(plotSotix(input), 1)} sotix`, `Yer, ${plotWords(input)}`],
    [m2(areas.living), 'Xonalar maydoni'],
    [`${metres(house.outerW, 1)} × ${metres(house.outerD, 1)} m`, 'Uy tashqi o‘lchami'],
    [String(house.floors.length), 'Qavat'],
    [String(bedroomCount(input)), 'Yotoqxona'],
    [`${metres(ceiling, 1)} m`, 'Shift balandligi'],
  ];
  return h(
    Page,
    { size: 'A4', orientation: 'landscape', style: { fontFamily: 'Noto Sans', backgroundColor: '#ffffff' } },
    src
      ? h(Image, { src: { data: src, format: 'jpg' }, style: { position: 'absolute', left: 0, top: 0, width: 841, height: 594, objectFit: 'cover' } })
      : h(View, { style: { position: 'absolute', left: 60, top: 110 } }, h(Drawing, { sheet: alone ? roomSheet(alone.floor, alone.room) : only ? buildingSheet(only) : scope === 'hovli' ? gardenSheet(house) : frontSheet(house, 'old'), width: 722, height: 340 })),
    h(
      View,
      { style: { position: 'absolute', left: 0, top: 0, right: 0, paddingHorizontal: 36, paddingVertical: 18, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#ffffff' } },
      h(Text, { style: { fontSize: 20, fontWeight: 700 } }, titleOf(house, scope)),
      h(Text, { style: { fontSize: 9 } }, `AI HOME  ·  ${alone ? styleOf(input).name : (FRONTS.find((f) => f.id === input.front)?.name ?? '')}  ·  ${formatDate(new Date().toISOString())}`),
    ),
    h(
      View,
      { style: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: ACCENT, color: '#ffffff', paddingHorizontal: 36, paddingTop: 14, paddingBottom: 10 } },
      h(
        View,
        { style: { flexDirection: 'row', gap: 14 } },
        facts.map(([value, what]) => h(View, { key: what, style: { flex: 1 } }, h(Text, { style: { fontSize: 14, fontWeight: 700 } }, value), h(Text, { style: { fontSize: 7.5, marginTop: 2, color: '#cfcfcf' } }, what))),
      ),
      h(Text, { style: { fontSize: 6.8, marginTop: 9, color: '#cfcfcf' } }, alone ? 'Eskiz loyiha: usta bilan gaplashish va material olish uchun. Buyurtmadan oldin xonani joyida qayta o‘lchang.' : `Eskiz loyiha: arxitektor bilan gaplashish va xarajatni chamalash uchun. ${FOR_ENGINEER}`),
    ),
  );
}

function Album({ house, pictures, scope }: { house: House; pictures: HousePictures; scope: CatalogPart }) {
  const pages = catalogPages(house, pictures, scope);
  return h(
    Document,
    { title: 'Uy loyihasi katalogi', author: 'AI HOME', language: 'uz' },
    h(Cover, { house, pictures, scope }),
    h(Sheets, { title: 'Mundarija', note: `${pages.length + 2} bet. Nomini bossangiz, o‘sha bet ochiladi` }, h(Contents, { pages, scope, ready: house.floors.some((f) => f.items.some((t) => t.ready)) })),
    pages.map((p, i) => h(Sheets, { key: i, id: `bet${i + 3}`, title: p.title, ...(p.note && { note: p.note }) }, p.body)),
  );
}

/** Pages the catalog must have: one for each entry of the contents. */
export const catalogLength = (house: House, pictures: HousePictures = {}, scope: CatalogPart = 'uy'): number =>
  catalogPages(house, pictures, scope).length + 2;

/** Numbers that do not agree with one another must not reach a customer. */
export class CatalogMistake extends Error {
  readonly code = 'catalog_mistake';
}
export async function renderHousePdf(house: House, pictures: HousePictures = {}, scope: CatalogPart = 'uy'): Promise<Buffer> {
  const wrong = mistakes(house);
  if (wrong.length) throw new CatalogMistake(wrong.join(' | '));
  // A picture that cannot be read must not cost the customer the catalog.
  return renderToBuffer(Album({ house, pictures, scope })).catch((error: unknown) => {
    console.error('House PDF picture failed:', error instanceof Error ? error.message.slice(0, 200) : 'unknown');
    return renderToBuffer(Album({ house, pictures: {}, scope }));
  });
}
