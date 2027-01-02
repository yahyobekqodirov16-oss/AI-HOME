/** The AI chat: what goes to the server, what comes back, and the changes a customer can take over with one tap. */
import { z } from 'zod';
import { STYLES, photo, type ProjectInput } from './domain.js';
import { setCount } from './house-edit.js';
import { CEILINGS, FRONTS, bedroomCount, houseInput, makeHouse, type House, type HouseInput } from './house-maker.js';
import { THINGS, THING_KINDS } from './yard-things.js';

export const CHAT_TEXT = 1000;
/** How much of the talk goes along with a question. */
export const CHAT_MEMORY = 12;

/** What the customer asked to change in the house. Only what was named is here. */
export const houseWish = z.object({
  plotWidth: z.number().min(8).max(100).optional(),
  plotLength: z.number().min(8).max(100).optional(),
  storeys: z.union([z.literal(1), z.literal(2)]).optional(),
  bedrooms: z.number().int().min(1).max(8).optional(),
  bathrooms: z.number().int().min(1).max(4).optional(),
  front: z.enum(FRONTS.map((f) => f.id)).optional(),
  /** Millimetres. */
  ceiling: houseInput.shape.ceiling,
  yardAdd: z.array(z.enum(THING_KINDS)).max(THING_KINDS.length).optional(),
  yardRemove: z.array(z.enum(THING_KINDS)).max(THING_KINDS.length).optional(),
});
export type HouseWish = z.infer<typeof houseWish>;

/** What was set by hand on one plan means nothing on another one. */
const AFRESH = { wide: undefined, gaps: undefined, split: undefined, rooms: undefined, back: undefined, notchAt: undefined, size: undefined };

/** The same house with the wish in it, or null when that does not fit. `base` is null when there is no house yet. */
export function wishedHouse(base: HouseInput | null, wish: HouseWish): House | null {
  const { bedrooms, bathrooms, yardAdd = [], yardRemove = [], ...plain } = wish;
  if (!base && !(wish.plotWidth && wish.plotLength)) return null;
  const start: HouseInput = base ?? { plotLength: 30, plotWidth: 20, storeys: 1, bedrooms: 3, front: 'zamonaviy' };
  const named = Object.fromEntries(Object.entries(plain).filter(([, v]) => v !== undefined)) as Partial<HouseInput>;
  let input: HouseInput = { ...start, ...named, ...(wish.storeys && wish.storeys !== start.storeys ? AFRESH : {}) };
  if (bedrooms && bedrooms !== bedroomCount(input)) {
    // The ready plans are the best start; only what they do not have is put together from rooms.
    const ready: HouseInput | null = !input.rooms && (bedrooms === 2 || bedrooms === 3 || bedrooms === 4) ? { ...input, ...AFRESH, bedrooms } : null;
    if (ready && makeHouse(ready)) input = ready;
    else {
      const now = makeHouse(input);
      const edit = now && setCount(now, 'bedroom', bedrooms);
      if (!edit) return null;
      input = { ...input, ...edit };
    }
  }
  if (bathrooms) {
    const now = makeHouse(input);
    const edit = now && setCount(now, 'bathroom', bathrooms);
    if (!edit) return null;
    input = { ...input, ...edit };
  }
  if (yardAdd.length || yardRemove.length) {
    const things = { ...input.yard?.things };
    for (const kind of yardRemove) things[kind] = false;
    // What stands there already keeps its place and its size.
    for (const kind of yardAdd) things[kind] ||= {};
    input = { ...input, yard: { ...input.yard, things } };
  }
  return makeHouse(input);
}

const names = (kinds: readonly (typeof THING_KINDS)[number][]) => kinds.map((k) => THINGS[k].name.toLowerCase()).join(', ');
/** Two wishes for one house; the later one wins. */
export function joinWishes(a: HouseWish, b: HouseWish): HouseWish {
  const yardAdd = [...new Set([...(a.yardAdd ?? []).filter((k) => !b.yardRemove?.includes(k)), ...(b.yardAdd ?? [])])];
  const yardRemove = [...new Set([...(a.yardRemove ?? []).filter((k) => !b.yardAdd?.includes(k)), ...(b.yardRemove ?? [])])];
  const { yardAdd: _a, yardRemove: _b, ...plain } = { ...a, ...b };
  return { ...plain, ...(yardAdd.length && { yardAdd }), ...(yardRemove.length && { yardRemove }) };
}
export function wishText(wish: HouseWish): string {
  return [
    wish.plotWidth && wish.plotLength ? `yer ${wish.plotWidth} × ${wish.plotLength} m`.replaceAll('.', ',') : '',
    wish.plotWidth && !wish.plotLength ? `yer eni ${String(wish.plotWidth).replace('.', ',')} m` : '',
    wish.plotLength && !wish.plotWidth ? `yer uzunligi ${String(wish.plotLength).replace('.', ',')} m` : '',
    wish.storeys ? `${wish.storeys} qavat` : '',
    wish.bedrooms ? `${wish.bedrooms} yotoqxona` : '',
    wish.bathrooms ? `${wish.bathrooms} hammom` : '',
    wish.front ? `“${FRONTS.find((f) => f.id === wish.front)?.name}” ko‘rinish` : '',
    wish.ceiling ? `shift ${String(wish.ceiling / 1000).replace('.', ',')} m` : '',
    wish.yardAdd?.length ? `hovliga ${names(wish.yardAdd)}` : '',
    wish.yardRemove?.length ? `hovlidan ${names(wish.yardRemove)} olinadi` : '',
  ]
    .filter(Boolean)
    .join(', ');
}
/** The nearest height the program can build, in millimetres. */
export const ceilingOf = (metres: number): number =>
  Math.min(CEILINGS.most, Math.max(CEILINGS.least, CEILINGS.least + Math.round((metres * 1000 - CEILINGS.least) / CEILINGS.step) * CEILINGS.step));

export const bathWish = z.object({
  length: z.number().min(1).max(10),
  width: z.number().min(0.9).max(10),
  height: z.number().min(2).max(4).optional(),
  wet: z.enum(['dush', 'vanna']).optional(),
  style: z.enum(STYLES.map((s) => s.id)).optional(),
});
export type BathWish = z.infer<typeof bathWish>;
/** What was not said is the usual; all of it can be changed afterwards. */
export const bathProject = (city: string, { length, width, height = 2.7, wet = 'dush', style = 'oq-minimal' }: BathWish): ProjectInput =>
  ({ city, level: 'ortacha', length, width, height, wet, style, doorWidth: 0.7, doorHeight: 2 }) as ProjectInput;
/** Catalogs that can be made of the whole house. */
export const PDF_PARTS = ['uy', 'interyer', 'eksteryer', 'hovli'] as const;
export type PdfPart = (typeof PDF_PARTS)[number];
export const PDF_NAMES: Record<PdfPart, string> = { uy: 'butun uy', interyer: 'interyer', eksteryer: 'tashqi ko‘rinish', hovli: 'hovli' };

/** A button under an answer. The server makes them, the AI cannot write an address. */
export type ChatAction =
  | { kind: 'och'; name: string; to: string }
  /** `goal`: the side of the house the talk was about, which opens after it. */
  | { kind: 'uy'; name: string; wish: HouseWish; goal?: 'tashqi' | 'hovli' }
  | { kind: 'hammom'; name: string; bath: BathWish }
  /** `chizma`: drawings at once; `rasmli`: the catalog with renders, which is drawn for hours. */
  | { kind: 'pdf'; name: string; what: 'chizma' | 'rasmli'; part: PdfPart };
export interface ChatAnswer {
  text: string;
  actions: ChatAction[];
  /** What was really done for this answer, in the order of the work. */
  steps?: string[];
  /** Questions left for today. */
  left: number;
}

export const chatInput = z
  .object({
    messages: z
      .array(z.object({ from: z.enum(['men', 'ai']), text: z.string().trim().min(1).max(4000) }))
      .min(1)
      .max(CHAT_MEMORY),
    city: z.string().trim().max(80).default(''),
    /** The screen the chat was opened from. */
    place: z.string().max(120).default(''),
    /** The house is kept on the phone, so it comes along. */
    house: houseInput.nullable().default(null),
    /** Rooms and buildings made by themselves, also on the phone. */
    parts: z
      .array(z.object({ to: z.string().regex(/^\/(room|building)\/[a-z-]{1,30}$/), name: z.string().max(60) }))
      .max(20)
      .default([]),
    photo: photo.nullable().default(null),
    /** The customer wants the work done at once, without a question before every change. */
    auto: z.boolean().default(false),
    consent: z.literal(true, { error: 'Avval AI xizmatiga rozilik bering' }),
  })
  .refine((v) => v.messages.at(-1)?.from === 'men', 'Savol yozing')
  .refine((v) => (v.messages.at(-1)?.text.length ?? 0) <= CHAT_TEXT, 'Savol juda uzun, qisqaroq yozing');
export type ChatInput = z.output<typeof chatInput>;
export type ChatRequest = z.input<typeof chatInput>;

/** Sections the AI may offer to open. */
export const CHAT_SECTIONS = {
  'yangi-loyiha': ['/start', 'Yangi loyiha boshlash', 'butun uy, interyer, eksteryer, hovli yoki bitta bino'],
  uyim: ['/house', 'Uyimni ochish', 'mijoz uyi, umumiy'],
  xonalar: ['/house/plan', 'Xonalar rejasi', 'uy rejasi, 2D va 3D, devor, pol, mebel'],
  'ichi-3d': ['/house/design', 'Uy ichi 3D da', 'xonalar 3D da, devor, pol va mebel rangi'],
  tashqi: ['/house/front', 'Tashqi ko‘rinish', 'fasad uslubi va 3D'],
  hovli: ['/house/plot', 'Hovli', 'darvoza, garaj, bog‘, tandir, hovuz'],
  'uy-materiali': ['/house/materials', 'Uyim materiallari', 'butun uyga ketadigan material miqdori'],
  katalog: ['/house/catalog', 'Uy katalogini olish', 'PDF katalog buyurtmasi'],
  hammom: ['/catalogs', 'Hammom bo‘limi', 'hammom kataloglari, yangisini tuzish'],
  mehmonxona: ['/room/mehmonxona', 'Mehmonxonani bezash', 'bitta xona interyeri'],
  yotoqxona: ['/room/yotoqxona', 'Yotoqxonani bezash', 'bitta xona interyeri'],
  oshxona: ['/room/oshxona', 'Oshxonani bezash', 'bitta xona interyeri'],
  'ish-xonasi': ['/room/ish-xonasi', 'Ish xonasini bezash', 'bitta xona interyeri'],
  bino: ['/start/building', 'Bitta bino loyihasi', 'garaj, yozgi oshxona, molxona, tovuqxona, tandir, hovuz'],
  narxlar: ['/materials', 'Narxlarni ko‘rish', 'hamma material narxi va do‘konlar'],
  kalkulyatorlar: ['/tools/calc', 'Kalkulyatorlar', 'material hisobi'],
  uslublar: ['/tools/styles', 'Hammom uslublari', 'tayyor ko‘rinishlar'],
  maslahatlar: ['/tools/guides', 'Maslahatlar', 'qisqa qo‘llanmalar'],
  mijozlar: ['/stories', 'Mijozlar uylari', 'haqiqiy mijozlar uyi va fikri'],
  'tayyor-ishlar': ['/ishlar', 'Tayyor ishlarim', 'saqlangan uy, xonalar, hammom kataloglari, tayyor PDF va buyurtmalar'],
  yordam: ['/tools/help', 'Yordam so‘rash', 'telefon qoldirish, odam qo‘ng‘iroq qiladi'],
} as const satisfies Record<string, readonly [to: string, name: string, about: string]>;
export type ChatSection = keyof typeof CHAT_SECTIONS;

/** Without a house its own screens are empty, so the way to make one opens instead. */
const WITHOUT_HOUSE: Partial<Record<ChatSection, [to: string, name: string]>> = {
  uyim: ['/start?goal=uy', 'Uy loyihasini boshlash'],
  xonalar: ['/start?goal=uy', 'Uy loyihasini boshlash'],
  'ichi-3d': ['/start?goal=uy', 'Uy loyihasini boshlash'],
  'uy-materiali': ['/start?goal=uy', 'Uy loyihasini boshlash'],
  katalog: ['/start?goal=uy', 'Uy loyihasini boshlash'],
  tashqi: ['/start?goal=tashqi', 'Tashqi ko‘rinishni boshlash'],
  hovli: ['/start?goal=hovli', 'Hovli loyihasini boshlash'],
};
export function openSection(id: ChatSection, hasHouse: boolean): ChatAction {
  const [to, name] = (hasHouse ? undefined : WITHOUT_HOUSE[id]) ?? CHAT_SECTIONS[id];
  return { kind: 'och', name, to };
}
/** Words that tell which section is meant, the narrower ones first. */
const SECTION_WORDS: [ChatSection, RegExp][] = [
  ['hammom', /hammom|vannaxona|\bdush|ванн|душ/],
  ['hovli', /hovli|bog'|darvoza|landshaft|двор|сад/],
  ['bino', /garaj|molxona|tovuqxona|tandir|hovuz|гараж|бассейн/],
  ['tashqi', /tashqi|fasad|eksteryer|фасад/],
  ['mehmonxona', /mehmonxona|гостин/],
  ['yotoqxona', /yotoqxona|спальн/],
  ['oshxona', /oshxona|кухн/],
  ['ish-xonasi', /ish xona|kabinet|кабинет/],
  ['kalkulyatorlar', /kalkulyator|hisobla|qancha (ketadi|kerak)|сколько нужно/],
  ['narxlar', /narx|do'kon|sement|qancha tur|цен|магазин/],
  ['ichi-3d', /\b3d\b/],
  ['tayyor-ishlar', /tayyor|saqlangan|ishlarim|готов/],
  ['katalog', /katalog|pdf|каталог/],
  ['xonalar', /xona|reja|план|комнат/],
  ['yordam', /telefon qil|qo'ng'iroq|operator|оператор/],
  ['maslahatlar', /maslahat|usta\b|совет|мастер/],
];
/** The sections a talk is about, at most two; a new project when no word says more. */
export function sectionsIn(text: string): ChatSection[] {
  const plain = text.toLowerCase().replace(/[‘’ʻʼ`]/g, "'");
  const found = SECTION_WORDS.filter(([, words]) => words.test(plain)).map(([id]) => id);
  return found.length ? found.slice(0, 2) : ['yangi-loyiha'];
}

/** What opens inside the talk itself. Everything else opens over it, and the talk stays. */
export type ChatCard =
  | { card: 'uy'; tab: 'olcham' | 'reja' | 'ichi' | 'tashqi' | 'hovli' }
  | { card: 'boshlash'; goal: 'uy' | 'tashqi' | 'hovli' }
  | { card: 'miqdor' }
  /** Drawings of the house, ready to read. */
  | { card: 'pdf'; part: PdfPart }
  | { card: 'ishlar' }
  | { card: 'hammom'; id: string }
  | { card: 'royxat'; list: ChatList }
  | { card: 'buyurtma' }
  | { card: 'narx'; id: string };
/** Lists to choose from, shown in the talk as they are. */
const LISTS = { '/start': 'yangi', '/start/interior': 'xona', '/start/building': 'bino', '/catalogs': 'hammom', '/materials': 'narxlar', '/tools/calc': 'hisob', '/tools/guides': 'maslahat' } as const;
export type ChatList = (typeof LISTS)[keyof typeof LISTS];
const HOUSE_TABS = { '/house': 'tashqi', '/house/edit': 'olcham', '/house/new': 'olcham', '/house/plan': 'reja', '/house/design': 'ichi', '/house/front': 'tashqi', '/house/plot': 'hovli' } as const;
export function cardOf(to: string, hasHouse: boolean): ChatCard | null {
  const [path = '', query] = to.split('?');
  const goal = new URLSearchParams(query).get('goal');
  const tab = Object.hasOwn(HOUSE_TABS, path) ? HOUSE_TABS[path as keyof typeof HOUSE_TABS] : undefined;
  if (path === '/start' && (goal === 'uy' || goal === 'tashqi' || goal === 'hovli'))
    return hasHouse ? { card: 'uy', tab: goal === 'uy' ? 'reja' : goal } : { card: 'boshlash', goal };
  if (path.startsWith('/house') && !hasHouse) return { card: 'boshlash', goal: tab === 'hovli' ? 'hovli' : path === '/house/front' ? 'tashqi' : 'uy' };
  if (tab) return { card: 'uy', tab };
  const part = PDF_PARTS.find((p) => path === `/pdf/${p}`);
  if (part) return hasHouse ? { card: 'pdf', part } : { card: 'boshlash', goal: 'uy' };
  if (path === '/house/materials') return { card: 'miqdor' };
  if (path === '/house/catalog') return { card: 'buyurtma' };
  if (path === '/ishlar') return { card: 'ishlar' };
  const bath = /^\/projects\/([\w-]{1,80})$/.exec(path)?.[1];
  if (bath) return { card: 'hammom', id: bath };
  if (Object.hasOwn(LISTS, path)) return { card: 'royxat', list: LISTS[path as keyof typeof LISTS] };
  const material = /^\/materials\/([\w-]{1,80})$/.exec(path)?.[1];
  return material ? { card: 'narx', id: material } : null;
}

/** What the customer was looking at, and what is usually asked there. */
const PLACES: [RegExp, string, string[]][] = [
  [/^\/materials\/[^/]+$/, 'bitta material narxi', ['Bu material qancha turadi?', 'Olishda nimaga qaray?', 'Menga qancha kerak?']],
  [/^\/materials/, 'material narxlari', ['Sement qancha turadi?', 'Qaysi material narxi topilmagan?', 'Yaqin do‘konlar qaysi?']],
  [/^\/tools\/calc/, 'kalkulyatorlar', ['30 m² devorga qancha bo‘yoq ketadi?', '20 m² pol uchun styajka hisobla', 'Zaxirani necha foiz olay?']],
  [/^\/(projects|catalogs|new|ai|tools\/styles)/, 'hammom katalogi', ['Hammomim qancha turadi?', 'Nimada tejasam bo‘ladi?', 'Dush yaxshimi yoki vanna?']],
  [/^\/house\/(plan|edit|new)/, 'uy rejasi', ['Uyimning kamchiligi bormi?', 'Yotoqxonani 4 ta qilsa bo‘ladimi?', 'Xonalarim yetarlicha kattami?']],
  [/^\/house\/front/, 'uyning tashqi ko‘rinishi', ['Tekis tom yaxshimi yoki qiya tom?', 'Milliy ko‘rinish qilib ber', 'Fasadga nima yaxshi?']],
  [/^\/house\/plot/, 'hovli', ['Hovlimga nima kerak?', 'Molxona uydan qancha uzoq bo‘lsin?', 'Qaysi daraxt ekay?']],
  [/^\/house\/materials/, 'uyga ketadigan materiallar', ['Uyimga qancha g‘isht ketadi?', 'Nimadan boshlab olay?', 'G‘isht narxi qancha?']],
  [/^\/house/, 'mijozning uyi', ['Uyimning kamchiligi bormi?', 'Uyimga qancha material ketadi?', 'Keyin nima qilay?']],
  [/^\/room/, 'bitta xona interyeri', ['Kichik xonani qanday keng ko‘rsatsa bo‘ladi?', 'Polga laminat yaxshimi yoki parket?', 'Oboy qancha ketadi?']],
];
const ANYWHERE = ['8 sotix yerga 2 qavatli uy tuz', 'Sement qancha turadi?', '2,5 × 2 m hammom qancha turadi?', 'Usta bilan qanday kelishay?'];
const placeOf = (path: string) => PLACES.find(([at]) => at.test(path));
export const placeName = (path: string): string => placeOf(path)?.[1] ?? '';
export const questionsFor = (path: string): string[] => placeOf(path)?.[2] ?? ANYWHERE;
