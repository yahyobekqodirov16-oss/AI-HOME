/**
 * What the customer chooses for the house: walls, floors, carpets, doors, furniture. One list for everything: the 3D on
 * the phone, the pictures of the catalog and the amounts of material all read it, so the choice is the same everywhere.
 */
import { z } from 'zod';
import type { HouseInput, HouseSpace, RoomUse } from './house-maker.js';

/** `map`: a photo of Poly Haven (CC0) that render/get_assets.py has already put on the drawing computer. */
interface Finish {
  readonly id: string;
  readonly name: string;
  readonly color: string;
  readonly map?: string;
  /** Metres that one photo covers. */
  readonly size?: number;
  /** The photo keeps its own colours. */
  readonly own?: boolean;
}
export const WALLS = [
  { id: 'oq', name: 'Oq', color: '#f0eee9' },
  { id: 'sut', name: 'Sutrang', color: '#efe2c9' },
  { id: 'qum', name: 'Qumrang', color: '#d9c2a4' },
  { id: 'kulrang', name: 'Kulrang', color: '#c6c8c9' },
  { id: 'toq-kulrang', name: 'To‘q kulrang', color: '#74797c' },
  { id: 'yashil', name: 'Och yashil', color: '#bcc7ae' },
  { id: 'toq-yashil', name: 'To‘q yashil', color: '#586b59' },
  { id: 'moviy', name: 'Moviy', color: '#b7c8d3' },
  { id: 'kok', name: 'To‘q ko‘k', color: '#43586d' },
  { id: 'pushti', name: 'Pushti', color: '#dfc0b6' },
  { id: 'terrakota', name: 'Terrakota', color: '#b67a5e' },
  { id: 'gisht', name: 'G‘isht', color: '#9a5a42', map: 'red_brick', size: 1.55, own: true },
  { id: 'yogoch', name: 'Yog‘och', color: '#a87c50', map: 'oak_veneer_01', size: 1.4 },
  { id: 'beton', name: 'Beton', color: '#aaa8a2', map: 'concrete_wall_008', size: 2.4 },
] as const satisfies readonly Finish[];
export const FLOORS = [
  { id: 'eman', name: 'Eman laminat', kind: 'Laminat', color: '#b98f62', map: 'laminate_floor_02', size: 2.2, own: true },
  { id: 'oq-eman', name: 'Och laminat', kind: 'Laminat', color: '#d2bd9c', map: 'laminate_floor_02', size: 2.2 },
  { id: 'yongoq', name: 'Yong‘oq laminat', kind: 'Laminat', color: '#6f4a2f', map: 'laminate_floor_02', size: 2.2 },
  { id: 'kul-laminat', name: 'Kulrang laminat', kind: 'Laminat', color: '#a19a90', map: 'laminate_floor_02', size: 2.2 },
  { id: 'archa', name: 'Archa parket', kind: 'Parket', color: '#a5713f', map: 'herringbone_parquet', size: 1.9, own: true },
  { id: 'och-plitka', name: 'Och plitka', kind: 'Plitka', color: '#cfcac0', map: 'grey_tiles', size: 2.4 },
  { id: 'toq-plitka', name: 'To‘q plitka', kind: 'Plitka', color: '#66696a', map: 'grey_tiles', size: 2.4 },
  { id: 'marmar', name: 'Och marmar', kind: 'Plitka', color: '#d9cfbd', map: 'marble_01', size: 2.2 },
  { id: 'toq-marmar', name: 'To‘q marmar', kind: 'Plitka', color: '#4c4f52', map: 'marble_01', size: 2.2 },
] as const satisfies readonly (Finish & { kind: 'Laminat' | 'Parket' | 'Plitka' })[];
/** Ground, border, figures, small figures. The drawing itself is in shared/carpet.ts. */
export const RUGS = [
  { id: 'yoq', name: 'Gilamsiz', colors: null },
  { id: 'qizil', name: 'Qizil milliy', colors: ['#7d211c', '#3b1412', '#d9b678', '#ece0c4'] },
  { id: 'kok', name: 'Ko‘k milliy', colors: ['#21405f', '#14263a', '#c9a35c', '#e9e0cb'] },
  { id: 'yashil', name: 'Yashil milliy', colors: ['#3c5a47', '#22352a', '#c8b06f', '#ece4cd'] },
  { id: 'qora', name: 'Qora-oq', colors: ['#dcd8cf', '#2b2c2d', '#2b2c2d', '#8c8a84'] },
  { id: 'bej', name: 'Bej, naqshsiz', colors: ['#c9b89d', '#b3a184', null, null] },
  { id: 'kulrang', name: 'Kulrang, naqshsiz', colors: ['#8f9396', '#74787b', null, null] },
] as const;
export const SOFTS = [
  { id: 'bej', name: 'Bej', color: '#b8a88f' },
  { id: 'kulrang', name: 'Kulrang', color: '#83878a' },
  { id: 'yashil', name: 'Yashil', color: '#5f6f5b' },
  { id: 'kok', name: 'Ko‘k', color: '#48617a' },
  { id: 'qizil', name: 'Qizil', color: '#8c2f2a' },
  { id: 'jigar', name: 'Jigarrang', color: '#7a573f' },
] as const satisfies readonly Finish[];
export const WOODS = [
  { id: 'eman', name: 'Eman', color: '#b88a58' },
  { id: 'yongoq', name: 'Yong‘oq', color: '#6b452a' },
  { id: 'oq', name: 'Oq', color: '#e9e6dd' },
  { id: 'qora', name: 'Qora', color: '#33312f' },
] as const satisfies readonly Finish[];
export const DOORS = [
  { id: 'silliq', name: 'Silliq' },
  { id: 'panel', name: 'Panelli' },
  { id: 'oynali', name: 'Oynali' },
] as const;
export const DOOR_COLORS = [
  { id: 'oq', name: 'Oq', color: '#f3f2ee' },
  { id: 'eman', name: 'Eman', color: '#b88a58' },
  { id: 'yongoq', name: 'Yong‘oq', color: '#6b452a' },
  { id: 'kulrang', name: 'Kulrang', color: '#7d8083' },
  { id: 'qora', name: 'Qora', color: '#2b2d2f' },
] as const satisfies readonly Finish[];
/** Null: as the front of the house has it. */
export const FRAMES = [
  { id: 'oq', name: 'Oq', color: '#f4f3ee' },
  { id: 'jigar', name: 'Jigarrang', color: '#553522' },
  { id: 'kulrang', name: 'To‘q kulrang', color: '#4a4e51' },
  { id: 'qora', name: 'Qora', color: '#232527' },
] as const satisfies readonly Finish[];

type Id<T extends readonly { id: string }[]> = T[number]['id'];
const ids = <T extends string>(list: readonly { readonly id: T }[]) => z.enum(list.map((x) => x.id) as [T, ...T[]]);
/** Ways to stand the furniture in a room, see `furnish` in house-maker.ts. */
export const PLACES = 3;
/** Kinds of things as the phone sorts them. */
export const GROUPS = [
  { id: 'dam', name: 'O‘tirish' },
  { id: 'uyqu', name: 'Uyqu' },
  { id: 'stol', name: 'Stol' },
  { id: 'saqlash', name: 'Saqlash' },
  { id: 'bezak', name: 'Bezak' },
] as const;
export type GroupId = (typeof GROUPS)[number]['id'];
/** Things that can stand in a room: name, usual size in millimetres, rooms where the phone offers it. */
export const PIECES = {
  sofa: { name: 'Divan', w: 2200, d: 880, group: 'dam', uses: ['living', 'office'] },
  cornersofa: { name: 'Burchak divan', w: 2700, d: 1650, group: 'dam', uses: ['living'] },
  armchair: { name: 'Kreslo', w: 850, d: 850, group: 'dam', uses: ['living', 'bedroom', 'office'] },
  rocker: { name: 'Tebranma kreslo', w: 700, d: 950, group: 'dam', uses: ['living', 'bedroom'] },
  daybed: { name: 'Kushetka', w: 1700, d: 750, group: 'dam', uses: ['living', 'bedroom'] },
  chair: { name: 'Stul', w: 450, d: 450, group: 'dam', uses: ['kitchen', 'living'] },
  barstool: { name: 'Baland stul', w: 400, d: 400, group: 'dam', uses: ['kitchen'] },
  pouf: { name: 'Puf', w: 500, d: 500, group: 'dam', uses: ['living', 'bedroom', 'hallway'] },
  bench: { name: 'Banketka', w: 1200, d: 400, group: 'dam', uses: ['bedroom', 'hallway', 'living'] },
  korpacha: { name: 'Ko‘rpacha', w: 2000, d: 700, group: 'dam', uses: ['living'] },
  officechair: { name: 'Ish kreslosi', w: 650, d: 650, group: 'dam', uses: ['bedroom', 'office'] },
  table: { name: 'Stol', w: 1200, d: 800, group: 'stol', uses: ['kitchen', 'living'] },
  coffeetable: { name: 'Jurnal stoli', w: 1100, d: 600, group: 'stol', uses: ['living'] },
  yonstol: { name: 'Yon stol', w: 450, d: 450, group: 'stol', uses: ['living', 'bedroom', 'office'] },
  xontaxta: { name: 'Xontaxta', w: 1400, d: 900, group: 'stol', uses: ['living'] },
  desk: { name: 'Ish stoli', w: 1200, d: 600, group: 'stol', uses: ['bedroom', 'office'] },
  pardoz: { name: 'Pardoz stoli', w: 1000, d: 450, group: 'stol', uses: ['bedroom'] },
  konsol: { name: 'Konsol stol', w: 1000, d: 350, group: 'stol', uses: ['hallway', 'living'] },
  orol: { name: 'Oshxona oroli', w: 1500, d: 800, group: 'stol', uses: ['kitchen'] },
  bed: { name: 'Karavot', w: 1600, d: 2000, group: 'uyqu', uses: ['bedroom'] },
  kidbed: { name: 'Bolalar karavoti', w: 950, d: 1750, group: 'uyqu', uses: ['bedroom'] },
  bunkbed: { name: 'Ikki qavatli karavot', w: 1000, d: 2050, group: 'uyqu', uses: ['bedroom'] },
  cot: { name: 'Beshik', w: 1050, d: 560, group: 'uyqu', uses: ['bedroom'] },
  nightstand: { name: 'Tumba', w: 450, d: 450, group: 'uyqu', uses: ['bedroom'] },
  wardrobe: { name: 'Shkaf', w: 1800, d: 600, group: 'saqlash', uses: ['bedroom', 'living', 'hallway', 'storage'] },
  dresser: { name: 'Komod', w: 1000, d: 450, group: 'saqlash', uses: ['bedroom', 'living', 'hallway'] },
  bookshelf: { name: 'Javon', w: 1200, d: 300, group: 'saqlash', uses: ['living', 'office', 'bedroom', 'storage'] },
  sideboard: { name: 'Bufet', w: 1500, d: 450, group: 'saqlash', uses: ['kitchen', 'living'] },
  vitrina: { name: 'Vitrina', w: 900, d: 420, group: 'saqlash', uses: ['living'] },
  sandiq: { name: 'Sandiq', w: 1100, d: 520, group: 'saqlash', uses: ['living', 'bedroom'] },
  toybox: { name: 'O‘yinchoq javoni', w: 1000, d: 380, group: 'saqlash', uses: ['bedroom'] },
  filecab: { name: 'Hujjat javoni', w: 800, d: 450, group: 'saqlash', uses: ['office'] },
  tvstand: { name: 'TV tumbasi', w: 1600, d: 400, group: 'saqlash', uses: ['living'] },
  shoecab: { name: 'Poyabzal javoni', w: 1000, d: 350, group: 'saqlash', uses: ['hallway'] },
  ilgich: { name: 'Kiyim ilgich', w: 900, d: 450, group: 'saqlash', uses: ['hallway', 'bedroom'] },
  lamp: { name: 'Chiroq', w: 400, d: 400, group: 'bezak', uses: ['living', 'bedroom', 'office'] },
  plant: { name: 'Gul', w: 500, d: 500, group: 'bezak', uses: ['living', 'bedroom', 'kitchen', 'office', 'hallway'] },
  oyna: { name: 'Oyna', w: 600, d: 450, group: 'bezak', uses: ['bedroom', 'hallway'] },
  soat: { name: 'Tik soat', w: 450, d: 300, group: 'bezak', uses: ['living', 'hallway'] },
  pianino: { name: 'Pianino', w: 1500, d: 650, group: 'bezak', uses: ['living'] },
  akvarium: { name: 'Akvarium', w: 1000, d: 400, group: 'bezak', uses: ['living', 'office'] },
  kamin: { name: 'Kamin', w: 1300, d: 380, group: 'bezak', uses: ['living'] },
  tv: { name: 'Televizor', w: 1230, d: 80, group: 'bezak', uses: [] },
  counter: { name: 'Oshxona mebeli', w: 2400, d: 600, group: 'saqlash', uses: [] },
  fridge: { name: 'Muzlatkich', w: 700, d: 700, group: 'saqlash', uses: [] },
  washer: { name: 'Kir mashinasi', w: 600, d: 600, group: 'saqlash', uses: [] },
  toilet: { name: 'Unitaz', w: 400, d: 700, group: 'bezak', uses: [] },
  vanity: { name: 'Rakovina', w: 600, d: 450, group: 'bezak', uses: [] },
  shower: { name: 'Dush', w: 900, d: 900, group: 'bezak', uses: [] },
  bathtub: { name: 'Vanna', w: 1700, d: 750, group: 'bezak', uses: [] },
  rug: { name: 'Gilam', w: 2400, d: 1700, group: 'bezak', uses: [] },
} as const satisfies Record<string, { name: string; w: number; d: number; group: GroupId; uses: readonly RoomUse[] }>;
export type PieceType = keyof typeof PIECES;
export const isPiece = (type: string): type is PieceType => type in PIECES;
/** Water and gas come to these: they stand where the pipes of the plan end. */
export const FIXED: ReadonlySet<string> = new Set(['counter', 'fridge', 'washer', 'toilet', 'vanity', 'shower', 'bathtub', 'rug', 'stair-u']);
/** Shapes of one kind of furniture; the bodies are in shared/piece-shapes.ts. Four of them follow the style of the house. */
export const MODELS = {
  sofa: [{ id: 'zamonaviy', name: 'Zamonaviy' }, { id: 'klassik', name: 'Klassik' }, { id: 'loft', name: 'Loft' }, { id: 'skandinav', name: 'Skandinav' }, { id: 'chester', name: 'Chester' }, { id: 'modul', name: 'Modulli' }],
  armchair: [{ id: 'zamonaviy', name: 'Zamonaviy' }, { id: 'klassik', name: 'Klassik' }, { id: 'loft', name: 'Loft' }, { id: 'skandinav', name: 'Skandinav' }, { id: 'quloqli', name: 'Quloqli' }, { id: 'bochka', name: 'Dumaloq' }],
  cornersofa: [{ id: 'zamonaviy', name: 'O‘ngga' }, { id: 'chap', name: 'Chapga' }, { id: 'loft', name: 'Loft' }, { id: 'skandinav', name: 'Skandinav' }],
  rocker: [{ id: 'zamonaviy', name: 'Yumshoq' }, { id: 'klassik', name: 'Yog‘och' }],
  daybed: [{ id: 'zamonaviy', name: 'Zamonaviy' }, { id: 'klassik', name: 'Klassik' }],
  chair: [{ id: 'zamonaviy', name: 'Yumshoq' }, { id: 'klassik', name: 'Yog‘och' }, { id: 'loft', name: 'Metall oyoq' }, { id: 'skandinav', name: 'Skandinav' }, { id: 'toqima', name: 'To‘qima' }],
  barstool: [{ id: 'zamonaviy', name: 'Yumshoq' }, { id: 'klassik', name: 'Suyanchiqli' }, { id: 'loft', name: 'Loft' }],
  pouf: [{ id: 'zamonaviy', name: 'Dumaloq' }, { id: 'loft', name: 'Kubik' }, { id: 'milliy', name: 'Milliy' }],
  bench: [{ id: 'zamonaviy', name: 'Yumshoq' }, { id: 'klassik', name: 'Klassik' }, { id: 'loft', name: 'Loft' }],
  officechair: [{ id: 'zamonaviy', name: 'Oddiy' }, { id: 'klassik', name: 'Rahbar' }, { id: 'loft', name: 'Ixcham' }],
  table: [{ id: 'zamonaviy', name: 'Oddiy' }, { id: 'klassik', name: 'Klassik' }, { id: 'loft', name: 'Loft' }, { id: 'skandinav', name: 'Skandinav' }, { id: 'dumaloq', name: 'Oval' }],
  coffeetable: [{ id: 'zamonaviy', name: 'Tokchali' }, { id: 'klassik', name: 'Dumaloq' }, { id: 'loft', name: 'Metall oyoq' }, { id: 'juft', name: 'Juft' }, { id: 'blok', name: 'Yaxlit' }],
  xontaxta: [{ id: 'zamonaviy', name: 'Oddiy' }, { id: 'klassik', name: 'O‘ymakor' }, { id: 'dumaloq', name: 'Oval' }],
  yonstol: [{ id: 'zamonaviy', name: 'Dumaloq' }, { id: 'klassik', name: 'Klassik' }, { id: 'loft', name: 'Loft' }],
  desk: [{ id: 'zamonaviy', name: 'Zamonaviy' }, { id: 'klassik', name: 'Klassik' }, { id: 'loft', name: 'Loft' }, { id: 'skandinav', name: 'Skandinav' }],
  pardoz: [{ id: 'zamonaviy', name: 'Dumaloq oyna' }, { id: 'klassik', name: 'Uch oyna' }, { id: 'loft', name: 'Chiroqli' }],
  konsol: [{ id: 'zamonaviy', name: 'Oynali' }, { id: 'klassik', name: 'Klassik' }, { id: 'loft', name: 'Savatli' }],
  orol: [{ id: 'zamonaviy', name: 'Zamonaviy' }, { id: 'klassik', name: 'Klassik' }, { id: 'loft', name: 'Ochiq' }],
  bed: [{ id: 'zamonaviy', name: 'Zamonaviy' }, { id: 'klassik', name: 'Klassik' }, { id: 'loft', name: 'Loft' }, { id: 'skandinav', name: 'Skandinav' }, { id: 'baxmal', name: 'Baland' }],
  kidbed: [{ id: 'zamonaviy', name: 'Oddiy' }, { id: 'uycha', name: 'Uycha' }, { id: 'mashina', name: 'Mashina' }],
  bunkbed: [{ id: 'zamonaviy', name: 'Yog‘och' }, { id: 'loft', name: 'Metall' }],
  cot: [{ id: 'zamonaviy', name: 'Panjarali' }, { id: 'milliy', name: 'Milliy beshik' }],
  nightstand: [{ id: 'zamonaviy', name: 'Zamonaviy' }, { id: 'klassik', name: 'Klassik' }, { id: 'loft', name: 'Loft' }, { id: 'skandinav', name: 'Skandinav' }],
  wardrobe: [{ id: 'zamonaviy', name: 'Zamonaviy' }, { id: 'klassik', name: 'Klassik' }, { id: 'loft', name: 'Loft' }, { id: 'skandinav', name: 'Kupe' }, { id: 'oynali', name: 'Oynali kupe' }, { id: 'ochiq', name: 'Ochiq' }],
  dresser: [{ id: 'zamonaviy', name: 'Zamonaviy' }, { id: 'klassik', name: 'Klassik' }, { id: 'loft', name: 'Loft' }, { id: 'skandinav', name: 'Skandinav' }],
  bookshelf: [{ id: 'zamonaviy', name: 'Zamonaviy' }, { id: 'klassik', name: 'Klassik' }, { id: 'loft', name: 'Loft' }, { id: 'skandinav', name: 'Narvon' }, { id: 'pogona', name: 'Pog‘onali' }],
  sideboard: [{ id: 'zamonaviy', name: 'Zamonaviy' }, { id: 'klassik', name: 'Oynali' }, { id: 'loft', name: 'Loft' }],
  vitrina: [{ id: 'zamonaviy', name: 'Metall' }, { id: 'klassik', name: 'Yog‘och' }],
  sandiq: [{ id: 'milliy', name: 'Milliy' }, { id: 'klassik', name: 'Oddiy' }],
  toybox: [{ id: 'zamonaviy', name: 'Baland' }, { id: 'past', name: 'Past' }],
  filecab: [{ id: 'zamonaviy', name: 'Papkali' }, { id: 'loft', name: 'Metall' }],
  tvstand: [{ id: 'zamonaviy', name: 'Zamonaviy' }, { id: 'klassik', name: 'Klassik' }, { id: 'loft', name: 'Loft' }, { id: 'skandinav', name: 'Skandinav' }],
  shoecab: [{ id: 'zamonaviy', name: 'Oynali' }, { id: 'klassik', name: 'Baland' }, { id: 'loft', name: 'Ochiq' }],
  ilgich: [{ id: 'zamonaviy', name: 'Tik' }, { id: 'loft', name: 'Keng' }],
  lamp: [{ id: 'zamonaviy', name: 'Zamonaviy' }, { id: 'klassik', name: 'Klassik' }, { id: 'loft', name: 'Uch oyoq' }, { id: 'skandinav', name: 'Egma' }, { id: 'shar', name: 'Sharli' }],
  plant: [{ id: 'zamonaviy', name: 'Bargli' }, { id: 'klassik', name: 'Baland' }, { id: 'skandinav', name: 'Limon' }, { id: 'loft', name: 'Kaktus' }],
  oyna: [{ id: 'zamonaviy', name: 'Arka' }, { id: 'klassik', name: 'Yog‘och' }, { id: 'loft', name: 'Deraza' }],
  soat: [{ id: 'klassik', name: 'Yog‘och' }, { id: 'loft', name: 'Qora' }],
  pianino: [{ id: 'zamonaviy', name: 'Qora' }, { id: 'klassik', name: 'Yog‘och' }],
  kamin: [{ id: 'zamonaviy', name: 'Tosh' }, { id: 'klassik', name: 'Klassik' }],
  fridge: [{ id: 'zamonaviy', name: 'Po‘lat' }, { id: 'oynali', name: 'Qora, ikki eshik' }, { id: 'klassik', name: 'Retro' }],
  washer: [{ id: 'zamonaviy', name: 'Oq' }, { id: 'loft', name: 'Qora' }],
  toilet: [{ id: 'zamonaviy', name: 'Osma' }, { id: 'klassik', name: 'Bakli' }],
  vanity: [{ id: 'zamonaviy', name: 'Zamonaviy' }, { id: 'klassik', name: 'Klassik' }, { id: 'loft', name: 'Loft' }],
  shower: [{ id: 'zamonaviy', name: 'Shisha' }, { id: 'loft', name: 'Qora ramka' }],
  bathtub: [{ id: 'zamonaviy', name: 'Devorli' }, { id: 'klassik', name: 'Oyoqli' }, { id: 'skandinav', name: 'Oval' }],
} as const;
const SHAPES = ['zamonaviy', 'klassik', 'loft', 'skandinav', 'chester', 'modul', 'quloqli', 'bochka', 'chap', 'toqima', 'milliy', 'dumaloq', 'juft', 'blok', 'baxmal', 'uycha', 'mashina', 'oynali', 'ochiq', 'pogona', 'past', 'shar'] as const;
export type ModelId = (typeof SHAPES)[number];
export const modelsOf = (type: string): readonly { readonly id: ModelId; readonly name: string }[] => MODELS[type as keyof typeof MODELS] ?? [];
/** Which of its parts take the colours of the room. */
export const HAS_SOFT: ReadonlySet<string> = new Set(['sofa', 'cornersofa', 'armchair', 'rocker', 'daybed', 'chair', 'barstool', 'pouf', 'bench', 'bed', 'kidbed', 'bunkbed', 'cot', 'korpacha', 'officechair']);
export const HAS_WOOD: ReadonlySet<string> = new Set(['coffeetable', 'yonstol', 'table', 'chair', 'rocker', 'bench', 'barstool', 'wardrobe', 'dresser', 'bookshelf', 'sideboard', 'vitrina', 'sandiq', 'filecab', 'nightstand', 'desk', 'pardoz', 'konsol', 'orol', 'tvstand', 'bed', 'kidbed', 'bunkbed', 'cot', 'xontaxta', 'shoecab', 'ilgich', 'oyna', 'counter', 'vanity']);
const pieceChoice = z
  .object({
    /** Only for a thing the customer has added; the others are known by their key. */
    type: z.enum(Object.keys(PIECES) as [PieceType, ...PieceType[]]),
    /** Its middle, millimetres from the upper left corner of the room. */
    x: z.number().int().min(0).max(30_000),
    y: z.number().int().min(0).max(30_000),
    turn: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]),
    soft: ids(SOFTS),
    wood: ids(WOODS),
    model: z.enum(SHAPES),
    /** A finished model of shared/ready-models.ts instead of our own body; empty: ours again. */
    ready: z.string().regex(/^[A-Z0-9]{0,10}$/),
    off: z.boolean(),
  })
  .partial();
export type PieceChoice = z.infer<typeof pieceChoice>;
const roomChoice = z
  .object({
    wall: ids(WALLS),
    floor: ids(FLOORS),
    rug: ids(RUGS),
    soft: ids(SOFTS),
    wood: ids(WOODS),
    place: z.number().int().min(0).max(PLACES - 1),
    /** By the end of the id of a thing: `sofa-1`, or `y1-plant` for an added one. */
    pieces: z.record(z.string().max(24), pieceChoice).refine((r) => Object.keys(r).length <= 30),
  })
  .partial();
export type RoomChoice = z.infer<typeof roomChoice>;
export type RoomLook = Required<Omit<RoomChoice, 'place' | 'pieces'>>;

type Kind = 'rest' | 'sleep' | 'cook' | 'pass' | 'wash';
interface Style {
  readonly id: string;
  readonly name: string;
  readonly about: string;
  readonly door: Id<typeof DOORS>;
  readonly doorColor: Id<typeof DOOR_COLORS>;
  /** The shape of its sofas, tables and chairs. */
  readonly model: ModelId;
  readonly rooms: Record<Kind, RoomLook>;
}
const look = (wall: RoomLook['wall'], floor: RoomLook['floor'], rug: RoomLook['rug'], soft: RoomLook['soft'], wood: RoomLook['wood']): RoomLook => ({ wall, floor, rug, soft, wood });
export const STYLES = [
  {
    id: 'zamonaviy',
    name: 'Zamonaviy',
    about: 'Och devor, eman, sokin yashil',
    door: 'panel',
    doorColor: 'oq',
    model: 'zamonaviy',
    rooms: {
      rest: look('yashil', 'archa', 'qizil', 'bej', 'yongoq'),
      sleep: look('moviy', 'eman', 'yoq', 'kok', 'eman'),
      cook: look('oq', 'och-plitka', 'yoq', 'yashil', 'eman'),
      pass: look('oq', 'och-plitka', 'yashil', 'yashil', 'eman'),
      wash: look('oq', 'marmar', 'yoq', 'yashil', 'eman'),
    },
  },
  {
    id: 'milliy',
    name: 'Milliy',
    about: 'Iliq qumrang, yong‘oq, qizil gilam',
    door: 'panel',
    doorColor: 'yongoq',
    model: 'klassik',
    rooms: {
      rest: look('sut', 'yongoq', 'qizil', 'qizil', 'yongoq'),
      sleep: look('qum', 'yongoq', 'qizil', 'qizil', 'yongoq'),
      cook: look('sut', 'marmar', 'yoq', 'qizil', 'yongoq'),
      pass: look('sut', 'marmar', 'qizil', 'qizil', 'yongoq'),
      wash: look('sut', 'marmar', 'yoq', 'bej', 'yongoq'),
    },
  },
  {
    id: 'klassik',
    name: 'Klassik',
    about: 'Sutrang, marmar, ko‘k mato',
    door: 'panel',
    doorColor: 'oq',
    model: 'klassik',
    rooms: {
      rest: look('sut', 'archa', 'kok', 'kok', 'yongoq'),
      sleep: look('pushti', 'eman', 'bej', 'bej', 'oq'),
      cook: look('sut', 'marmar', 'yoq', 'kok', 'oq'),
      pass: look('sut', 'marmar', 'kok', 'kok', 'oq'),
      wash: look('sut', 'marmar', 'yoq', 'bej', 'oq'),
    },
  },
  {
    id: 'minimal',
    name: 'Oq minimal',
    about: 'Oq va kulrang, ortiqcha bezaksiz',
    door: 'silliq',
    doorColor: 'oq',
    model: 'skandinav',
    rooms: {
      rest: look('oq', 'oq-eman', 'kulrang', 'kulrang', 'oq'),
      sleep: look('oq', 'oq-eman', 'yoq', 'kulrang', 'oq'),
      cook: look('oq', 'och-plitka', 'yoq', 'kulrang', 'oq'),
      pass: look('oq', 'och-plitka', 'kulrang', 'kulrang', 'oq'),
      wash: look('oq', 'och-plitka', 'yoq', 'kulrang', 'oq'),
    },
  },
  {
    id: 'toq',
    name: 'To‘q loft',
    about: 'G‘isht, beton va qora yog‘och',
    door: 'oynali',
    doorColor: 'qora',
    model: 'loft',
    rooms: {
      rest: look('gisht', 'kul-laminat', 'qora', 'jigar', 'qora'),
      sleep: look('toq-kulrang', 'kul-laminat', 'kulrang', 'kulrang', 'qora'),
      cook: look('beton', 'toq-plitka', 'yoq', 'jigar', 'qora'),
      pass: look('beton', 'toq-plitka', 'qora', 'jigar', 'qora'),
      wash: look('beton', 'toq-marmar', 'yoq', 'kulrang', 'qora'),
    },
  },
] as const satisfies readonly Style[];
export type StyleId = Id<typeof STYLES>;

export const lookInput = z.object({
  style: ids(STYLES).optional(),
  door: ids(DOORS).optional(),
  doorColor: ids(DOOR_COLORS).optional(),
  frame: ids(FRAMES).optional(),
  /** Only what the customer changed; the rest comes from the style. Rooms by their id. */
  rooms: z.record(z.string().max(20), roomChoice).refine((r) => Object.keys(r).length <= 40).optional(),
});
export type LookInput = z.infer<typeof lookInput>;

const KIND: Record<RoomUse, Kind> = { living: 'rest', bedroom: 'sleep', office: 'sleep', kitchen: 'cook', hallway: 'pass', stairs: 'pass', storage: 'pass', bathroom: 'wash' };
export const by = <T extends { readonly id: string }>(list: readonly T[], id: string): T => list.find((x) => x.id === id) ?? (list[0] as T);
type Chosen = Pick<HouseInput, 'look'>;
export const styleOf = (input: Chosen) => by(STYLES, input.look?.style ?? 'zamonaviy');
export function lookOf(input: Chosen, room: Pick<HouseSpace, 'id' | 'use'>): RoomLook {
  const { place: _place, pieces: _pieces, ...own } = input.look?.rooms?.[room.id] ?? {};
  const style = styleOf(input).rooms[KIND[room.use]];
  // Water ruins wood: a bathroom takes only tiles, also where all rooms were given one floor.
  if (room.use === 'bathroom' && own.floor && by(FLOORS, own.floor).kind !== 'Plitka') delete own.floor;
  return { ...style, ...own };
}
/** The shape of a thing by the style of the house, or the nearest this kind has. */
export const modelOf = (input: Chosen, type: string): ModelId | undefined => {
  const list = modelsOf(type);
  return list.length ? by(list, styleOf(input).model).id : undefined;
};
export function openingsLook(input: Chosen) {
  const { door, doorColor, frame } = input.look ?? {};
  const style = styleOf(input);
  return { door: door ?? style.door, doorColor: by(DOOR_COLORS, doorColor ?? style.doorColor), frame: frame ? by(FRAMES, frame) : null };
}

const FRONT_FRAMES: Record<string, string> = { milliy: 'jigar', sharqona: 'jigar', ortayer: 'jigar', zamonaviy: 'qora', minimal: 'qora', hitek: 'qora', loft: 'qora', skandinav: 'qora', barn: 'qora' };
/** Window frames that nobody has chosen go with the facade; a room by itself has none, so they are white. */
export const frameOf = (input: Chosen & { front?: string; room?: unknown }) =>
  openingsLook(input).frame ?? by(FRAMES, input.room ? 'oq' : FRONT_FRAMES[input.front ?? ''] ?? 'oq');

/** What can be chosen in a room: a bathroom has no carpet, a corridor no sofa. */
export function choicesIn(use: RoomUse): Exclude<keyof RoomChoice, 'pieces'>[] {
  if (use === 'bathroom') return ['floor', 'wood', 'place'];
  if (use === 'kitchen') return ['wall', 'floor', 'wood', 'place'];
  if (use === 'living' || use === 'bedroom') return ['wall', 'floor', 'rug', 'soft', 'wood', 'place'];
  if (use === 'hallway') return ['wall', 'floor', 'rug', 'wood'];
  if (use === 'office') return ['wall', 'floor', 'wood', 'place'];
  return ['wall', 'floor'];
}

/** A new style starts clean; only what stands where is kept. */
export function restyled(look: LookInput, style: (typeof STYLES)[number]['id']): LookInput {
  const kept = Object.entries(look.rooms ?? {}).map(
    ([id, r]) =>
      [
        id,
        {
          ...(r.place !== undefined && { place: r.place }),
          ...(r.pieces && { pieces: Object.fromEntries(Object.entries(r.pieces).map(([key, { soft: _s, wood: _w, model: _m, ...where }]) => [key, where])) }),
        },
      ] as const,
  );
  return { style, rooms: Object.fromEntries(kept) };
}
