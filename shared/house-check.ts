/**
 * The house looked through once more before its catalog goes out. Every sum is worked out again from its written formula,
 * plans are laid beside facades, parts beside the whole. A mistake here is ours, so such a catalog must not be sent.
 * Norms are only compared: what does not fit is said openly. Strength is never checked, `forEngineer` lists what a person must do.
 */
import { footprint, isOuter, wingsWidth } from './house-shape.js';
import { SIDE_NAMES, frontSheet, metres, openingTypes, seenFrom, type Side } from './drawing.js';
import { formatNumber } from './format.js';
import { WALL, type House, type HouseFloor } from './house-maker.js';
import { homeRules, roomChecks } from './house-norms.js';
import { COUNTED, lintels, rules, stages, type Amount, type Stage } from './house-stages.js';
import { checkRoom } from './room-project.js';
import { makeYard, yardAreas, yardRules } from './yard.js';

const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
const n = (x: number, digits = 1) => formatNumber(x, digits);

/** Works out a written formula: numbers with a comma, + − × ÷ and brackets. NaN when it cannot be read. */
export function work(text: string): number {
  const parts = text.replace(/[\s\u00a0]/g, '').match(/\d+(?:,\d+)?|[+−×÷()]|./g) ?? [];
  let at = 0;
  const value = (): number => {
    const part = parts[at++] ?? '';
    if (part === '(') {
      const inner = line();
      return parts[at++] === ')' ? inner : NaN;
    }
    return /^\d/.test(part) ? Number(part.replace(',', '.')) : NaN;
  };
  const product = (): number => {
    let x = value();
    while (parts[at] === '×' || parts[at] === '÷') x = parts[at++] === '×' ? x * value() : x / value();
    return x;
  };
  const line = (): number => {
    let x = product();
    while (parts[at] === '+' || parts[at] === '−') x = parts[at++] === '+' ? x + product() : x - product();
    return x;
  };
  const result = line();
  return at === parts.length ? result : NaN;
}
/** The written formula gives the written answer: what rounding of its numbers may change is let through. */
export function amountFits(a: Amount): boolean {
  if (a.calc === COUNTED) return Number.isInteger(a.value);
  const off = Math.abs(work(a.calc) - a.value);
  return off <= Math.max(a.step, 0.6 / 10 ** a.digits, a.value * 0.002);
}

export interface Check {
  name: string;
  /** What was laid beside what, with its numbers. */
  how: string;
  /** xato: our own mistake. qarang: a norm that this house does not meet or that needs a calculation. */
  result: 'mos' | 'qarang' | 'xato';
}
const own = (name: string, how: string, wrong: string[]): Check => ({ name, how: wrong.length ? wrong.slice(0, 3).join('; ') : how, result: wrong.length ? 'xato' : 'mos' });

type Rect = { x: number; y: number; w: number; d: number };
const common = (a: Rect, b: Rect) =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.d, b.y + b.d) - Math.max(a.y, b.y));

/** Rooms, walls and the wide opening at the stairs, square metres: together they are the whole house. */
export function floorParts(house: House, floor: HouseFloor) {
  const length = (w: HouseFloor['walls'][number]) => Math.abs(w.x2 - w.x1) + Math.abs(w.y2 - w.y1);
  const rooms = sum(floor.rooms.map((r) => r.w * r.d)) / 1e6;
  if (house.ring) {
    const walls = sum(floor.walls.map((w) => length(w) * w.thickness)) / 1e6;
    return { rooms, walls, open: (sum(floor.rooms.filter((r) => r.use === 'stairs').map((r) => r.w)) * WALL.middle) / 1e6, whole: footprint(house) / 1e6 };
  }
  const walls = sum(floor.walls.map((w) => length(w) * w.thickness)) / 1e6;
  const inner = (y: number) => sum(floor.walls.filter((w) => w.thickness === WALL.middle && w.y1 === y).map(length));
  const lines = [...new Set(floor.walls.filter((w) => w.thickness === WALL.middle).map((w) => w.y1))];
  // Beside a notch the first of these walls is shorter: there the corridor has an outer wall.
  const whole = (y: number) => (y === Math.min(...lines) ? wingsWidth(house) : house.w);
  const open = (sum(lines.map((y) => whole(y) - inner(y))) * WALL.middle) / 1e6;
  return { rooms, walls, open, whole: footprint(house) / 1e6 };
}

/** Sizes of the windows and doors on a facade as they are drawn there, beside the same wall of the plans. */
function facadeWrong(house: House, side: Side): string[] {
  const { ceiling } = house.tall;
  const seen = new Set(seenFrom(house, side).map((f) => f.id));
  const drawn = frontSheet(house, side, true).shapes.flatMap((s) => {
    if (s.t !== 'poly' || (s.fill !== 'glass' && s.fill !== '#5b4636')) return [];
    const [xs, ys] = [s.points.map((p) => p[0]), s.points.map((p) => p[1])];
    return [[Math.min(...xs), Math.round(-Math.max(...ys)), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)]];
  });
  const planned = house.floors.flatMap((f, i) =>
    f.gaps
      .filter((g) => isOuter(f, g) && seen.has(g.wall))
      .map((g) => {
        const middle = side === 'ong' ? house.d + WALL.outer - g.y : side === 'orqa' ? house.w + WALL.outer - g.x : g.x + WALL.outer;
        return [middle - g.width / 2, i * (ceiling + 300) + g.sill, g.width, g.height];
      }),
  );
  const text = (list: number[][]) => list.map((x) => x.map(Math.round).join(' ')).sort().join('|');
  return text(drawn) === text(planned) ? [] : [`${SIDE_NAMES[side]}: rejada ${planned.length} ta, fasadda ${drawn.length} ta`];
}

export function checkHouse(house: House): Check[] {
  if (house.input.room) return checkRoom(house);
  const { ceiling } = house.tall;
  const all = stages(house);
  const amounts = all.flatMap((s) => s.amounts);
  const yard = makeYard(house);
  const plot = yardAreas(yard);
  const gaps = house.floors.flatMap((f) => f.gaps);
  const floors = house.floors.map((f) => floorParts(house, f));
  const outline: Rect = { x: 0, y: 0, w: house.w, d: house.d };

  const crossing = house.floors.flatMap((f) =>
    f.rooms.flatMap((a, i) => [
      ...(Math.abs(common(a, outline) - a.w * a.d) > 1 || house.notches.some((n) => common(a, { x: n.x1, y: n.y1 ?? -WALL.outer, w: n.x2 - n.x1, d: n.y2 - (n.y1 ?? -WALL.outer) }) > 1) ? [`${a.name} uydan chiqib ketgan`] : []),
      ...f.rooms.slice(i + 1).flatMap((b) => (common(a, b) > 1 ? [`${a.name} va ${b.name} ustma-ust`] : [])),
    ]),
  );
  const floating = house.floors.flatMap((f) =>
    f.gaps.flatMap((g) => {
      const wall = f.walls.find((w) => w.id === g.wall);
      const at = g.vertical ? g.y : g.x;
      const ends = wall ? (g.vertical ? [wall.y1, wall.y2] : [wall.x1, wall.x2]) : [];
      const inside = ends.length > 0 && at - g.width / 2 >= Math.min(...ends) && at + g.width / 2 <= Math.max(...ends) && g.sill + g.height < ceiling;
      const twice = f.gaps.some((o) => o !== g && o.wall === g.wall && Math.abs((g.vertical ? o.y : o.x) - at) < (o.width + g.width) / 2);
      return inside && !twice ? [] : [`${g.id} devorga sig‘maydi`];
    }),
  );
  const sides: Side[] = ['old', 'orqa', 'ong'];
  const norms = [
    ...rules(house).map((r) => ({ name: r.rule, fits: r.fits })),
    ...homeRules(house).map((r) => ({ name: r.rule, fits: r.fits })),
    ...yardRules(house, yard).map((r) => ({ name: r.rule, fits: r.fits })),
    ...roomChecks(house).map((r) => ({ name: r.name, fits: r.fits })),
  ];
  const beside = norms.filter((r) => !r.fits);
  const beams = sum(lintels(house).map((l) => l.count));
  const listed = sum(openingTypes(house).map((t) => t.count));
  return [
    own('Yer maydoni', `uy ${n(plot.house)} + yo‘laklar ${n(plot.paved)} + xo‘jalik binosi ${n(plot.sheds)} + ko‘kalam ${n(plot.green)} = ${n(plot.plot)} m²`, Math.abs(plot.house + plot.paved + plot.sheds + plot.green - plot.plot) > 0.05 ? ['Yer qismlari yig‘indisi yer maydoniga teng emas'] : []),
    ...floors.map((f, i) =>
      own(
        `${i + 1}-qavat maydoni`,
        `xonalar ${n(f.rooms)} + devorlar ${n(f.walls)}${f.open ? ` + zina og‘zi ${n(f.open)}` : ''} = ${n(f.whole)} m² (${metres(house.outerW)} × ${metres(house.outerD)} m${house.notches.length ? ', ochiq burchaksiz' : ''})`,
        Math.abs(f.rooms + f.walls + f.open - f.whole) > f.whole * 0.01 ? [`Farq ${n(f.whole - f.rooms - f.walls - f.open, 2)} m²`] : [],
      ),
    ),
    own('Xonalar joylashuvi', `${sum(house.floors.map((f) => f.rooms.length))} ta xona: hech biri ustma-ust tushmagan va uydan chiqmagan`, crossing),
    own('Eshik va derazalar o‘rni', `${gaps.length} ta: har biri o‘z devoriga sig‘adi, bir-biriga tegmaydi`, floating),
    own('Qavat rejasi va fasad', `${sides.map((s) => SIDE_NAMES[s].toLowerCase()).join(', ')}: har eshik va derazaning o‘rni va o‘lchami rejadagidek`, sides.flatMap((s) => facadeWrong(house, s))),
    own('Eshik va derazalar jadvali', `rejada ${gaps.length}, jadvalda ${listed}, peremichka ${beams} dona`, listed === gaps.length && beams === gaps.length ? [] : [`Rejada ${gaps.length}, jadvalda ${listed}, peremichka ${beams}`]),
    own('Material hisobi', `${amounts.length} ta miqdorning hammasi yozilgan hisobidan qayta chiqarildi`, amounts.filter((a) => !amountFits(a)).map((a) => `${a.name}: ${n(a.value, a.digits)}, hisobda ${n(work(a.calc), 2)}`)),
    {
      name: 'Me’yor o‘lchamlari',
      how: beside.length ? `${norms.length} tadan ${norms.length - beside.length} tasi me’yorda. Alohida qarang: ${beside.map((r) => r.name).join('; ')}` : `${norms.length} ta o‘lchamning hammasi me’yorda`,
      result: beside.length ? 'qarang' : 'mos',
    },
  ];
}
/** Our own mistakes: with any of them the catalog stays here. */
export const mistakes = (house: House): string[] => checkHouse(house).filter((c) => c.result === 'xato').map((c) => `${c.name}: ${c.how}`);

export interface Approval {
  what: string;
  /** What the catalog starts from. */
  here: string;
  who: string;
}
/** What nobody has calculated yet and who does it. */
export function forEngineer(house: House): Approval[] {
  const of = (id: Stage['id'], ...names: string[]) => {
    const sizes = stages(house).find((s) => s.id === id)?.sizes ?? [];
    return names.flatMap((name) => sizes.filter((x) => x.name.startsWith(name)).map((x) => `${x.name.toLowerCase()} ${x.value.replace(/ \([^)]*band\)/, '')}`)).join('; ');
  };
  return [
    { what: 'Tuproq va yer osti suvi', here: 'Tekshirilmagan. Cho‘kadigan tuproq poydevorni butunlay o‘zgartiradi', who: 'Geolog' },
    { what: 'Poydevor va armaturasi', here: `${of('poydevor', 'Tovon (', 'Tasma, tashqi', 'Beton sinfi')}; ${of('qazish', 'Chuqurligi')}`, who: 'Konstruktor, geologdan keyin' },
    { what: 'Devor va temir-beton o‘zaklar zilzilada', here: of('devor', 'Tashqi devor', 'Ichki yuk', 'Temir-beton'), who: 'Konstruktor' },
    { what: 'Zilzila belbog‘i', here: of('yopma', 'Belbog‘'), who: 'Konstruktor' },
    { what: 'Plita egilishi va armaturasi', here: of('yopma', 'Yaxlit', 'Plita', 'Eng katta'), who: 'Konstruktor' },
    { what: 'Tomga qor, shamol va zilzila yuki', here: house.roof.kind === 'flat' ? of('tom', 'Turi', 'Parapet', 'Issiqlik') : of('tom', 'Nishabi', 'Stropil', 'Mauerlat'), who: 'Konstruktor' },
    { what: 'Tashqi devor issiqligi', here: `${WALL.outer} mm g‘isht, issiqlik qatlamisiz. Issiqlik hisobi qilinmagan`, who: 'Isitish muhandisi' },
    { what: 'Isitish quvvati va shamollatish', here: 'Radiatorlar taxminiy hisobda, havo kanallari joylashuvi bor', who: 'Isitish muhandisi' },
    { what: 'Suv va kanalizatsiya', here: 'Quvurlar joylashuvi va odatiy diametri bor, bosim hisobi yo‘q', who: 'Suv muhandisi' },
    { what: 'Elektr yuki, sim kesimi, avtomatlar', here: 'Rozetka va chiroqlar joylashuvi bor, yuk hisobi yo‘q', who: 'Elektr muhandisi' },
    { what: 'Gaz', here: 'Katalogda yo‘q', who: 'Gaz idorasi' },
  ];
}
