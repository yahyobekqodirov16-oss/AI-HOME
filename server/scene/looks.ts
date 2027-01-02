/** Materials of the catalog pictures. The photos are CC0 from Poly Haven, see render/get_assets.py. */
import { DOOR_COLORS, FLOORS, RUGS, SOFTS, WALLS, WOODS, frameOf, openingsLook } from '../../shared/house-look.js';
import { frontLook, wallLook } from '../../shared/drawing.js';
import { coverOf, type FinishId } from '../../shared/outside-look.js';
import type { FencePaint } from '../../shared/fence-blocks.js';
import type { House } from '../../shared/house-maker.js';
import type { Look } from './stage.js';

const wood = (color: string, size = 1.2, turn = true): Look => ({ map: 'oak_veneer_01', color, size, turn, roughK: 0.9 });
/** What the outside of each front is made of. */
const FRONT: Record<House['input']['front'], { wall: Look; trim: Look; frame: Look; roof: Look; plinth: Look; accent: Look }> = {
  milliy: {
    wall: { map: 'plastered_wall', color: '#e6d3ae', size: 2.2 },
    trim: wood('#62402a'),
    frame: wood('#553522', 0.8),
    roof: { color: '#7d4534', rough: 0.55 },
    plinth: { map: 'sandstone_blocks_05', color: '#b59a72', size: 1.6, plain: false },
    accent: wood('#744a2e'),
  },
  zamonaviy: {
    wall: { map: 'plastered_wall', color: '#eeece6', size: 2.2 },
    trim: { color: '#33373a', rough: 0.45 },
    frame: { color: '#2b2e31', rough: 0.4 },
    roof: { color: '#3c4043', rough: 0.6 },
    plinth: { map: 'granite_tile', color: '#6d7072', size: 1.4 },
    accent: wood('#a86f3f', 0.9),
  },
  klassik: {
    wall: { map: 'plastered_wall', color: '#f1e8d6', size: 2.2 },
    trim: { map: 'plastered_wall', color: '#fbf8f0', size: 1.4 },
    frame: { color: '#f4f3ee', rough: 0.35 },
    roof: { color: '#6b3328', rough: 0.5 },
    plinth: { map: 'sandstone_blocks_05', color: '#b7ab98', size: 1.6 },
    accent: { color: '#8c6a3c', rough: 0.35, metal: 0.8 },
  },
  gishtli: {
    wall: { map: 'red_brick', size: 1.55 },
    trim: { map: 'plastered_wall', color: '#efe6d8', size: 1.4 },
    frame: { color: '#f4f3ee', rough: 0.35 },
    roof: { color: '#3d3a39', rough: 0.55 },
    plinth: { map: 'concrete_wall_008', color: '#8b8580', size: 2 },
    accent: wood('#6f4627'),
  },
  minimal: {
    wall: { map: 'plastered_wall', color: '#f6f5f1', size: 2.6 },
    trim: { color: '#1f2224', rough: 0.45 },
    frame: { color: '#1c1e20', rough: 0.4 },
    roof: { color: '#dfddd8', rough: 0.7 },
    plinth: { map: 'concrete_wall_008', color: '#a7a7a4', size: 2 },
    accent: { color: '#24272a', rough: 0.45 },
  },
  hitek: {
    wall: { map: 'concrete_wall_008', color: '#a9acad', size: 2.6 },
    trim: { color: '#26292b', rough: 0.4, metal: 0.3 },
    frame: { color: '#1f2224', rough: 0.35 },
    roof: { color: '#2e3235', rough: 0.55 },
    plinth: { map: 'granite_tile', color: '#55595b', size: 1.4 },
    accent: { color: '#6f7476', rough: 0.3, metal: 0.8 },
  },
  loft: {
    wall: { map: 'red_brick', color: '#b58a7d', size: 1.55 },
    trim: { color: '#1d1f20', rough: 0.45, metal: 0.3 },
    frame: { color: '#1a1c1d', rough: 0.4 },
    roof: { color: '#2b2a29', rough: 0.6 },
    plinth: { map: 'concrete_wall_008', color: '#6d6864', size: 2 },
    accent: { color: '#2a2c2e', rough: 0.4, metal: 0.4 },
  },
  travertin: {
    wall: { map: 'sandstone_blocks_05', color: '#e0cfb3', size: 2.4 },
    trim: { map: 'marble_01', color: '#efe4d0', size: 2, roughK: 0.8 },
    frame: { color: '#f4f3ee', rough: 0.35 },
    roof: { map: 'marble_01', color: '#d3bf9d', size: 2, roughK: 0.9 },
    plinth: { map: 'granite_tile', color: '#8a7a62', size: 1.4 },
    accent: wood('#6a452b'),
  },
  sharqona: {
    wall: { map: 'plastered_wall', color: '#f3e6cb', size: 2.2 },
    trim: { color: '#3f7a83', rough: 0.5 },
    frame: wood('#5d3d27', 0.8),
    roof: { color: '#7d4733', rough: 0.55 },
    plinth: { map: 'sandstone_blocks_05', color: '#c0a77f', size: 1.6, plain: false },
    accent: wood('#8a5a34'),
  },
  ortayer: {
    wall: { map: 'plastered_wall', color: '#f8f1e3', size: 1.9 },
    trim: { map: 'plastered_wall', color: '#d9a57a', size: 1.4 },
    frame: wood('#7a4d2c', 0.8),
    roof: { color: '#b4593a', rough: 0.7 },
    plinth: { map: 'sandstone_blocks_05', color: '#c9b08a', size: 1.6, plain: false },
    accent: wood('#7a4a2a'),
  },
  skandinav: {
    wall: { map: 'plastered_wall', color: '#f3f3ef', size: 2.2 },
    trim: { color: '#2c3134', rough: 0.45 },
    frame: { color: '#262a2d', rough: 0.4 },
    roof: { color: '#2b2f32', rough: 0.6 },
    plinth: { map: 'granite_tile', color: '#7c8081', size: 1.4 },
    accent: wood('#b98a58', 0.9),
  },
  barn: {
    wall: { map: 'wood_floor', color: '#b58256', size: 1.8, turn: true },
    trim: { color: '#24272a', rough: 0.45 },
    frame: { color: '#1f2224', rough: 0.4 },
    roof: { color: '#24272a', rough: 0.55 },
    plinth: { map: 'concrete_wall_008', color: '#7a7c7c', size: 2 },
    accent: { color: '#2a2d30', rough: 0.45 },
  },
};

/** Everything the customer can choose, named after its list and its id. Only photos that every drawing computer already has. */
const CHOICES: Record<string, Look> = Object.fromEntries<Look>([
  ...WALLS.map((x): [string, Look] => [
    `devor-${x.id}`,
    'map' in x ? { map: x.map, size: x.size, ...(!('own' in x) && { color: x.color }), ...(x.id === 'yogoch' && { turn: true }) } : { map: 'plastered_wall', color: x.color, size: 2.5, grain: 0.5, bump: 0 },
  ]),
  ...FLOORS.map((x): [string, Look] => [`pol-${x.id}`, { map: x.map, size: x.size, ...(!('own' in x) && { color: x.color }), roughK: x.kind === 'Plitka' ? 0.65 : 0.9 }]),
  ...SOFTS.map((x): [string, Look] => [`mato-${x.id}`, { map: 'poly_wool_herringbone', color: x.color, size: 0.4 }]),
  ...WOODS.map((x): [string, Look] => [`yogoch-${x.id}`, x.id === 'oq' || x.id === 'qora' ? { color: x.color, rough: 0.45 } : { map: 'oak_veneer_01', color: x.color, size: 1.1, turn: true }]),
  ...DOOR_COLORS.map((x): [string, Look] => [`eshik-${x.id}`, x.id === 'eman' || x.id === 'yongoq' ? { map: 'oak_veneer_01', color: x.color, size: 1.2, turn: true } : { color: x.color, rough: 0.35 }]),
  // Every colour of every carpet, as wool.
  ...RUGS.flatMap((x) => (x.colors ?? []).flatMap((color): [string, Look][] => (color ? [[`gilam-${color.slice(1)}`, { map: 'rough_linen', color, size: 0.4 }]] : []))),
]);

/** The finishes of a wall that the customer paints and chooses. The usual brick keeps its own colours. */
const FINISH: Record<FinishId, (color: string) => Look> = {
  boyoq: (color) => ({ map: 'plastered_wall', color, size: 2.2 }),
  gisht: (color) => ({ map: 'red_brick', size: 1.55, ...(color !== '#b4694a' && { color }) }),
  tosh: (color) => ({ map: 'sandstone_blocks_05', color, size: 2.4 }),
  yogoch: (color) => ({ map: 'wood_floor', color, size: 1.8, turn: true }),
};
const FENCE: Record<FencePaint, (color: string) => Look> = {
  suvoq: FINISH.boyoq,
  gisht: FINISH.gisht,
  tosh: (color) => ({ map: 'sandstone_blocks_05', color, size: 1.5, plain: false }),
  beton: (color) => ({ map: 'concrete_wall_008', color, size: 2.4 }),
  metall: (color) => ({ color, rough: 0.4, metal: color === '#c39a55' ? 1 : 0.3 }),
  yogoch: (color) => wood(color),
  buta: (color) => ({ map: 'leafy_grass', color, size: 0.9 }),
  chiroq: (color) => ({ color, rough: 0.9 }),
  tom: (color) => ({ color, rough: 0.55 }),
};
type Shelf = { looks: Record<string, Look> };
const named = (st: Shelf, name: string, look: Look): string => ((st.looks[name] ??= look), name);
export const finishLook = (st: Shelf, finish: FinishId, color: string): string => named(st, `pardoz-${finish}-${color.slice(1)}`, FINISH[finish](color));
export const fenceLook = (st: Shelf, paint: FencePaint, color: string): string => named(st, `tosiq-${paint}-${color.slice(1)}`, FENCE[paint](color));

/** What the customer has chosen over the looks of the style. */
function chosen(house: House): Record<string, Look> {
  const own = house.input.outside;
  const style = FRONT[house.input.front];
  const all = own?.walls?.hamma;
  const look = wallLook(house, 0, 'old');
  const cover = coverOf(house).id;
  const roof = frontLook(house).roof;
  const covers = { cherepitsa: { rough: 0.55 }, profnastil: { rough: 0.5 }, falts: { rough: 0.4, metal: 0.3 }, sopol: { rough: 0.85 }, bitum: { rough: 0.95 }, shifer: { map: 'concrete_wall_008', size: 2 } } as const;
  const plain = (color: string): Look => ({ color, rough: 0.45 });
  return {
    ...((all?.finish || all?.colour) && { wall: FINISH[all.finish ?? look.finish](all.colour ?? look.colour) }),
    ...(own?.trim && { trim: style.trim.map ? { ...style.trim, color: own.trim } : plain(own.trim) }),
    ...(own?.plinth && { plinth: { ...style.plinth, color: own.plinth } }),
    ...(own?.frame && { frame: { color: own.frame, rough: 0.4 } }),
    ...((own?.roof?.colour || own?.roof?.cover) && { roof: { ...covers[cover], color: roof } }),
    door: own?.door ? plain(own.door) : style.accent,
  };
}

export function looks(house: House): Record<string, Look> {
  // A chosen colour, or the white of a room by itself; else the facade's own.
  const frame = house.input.room ? frameOf(house.input) : openingsLook(house.input).frame;
  return {
    ...FRONT[house.input.front],
    ...(frame && { frame: { color: frame.color, rough: 0.4 } }),
    ...chosen(house),
    ...CHOICES,
    glass: { kind: 'glass', color: '#f1f7f6' },
    steel: { color: '#b9bcbf', rough: 0.28, metal: 1 },
    dark: { color: '#2a2c2e', rough: 0.45 },
    black: { color: '#121314', rough: 0.25 },
    brass: { color: '#c39a55', rough: 0.3, metal: 1 },
    white: { color: '#f3f2ee', rough: 0.35 },
    ceramic: { color: '#f7f7f5', rough: 0.08, shine: 0.7 },
    concrete: { map: 'concrete_wall_008', color: '#b9b6ae', size: 2.4 },
    around: { map: 'plastered_wall', color: '#d9d6cf', size: 3 },
    aroundRoof: { color: '#a9a59d', rough: 0.9 },
    asphalt: { map: 'clean_asphalt', color: '#55575a', size: 3 },
    curb: { map: 'concrete_wall_008', color: '#c9c6bd', size: 1.5 },
    pavers: { map: 'concrete_pavers_02', color: '#b8a78e', size: 1.6, plain: false },
    drive: { map: 'hexagonal_concrete_paving', color: '#aaa294', size: 2, plain: false },
    walk: { map: 'concrete_pavers_02', color: '#a39c90', size: 1.8, plain: false },
    lawn: { map: 'leafy_grass', color: '#566332', size: 2.6 },
    earth: { map: 'brown_mud', color: '#6e4f34', size: 2 },
    orchard: { map: 'leafy_grass', color: '#5d6a38', size: 3.2 },
    gravel: { map: 'gravel_floor', color: '#a99d8a', size: 1.2 },
    water: { kind: 'water', color: '#2f4b48' },
    poolWater: { kind: 'water', color: '#3d93a8' },
    fence: { map: 'plastered_wall', color: '#e4d9c3', size: 2.2 },
    fenceStone: { map: 'sandstone_blocks_05', color: '#ab9270', size: 1.5, plain: false },
    gate: { color: '#3a2a20', rough: 0.4, metal: 0.35 },
    paintedSteel: { color: '#33393c', rough: 0.4, metal: 0.3 },
    soffit: { map: 'wood_floor', color: '#a87343', size: 1.6 },
    ceiling: { color: '#f6f5f1', rough: 0.95 },
    inner: { map: 'plastered_wall', color: '#f0eee9', size: 2.5, grain: 0.5, bump: 0 },
    innerGreen: { map: 'plastered_wall', color: '#c5cbb8', size: 2.5, grain: 0.5, bump: 0 },
    innerBlue: { map: 'plastered_wall', color: '#c3cdd3', size: 2.5, grain: 0.5, bump: 0 },
    innerWarm: { map: 'plastered_wall', color: '#dcc6ab', size: 2.5, grain: 0.5, bump: 0 },
    cut: { color: '#3b3a38', rough: 0.95 },
    laminate: { map: 'laminate_floor_02', size: 2.2, roughK: 0.9 },
    parquet: { map: 'herringbone_parquet', size: 1.9, roughK: 0.9 },
    tile: { map: 'grey_tiles', color: '#cfcac0', size: 2.4, roughK: 0.6 },
    marble: { map: 'marble_01', color: '#d9cfbd', size: 2.2, roughK: 0.7 },
    wallTile: { map: 'grey_tiles', color: '#e8e6df', size: 1.8, grain: 0.6, roughK: 0.45 },
    wallTile2: { map: 'long_white_tiles', color: '#7f9a92', size: 1.4, plain: false, roughK: 0.5 },
    skirting: { color: '#f1efe9', rough: 0.4 },
    leaf: { color: '#4f6d38', rough: 0.55 },
    clay: { color: '#a5623f', rough: 0.85 },
    straw: { map: 'rough_linen', color: '#b98f5c', size: 0.3 },
    stone: { map: 'marble_01', color: '#d8d2c6', size: 1.6, roughK: 0.8 },
    tank: { kind: 'glass', color: '#c4e4e8' },
    oak: { map: 'oak_veneer_01', color: '#b88a58', size: 1.1, turn: true },
    walnut: { map: 'oak_veneer_01', color: '#6b452a', size: 1.1, turn: true },
    front: { color: '#e9e6dd', rough: 0.45 },
    frontDark: { color: '#4d5a52', rough: 0.45 },
    worktop: { map: 'granite_tile', color: '#4a4a48', size: 3, grain: 0.35, bump: 0, roughK: 0.5 },
    linen: { map: 'rough_linen', color: '#efece4', size: 0.5 },
    linenBeige: { map: 'rough_linen', color: '#bfae95', size: 0.5 },
    linenBlue: { map: 'rough_linen', color: '#5d7484', size: 0.5 },
    wool: { map: 'poly_wool_herringbone', color: '#a79b8b', size: 0.4 },
    woolGreen: { map: 'poly_wool_herringbone', color: '#5f6f5b', size: 0.4 },
    velvet: { map: 'velour_velvet', color: '#8c2f2a', size: 0.5 },
    ikat: { map: 'quatrefoil_jacquard_fabric', color: '#a3352b', size: 0.7, plain: false },
    rug: { map: 'quatrefoil_jacquard_fabric', color: '#74302a', size: 1.1, plain: false },
    runner: { map: 'quatrefoil_jacquard_fabric', color: '#5e6a5c', size: 1.1, plain: false },
    rugEdge: { map: 'rough_linen', color: '#d9c7a3', size: 0.4 },
    curtain: { map: 'rough_linen', color: '#b9a78e', size: 0.6 },
    sheer: { kind: 'sheer', color: '#f7f6f2' },
    mirror: { kind: 'mirror' },
    screen: { color: '#0b0d10', rough: 0.08 },
    lampshade: { color: '#f1e6d2', rough: 0.9 },
    glow: { kind: 'glow', color: '#ffecd6', power: 9 },
    glowSoft: { kind: 'glow', color: '#ffe6c8', power: 3.2 },
    glowFill: { kind: 'glow', color: '#ffffff', power: 2.4 },
    paper: { color: '#efece6', rough: 0.9 },
    book1: { color: '#7d3a2f', rough: 0.7 },
    book2: { color: '#31485a', rough: 0.7 },
    book3: { color: '#c9b68e', rough: 0.7 },
    book4: { color: '#4d5d45', rough: 0.7 },
  };
}
