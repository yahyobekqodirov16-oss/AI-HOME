/**
 * The catalog of a house: a table of contents, the design, then the building stage by stage from the ground to the roof,
 * every room and every side of the house. Each picture is a drawing or a 3D view of the same house, so all numbers agree.
 */
import { Circle, Document, Image, Line, Link, Page, Path, Polygon, Svg, Text, View, renderToBuffer } from '@react-pdf/renderer';
import { createElement as h, type ReactNode } from 'react';
import {
  FRONT_LOOK,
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
import { CEILING, FRONTS, plotSotix, type House, type HouseFloor } from '../../shared/house-maker.js';
import { BASIS_NAMES, NORM, NORM_URL, cores, lintels, rules, stages, type Basis, type Stage } from '../../shared/house-stages.js';
import {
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
import type { StagePicture } from '../../shared/stage-pictures.js';
import { detailSheets, legendSheet } from '../../shared/detail-drawings.js';
import { details, type Detail } from '../../shared/house-details.js';
import { HOME_NORM, HOME_NORM_URL, homeRules, roomChecks } from '../../shared/house-norms.js';
import { muted, rule, s, warn } from './look.js';

/** Pictures made by the phone: the outside, the inside of every storey, the building stages and the rooms by number. */
export interface HousePictures {
  outside?: string | undefined;
  inside?: string[] | undefined;
  stages?: Partial<Record<StagePicture, string>> | undefined;
  rooms?: Record<string, string> | undefined;
  /** Windows, doors, stairs and floors one by one. */
  details?: Record<string, string> | undefined;
}
export type CatalogPart = 'uy' | 'interyer' | 'eksteryer';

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
          style: [{ flex: columns[i]?.[1] ?? 1, paddingRight: 6 }, columns[i]?.[2] ? s.num : {}, bold ? { fontWeight: 700 } : {}],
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
const picture = (src: string, width: number, height: number) => h(Image, { src, style: { width, height, objectFit: 'cover' } });
const Heading = ({ children }: { children?: ReactNode }) => h(Text, { style: { fontSize: 10, fontWeight: 700, marginBottom: 3 } }, children);

interface CatalogPage {
  part: string;
  title: string;
  note?: string;
  body: ReactNode;
}
const PART = {
  design: 'Loyiha',
  build: 'Qurilish, bosqichma-bosqich',
  inside: 'Interyer, xonama-xona',
  outside: 'Eksteryer',
  details: 'Har bir qism yaqindan',
  norms: 'Qonun-qoida bilan solishtirish',
  sums: 'Jamlanma',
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
function StageStart({ stage, pictures }: { stage: Stage; pictures: HousePictures }) {
  const src = pictures.stages?.[PICTURE_OF[stage.id]];
  return h(
    View,
    null,
    h(
      View,
      { style: [s.row, { gap: 14 }] },
      h(
        View,
        { style: { width: 368 } },
        src
          ? picture(src, 368, 212)
          : h(Text, { style: s.muted }, 'Bu telefonda 3D rasm chiqmadi, keyingi betdagi chizmalar to‘liq.'),
      ),
      h(
        View,
        { style: { flex: 1 } },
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
    yer: [{ title: 'Yer rejasi va belgilash', note: MM, body: two(plotSheet(house), pegSheet(house)) }],
    qazish: [{ title: 'Xandaq rejasi', note: MM, body: one(trenchSheet(house)) }],
    poydevor: [
      { title: 'Poydevor rejasi', note: MM, body: one(foundationSheet(house)) },
      { title: 'Poydevor kesimi', note: MM, body: one(foundationDetail(house)) },
    ],
    devor: [
      ...(pictures.stages?.devor2
        ? [{ title: '2-qavat devorlari, 3D', note: 'O‘lchamlar rasmda yozilgan', body: picture(pictures.stages.devor2, WIDE, Math.round((WIDE * 760) / 1320)) }]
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
  return stages(house).flatMap((stage, i) => [
    { part, title: `${i + 1}-bosqich. ${stage.name}`, note: '3D, o‘lchamlar va miqdor', body: h(StageStart, { stage, pictures }) },
    ...drawings[stage.id].map((page) => ({ part, ...page })),
  ]);
}

function roomPages(house: House, pictures: HousePictures): CatalogPage[] {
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
    ...rows.map((row): CatalogPage => {
      const floor = house.floors[Number(row.number[0]) - 1] as HouseFloor;
      const room = floor.rooms.find((r) => r.id === row.id) as HouseFloor['rooms'][number];
      const walls = roomWalls(house, floor, room);
      const src = pictures.rooms?.[row.number];
      const long = room.w > 7000;
      const wet = row.wallFinish === 'Plitka';
      const plan = (height: number, width: number) => h(Drawing, { sheet: roomSheet(floor, room), width, height });
      const wall = (i: number, width: number, height: number) => {
        const own = walls[i];
        return own && h(Drawing, { sheet: wallSheet(own, wet), width, height });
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
      return {
        part,
        title: `${row.number}. ${row.name}`,
        note: `${row.size}, pol ${m2(row.floor)}, devor ${m2(row.walls)}, shift ${metres(CEILING)} m`,
        body: long
          ? h(
              View,
              null,
              plan(135, WIDE),
              h(View, { style: [s.row, { gap: 10, marginTop: 4 }] }, wall(0, 380, 120), wall(2, 380, 120)),
              h(
                View,
                { style: [s.row, { gap: 14, marginTop: 8, alignItems: 'flex-start' }] },
                wall(1, 130, 150),
                wall(3, 130, 150),
                src && picture(src, 230, 150),
                h(View, { style: { flex: 1 } }, table),
              ),
            )
          : h(
              View,
              { style: [s.row, { gap: 14 }] },
              h(
                View,
                { style: { width: 330 } },
                src ? picture(src, 330, 189) : null,
                h(View, { style: { marginTop: 6 } }, plan(src ? 252 : 400, 330)),
              ),
              h(
                View,
                { style: { flex: 1 } },
                h(View, { style: [s.row, { gap: 8 }] }, wall(0, 205, 150), wall(1, 205, 150)),
                h(View, { style: [s.row, { gap: 8, marginTop: 4 }] }, wall(2, 205, 150), wall(3, 205, 150)),
                h(View, { style: { marginTop: 8 } }, table),
              ),
            ),
      };
    }),
  ];
}

/** One part of the house on its own page: 3D, drawing, what each size means, and what the builder checks. */
function detailPages(house: House, pictures: HousePictures, scope: CatalogPart): CatalogPage[] {
  const part = PART.details;
  return details(house, scope).flatMap((d: Detail): CatalogPage[] => {
    const src = pictures.details?.[d.id];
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
    if (sheets.length > 1)
      return [
        {
          ...own,
          body: h(
            View,
            { style: [s.row, { gap: 16 }] },
            src ? picture(src, 430, 229) : h(Drawing, { sheet: first as Sheet, width: 430, height: FULL }),
            h(View, { style: { flex: 1 } }, table, work),
          ),
        },
        { part, title: `${d.title}: reja va kesim`, note: MM, body: two(sheets[0] as Sheet, sheets[1] as Sheet) },
      ];
    return [
      {
        ...own,
        body: h(
          View,
          { style: [s.row, { gap: 14 }] },
          h(View, { style: { width: 366 } }, src ? picture(src, 366, d.kind === 'window' || where ? 172 : 195) : null, h(View, { style: { marginTop: src ? 7 : 0 } }, table), where, work),
          h(Drawing, { sheet: first as Sheet, width: 390, height: FULL }),
        ),
      },
    ];
  });
}

/** The norm for homes beside this house: every room, then heights, doors and stairs. */
function normPages(house: House): CatalogPage[] {
  const part = PART.norms;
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
        h(Text, { style: { marginTop: 10, color: warn } }, 'Uyning qo‘shni chegarasi va ko‘chadan masofasini tuman qurilish bo‘limi belgilaydi, issiqlik, elektr va yong‘in xavfsizligi bu yerda tekshirilmagan.'),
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
  const look = FRONT_LOOK[house.input.front];
  const colours: [string, string][] = [
    ['Devor', look.wall],
    ['Bezak va rom', look.trim],
    ['Tom', look.roof],
    ['Sokol', look.plinth],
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
  'Elektr, suv, kanalizatsiya, isitish va gaz loyihasi: bu katalogda hali yo‘q.',
  'Yopiladigan ishlar dalolatnomasi: xandaq tagi, armatura, belbog‘ va gidroizolyatsiya yopilishidan oldin yoziladi.',
];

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
    );
  else pages.push({ part, title: 'Hamma material', note: 'Narxsiz: narx do‘kondan so‘raladi', body: h(View, null, finishes) });
  return pages;
}

function catalogPages(house: House, pictures: HousePictures, scope: CatalogPart): CatalogPage[] {
  const rows = roomRows(house);
  const many = house.floors.length > 1;
  const part = PART.design;
  const plans = house.floors.map((_, i): CatalogPage => {
    const own = rows.filter((r) => r.number.startsWith(String(i + 1)));
    return {
      part,
      title: many ? `${i + 1}-qavat rejasi` : 'Uy rejasi',
      note: MM,
      body: h(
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
            'E: eshik, D: deraza. Doiradagi belgilar: yuk ko‘taruvchi devor o‘qlari.',
          ),
        ),
      ),
    };
  });
  const inside = house.floors.flatMap((_, i): CatalogPage[] => {
    const src = pictures.inside?.[i];
    if (!src) return [];
    return [
      {
        part,
        title: many ? `${i + 1}-qavat, 3D ko‘rinish` : 'Uyning ichi, 3D ko‘rinish',
        note: 'Xona o‘lchamlari metrda',
        body: h(
          View,
          null,
          h(Image, { src, style: { width: WIDE, height: 440, objectFit: 'contain' } }),
          h(Text, { style: [s.muted, { fontSize: 8 }] }, 'Mebel shakli namuna, o‘lchami va joyi rejadagidek.'),
        ),
      },
    ];
  });
  const section: CatalogPage = { part, title: 'Uy kesimi', note: `${MM}, balandlik belgilari metrda`, body: one(sectionSheet(house)) };
  const plot: CatalogPage = { part, title: 'Yer va uy joylashuvi', note: MM, body: one(plotSheet(house)) };
  const legend: CatalogPage = { part, title: 'Chizma qanday o‘qiladi', note: 'Qalin yozuv: hamma uchun, kulrang: usta tilida', body: one(legendSheet()) };
  const close = detailPages(house, pictures, scope);
  if (scope === 'interyer') return [legend, ...plans, ...inside, ...roomPages(house, pictures), ...close, ...normPages(house), ...sumPages(house, scope)];
  if (scope === 'eksteryer')
    return [legend, plot, section, ...facadePages(house), { part: PART.outside, title: 'Tom rejasi', note: MM, body: one(roofSheet(house)) }, ...close, ...sumPages(house, scope)];
  return [legend, ...plans, ...inside, section, ...stagePages(house, pictures), ...roomPages(house, pictures), ...close, ...facadePages(house), ...normPages(house), ...sumPages(house, scope)];
}

const TITLES: Record<CatalogPart, string> = { uy: 'Uyingiz loyihasi, 0 dan tomgacha', interyer: 'Interyer loyihasi', eksteryer: 'Eksteryer loyihasi' };

function Contents({ pages, scope }: { pages: CatalogPage[]; scope: CatalogPart }) {
  const names = [...new Set(pages.map((p) => p.part))];
  const entries = names.flatMap((name, i): { text: string; page?: number }[] => [
    { text: `${i + 1}-qism. ${name}` },
    ...pages.flatMap((p, k) => (p.part === name ? [{ text: p.title, page: k + 3 }] : [])),
  ]);
  const columns = entries.length > 56 ? 3 : 2;
  const perColumn = Math.max(20, Math.ceil(entries.length / columns));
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
                { style: [s.cellRow, { paddingVertical: 1.2, paddingLeft: 10, fontSize: columns > 2 ? 7.2 : 8, width: columns > 2 ? 240 : 350 }] },
                h(Text, { style: { flex: 1 } }, text),
                h(Text, { style: { width: 26, textAlign: 'right' } }, String(page)),
              ),
            )
          : h(Text, { key: i, style: { fontWeight: 700, fontSize: 9.5, marginTop: i ? 5 : 0 } }, text),
      ),
    );
  return h(
    View,
    null,
    h(View, { style: [s.row, { gap: columns > 2 ? 20 : 40 }] }, Array.from({ length: columns }, (_, i) => column(entries.slice(i * perColumn, (i + 1) * perColumn), i))),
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
  );
}

function Album({ house, pictures, scope }: { house: House; pictures: HousePictures; scope: CatalogPart }) {
  const { input } = house;
  const areas = houseAreas(house);
  const pages = catalogPages(house, pictures, scope);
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
    ['Tashqi ko‘rinishi', FRONTS.find((f) => f.id === input.front)?.name ?? ''],
  ];
  const cover = scope === 'interyer' ? (pictures.inside?.[0] ?? pictures.outside) : pictures.outside;
  return h(
    Document,
    { title: 'Uy loyihasi katalogi', author: 'AI HOME', language: 'uz' },
    h(
      Sheets,
      { title: 'Umumiy ko‘rinish', note: formatDate(new Date().toISOString()) },
      h(Text, { style: [s.title, { fontSize: 26, marginBottom: 12 }] }, TITLES[scope]),
      h(
        View,
        { style: [s.row, { gap: 24 }] },
        cover
          ? h(Image, { src: cover, style: { width: 480, height: 272, objectFit: 'cover' } })
          : h(Drawing, { sheet: frontSheet(house, 'old'), width: 480, height: 300 }),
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
    h(Sheets, { title: 'Mundarija', note: `${pages.length + 2} bet. Nomini bossangiz, o‘sha bet ochiladi` }, h(Contents, { pages, scope })),
    pages.map((p, i) => h(Sheets, { key: i, id: `bet${i + 3}`, title: p.title, ...(p.note && { note: p.note }) }, p.body)),
  );
}

/** Pages the catalog must have: one for each entry of the contents. */
export const catalogLength = (house: House, pictures: HousePictures = {}, scope: CatalogPart = 'uy'): number =>
  catalogPages(house, pictures, scope).length + 2;

export async function renderHousePdf(house: House, pictures: HousePictures = {}, scope: CatalogPart = 'uy'): Promise<Buffer> {
  // The pictures come from the phone. One that cannot be read must not cost the customer the catalog.
  return renderToBuffer(Album({ house, pictures, scope })).catch((error: unknown) => {
    console.error('House PDF picture failed:', error instanceof Error ? error.message.slice(0, 200) : 'unknown');
    return renderToBuffer(Album({ house, pictures: {}, scope }));
  });
}
