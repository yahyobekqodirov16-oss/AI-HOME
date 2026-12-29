/** Raw materials outside the bathroom catalog, and short texts about every material. Prices are in the database. */
import type { Material, Role } from './domain.js';

const raw = (id: string, name: string, unit: string, packName: string, packSize: number): Material => ({
  id,
  name,
  role: 'raw',
  level: null,
  unit,
  packName,
  packSize,
  tile: null,
});

/** Pack sizes are the usual ones; prices come from shops, so there are none here. */
export const RAW_MATERIALS: Material[] = [
  raw('sement', 'Sement M400', 'kg', 'qop (50 kg)', 50),
  raw('qum', 'Qum, yuvilgan', 'm³', '1 m³', 1),
  raw('shagal', 'Shag‘al 5–20 mm', 'm³', '1 m³', 1),
  raw('gisht', 'Pishiq g‘isht 250×120×65', 'dona', 'dona', 1),
  raw('armatura', 'Armatura', 'kg', 'kg', 1),
  raw('gips-suvoq', 'Gipsli suvoq', 'kg', 'qop (30 kg)', 30),
  raw('sement-suvoq', 'Sementli suvoq', 'kg', 'qop (25 kg)', 25),
  raw('styajka', 'Pol tekislash qorishmasi (styajka)', 'kg', 'qop (25 kg)', 25),
  raw('shpaklyovka', 'Pardoz shpaklyovkasi', 'kg', 'qop (20 kg)', 20),
  raw('boyoq', 'Devor bo‘yog‘i, suvli', 'litr', 'chelak (10 l)', 10),
  raw('oboy', 'Oboy', 'rulon', 'rulon', 1),
  raw('oboy-yelim', 'Oboy yelimi', 'quti', 'quti', 1),
  raw('laminat', 'Laminat', 'm²', 'quti (2 m²)', 2),
  raw('laminat-osti', 'Laminat osti to‘shamasi', 'm²', 'o‘ram (10 m²)', 10),
  raw('gipsokarton', 'Gipsokarton', 'm²', 'list (3 m²)', 3),
  raw('gipsokarton-nam', 'Gipsokarton, namga chidamli', 'm²', 'list (3 m²)', 3),
  raw('karkas-profil', 'Gipsokarton profili', 'm', 'dona (3 m)', 3),
  raw('kabel-25', 'Mis kabel 3×2,5', 'm', 'metr', 1),
  raw('kabel-15', 'Mis kabel 3×1,5', 'm', 'metr', 1),
  raw('ppr-20', 'PPR quvur 20 mm', 'm', 'dona (4 m)', 4),
];

export const MATERIAL_GROUPS = [
  { id: 'plitka', name: 'Plitka va yelim', about: 'Plitka, yelim, chok, krestik' },
  { id: 'nam', name: 'Namdan himoya', about: 'Gidroizolyatsiya, grunt, silikon' },
  { id: 'santexnika', name: 'Santexnika', about: 'Unitaz, rakovina, kran, quvur' },
  { id: 'qorishma', name: 'Beton va suvoq', about: 'Sement, qum, g‘isht, suvoq' },
  { id: 'pardoz', name: 'Devor va pol pardozi', about: 'Bo‘yoq, oboy, laminat' },
  { id: 'shift', name: 'Shift va gipsokarton', about: 'Panel, profil, listlar' },
  { id: 'elektr', name: 'Elektr va shamollatish', about: 'Kabel, chiroq, ventilyator' },
  { id: 'eshik', name: 'Eshik', about: 'Hammom eshigi' },
] as const;
export type MaterialGroup = (typeof MATERIAL_GROUPS)[number]['id'];

interface Info {
  group: MaterialGroup;
  /** What it is for. */
  use: string;
  /** What to look at when buying. */
  tips: string[];
}
const BY_ROLE: Record<Exclude<Role, 'raw'>, Info> = {
  wall_tile: {
    group: 'plitka',
    use: 'Devorni suvdan himoya qiladi va bezaydi.',
    tips: ['10% ortiq oling: kesish va sinish uchun.', 'Hamma qutida partiya raqami va rang kodi bir xil bo‘lsin.'],
  },
  floor_tile: {
    group: 'plitka',
    use: 'Pol uchun qalinroq va kam sirpanadigan plitka.',
    tips: ['Hammomga sirpanish darajasi R10 yoki undan yuqorisini so‘rang.', 'Devor plitkasini polga yotqizmang.'],
  },
  glue: {
    group: 'plitka',
    use: 'Plitkani devor va polga yopishtiradi.',
    tips: ['Nam xona uchun mo‘ljallanganini oling.', 'Yirik plitkaga C2 sinfli yelim kerak, qadoqdan qarang.'],
  },
  grout: {
    group: 'plitka',
    use: 'Plitkalar orasidagi chokni to‘ldiradi.',
    tips: ['Suvga chidamli turini tanlang.', 'Rangini plitka yonida solishtiring.'],
  },
  tile_spacers: {
    group: 'plitka',
    use: 'Plitkalarni bir tekis ushlab turadi.',
    tips: ['Ponalari qayta ishlatiladi, qisqichi bir martalik.'],
  },
  waterproofing: {
    group: 'nam',
    use: 'Suv pastki qavatga va devor ichiga o‘tmasligi uchun surtiladi.',
    tips: ['Ikki qavat surtiladi, orasida qurishi kerak.', 'Polga, devor pastiga va dush atrofiga surtiladi.'],
  },
  waterproof_tape: {
    group: 'nam',
    use: 'Pol va devor burchagini yoriqdan himoya qiladi.',
    tips: ['Gidroizolyatsiyaning birinchi qavatiga bosib yopishtiriladi.'],
  },
  primer: {
    group: 'nam',
    use: 'Changni bog‘laydi, yelim va bo‘yoq yaxshi ushlaydi.',
    tips: ['Suyultirish kerakmi, qadoqdan qarang.'],
  },
  silicone: {
    group: 'nam',
    use: 'Vanna, rakovina va burchak choklarini yopadi.',
    tips: ['“Sanitar” yozuvi bo‘lsin: mog‘orga chidamli.'],
  },
  toilet: {
    group: 'santexnika',
    use: 'Polga yoki devorga o‘rnatiladi.',
    tips: ['Oqava chiqishi devorgami yoki polgami, oldin tekshiring.', 'Osma unitazga mustahkam devor va karkas kerak.'],
  },
  basin: {
    group: 'santexnika',
    use: 'Yuvinish uchun, tumbali yoki osma.',
    tips: ['Eshik ochilganda tegmasligini chizmada tekshiring.'],
  },
  basin_mixer: { group: 'santexnika', use: 'Rakovina krani.', tips: ['Latun korpus uzoqroq chidaydi, og‘irroq bo‘ladi.'] },
  shower_mixer: {
    group: 'santexnika',
    use: 'Dush va vanna krani.',
    tips: ['Yashirin tizim devor yopilishidan oldin o‘rnatiladi.'],
  },
  shower_enclosure: {
    group: 'santexnika',
    use: 'Suv xonaga sachramasligi uchun.',
    tips: ['Oyna toblangan bo‘lsin.', 'O‘lchamni plitka yotqizilgandan keyin oling.'],
  },
  bathtub: {
    group: 'santexnika',
    use: '170×70 sm vanna.',
    tips: ['Eshikdan sig‘ishini o‘lchang.', 'Po‘lat vanna shovqinli, akril iliqroq.'],
  },
  floor_drain: {
    group: 'santexnika',
    use: 'Poldagi suvni oqavaga olib ketadi.',
    tips: ['Hid qaytarmaydigan “quruq zatvor” turini so‘rang.'],
  },
  siphon: {
    group: 'santexnika',
    use: 'Rakovinani oqavaga ulaydi, hidni to‘sadi.',
    tips: ['Tozalash uchun ochiladiganini oling.'],
  },
  sewer_set: {
    group: 'santexnika',
    use: 'Oqava quvurlari va burchaklari.',
    tips: ['Unitazga 110 mm, qolganiga 50 mm quvur ishlatiladi.'],
  },
  water_set: {
    group: 'santexnika',
    use: 'Issiq va sovuq suv quvurlari.',
    tips: ['Issiq suvga mos turini so‘rang.', 'Yopishdan oldin bosim bilan sinaladi.'],
  },
  ceiling_panel: { group: 'shift', use: 'Namga chidamli shift qoplamasi.', tips: ['Devorda namuna ochib, rangini ko‘ring.'] },
  ceiling_profile: {
    group: 'shift',
    use: 'Shift paneli shunga mahkamlanadi.',
    tips: ['Ruxlangan bo‘lsin: hammomda zanglamaydi.'],
  },
  lamp: { group: 'elektr', use: 'Hammom chirog‘i.', tips: ['Dush yaqiniga IP44 yoki undan yuqori himoyali chiroq kerak.'] },
  fan: {
    group: 'elektr',
    use: 'Namni tashqariga chiqaradi, mog‘orni kamaytiradi.',
    tips: ['Teskari klapanli bo‘lsa, hid qaytmaydi.'],
  },
  door: { group: 'eshik', use: 'Namga chidamli hammom eshigi.', tips: ['Tagida havo o‘tadigan tirqish bo‘lsin.'] },
};
const BY_ID: Record<string, Info> = {
  sement: {
    group: 'qorishma',
    use: 'Beton, g‘isht terish va suvoq uchun asos.',
    tips: ['Chiqarilgan sanasini so‘rang: turib qolgani kuchini yo‘qotadi.', 'Quruq joyda saqlang.'],
  },
  qum: { group: 'qorishma', use: 'Beton va qorishmalar uchun.', tips: ['Loysiz, yuvilgan qum oling.'] },
  shagal: { group: 'qorishma', use: 'Betonga mustahkamlik beradi.', tips: ['Uy ishlari uchun 5–20 mm yetadi.'] },
  gisht: {
    group: 'qorishma',
    use: 'Devor va pardevor uchun.',
    tips: ['Yorilgan va xom pishganini ajrating.', '5% ortiq oling.'],
  },
  armatura: {
    group: 'qorishma',
    use: 'Beton ichidagi temir karkas.',
    tips: ['Og‘irligi bilan sotiladi, metrini kalkulyatorda kg ga o‘giring.'],
  },
  'gips-suvoq': { group: 'qorishma', use: 'Quruq xonada devor tekislash.', tips: ['Hammom va ko‘chaga ishlatilmaydi.'] },
  'sement-suvoq': {
    group: 'qorishma',
    use: 'Hammom va nam joyda devor tekislash.',
    tips: ['Qalin qavat bir necha marta tortiladi.'],
  },
  styajka: { group: 'qorishma', use: 'Pol tekislash.', tips: ['Plitka yoki laminatdan oldin to‘liq qurishi shart.'] },
  shpaklyovka: {
    group: 'pardoz',
    use: 'Bo‘yoq va oboydan oldin devorni silliqlaydi.',
    tips: ['Bo‘yoq ostiga oq pardoz turini oling.'],
  },
  boyoq: {
    group: 'pardoz',
    use: 'Devor va shift uchun.',
    tips: ['Oshxona va yo‘lakka yuviladigan turini tanlang.', 'Sarfi qadoqda yozilgan.'],
  },
  oboy: {
    group: 'pardoz',
    use: 'Quruq xona devori uchun.',
    tips: ['Partiya raqami bir xil bo‘lsin.', 'Naqshlisi ko‘proq ketadi.'],
  },
  'oboy-yelim': { group: 'pardoz', use: 'Oboyni yopishtiradi.', tips: ['Oboy turiga (qog‘oz, vinil, flizelin) mosini oling.'] },
  laminat: { group: 'pardoz', use: 'Xona poli.', tips: ['Uyga 32 yoki 33-sinf yetadi.', 'Ishdan oldin xonada 2 kun tursin.'] },
  'laminat-osti': {
    group: 'pardoz',
    use: 'Tovushni kamaytiradi, mayda notekislikni yopadi.',
    tips: ['2–3 mm yetadi, qalini zarar qiladi.'],
  },
  gipsokarton: { group: 'shift', use: 'Pardevor, shift va devor tekislash.', tips: ['Devorga 12,5 mm, shiftga 9,5 mm.'] },
  'gipsokarton-nam': {
    group: 'shift',
    use: 'Hammom va oshxona uchun yashil list.',
    tips: ['Dush ichida baribir gidroizolyatsiya kerak.'],
  },
  'karkas-profil': { group: 'shift', use: 'Gipsokarton shunga mahkamlanadi.', tips: ['Qalinligi 0,6 mm bo‘lgani mustahkamroq.'] },
  'kabel-25': {
    group: 'elektr',
    use: 'Rozetkalar uchun.',
    tips: ['Faqat elektrik ulasin.', 'Kesimini o‘lchatib oling: yupqasi qiziydi.'],
  },
  'kabel-15': { group: 'elektr', use: 'Chiroqlar uchun.', tips: ['Faqat elektrik ulasin.'] },
  'ppr-20': { group: 'santexnika', use: 'Ichki suv quvuri.', tips: ['Issiq suvga armaturali (oq-qizil chiziqli) turi kerak.'] },
};
const UNKNOWN: Info = { group: 'qorishma', use: '', tips: [] };

export function materialInfo(material: Pick<Material, 'id' | 'role'>): Info {
  return (material.role === 'raw' ? BY_ID[material.id] : BY_ROLE[material.role]) ?? UNKNOWN;
}
