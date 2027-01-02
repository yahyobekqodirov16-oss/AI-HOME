/**
 * The parts of the house one by one: every kind of window and door, the stairs, the floors and the outer wall. Openings,
 * wall thickness and steps come from the house; sizes of the products (frames, layers) are usual ones, and the maker
 * measures the finished opening again. The drawings, the 3D pictures and the tables of the catalog all read this.
 */
import { frontLook, metres, openingTypes, type OpeningType } from './drawing.js';
import { formatNumber } from './format.js';
import { finishAreas } from './house-lists.js';
import { FINISHES, type FinishId } from './outside-look.js';
import { archRise, ENTRY_STEPS, SLAB, STAIR, WALL, leavesOf, type House, type HouseGap, type HouseSpace } from './house-maker.js';
import { FLOORS, by as chosen, lookOf } from './house-look.js';
import { HOME_NORM, gapsOf } from './house-norms.js';
import { BASE, PLATE, lintels, type Basis } from './house-stages.js';

/** Millimetres. A plastic window: the gap for foam, the profile, how deep it stands from the outer face of the wall. */
export const FRAME = { gap: 20, face: 60, depth: 70, sash: 78, inset: 130, board: 50, boardThick: 22, drip: 40 } as const;
/** Doors: the box, the space around the leaf, the casing that covers the joint. */
export const DOOR = { box: 35, boxDepth: 80, leafHeight: 2000, leafThick: 40, clear: 3, under: 10, casing: 70, casingThick: 12, handle: 1000 } as const;
export const ENTRY = { gap: 10, box: 50, boxDepth: 100, leafThick: 80, threshold: 30, handle: 1050 } as const;

export interface DetailRow {
  name: string;
  value: string;
  plain: string;
  basis: Basis;
}
export interface Detail {
  /** Also the name of its 3D picture. */
  id: string;
  kind: 'window' | 'door' | 'stairs' | 'step' | 'entrance' | 'floor' | 'wall';
  title: string;
  note: string;
  rows: DetailRow[];
  /** For the builder: how it is done and what to check. */
  steps: string[];
  type?: OpeningType;
  layers?: Layer[];
}
export interface Layer {
  name: string;
  thick: number;
  /** Why it is there, in everyday words. */
  why: string;
  look: LayerLook;
  /** It is there already: how thick it is nobody has measured. */
  there?: true;
}
export const layerText = (x: Layer): string => (x.there ? x.name : `${x.name}, ${x.thick} mm`);
export type LayerLook = 'laminate' | 'foam' | 'level' | 'screed' | 'tile' | 'glue' | 'seal' | 'concrete' | 'gravel' | 'soil' | 'fill' | 'plaster' | 'brick' | 'paint' | 'facing';

const row = (name: string, value: string, plain: string, basis: Basis = 'aniq'): DetailRow => ({ name, value, plain, basis });
const by = (w: number, h: number) => `${Math.round(w)} × ${Math.round(h)} mm`;

/** Sizes of one kind of window. */
export function windowParts(type: Pick<OpeningType, 'width' | 'height'>) {
  const [w, h] = [type.width - 2 * FRAME.gap, type.height - 2 * FRAME.gap];
  const count = leavesOf(type.width);
  const leaf = w / count;
  // Glass of a sash that opens: the leaf without its profile on both sides.
  const glass: [number, number] = [leaf - 2 * FRAME.sash, h - 2 * FRAME.sash];
  const inner = WALL.outer - FRAME.inset - FRAME.depth;
  return { w, h, count, leaf, glass, inner, board: inner + FRAME.board };
}
/** Which parts open: the hinge side as seen from outside, and which of them also tilts. */
export function sashes(type: Pick<OpeningType, 'width'>): { hinge: 'left' | 'right' | null; tilts: boolean }[] {
  const count = leavesOf(type.width);
  if (count === 1) return [{ hinge: 'left', tilts: true }];
  if (count === 2) return [{ hinge: 'left', tilts: false }, { hinge: 'right', tilts: true }];
  return [{ hinge: 'left', tilts: false }, { hinge: null, tilts: false }, { hinge: 'right', tilts: true }];
}
export function doorParts(type: Pick<OpeningType, 'width' | 'height' | 'kind'>) {
  const entry = type.kind === 'entry';
  const wall = entry ? WALL.outer : WALL.middle;
  if (entry) {
    const [w, h] = [type.width - 2 * ENTRY.gap, type.height - 2 * ENTRY.gap];
    return { entry, wall, w, h, box: ENTRY.box, boxDepth: ENTRY.boxDepth, leaf: w - 2 * ENTRY.box, leafHeight: h - ENTRY.box - ENTRY.threshold, thick: ENTRY.leafThick, under: ENTRY.gap + ENTRY.threshold, side: ENTRY.gap, top: ENTRY.gap, handle: ENTRY.handle };
  }
  const leaf = type.width - 100;
  const w = leaf + 2 * (DOOR.clear + DOOR.box);
  const h = DOOR.under + DOOR.leafHeight + DOOR.clear + DOOR.box;
  return { entry, wall, w, h, box: DOOR.box, boxDepth: DOOR.boxDepth, leaf, leafHeight: DOOR.leafHeight, thick: DOOR.leafThick, under: DOOR.under, side: (type.width - w) / 2, top: type.height - h, handle: DOOR.handle };
}

const same = (t: OpeningType, g: HouseGap) => t.kind === g.kind && t.width === g.width && t.height === g.height && t.sill === g.sill && !t.arch === !g.arch;
/** "Yotoqxona 1, Mehmonxona (1-qavat)": where the openings of this kind are. */
function places(house: House, type: OpeningType): string {
  const many = house.floors.length > 1;
  return house.floors
    .flatMap((floor, i) => {
      const names = floor.rooms.flatMap((room) => {
        const n = gapsOf(floor, room).filter((g) => same(type, g)).length;
        return n ? [n > 1 ? `${room.name} (${n} ta)` : room.name] : [];
      });
      return names.length ? [`${many ? `${i + 1}-qavat: ` : ''}${names.join(', ')}`] : [];
    })
    .join('. ');
}

function windowDetail(house: House, type: OpeningType): Detail {
  const p = windowParts(type);
  const lintel = lintels(house).find((l) => l.opening === type.width && l.thickness === WALL.outer);
  const open = p.count === 1 ? 'Butuni ochiladi va qiya turadi' : p.count === 2 ? 'Ikkalasi ochiladi, o‘ngi qiya ham turadi' : 'Ikki chetki ochiladi, o‘rtasi qo‘zg‘almas';
  return {
    id: type.mark,
    kind: 'window',
    type,
    title: `Deraza ${type.mark}, ${type.width} × ${type.height}`,
    note: `${type.count} dona. ${places(house, type)}`,
    rows: [
      row('Devordagi teshik', by(type.width, type.height), 'Usta g‘ishtda shu o‘lchamni qoldiradi'),
      row('Rom tashqarisi', by(p.w, p.h), `Buyurtma o‘lchami: har tomondan ${FRAME.gap} mm ko‘pik joyi`, 'odatiy'),
      row('Tavaqa', `${p.count} ta × ${Math.round(p.leaf)} mm`, open, 'odatiy'),
      row('Bitta oyna', by(...p.glass), 'Yorug‘lik o‘tadigan qismi', 'odatiy'),
      row('Poldan balandligi', `${type.sill} mm`, 'Tayyor poldan teshik ostigacha'),
      ...(type.arch ? [row('Arka', `balandligi ${archRise(type)} mm`, 'Teshik to‘g‘ri burchakli qoladi, arka burchaklari g‘isht bilan to‘ldiriladi')] : []),
      row('Ichki tokcha', by(type.width + 100, p.board), 'Uzunligi va eni, gul qo‘yiladigan joy', 'odatiy'),
      row('Tashqi otliv', by(type.width + 100, FRAME.inset + FRAME.drip), 'Yomg‘ir suvini devordan uzoqqa tushiradi', 'odatiy'),
      ...(lintel ? [row('Ustidagi peremichka', `${lintel.mark}, ${lintel.length} mm`, 'Tepadagi g‘isht yukini ko‘taradigan beton', 'odatiy')] : []),
    ],
    steps: [
      'Teshikni uch joydan o‘lchang: eni va balandligi 10 mm dan ortiq farq qilsa, romni eng kichigiga buyurting.',
      `Rom devorning tashqi yuzidan ${FRAME.inset} mm ichkarida turadi. Tik va gorizontalni shovun bilan tekshiring.`,
      'Ankerlar burchakdan 150 mm, orasi 700 mm dan oshmasin, keyin ko‘pik to‘ldiriladi.',
      'Ko‘pik ichkaridan bug‘, tashqaridan suv o‘tkazmaydigan lenta bilan yopiladi.',
      ...(type.sill >= 1800 ? ['Bu deraza zina maydonchasidan 300 mm balandda: qulfli tutqich va ochilish cheklagichi shart.'] : []),
    ],
  };
}
function doorDetail(house: House, type: OpeningType): Detail {
  const p = doorParts(type);
  const lintel = lintels(house).find((l) => l.opening === type.width && l.thickness === p.wall);
  const wet = !p.entry && type.width === 700;
  return {
    id: type.mark,
    kind: 'door',
    type,
    title: `${p.entry ? 'Kirish eshigi' : 'Ichki eshik'} ${type.mark}, ${type.width} × ${type.height}`,
    note: `${type.count} dona. ${places(house, type)}`,
    rows: [
      row('Devordagi teshik', by(type.width, type.height), 'Usta g‘ishtda shu o‘lchamni qoldiradi'),
      row('Eshik tavaqasi', by(p.leaf, p.leafHeight), 'Do‘kondan shu o‘lchamni so‘raysiz', 'odatiy'),
      row('Quti (korobka)', by(p.w, p.h), 'Tavaqa osiladigan ramka', 'odatiy'),
      row('Yon va tepa tirqish', `${Math.round(p.side)} va ${Math.round(p.top)} mm`, p.entry ? 'Ko‘pik joyi' : 'Ko‘pik joyi, ustini nalichnik yopadi', 'odatiy'),
      row('Devor qalinligi', `${p.wall} mm`, p.entry ? 'Quti devorning tashqi tomonida turadi' : `Quti ${DOOR.boxDepth} mm, qolgani taxta (dobor) bilan yopiladi`),
      row('Tutqich balandligi', `${p.handle} mm`, 'Tayyor poldan', 'odatiy'),
      p.entry
        ? row('Ostona', `${ENTRY.threshold} mm`, 'Sovuq va suv kirmasligi uchun', 'odatiy')
        : row('Eshik osti', `${p.under} mm`, wet ? 'Nam havo chiqishi uchun, yopib qo‘yilmaydi' : 'Polga tegmasligi uchun', wet ? 'meyor' : 'odatiy'),
      ...(lintel ? [row('Ustidagi peremichka', `${lintel.mark}, ${lintel.length} mm`, 'Tepadagi g‘isht yukini ko‘taradigan beton', 'odatiy')] : []),
    ],
    steps: p.entry
      ? [
          'Eshik uyning ichiga ochiladi, oldida qor yoki buyum to‘sib qo‘ymaydi.',
          'Quti har yonidan kamida 3 joydan ankerlanadi, tik turishi ikki tomondan tekshiriladi.',
          'Quti va devor orasi ko‘pik bilan to‘ldiriladi, tashqaridan germetiklanadi.',
        ]
      : [
          'Eshik pol va devor pardozi tugagach o‘rnatiladi, balandlik tayyor poldan olinadi.',
          'Avval oshiq-moshiq tomoni tik qo‘yiladi: ochiq qolgan tavaqa o‘zi yurib ketmasligi kerak.',
          `Tavaqa va quti orasi hamma joyda ${DOOR.clear} mm.`,
          ...(wet ? [`Pastdagi ${DOOR.under} mm tirqish me’yor talabi (${HOME_NORM}, 48-band: kamida 3 mm).`] : []),
        ],
  };
}

export const RAIL_STEP = 100;
function stairDetails(house: House): Detail[] {
  const { ceiling, riser, perFlight, steps } = house.tall;
  const entrance: Detail = {
    id: 'kirish',
    kind: 'entrance',
    title: 'Kirish zinasi',
    note: `${ENTRY_STEPS.count} ta pog‘ona, hovlidan +0,000 gacha`,
    rows: [
      row('Umumiy balandlik', `${ENTRY_STEPS.count * ENTRY_STEPS.rise} mm`, 'Hovlidan uy poligacha'),
      row('Pog‘ona balandligi', `${ENTRY_STEPS.count} × ${ENTRY_STEPS.rise} mm`, 'Hammasi bir xil: farq qilsa odam qoqiladi'),
      row('Pog‘ona chuqurligi', `${ENTRY_STEPS.going} mm`, 'Oyoq to‘liq sig‘adi'),
      ...(house.porch
        ? [row('Ayvon', `${metres(house.porch)} m`, 'Zina ayvonning chetidan boshlanadi')]
        : [row('Maydoncha chuqurligi', `${ENTRY_STEPS.landing} mm`, 'Eshik oldida turadigan joy')]),
      row('Nishab', '1–2%', 'Suv eshikdan tashqariga oqadi', 'odatiy'),
    ],
    steps: [
      'Zina ostiga ham 100 mm shag‘al va zichlangan tuproq kerak, aks holda uydan ajralib cho‘kadi.',
      'Sirpanmaydigan plitka (R11) yoki dag‘al beton qiling: qishda muzlaydi.',
      'Pog‘onalar balandligini plitka qalinligi bilan birga hisoblang.',
    ],
  };
  if (house.floors.length < 2) return [entrance];
  const run = (perFlight - 1) * STAIR.going;
  return [
    {
      id: 'zina',
      kind: 'stairs',
      title: 'Qavatlararo zina',
      note: `Ikki marshli, ${steps} ta ko‘tarilish, 1-qavatdan 2-qavatga`,
      rows: [
        row('Umumiy balandlik', `${ceiling + SLAB} mm`, '1-qavat polidan 2-qavat poligacha'),
        row('Ko‘tarilishlar', `${steps} × ${formatNumber(riser, 1)} mm`, `Har marshda ${perFlight} ta`),
        row('Pog‘ona chuqurligi', `${STAIR.going} mm`, 'Oyoq qo‘yiladigan joy'),
        row('Marsh uzunligi', `${perFlight - 1} × ${STAIR.going} = ${run} mm`, 'Rejadagi o‘lchami'),
        row('Marsh eni', `${STAIR.width} mm`, 'Ikki odam yonma-yon o‘tadi'),
        row('Marshlar orasi', `${STAIR.gap} mm`, 'To‘siq turadigan bo‘shliq'),
        row('Maydoncha', by(2 * STAIR.width + STAIR.gap, STAIR.landing), `Balandligi +${metres(perFlight * riser, 3)}`),
        row('To‘siq', `${STAIR.rail} mm`, 'Pog‘ona qirrasidan tutqich ustigacha', 'meyor'),
      ],
      steps: [
        'Qolipni boshlashdan oldin ikki pol orasini joyida o‘lchang va 18 ga bo‘ling: pog‘onalar faqat shunda bir xil chiqadi.',
        'Zina betoni va armaturasi plita bilan birga muhandis hisobidan olinadi.',
        `To‘siq tirgaklari orasi ${RAIL_STEP} mm dan oshmasin: bola boshi sig‘masligi kerak.`,
      ],
    },
    {
      id: 'pogona',
      kind: 'step',
      title: 'Bitta pog‘ona va to‘siq, yaqindan',
      note: 'Hamma pog‘ona shu o‘lchamda',
      rows: [
        row('Balandligi', `${formatNumber(riser, 1)} mm`, 'Plitka bilan birga'),
        row('Chuqurligi', `${STAIR.going} mm`, 'Qirradan qirragacha'),
        row('Qulaylik tekshiruvi', `2 × ${formatNumber(riser, 1)} + ${STAIR.going} = ${Math.round(2 * riser + STAIR.going)} mm`, 'Odam qadami, odatda 600 mm atrofida'),
        row('Zina betoni', `${STAIR.slab} mm`, 'Pog‘ona ostidagi qiya plita', 'odatiy'),
        row('Plitka va yelim', '10 + 8 mm', 'Sirpanmaydigan, qirrasi yumaloqlangan', 'odatiy'),
        row('To‘siq balandligi', `${STAIR.rail} mm`, 'Tik chiziq bo‘yicha', 'meyor'),
        row('Tirgaklar orasi', `${RAIL_STEP} mm gacha`, 'Bolalar xavfsizligi uchun', 'odatiy'),
      ],
      steps: [
        'Beton pog‘onani pardoz qalinligiga (18 mm) hisoblab quying, birinchi va oxirgi pog‘onaga alohida qarang.',
        'Har pog‘onaning balandligini reyka bilan tekshiring, farq 3 mm dan oshmasin.',
      ],
    },
    entrance,
  ];
}

type Build = 'laminat' | 'parket' | 'plitka' | 'nam';
/** By the floor that was chosen for the room; a bathroom always has its own. */
const buildOf = (house: House, room: HouseSpace): Build => (room.use === 'bathroom' ? 'nam' : ({ Laminat: 'laminat', Parket: 'parket', Plitka: 'plitka' } as const)[chosen(FLOORS, lookOf(house.input, room).floor).kind]);
const L = (name: string, thick: number, why: string, look: LayerLook): Layer => ({ name, thick, why, look });
/** From the top down. The finish is always 60 mm, so that all floors end at one level. */
const FINISH: Record<Build, Layer[]> = {
  laminat: [
    L('Laminat, 33-klass', 8, 'Ustidan yuriladigan qatlam', 'laminate'),
    L('Yumshoq taglik', 2, 'Qadam tovushini kamaytiradi', 'foam'),
    L('O‘zi tekislanuvchi qorishma', 10, 'Laminat g‘ijirlamasligi uchun tekis yuza', 'level'),
    L('Sement styajka', 40, 'Polni tekislaydi va yukni yoyadi', 'screed'),
  ],
  parket: [
    L('Parket taxta', 14, 'Ustidan yuriladigan qatlam', 'laminate'),
    L('Parket yelimi', 2, 'Taxtani butun yuzasi bilan ushlaydi', 'glue'),
    L('O‘zi tekislanuvchi qorishma', 4, 'Parket g‘ijirlamasligi uchun tekis yuza', 'level'),
    L('Sement styajka', 40, 'Polni tekislaydi va yukni yoyadi', 'screed'),
  ],
  plitka: [
    L('Pol plitkasi 600 × 600', 10, 'Yuvsa bo‘ladi, yeyilmaydi', 'tile'),
    L('Plitka yelimi', 10, 'Plitkani butun yuzasi bilan ushlaydi', 'glue'),
    L('Sement styajka', 40, 'Polni tekislaydi va yukni yoyadi', 'screed'),
  ],
  nam: [
    L('Sirpanmaydigan plitka', 10, 'Ho‘l oyoqda sirg‘almaydi (R10)', 'tile'),
    L('Plitka yelimi', 8, 'Suvga chidamli turi', 'glue'),
    L('Suv o‘tkazmaydigan qatlam', 2, 'Suv pastki xonaga o‘tmaydi', 'seal'),
    L('Sement styajka', 40, 'Trapga qarab 1–2% nishab', 'screed'),
  ],
};
const BUILD_NAMES: Record<Build, string> = { laminat: 'Laminat pol', parket: 'Parket pol', plitka: 'Plitka pol', nam: 'Hammom poli' };
function floorDetails(house: House): Detail[] {
  const many = house.floors.length > 1;
  return house.floors.flatMap((floor, i) =>
    (['laminat', 'parket', 'plitka', 'nam'] as const).flatMap((build): Detail[] => {
      const rooms = floor.rooms.filter((r) => buildOf(house, r) === build && !(i && r.use === 'stairs'));
      if (!rooms.length) return [];
      const area = rooms.reduce((a, r) => a + (r.w * r.d) / 1e6, 0);
      const under: Layer[] = house.input.room
        ? [{ ...L('Tayyor asos: beton yoki plita', BASE.floorConcrete, 'Eski pol olingach qoladi. Yorig‘i va namini usta ko‘radi', 'concrete'), there: true }]
        : i
        ? [
            L('Yengil to‘ldirgich (keramzit)', SLAB - PLATE.thickness - BASE.floorFinish, 'Quvurlar joyi va tovush to‘sig‘i', 'fill'),
            L('Temir-beton plita', PLATE.thickness, 'Qavatlararo yopma, yukni ko‘taradi', 'concrete'),
          ]
        : [
            L('Beton tayyorlov', BASE.floorConcrete, 'Polning mustahkam asosi', 'concrete'),
            L('Shag‘al', BASE.floorGravel, 'Yer namini yuqoriga chiqarmaydi', 'gravel'),
            L('Zichlangan tuproq', 200, 'Qatlam-qatlam shibbalanadi', 'soil'),
          ];
      const layers = [...FINISH[build], ...under];
      return [
        {
          id: `pol-${build}-${i + 1}`,
          kind: 'floor',
          title: `${BUILD_NAMES[build]}${many ? `, ${i + 1}-qavat` : ''}`,
          note: `${formatNumber(area, 1)} m². ${rooms.map((r) => r.name).join(', ')}`,
          layers,
          rows: layers.map((x) => row(x.name, x.there ? 'joyida' : `${x.thick} mm${x.look === 'soil' ? ' dan' : ''}`, x.why, 'odatiy')),
          steps: [
            `Pardoz qatlami hamma xonada ${BASE.floorFinish} mm: shunda xonadan xonaga ostona chiqmaydi.`,
            `Styajka 28 kun quriydi. ${build === 'laminat' || build === 'parket' ? `${build === 'parket' ? 'Parket' : 'Laminat'} qo‘yishdan` : 'Pardozdan'} oldin namini tekshiring.`,
            build === 'nam' ? 'Suv o‘tkazmaydigan qatlam devorga 200 mm, dush atrofida 2 m gacha ko‘tariladi.' : build === 'laminat' || build === 'parket' ? 'Devor bilan pol orasida 10 mm bo‘sh joy qoldiring, plintus yopadi.' : 'Plitka choki 2–3 mm, har 5 metrda kengayish choki.',
            ...(i ? [] : ['Styajka ostiga suv o‘tkazmaydigan plyonka yoziladi. Isitish qatlami kerakligini issiqlik hisobi ko‘rsatadi.']),
          ],
        },
      ];
    }),
  );
}
function wallDetail(house: House, facade: FinishId, only: boolean): Detail {
  const brick = facade === 'gisht';
  const { finish } = frontLook(house);
  const layers: Layer[] = [
    ...(brick
      ? []
      : facade === 'yogoch'
        ? [L('Fasad taxtasi (planken)', 20, finish, 'laminate'), L('Reyka 50 × 50, orasida havo yuradi', 50, 'Taxta orqasi quruq turadi', 'fill')]
        : facade === 'tosh'
          ? [L('Travertin plita', 20, finish, 'tile'), L('Sementli suvoq va tosh yelimi', 30, 'Tosh ostini tekislaydi', 'plaster')]
          : [L('Fasad bo‘yog‘i, 2 qavat', 1, finish, 'paint'), L('Sementli suvoq', 20, 'G‘ishtni yomg‘ir va sovuqdan yopadi', 'plaster')]),
    L(brick ? 'G‘isht devor, tashqi qatori pardoz g‘isht' : 'G‘isht devor', WALL.outer, 'Uyni ko‘taradi: bir yarim g‘isht', 'brick'),
    L('Gipsli suvoq', 15, 'Tekis yuza, hammomda sementli', 'plaster'),
    L('Bo‘yoq yoki oboy', 1, 'Xona rangi', 'paint'),
  ];
  const whole = layers.reduce((a, x) => a + x.thick, 0);
  return {
    id: only ? 'devor' : `devor-${facade}`,
    kind: 'wall',
    title: only ? 'Tashqi devor qatlamlari' : `Tashqi devor qatlamlari: ${FINISHES.find((f) => f.id === facade)!.name.toLowerCase()}`,
    note: `Jami ${whole} mm, tashqaridan ichkariga`,
    layers,
    rows: layers.map((x) => row(x.name, `${x.thick} mm`, x.why, x.look === 'brick' ? 'aniq' : 'odatiy')),
    steps: [
      'Suvoq uchun g‘isht choklari 10 mm chuqurlikda ochiq qoldiriladi, devor namlanadi.',
      'Beton o‘zak va peremichka ustidan to‘r tortiladi, aks holda suvoq yoriladi.',
      'Bu devorning issiqlik hisobi qilinmagan: isitish loyihachisi qo‘shimcha issiqlik qatlami kerakligini aytadi.',
    ],
  };
}

/** Everything that is shown close up, in the order of the catalog. */
export function details(house: House, scope: 'uy' | 'interyer' | 'eksteryer' = 'uy'): Detail[] {
  const types = openingTypes(house);
  const windows = types.filter((t) => t.kind === 'window').map((t) => windowDetail(house, t));
  const doors = types.filter((t) => t.kind !== 'window').map((t) => doorDetail(house, t));
  const steps = stairDetails(house);
  const list = [...windows, ...doors, ...steps, ...floorDetails(house), ...[...finishAreas(house).keys()].map((f, _, all) => wallDetail(house, f, all.length === 1))];
  if (scope === 'interyer') return list.filter((d) => d.kind !== 'wall' && d.kind !== 'entrance' && d.type?.kind !== 'entry');
  if (scope === 'eksteryer') return list.filter((d) => d.kind === 'window' || d.type?.kind === 'entry' || d.kind === 'entrance' || d.kind === 'wall');
  return list;
}
