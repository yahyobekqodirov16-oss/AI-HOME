/**
 * The catalog of a whole house, arranged like the album of an architectural project: general view, plot, plans, 3D,
 * facades, section, then the tables. Every picture is a drawing or a 3D view of the same house, so all numbers agree.
 */
import { Circle, Document, Image, Line, Page, Path, Polygon, Svg, Text, View, renderToBuffer } from '@react-pdf/renderer';
import { createElement as h, type ReactNode } from 'react';
import {
  frontSheet,
  metres,
  openingTypes,
  planSheet,
  plotSheet,
  sectionSheet,
  sizeText,
  type Ink,
  type Sheet,
  type Shape,
} from '../../shared/drawing.js';
import { formatDate, formatNumber } from '../../shared/format.js';
import { FOR_ENGINEER, houseAreas, quantities, roomRows } from '../../shared/house-lists.js';
import { CEILING, FRONTS, plotSotix, type House } from '../../shared/house-maker.js';
import { muted, rule, s, warn } from './look.js';

/** Pictures made by the phone: the outside, then the inside of every storey. */
export interface HousePictures {
  outside?: string | undefined;
  inside?: string[] | undefined;
}

const INKS: Partial<Record<Ink, string>> = {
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
        ...(shape.dash && { strokeDasharray: '90 60' }),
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
function Table({ columns, rows, total }: { columns: Column[]; rows: string[][]; total?: string[] }) {
  const cells = (row: string[], bold = false) =>
    row.map((text, i) =>
      h(
        Text,
        {
          key: i,
          style: [{ flex: columns[i]?.[1] ?? 1, paddingRight: 6 }, columns[i]?.[2] ? s.num : {}, bold ? { fontWeight: 700 } : {}],
        },
        text,
      ),
    );
  return h(
    View,
    null,
    h(View, { style: s.head }, cells(columns.map(([title]) => title))),
    rows.map((row, i) => h(View, { key: i, style: s.cellRow, wrap: false }, cells(row))),
    total && h(View, { style: s.cellRow }, cells(total, true)),
  );
}

const WIDE = 770;
const Sheets = ({ title, note, children }: { title: string; note?: string; children?: ReactNode }) =>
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
      { style: [s.row, { justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 8 }] },
      h(Text, { style: { fontSize: 16, fontWeight: 700 } }, title),
      note && h(Text, { style: s.muted }, note),
    ),
    h(View, { style: s.body }, children),
  );

const KINDS = { entry: 'Kirish eshigi', door: 'Ichki eshik', window: 'Deraza' } as const;
const m2 = (x: number) => `${formatNumber(x, 1)} m²`;

function Album({ house, pictures }: { house: House; pictures: HousePictures }) {
  const { input } = house;
  const areas = houseAreas(house);
  const rows = roomRows(house);
  const types = openingTypes(house);
  const front = FRONTS.find((f) => f.id === input.front)?.name ?? '';
  const many = house.floors.length > 1;
  const facts: [string, string][] = [
    [
      'Yer',
      `${formatNumber(input.plotLength, 1)} × ${formatNumber(input.plotWidth, 1)} m, ${formatNumber(plotSotix(input), 1)} sotix`,
    ],
    ['Uy tashqi o‘lchami', sizeText(house.outerW, house.outerD)],
    ['Qavatlar', `${house.floors.length}, shift balandligi ${metres(CEILING)} m`],
    ['Yotoqxonalar', String(input.bedrooms)],
    ['Xonalar maydoni', m2(areas.living)],
    ['Uy egallagan joy', m2(areas.built)],
    ['Tashqi ko‘rinishi', front],
  ];
  const mm = 'Zanjirdagi o‘lchamlar millimetrda';
  const outside = pictures.outside
    ? h(Image, { src: pictures.outside, style: { width: 480, height: 272, objectFit: 'cover' } })
    : h(Drawing, { sheet: frontSheet(house, 'old'), width: 480, height: 330 });
  return h(
    Document,
    { title: 'Uy loyihasi katalogi', author: 'AI HOME', language: 'uz' },
    h(
      Sheets,
      { title: 'Umumiy ko‘rinish', note: formatDate(new Date().toISOString()) },
      h(Text, { style: [s.title, { fontSize: 26, marginBottom: 12 }] }, 'Uyingiz loyihasi'),
      h(
        View,
        { style: [s.row, { gap: 24 }] },
        outside,
        h(
          View,
          { style: { flex: 1 } },
          facts.map(([k, v]) =>
            h(
              View,
              { key: k, style: [s.cellRow, { paddingVertical: 5 }] },
              h(Text, { style: [s.muted, { flex: 1 }] }, k),
              h(Text, { style: { flex: 1.25, fontWeight: 700 } }, v),
            ),
          ),
        ),
      ),
      h(
        Text,
        { style: { marginTop: 14 } },
        'Bu katalogdagi hamma chizma, 3D ko‘rinish, jadval va miqdorlar bitta uy modelidan olingan, shuning uchun raqamlari bir xil.',
      ),
      h(
        Text,
        { style: { marginTop: 6, color: warn } },
        'Bu eskiz: arxitektor bilan gaplashish va xarajatni chamalash uchun. ',
        FOR_ENGINEER,
      ),
    ),
    h(
      Sheets,
      { title: 'Yer va uy joylashuvi', note: mm },
      h(
        View,
        { style: [s.row, { gap: 24 }] },
        h(Drawing, { sheet: plotSheet(house), width: 430, height: 450 }),
        h(
          View,
          { style: { flex: 1, marginTop: 20 } },
          h(Table, {
            columns: [
              ['Ko‘rsatkich', 1.4],
              ['Miqdori', 1, 'num'],
            ],
            rows: [
              ['Yer maydoni', m2(input.plotLength * input.plotWidth)],
              ['Uy egallagan joy', m2(areas.built)],
              ...(house.porch ? [['Ayvon', m2((house.outerW * house.porch) / 1e6)]] : []),
              ['Hovliga qoladi', m2(input.plotLength * input.plotWidth - areas.built - (house.outerW * house.porch) / 1e6)],
            ],
          }),
          h(
            Text,
            { style: { marginTop: 12, color: warn } },
            'Uydan qo‘shni yerga va ko‘chagacha masofani tuman qurilish bo‘limidan aniqlang. Chizmada kamida 1 m qoldirilgan, bu rasmiy me’yor emas.',
          ),
        ),
      ),
    ),
    house.floors.map((_, i) => {
      const own = rows.filter((r) => r.number.startsWith(String(i + 1)));
      return h(
        Sheets,
        { key: `reja${i}`, title: many ? `${i + 1}-qavat rejasi` : 'Uy rejasi', note: mm },
        h(
          View,
          { style: [s.row, { gap: 16 }] },
          h(Drawing, { sheet: planSheet(house, i), width: 545, height: 462 }),
          h(
            View,
            { style: { flex: 1, marginTop: 10 } },
            h(Table, {
              columns: [
                ['№', 0.6],
                ['Xona', 1.9],
                ['Maydon', 1.1, 'num'],
              ],
              rows: own.map((r) => [r.number, r.name, m2(r.floor)]),
              total: ['', 'Jami', m2(own.reduce((a, r) => a + r.floor, 0))],
            }),
            h(
              Text,
              { style: [s.muted, { marginTop: 10, fontSize: 8 }] },
              'E: eshik, D: deraza. O‘lchamlari “Eshik va derazalar” jadvalida. Doiradagi belgilar: yuk ko‘taruvchi devor o‘qlari.',
            ),
          ),
        ),
      );
    }),
    house.floors.flatMap((_, i) => {
      const src = pictures.inside?.[i];
      return src
        ? [
            h(
              Sheets,
              {
                key: `3d${i}`,
                title: many ? `${i + 1}-qavat, 3D ko‘rinish` : 'Uyning ichi, 3D ko‘rinish',
                note: 'Xona o‘lchamlari metrda',
              },
              h(Image, { src, style: { width: WIDE, height: 440, objectFit: 'contain' } }),
              h(Text, { style: [s.muted, { fontSize: 8 }] }, 'Mebel shakli namuna, o‘lchami va joyi rejadagidek.'),
            ),
          ]
        : [];
    }),
    h(
      Sheets,
      { title: 'Old fasad', note: `${mm}, balandlik belgilari metrda` },
      h(Drawing, { sheet: frontSheet(house, 'old'), width: WIDE, height: 455 }),
    ),
    h(
      Sheets,
      { title: 'Orqa va yon fasad', note: `${mm}, balandlik belgilari metrda` },
      h(
        View,
        { style: [s.row, { gap: 10 }] },
        h(Drawing, { sheet: frontSheet(house, 'orqa'), width: 380, height: 440 }),
        h(Drawing, { sheet: frontSheet(house, 'ong'), width: 380, height: 440 }),
      ),
    ),
    h(
      Sheets,
      { title: 'Kesim', note: `${mm}, balandlik belgilari metrda` },
      h(Drawing, { sheet: sectionSheet(house), width: WIDE, height: 430 }),
      h(Text, { style: s.muted }, 'Poydevor chuqurligi ko‘rsatilmagan: uni tuproqqa qarab muhandis belgilaydi.'),
    ),
    h(
      Sheets,
      { title: 'Xonalar va pardoz' },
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
      h(Text, { style: [s.muted, { marginTop: 8 }] }, 'Devor maydonidan eshik va deraza ayirilgan.'),
    ),
    h(
      Sheets,
      { title: 'Eshik va derazalar' },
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
        rows: types.map((t) => [
          t.mark,
          KINDS[t.kind],
          `${t.width} mm`,
          `${t.height} mm`,
          `${t.sill} mm`,
          `${t.count} dona`,
          m2((t.width * t.height * t.count) / 1e6),
        ]),
      }),
      h(
        Text,
        { style: { marginTop: 8, color: warn } },
        'Bular devordagi teshik o‘lchami. Rom va eshikni buyurtma berishdan oldin teshikni joyida o‘lchating.',
      ),
    ),
    h(
      Sheets,
      { title: 'Material miqdori', note: 'Narxsiz: narx do‘kondan so‘raladi' },
      quantities(house).map((group) =>
        h(
          View,
          { key: group.name, wrap: false, style: { marginBottom: 8 } },
          h(Text, { style: [s.h2, { marginTop: 4 }] }, group.name),
          h(Table, {
            columns: [
              ['Material', 3],
              ['Kerak', 1, 'num'],
              ['Olish', 1.4, 'num'],
            ],
            rows: group.lines.map((l) => [l.name, `${formatNumber(l.value, l.digits)} ${l.unit}`, l.packs]),
          }),
          h(Text, { style: { color: muted, fontSize: 8, marginTop: 3 } }, group.about),
        ),
      ),
      h(Text, { style: { color: warn, marginTop: 4 } }, FOR_ENGINEER),
    ),
  );
}

export async function renderHousePdf(house: House, pictures: HousePictures = {}): Promise<Buffer> {
  // The pictures come from the phone. One that cannot be read must not cost the customer the catalog.
  return renderToBuffer(Album({ house, pictures })).catch((error: unknown) => {
    console.error('House PDF picture failed:', error instanceof Error ? error.message.slice(0, 200) : 'unknown');
    return renderToBuffer(Album({ house, pictures: {} }));
  });
}
