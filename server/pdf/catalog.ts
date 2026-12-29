import { Document, Font, Image, Line, Page, Rect, StyleSheet, Svg, Text, View, renderToBuffer } from '@react-pdf/renderer';
import { fileURLToPath } from 'node:url';
import { createElement as h } from 'react';
import { LEVELS, LEVEL_NAMES, PICKS, lookOf, type EstimateLine, type Offer, type Project } from '../../shared/domain.js';
import { formatDate, formatNumber, formatRange, formatSom } from '../../shared/format.js';
import { roomPlan } from '../../shared/room-plan.js';
import { seasonAdvice } from '../../shared/advice.js';
import { TOOLS_NEEDED, TOOLS_NOTE, buyingOrder, masterChecks, totalDays, workDays, workOrder } from '../../shared/work-plan.js';

// Plain createElement: the Vercel builder does not follow imports into .tsx files.
Font.register({
  family: 'Noto Sans',
  fonts: [
    { src: fileURLToPath(new URL('./fonts/NotoSans-Regular.ttf', import.meta.url)) },
    { src: fileURLToPath(new URL('./fonts/NotoSans-Bold.ttf', import.meta.url)), fontWeight: 700 },
  ],
});
// Uzbek has no hyphenation rules here; break only between words.
Font.registerHyphenationCallback((word) => [word]);

const ink = '#1f2a30';
const muted = '#5f6b72';
const rule = '#d9dee1';
const warn = '#9a3b12';
const s = StyleSheet.create({
  page: {
    fontFamily: 'Noto Sans',
    fontSize: 9,
    color: ink,
    paddingTop: 36,
    paddingBottom: 48,
    paddingHorizontal: 36,
    lineHeight: 1.4,
  },
  title: { fontSize: 22, fontWeight: 700, lineHeight: 1.2 },
  h2: { fontSize: 13, fontWeight: 700, marginTop: 15, marginBottom: 5 },
  muted: { color: muted },
  row: { flexDirection: 'row' },
  cellRow: { flexDirection: 'row', borderBottomWidth: 0.5, borderBottomColor: rule, paddingVertical: 3 },
  head: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: ink, paddingBottom: 3, fontWeight: 700 },
  num: { textAlign: 'right' },
  demo: { backgroundColor: '#fdeee4', color: warn, padding: 8, marginTop: 12, fontWeight: 700 },
  footer: {
    position: 'absolute',
    bottom: 22,
    left: 36,
    right: 36,
    flexDirection: 'row',
    justifyContent: 'space-between',
    fontSize: 7.5,
    color: muted,
  },
});

function RoomDrawing({ project }: { project: Project }) {
  const plan = roomPlan(project.input);
  const style = lookOf(project.input);
  const box = { w: 300, h: 210 };
  const pad = 26;
  const k = Math.min((box.w - pad * 2) / plan.width, (box.h - pad * 2) / plan.height);
  const X = (m: number) => pad + m * k;
  const label = (value: number) => `${formatNumber(value, 2)} m`;
  return h(
    View,
    { style: { width: box.w, height: pad * 2 + plan.height * k } },
    h(
      Svg,
      { width: box.w, height: pad * 2 + plan.height * k },
      h(Rect, {
        x: X(0),
        y: X(0),
        width: plan.width * k,
        height: plan.height * k,
        fill: style.floor,
        fillOpacity: 0.35,
        stroke: ink,
        strokeWidth: 4,
      }),
      h(Line, {
        x1: X(plan.door.x),
        x2: X(plan.door.x + plan.door.width),
        y1: X(plan.height),
        y2: X(plan.height),
        stroke: '#ffffff',
        strokeWidth: 5,
      }),
      plan.fixtures.map((f) =>
        h(Rect, {
          key: f.kind,
          x: X(f.x),
          y: X(f.y),
          width: f.w * k,
          height: f.h * k,
          rx: 3,
          fill: '#ffffff',
          stroke: ink,
          strokeWidth: 1,
        }),
      ),
    ),
    plan.fixtures.map((f) =>
      h(
        Text,
        {
          key: f.kind,
          style: {
            position: 'absolute',
            left: X(f.x + f.w / 2) - 25,
            top: X(f.y + f.h / 2) - 5,
            width: 50,
            textAlign: 'center',
            fontSize: 7,
          },
        },
        f.label,
      ),
    ),
    h(
      Text,
      { style: { position: 'absolute', left: X(0), top: 8, width: plan.width * k, textAlign: 'center', fontSize: 8 } },
      label(plan.width),
    ),
    h(
      Text,
      { style: { position: 'absolute', left: X(plan.width) + 6, top: X(plan.height / 2) - 6, fontSize: 8 } },
      label(plan.height),
    ),
    h(
      Text,
      {
        style: {
          position: 'absolute',
          left: X(plan.door.x + plan.door.width / 2) - 40,
          top: X(plan.height) + 5,
          width: 80,
          textAlign: 'center',
          fontSize: 7,
          color: muted,
        },
      },
      'Eshik ',
      label(project.input.doorWidth),
    ),
  );
}

function List({ items, numbered = false }: { items: string[]; numbered?: boolean }) {
  return h(
    View,
    null,
    items.map((item, i) =>
      h(
        View,
        { key: item, style: [s.row, { marginBottom: 3 }], wrap: false },
        h(Text, { style: { width: 16 } }, numbered ? `${i + 1}.` : '•'),
        h(Text, { style: { flex: 1 } }, item),
      ),
    ),
  );
}

/** Shop, price and how far that price can be trusted, in one line. */
const offerText = (o: Offer): string =>
  [
    o.national && o.shopCity ? `${o.shopName} (${o.shopCity})` : o.shopName,
    formatSom(o.price) + (o.priceFrom ? ' dan' : ''),
    o.undated ? 'sahifada sana yo‘q' : formatDate(o.updatedAt),
    o.product,
    o.note && `diqqat: ${o.note}`,
  ]
    .filter(Boolean)
    .join(', ');
const LABOUR_DEMO = 'Ish haqi NAMUNA raqam, hali haqiqiy ustalardan olinmagan. Ustadan so‘rang.';
const cheapest = (line: EstimateLine): Offer | undefined => line.offers[0];

function Catalog({ project, picture }: { project: Project; picture?: string | undefined }) {
  const { input, result, aiNotes, aiDesign } = project;
  const style = lookOf(input);
  const picks = PICKS.filter(([role]) => input.picks?.[role] && input.picks[role] !== input.level);
  const stages = workDays(result.measures);
  const days = totalDays(stages);
  const level = result.levels[input.level];
  const plan = roomPlan(input);
  const shops = new Map<string, Offer>();
  for (const line of level.lines) for (const o of line.offers) if (!shops.has(o.shopId)) shops.set(o.shopId, o);
  const stale = level.lines.some((l) => l.stale);
  const national = [...shops.values()].some((o) => o.national);
  const localShops = result.localShops ?? [];
  const missing = level.lines.filter((l) => !l.cost).map((l) => l.name);

  return h(
    Document,
    { title: 'Hammom ta’miri katalogi', author: 'AI HOME', language: 'uz' },
    h(
      Page,
      { size: 'A4', style: s.page },
      h(
        View,
        { style: s.footer, fixed: true },
        h(Text, null, 'AI HOME. Hisob sanasi: ', formatDate(result.calculatedAt), result.isDemo ? '. NAMUNA NARXLAR' : ''),
        h(Text, { render: ({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}` }),
      ),
      h(Text, { style: s.title }, 'Hammom ta’miri katalogi'),
      h(
        Text,
        { style: [s.muted, { marginTop: 4 }] },
        input.city,
        ', ',
        LEVEL_NAMES[input.level].toLowerCase(),
        ' daraja, ',
        input.wet === 'dush' ? 'dush bilan' : 'vanna bilan',
      ),
      result.isDemo &&
        h(Text, { style: s.demo }, 'NAMUNA: narxlar, do‘konlar va telefonlar o‘ylab topilgan. Shu hisob bo‘yicha xarid qilmang.'),
      !result.isDemo && result.labourIsDemo && h(Text, { style: s.demo }, LABOUR_DEMO),
      h(
        View,
        { style: [s.row, { marginTop: 16, gap: 20 }] },
        h(RoomDrawing, { project: project }),
        h(
          View,
          { style: { flex: 1 } },
          h(Text, { style: { fontWeight: 700, fontSize: 11 } }, style.name),
          h(Text, { style: s.muted }, style.about),
          h(
            View,
            { style: [s.row, { marginTop: 8, gap: 4 }] },
            [style.wall, style.accent, style.floor, style.metal].map((color) =>
              h(View, {
                key: color,
                style: { width: 34, height: 34, backgroundColor: color, borderWidth: 0.5, borderColor: rule },
              }),
            ),
          ),
          h(
            View,
            { style: { marginTop: 12 } },
            [
              ['Pol', `${formatNumber(result.measures.floorArea, 2)} m²`],
              ['Devor', `${formatNumber(result.measures.wallArea, 2)} m²`],
              ['Gidroizolyatsiya', `${formatNumber(result.measures.waterproofArea, 2)} m²`],
              ['Balandlik', `${formatNumber(input.height, 2)} m`],
            ].map(([k, v]) =>
              h(View, { key: k, style: s.cellRow }, h(Text, { style: [s.muted, { flex: 1 }] }, k), h(Text, null, v)),
            ),
          ),
        ),
      ),
      h(
        Text,
        { style: [s.muted, { fontSize: 8 }] },
        'Chizma tepadan ko‘rinish. ',
        plan.fits
          ? 'Jihozlar joyi taxminiy, quvurlarga qarab o‘zgarishi mumkin.'
          : 'Barcha jihozlar bu o‘lchamga erkin sig‘madi, joylashuvni usta belgilaydi.',
      ),
      picture && h(Image, { src: picture, style: { marginTop: 10, width: '100%', height: 195, objectFit: 'contain' } }),
      picture && h(Text, { style: [s.muted, { fontSize: 8 }] }, '3D ko‘rinish. Jihozlar shakli va plitka naqshi namuna.'),
      aiDesign &&
        h(
          View,
          { wrap: false },
          h(Text, { style: s.h2 }, 'Nega shunday tanlandi'),
          h(Text, { style: [s.muted, { marginBottom: 4 }] }, `Istagingiz: “${aiDesign.wish}”`),
          h(List, { items: aiDesign.reasons }),
          h(
            Text,
            { style: [s.muted, { fontSize: 8 }] },
            aiDesign.by === 'gemini'
              ? 'Tanlovni sun’iy intellekt qildi, narx va miqdorni dastur hisobladi.'
              : 'Tanlovni dasturning oddiy qoidalari qildi, narx va miqdorni ham dastur hisobladi.',
          ),
        ),
      result.warnings.map((w) => h(Text, { key: w, style: { color: warn, marginTop: 4 } }, w)),
      h(Text, { style: s.h2 }, 'Taxminiy smeta, uch darajada'),
      h(
        View,
        { style: s.head },
        h(Text, { style: { flex: 1 } }, 'Daraja'),
        h(Text, { style: [s.num, { flex: 1.5 }] }, 'Materiallar'),
        h(Text, { style: [s.num, { flex: 1.5 }] }, 'Ish haqi'),
        h(Text, { style: [s.num, { flex: 1.7 }] }, 'Jami'),
      ),
      LEVELS.map((id) => {
        const e = result.levels[id];
        const bold = id === input.level ? { fontWeight: 700 } : {};
        return h(
          View,
          { key: id, style: [s.cellRow, bold] },
          h(Text, { style: { flex: 1 } }, LEVEL_NAMES[id]),
          h(Text, { style: [s.num, { flex: 1.5 }] }, formatRange(e.materials)),
          h(Text, { style: [s.num, { flex: 1.5 }] }, formatRange(e.labour)),
          h(Text, { style: [s.num, { flex: 1.7 }] }, formatRange(e.total)),
        );
      }),
      h(
        Text,
        { style: [s.muted, { fontSize: 8, marginTop: 4 }] },
        national
          ? 'Oraliq eng arzon va eng qimmat topilgan narxdan olingan. Ko‘p narxlar Toshkentdagi sotuvchilarniki, yetkazib berish kirmagan. '
          : 'Oraliq shu shahardagi eng arzon va eng qimmat do‘kon narxidan olingan. ',
        'Yakuniy narxni usta joyida o‘lchab aytadi.',
      ),
      missing.length > 0 &&
        h(
          Text,
          { style: { color: warn, fontSize: 8, marginTop: 4 } },
          `Jami to‘liq emas. ${missing.length} ta material narxi topilmagan va jamiga kirmagan: ${missing.join('; ')}.`,
        ),
      picks.length > 0 &&
        h(
          Text,
          { style: [s.muted, { fontSize: 8, marginTop: 4 }] },
          `Alohida tanlangan: ${picks.map(([role, name]) => `${name.toLowerCase()} (${LEVEL_NAMES[input.picks?.[role] ?? input.level].toLowerCase()})`).join(', ')}. Bu uch darajaning hammasiga kirgan.`,
        ),
      h(
        Text,
        { style: { marginTop: 6 } },
        `Ish muddati: taxminan ${days.min}–${days.max} kun. Kutilmagan ishlarga summaning 10–15 foizini zaxira qiling.`,
      ),
      h(
        View,
        { break: true },
        h(Text, { style: [s.h2, { marginTop: 0 }] }, 'Materiallar ro‘yxati, ', LEVEL_NAMES[input.level].toLowerCase(), ' daraja'),
        h(
          View,
          { style: s.head },
          h(Text, { style: { flex: 3.6 } }, 'Material'),
          h(Text, { style: [s.num, { flex: 1 }] }, 'Kerak'),
          h(Text, { style: [s.num, { flex: 1.6 }] }, 'Olish'),
          h(Text, { style: [s.num, { flex: 2.1 }] }, 'Taxminiy narx'),
        ),
      ),
      level.lines.map((line) => {
        const low = cheapest(line);
        return h(
          View,
          { key: line.materialId, style: s.cellRow, wrap: false },
          h(
            View,
            { style: { flex: 3.6 } },
            h(Text, null, line.name),
            low && h(Text, { style: [s.muted, { fontSize: 7.5 }] }, 'Eng arzoni: ', offerText(low)),
          ),
          h(Text, { style: [s.num, { flex: 1 }] }, formatNumber(line.quantity, 1), ' ', line.unit),
          h(Text, { style: [s.num, { flex: 1.6 }] }, line.packs, ' × ', line.packName),
          h(
            View,
            { style: { flex: 2.1 } },
            h(Text, { style: s.num }, line.cost ? formatRange(line.cost) : 'narx yo‘q'),
            line.stale && h(Text, { style: [s.num, { color: warn, fontSize: 7.5 }] }, 'narx eskirgan'),
          ),
        );
      }),
      stale &&
        h(
          Text,
          { style: { color: warn, fontSize: 8, marginTop: 4 } },
          '“Narx eskirgan” degani: 30 kundan beri yangilanmagan yoki sanasi noma’lum, do‘kondan so‘rang.',
        ),
      h(
        View,
        { wrap: false },
        h(Text, { style: s.h2 }, 'Ish haqi'),
        result.labourLines.map((line) =>
          h(
            View,
            { key: line.id, style: s.cellRow },
            h(Text, { style: { flex: 3.6 } }, line.name),
            h(Text, { style: [s.num, { flex: 1 }] }, formatNumber(line.quantity, 1), ' ', line.unit),
            h(Text, { style: [s.num, { flex: 2.1 }] }, formatRange(line.cost)),
          ),
        ),
      ),
      h(
        View,
        { wrap: false },
        h(Text, { style: s.h2 }, national ? 'Narxi olingan sotuvchilar' : 'Do‘konlar'),
        [...shops.values()].map((o) =>
          h(
            View,
            { key: o.shopId, style: s.cellRow },
            h(Text, { style: { flex: 1 } }, o.national && o.shopCity ? `${o.shopName}, ${o.shopCity}` : o.shopName),
            h(Text, null, o.shopPhone || 'telefoni topilmadi'),
          ),
        ),
      ),
      localShops.length > 0 &&
        h(
          View,
          { wrap: false },
          h(Text, { style: s.h2 }, `${input.city}dagi do‘konlar`),
          h(
            Text,
            { style: [s.muted, { marginBottom: 4 }] },
            'Narxni telefon qilib so‘rang, ular narxini internetda e’lon qilmagan.',
          ),
          localShops.map((x) =>
            h(
              View,
              { key: x.name, style: s.cellRow },
              h(Text, { style: { flex: 1 } }, [x.name, x.sells, x.address].filter(Boolean).join(', ')),
              h(Text, null, x.phone),
            ),
          ),
        ),
      h(
        View,
        null,
        h(Text, { style: s.h2, minPresenceAhead: 60 }, 'Nimani qachon sotib olish kerak'),
        buyingOrder(level.lines).map((step) =>
          h(
            View,
            { key: step.title, style: { marginBottom: 6 }, wrap: false },
            h(Text, { style: { fontWeight: 700 } }, step.title),
            h(Text, { style: s.muted }, step.why),
            h(Text, null, step.lines.map((l) => `${l.name}: ${l.packs} × ${l.packName}`).join('; ')),
          ),
        ),
      ),
      h(View, { wrap: false }, h(Text, { style: s.h2 }, 'Ish tartibi'), h(List, { items: workOrder(input), numbered: true })),
      h(
        View,
        { wrap: false },
        h(Text, { style: s.h2 }, 'Ish kunlari, taxminan'),
        stages.map((x) =>
          h(
            View,
            { key: x.name, style: s.cellRow },
            h(Text, { style: { flex: 1 } }, x.name),
            h(Text, null, x.days.min === x.days.max ? `${x.days.min} kun` : `${x.days.min}–${x.days.max} kun`),
          ),
        ),
        h(
          Text,
          { style: [s.muted, { fontSize: 8, marginTop: 4 }] },
          'Bitta usta va yordamchi uchun taxmin. Qurish vaqti qadoqda yozilgan, aniq muddatni usta aytadi.',
        ),
      ),
      h(
        View,
        { wrap: false },
        h(Text, { style: s.h2 }, 'Kerakli asboblar'),
        h(Text, { style: [s.muted, { marginBottom: 4 }] }, TOOLS_NOTE),
        h(List, { items: TOOLS_NEEDED }),
      ),
      h(View, { wrap: false }, h(Text, { style: s.h2 }, 'Usta albatta tekshirsin'), h(List, { items: masterChecks(input) })),
      h(
        View,
        { wrap: false },
        h(Text, { style: s.h2 }, 'Fasl va hududga oid maslahat'),
        h(List, { items: seasonAdvice(input.city, new Date()) }),
      ),
      aiNotes &&
        h(
          View,
          { wrap: false },
          h(Text, { style: s.h2 }, 'Rasm bo‘yicha izoh'),
          h(Text, { style: [s.muted, { marginBottom: 4 }] }, 'Buni sun’iy intellekt yozgan, xato bo‘lishi mumkin.'),
          h(Text, { style: { marginBottom: 4 } }, aiNotes.summary),
          h(List, { items: [...aiNotes.observations, ...aiNotes.askMaster.map((x) => `Usta tekshirsin: ${x}`)] }),
        ),
    ),
  );
}

export async function renderCatalogPdf(project: Project, picture?: string): Promise<Buffer> {
  if (!picture) return renderToBuffer(Catalog({ project }));
  // The picture comes from the phone. One that cannot be read must not cost the customer the catalog.
  return renderToBuffer(Catalog({ project, picture })).catch((error: unknown) => {
    console.error('PDF picture failed:', error instanceof Error ? error.message.slice(0, 200) : 'unknown');
    return renderToBuffer(Catalog({ project }));
  });
}
