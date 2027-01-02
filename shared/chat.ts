/** The AI chat: what goes to the server, what comes back, and the changes a customer can take over with one tap. */
import { z } from 'zod';
import { STYLES, photo, type ProjectInput } from './domain.js';
import { setFreeStoreys } from './free-edit.js';
import { setCount } from './house-edit.js';
import { CEILINGS, FRONTS, SHAPES, bedroomCount, houseInput, makeHouse, type House, type HouseInput } from './house-maker.js';
import { FENCES, FENCE_RANGE, GATES, withFence } from './fence-look.js';
import { COLOUR_NAMES, COLOUR_WORDS, COVERS, FINISHES, ROOFS, ROOF_ADDS, ROOF_KINDS, MOST_ADDS, clampTo, withOutside, withRoof, withWall, type RoofAddKind } from './outside-look.js';
import { roomWish, roomWishText, roomsWished } from './room-wish.js';
import { PLOT_SHAPES, isRect, shapedPlot } from './plot-shape.js';
import { THINGS, THING_KINDS } from './yard-things.js';

export const CHAT_TEXT = 1000;
/** How much of the talk goes along with a question. */
export const CHAT_MEMORY = 12;

const colourWord = z.enum(COLOUR_NAMES);
/** The outside in words: the roof, the walls and their colours. */
const lookWish = z
  .object({
    roof: z.enum(ROOF_KINDS),
    /** Degrees. */
    pitch: z.number().int().min(5).max(80),
    cover: z.enum(COVERS.map((c) => c.id)),
    roofColour: colourWord,
    roofAdd: z.array(z.enum(Object.keys(ROOF_ADDS) as [RoofAddKind, ...RoofAddKind[]])).max(4),
    finish: z.enum(FINISHES.map((f) => f.id)),
    wallColour: colourWord,
    frameColour: colourWord,
    doorColour: colourWord,
    porch: z.boolean(),
  })
  .partial();
/** The shape of the plot, its fence and its gate in words. */
const yardLookWish = z
  .object({
    plotShape: z.enum(PLOT_SHAPES.map((s) => s.id)),
    fence: z.enum(FENCES.map((f) => f.id)),
    fenceColour: colourWord,
    /** Millimetres. */
    fenceHeight: z.number().int().min(FENCE_RANGE[0]).max(FENCE_RANGE[1]),
    gate: z.enum(GATES.map((g) => g.id)),
    gateColour: colourWord,
    gateRoof: z.boolean(),
    gateSide: z.enum(['chap', 'ong']),
  })
  .partial();
type LookWish = z.infer<typeof lookWish>;
type YardLookWish = z.infer<typeof yardLookWish>;

/** What the customer asked to change in the house. Only what was named is here. */
export const houseWish = z.object({
  plotWidth: z.number().min(8).max(100).optional(),
  plotLength: z.number().min(8).max(100).optional(),
  storeys: z.union([z.literal(1), z.literal(2)]).optional(),
  bedrooms: z.number().int().min(1).max(8).optional(),
  bathrooms: z.number().int().min(1).max(4).optional(),
  /** A ready outline to begin from; what was drawn by hand goes. */
  shape: z.enum(SHAPES.map((s) => s.id)).optional(),
  /** Edits of single rooms and of the outline, in the order they were asked for. */
  rooms: z.array(roomWish).min(1).max(20).optional(),
  front: z.enum(FRONTS.map((f) => f.id)).optional(),
  /** Millimetres. */
  ceiling: houseInput.shape.ceiling,
  yardAdd: z.array(z.enum(THING_KINDS)).max(THING_KINDS.length).optional(),
  yardRemove: z.array(z.enum(THING_KINDS)).max(THING_KINDS.length).optional(),
  look: lookWish.optional(),
  yardLook: yardLookWish.optional(),
  /** The house there is now does not fit: a new one is made in its place. */
  fresh: z.literal(true).optional(),
});
export type HouseWish = z.infer<typeof houseWish>;

/** What was set by hand on one plan means nothing on another one. */
const AFRESH = { wide: undefined, gaps: undefined, split: undefined, rooms: undefined, free: undefined, back: undefined, notchAt: undefined, size: undefined };

function dressed(input: HouseInput, look: LookWish): HouseInput {
  let own = input.outside;
  const roof = {
    ...(look.roof && { kind: look.roof, pitch: undefined, turn: undefined }),
    ...(look.cover && { cover: look.cover }),
    ...(look.roofColour && { colour: COLOUR_WORDS[look.roofColour] }),
  };
  if (Object.keys(roof).length) own = withRoof(own, roof);
  const kind = look.roof ?? own?.roof?.kind ?? FRONTS.find((f) => f.id === input.front)!.roof;
  if (look.pitch !== undefined && kind !== 'flat') own = withRoof(own, { pitch: clampTo(look.pitch, ROOFS[kind].range) });
  if (look.finish || look.wallColour) own = withWall(own, 'hamma', { ...(look.finish && { finish: look.finish }), ...(look.wallColour && { colour: COLOUR_WORDS[look.wallColour] }) });
  if (look.frameColour) own = withOutside(own, { frame: COLOUR_WORDS[look.frameColour] });
  if (look.doorColour) own = withOutside(own, { door: COLOUR_WORDS[look.doorColour] });
  if (look.porch !== undefined) own = withOutside(own, { porch: look.porch ? { depth: 1800 } : false });
  if (look.roofAdd?.length) {
    const house = makeHouse({ ...input, outside: own });
    const was = own?.roof?.adds ?? [];
    const front = was.filter((a) => a.side === 'old').length;
    if (house) own = withRoof(own, { adds: [...was, ...look.roofAdd.map((k, i) => ({ kind: k, side: 'old' as const, at: Math.round(house.w * ([0.5, 0.2, 0.8, 0.35, 0.65][(front + i) % 5] ?? 0.5)) }))].slice(0, MOST_ADDS) });
  }
  return { ...input, outside: own };
}
function fenced(input: HouseInput, look: YardLookWish): HouseInput {
  let yard = { ...input.yard };
  if (look.plotShape) {
    const corners = shapedPlot(look.plotShape, input.plotWidth * 1000, input.plotLength * 1000);
    yard = { ...yard, corners: isRect(corners) ? undefined : corners };
  }
  const fence = { ...(look.fence && { kind: look.fence }), ...(look.fenceColour && { colour: COLOUR_WORDS[look.fenceColour] }), ...(look.fenceHeight && { height: look.fenceHeight }) };
  if (Object.keys(fence).length) yard = { ...yard, fence: withFence(yard.fence, 'hamma', fence) };
  const gate = { ...(look.gate && { style: look.gate, colour: undefined }), ...(look.gateColour && { colour: COLOUR_WORDS[look.gateColour] }), ...(look.gateRoof !== undefined && { roof: look.gateRoof }), ...(look.gateSide && { at: undefined }) };
  if (Object.keys(gate).length) yard = { ...yard, entrance: { ...yard.entrance, ...gate } };
  if (look.gateSide) yard = { ...yard, gate: look.gateSide };
  return { ...input, yard };
}

/** The same house with the wish in it, or null when that does not fit. `base` is null when there is no house yet. */
export function wishedHouse(base: HouseInput | null, wish: HouseWish): House | null {
  const result = tryWish(base, wish);
  return typeof result === 'string' ? null : result;
}
/** The same, but what does not fit comes back as words, empty when there are none. */
export function tryWish(now: HouseInput | null, wish: HouseWish): House | string {
  const base = wish.fresh ? null : now;
  const { fresh: _, bedrooms, bathrooms, rooms, shape, yardAdd = [], yardRemove = [], look, yardLook, ...plain } = wish;
  if (!base && !(wish.plotWidth && wish.plotLength)) return '';
  const start: HouseInput = base ?? { plotLength: 30, plotWidth: 20, storeys: 1, bedrooms: 3, front: 'zamonaviy', ...(now?.street && { street: now.street }) };
  const named = Object.fromEntries(Object.entries(plain).filter(([, v]) => v !== undefined)) as Partial<HouseInput>;
  let input: HouseInput = { ...start, ...named, ...(shape ? { ...AFRESH, notch: undefined, shape } : {}) };
  if (wish.storeys && wish.storeys !== start.storeys) {
    // A house drawn by hand keeps its walls; the other ones begin from their plan again.
    const own = !shape && start.free ? makeHouse({ ...input, storeys: start.storeys }) : null;
    input = { ...input, ...((own && setFreeStoreys(own, wish.storeys)) || AFRESH) };
  }
  if (bedrooms && bedrooms !== bedroomCount(input)) {
    // The ready plans are the best start; only what they do not have is put together from rooms.
    const ready: HouseInput | null = !input.rooms && !input.free && (bedrooms === 2 || bedrooms === 3 || bedrooms === 4) ? { ...input, ...AFRESH, bedrooms } : null;
    if (ready && makeHouse(ready)) input = ready;
    else {
      const now = makeHouse(input);
      const edit = now && setCount(now, 'bedroom', bedrooms);
      if (!edit) return '';
      input = { ...input, ...edit };
    }
  }
  if (bathrooms) {
    const now = makeHouse(input);
    const edit = now && setCount(now, 'bathroom', bathrooms);
    if (!edit) return '';
    input = { ...input, ...edit };
  }
  if (rooms) {
    const now = makeHouse(input);
    const next = now ? roomsWished(now, rooms) : '';
    if (typeof next === 'string') return next;
    input = next.input;
  }
  if (yardAdd.length || yardRemove.length) {
    const things = { ...input.yard?.things };
    for (const kind of yardRemove) things[kind] = false;
    // What stands there already keeps its place and its size.
    for (const kind of yardAdd) things[kind] ||= {};
    input = { ...input, yard: { ...input.yard, things } };
  }
  // Another style starts with its own roof, walls and colours.
  if (wish.front && wish.front !== start.front) input = { ...input, outside: undefined };
  if (look) input = dressed(input, look);
  if (yardLook) input = fenced(input, yardLook);
  return makeHouse(input) ?? '';
}

const names = (kinds: readonly (typeof THING_KINDS)[number][]) => kinds.map((k) => THINGS[k].name.toLowerCase()).join(', ');
/** Two wishes for one house; the later one wins. */
export function joinWishes(before: HouseWish, later: HouseWish): HouseWish {
  let b = later;
  // A ready shape puts aside what was drawn before it.
  const a = later.shape ? { ...before, rooms: undefined } : before;
  // Counts asked for after edits of single rooms come after them too.
  if (a.rooms && !b.shape) {
    const { bedrooms, bathrooms, ...rest } = b;
    const counts = [bedrooms && { do: 'soni' as const, use: 'bedroom' as const, count: bedrooms }, bathrooms && { do: 'soni' as const, use: 'bathroom' as const, count: bathrooms }].filter((x) => !!x);
    b = { ...rest, rooms: [...a.rooms, ...counts, ...(rest.rooms ?? [])] };
  }
  const yardAdd = [...new Set([...(a.yardAdd ?? []).filter((k) => !b.yardRemove?.includes(k)), ...(b.yardAdd ?? [])])];
  const yardRemove = [...new Set([...(a.yardRemove ?? []).filter((k) => !b.yardAdd?.includes(k)), ...(b.yardRemove ?? [])])];
  const { yardAdd: _a, yardRemove: _b, rooms, ...plain } = { ...a, ...b };
  const look = { ...a.look, ...b.look };
  const yardLook = { ...a.yardLook, ...b.yardLook };
  return { ...plain, ...(rooms && { rooms }), ...(Object.keys(look).length && { look }), ...(Object.keys(yardLook).length && { yardLook }), ...(yardAdd.length && { yardAdd }), ...(yardRemove.length && { yardRemove }) };
}
export function wishText(wish: HouseWish): string {
  const { look = {}, yardLook = {} } = wish;
  const named = <T extends { id: string; name: string }>(list: readonly T[], id: string | undefined) => list.find((x) => x.id === id)?.name.toLowerCase();
  return [
    wish.fresh ? 'eskisining o‘rniga yangi uy' : '',
    wish.plotWidth && wish.plotLength ? `yer ${wish.plotWidth} × ${wish.plotLength} m`.replaceAll('.', ',') : '',
    wish.plotWidth && !wish.plotLength ? `yer eni ${String(wish.plotWidth).replace('.', ',')} m` : '',
    wish.plotLength && !wish.plotWidth ? `yer uzunligi ${String(wish.plotLength).replace('.', ',')} m` : '',
    wish.storeys ? `${wish.storeys} qavat` : '',
    wish.bedrooms ? `${wish.bedrooms} yotoqxona` : '',
    wish.bathrooms ? `${wish.bathrooms} hammom` : '',
    wish.shape ? `${SHAPES.find((s) => s.id === wish.shape)?.name.toLowerCase()} uy` : '',
    ...(wish.rooms ?? []).map(roomWishText),
    wish.front ? `“${FRONTS.find((f) => f.id === wish.front)?.name}” ko‘rinish` : '',
    wish.ceiling ? `shift ${String(wish.ceiling / 1000).replace('.', ',')} m` : '',
    look.roof ? `${ROOFS[look.roof].name.toLowerCase()} tom` : '',
    look.pitch ? `tom qiyaligi ${look.pitch}°` : '',
    look.cover ? `tomga ${named(COVERS, look.cover)}` : '',
    look.roofColour ? `tom rangi ${look.roofColour}` : '',
    look.roofAdd?.length ? `tomga ${look.roofAdd.map((k) => ROOF_ADDS[k].name.toLowerCase()).join(', ')}` : '',
    look.finish ? `devor pardozi ${named(FINISHES, look.finish)}` : '',
    look.wallColour ? `devor rangi ${look.wallColour}` : '',
    look.frameColour ? `rom rangi ${look.frameColour}` : '',
    look.doorColour ? `eshik rangi ${look.doorColour}` : '',
    look.porch === undefined ? '' : look.porch ? 'ayvonli' : 'ayvonsiz',
    yardLook.plotShape ? `yer shakli ${named(PLOT_SHAPES, yardLook.plotShape)}` : '',
    yardLook.fence ? `hovli devori ${named(FENCES, yardLook.fence)}` : '',
    yardLook.fenceColour ? `hovli devori rangi ${yardLook.fenceColour}` : '',
    yardLook.fenceHeight ? `hovli devori ${String(yardLook.fenceHeight / 1000).replace('.', ',')} m` : '',
    yardLook.gate ? `darvoza ${named(GATES, yardLook.gate)}` : '',
    yardLook.gateColour ? `darvoza rangi ${yardLook.gateColour}` : '',
    yardLook.gateRoof === undefined ? '' : yardLook.gateRoof ? 'darvoza usti tomli' : 'darvoza usti tomsiz',
    yardLook.gateSide ? `darvoza ${yardLook.gateSide === 'ong' ? 'o‘ngda' : 'chapda'}` : '',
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
