/**
 * Quantity and cost rules. Pure functions: no AI, no database, no clock of their own.
 *
 * Wall area with openings, whole packs and range totals follow
 * chernikov27/renovation-estimator (MIT), backend/app/calculation.py.
 */
import {
  BATH_LENGTH,
  LEVELS,
  levelOf,
  type AdminData,
  type EstimateLine,
  type EstimateResult,
  type LabourLine,
  type LabourRate,
  type LabourRole,
  type Level,
  type LevelEstimate,
  type Material,
  type Measures,
  type Offer,
  type ProjectInput,
  type Range,
  type Role,
} from './domain.js';

export const RULES = {
  tileReserve: 0.1,
  glueKgPerM2PerMm: 1.3,
  glueLayerMm: 4,
  jointMm: 2,
  groutDensity: 1.6,
  waterproofKgPerM2: 1.4,
  waterproofWallStrip: 0.2,
  wetZoneHeight: 2.1,
  shower: { along: 0.9, across: 0.9 },
  bath: { along: BATH_LENGTH, across: 0.7 },
  primerLitrePerM2: 0.15,
  staleDays: 30,
} as const;

const round = (value: number, digits = 2): number => {
  const k = 10 ** digits;
  return Math.round((value + Number.EPSILON) * k) / k;
};

const toThousand = (som: number): number => Math.round(som / 1000) * 1000;

/** Whole packs, tolerant of floating point noise such as 2.0000000001. */
export function packsNeeded(quantity: number, packSize: number): number {
  return Math.ceil(round(quantity / packSize, 6));
}

export function measure(input: ProjectInput): Measures & { warnings: string[] } {
  const warnings: string[] = [];
  const perimeter = 2 * (input.length + input.width);
  const gross = perimeter * input.height;
  const net = gross - input.doorWidth * input.doorHeight;
  if (net <= 0) warnings.push('Eshik o‘lchami devordan katta chiqdi. O‘lchamlarni tekshiring.');
  const floorArea = input.length * input.width;
  const zone = input.wet === 'dush' ? RULES.shower : RULES.bath;
  const waterproofArea = floorArea + perimeter * RULES.waterproofWallStrip + (zone.along + zone.across) * RULES.wetZoneHeight;
  if (input.wet === 'vanna' && Math.max(input.length, input.width) < RULES.bath.along) {
    warnings.push('1,7 metrli vanna bu xonaga sig‘maydi. Kichikroq vanna yoki dush tanlang.');
  }
  if (floorArea < 2) warnings.push('Xona juda kichik. Jihozlar joylashuvini usta joyida tekshirsin.');
  return {
    wallArea: Math.max(0, net),
    floorArea,
    perimeter,
    waterproofArea,
    warnings,
  };
}

export function groutKgPerM2(tile: NonNullable<Material['tile']>): number {
  const { lengthMm: l, widthMm: w, thicknessMm: t } = tile;
  return ((l + w) / (l * w)) * RULES.jointMm * t * RULES.groutDensity;
}

const DEFAULT_TILE = { lengthMm: 600, widthMm: 300, thicknessMm: 8 };

/** Net quantity in the material's own unit; null when this room does not need it. */
export function quantityFor(
  role: Role,
  input: ProjectInput,
  m: Measures,
  tiles: { wall?: Material['tile']; floor?: Material['tile'] } = {},
): number | null {
  switch (role) {
    case 'wall_tile':
      return m.wallArea * (1 + RULES.tileReserve);
    case 'floor_tile':
      return m.floorArea * (1 + RULES.tileReserve);
    case 'glue':
      return (m.wallArea + m.floorArea) * RULES.glueKgPerM2PerMm * RULES.glueLayerMm;
    case 'grout':
      return m.wallArea * groutKgPerM2(tiles.wall ?? DEFAULT_TILE) + m.floorArea * groutKgPerM2(tiles.floor ?? DEFAULT_TILE);
    case 'waterproofing':
      return m.waterproofArea * RULES.waterproofKgPerM2;
    case 'waterproof_tape':
      // Floor/wall joint plus the vertical corner of the wet zone.
      return m.perimeter + RULES.wetZoneHeight;
    case 'primer':
      return (m.wallArea + m.floorArea) * RULES.primerLitrePerM2;
    case 'silicone':
      return input.wet === 'vanna' ? 3 : 2;
    case 'tile_spacers':
      return m.wallArea + m.floorArea;
    case 'ceiling_panel':
      return m.floorArea * (1 + RULES.tileReserve);
    case 'ceiling_profile':
      // Edge profile around the room plus a carrier every 0.5 m.
      return m.perimeter + Math.ceil(input.length / 0.5) * input.width;
    case 'lamp':
      return Math.max(2, Math.ceil(m.floorArea / 1.5));
    case 'floor_drain':
    case 'shower_enclosure':
      return input.wet === 'dush' ? 1 : null;
    case 'bathtub':
      return input.wet === 'vanna' ? 1 : null;
    case 'raw':
      return null;
    case 'fan':
    case 'door':
    case 'sewer_set':
    case 'water_set':
    case 'siphon':
    case 'toilet':
    case 'basin':
    case 'basin_mixer':
    case 'shower_mixer':
      return 1;
  }
}

function labourQuantity(role: LabourRole, input: ProjectInput, m: Measures): number {
  switch (role) {
    case 'demolition':
    case 'tiling':
      return m.wallArea + m.floorArea;
    case 'waterproofing':
      return m.waterproofArea;
    case 'ceiling':
      return m.floorArea;
    case 'plumbing':
      // Toilet, basin and shower or bath; a shower adds the floor drain.
      return input.wet === 'dush' ? 4 : 3;
    case 'electric':
      // Lamps plus the fan and one protected socket.
      return Math.max(2, Math.ceil(m.floorArea / 1.5)) + 2;
  }
}

export function isStale(updatedAt: string, now: Date): boolean {
  return now.getTime() - new Date(updatedAt).getTime() > RULES.staleDays * 86_400_000;
}

/** Too old, or of unknown age: either way the customer has to ask the shop. */
export function isOfferStale(offer: Pick<Offer, 'updatedAt' | 'undated'>, now: Date): boolean {
  return offer.undated === true || isStale(offer.updatedAt, now);
}

/** Parts that weigh most in a bathroom's price; they are named first when their price is missing. */
const MAIN_ROLES: Role[] = ['wall_tile', 'floor_tile', 'shower_enclosure', 'bathtub', 'toilet', 'basin', 'door'];
/** Short names of materials the total leaves out, the expensive ones first. */
export function missingNames(level: Pick<LevelEstimate, 'lines'>): string[] {
  const weight = (role: Role) => (MAIN_ROLES.includes(role) ? MAIN_ROLES.indexOf(role) : MAIN_ROLES.length);
  return level.lines
    .filter((line) => !line.cost)
    .sort((a, b) => weight(a.role) - weight(b.role))
    .map((line) => (line.name.split(',')[0] ?? line.name).toLowerCase());
}
/** True when both would show the customer the same sums. */
export function sameSums(a: Pick<EstimateResult, 'levels'>, b: Pick<EstimateResult, 'levels'>): boolean {
  const sums = (r: Pick<EstimateResult, 'levels'>) =>
    JSON.stringify(
      LEVELS.map((l) =>
        [r.levels[l].materials, r.levels[l].labour, r.levels[l].missingPrices].map((x) =>
          typeof x === 'number' ? x : [x.min, x.max],
        ),
      ),
    );
  return sums(a) === sums(b);
}
/** Materials a customer of this city sees without a price. Sample shops and hidden shops do not count. */
export function unpricedMaterials(data: AdminData, city: string): Material[] {
  const seen = new Set(data.shops.filter((s) => s.active && !s.isDemo && (s.national || s.city === city)).map((s) => s.id));
  const priced = new Set(data.offers.filter((o) => seen.has(o.shopId)).map((o) => o.materialId));
  return data.materials.filter((m) => !priced.has(m.id));
}

/** A sum with unpriced materials is not the total, and must not be called one. */
export function totalName(level: Pick<LevelEstimate, 'missingPrices'>): string {
  return level.missingPrices > 0 ? 'Narxi topilgan qismi' : 'Taxminiy jami';
}

const add = (a: Range, b: Range): Range => ({ min: a.min + b.min, max: a.max + b.max });
const ZERO: Range = { min: 0, max: 0 };

export function estimate(
  input: ProjectInput,
  catalog: { materials: Material[]; offers: Offer[]; labour: LabourRate[] },
  now: Date,
): EstimateResult {
  const { warnings, ...m } = measure(input);
  const offersByMaterial = new Map<string, Offer[]>();
  for (const offer of catalog.offers) {
    const list = offersByMaterial.get(offer.materialId) ?? [];
    list.push(offer);
    offersByMaterial.set(offer.materialId, list);
  }

  const labourLines: LabourLine[] = catalog.labour.map((rate) => {
    const quantity = round(labourQuantity(rate.id, input, m));
    return {
      id: rate.id,
      name: rate.name,
      unit: rate.unit,
      quantity,
      cost: { min: toThousand(quantity * rate.min), max: toThousand(quantity * rate.max) },
    };
  });
  const labour = labourLines.reduce((sum, line) => add(sum, line.cost), ZERO);

  const forLevel = (level: Level): LevelEstimate => {
    const chosen = catalog.materials.filter((x) => x.level === null || x.level === levelOf(input, x.role, level));
    const tiles = {
      wall: chosen.find((x) => x.role === 'wall_tile')?.tile,
      floor: chosen.find((x) => x.role === 'floor_tile')?.tile,
    };
    const lines: EstimateLine[] = [];
    for (const material of chosen) {
      const quantity = quantityFor(material.role, input, m, tiles);
      if (quantity === null) continue;
      const packs = packsNeeded(quantity, material.packSize);
      const offers = [...(offersByMaterial.get(material.id) ?? [])].sort((a, b) => a.price - b.price);
      const low = offers[0];
      const high = offers.at(-1);
      lines.push({
        materialId: material.id,
        name: material.name,
        role: material.role,
        unit: material.unit,
        packName: material.packName,
        ...(material.tile ? { tile: material.tile } : {}),
        quantity: round(quantity),
        packs,
        cost: low && high ? { min: packs * low.price, max: packs * high.price } : null,
        stale: offers.some((o) => isOfferStale(o, now)),
        offers,
      });
    }
    const materials = lines.reduce((sum, line) => add(sum, line.cost ?? ZERO), ZERO);
    return {
      level,
      lines,
      materials,
      labour,
      total: add(materials, labour),
      missingPrices: lines.filter((line) => !line.cost).length,
    };
  };

  return {
    calculatedAt: now.toISOString(),
    measures: {
      wallArea: round(m.wallArea),
      floorArea: round(m.floorArea),
      waterproofArea: round(m.waterproofArea),
      perimeter: round(m.perimeter),
    },
    levels: Object.fromEntries(LEVELS.map((l) => [l, forLevel(l)])) as Record<Level, LevelEstimate>,
    labourLines,
    warnings,
    isDemo: catalog.offers.some((o) => o.isDemo),
    labourIsDemo: catalog.labour.some((l) => l.isDemo),
  };
}
