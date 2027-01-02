import { Trash2, Undo2 } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { frontLook, frontSheet, hasCanopy, metres, sectionSheet, wallLook, wallTop } from '../../../shared/drawing.js';
import { formatNumber } from '../../../shared/format.js';
import { changeGap, gapIn, gapRules, likeThis, shapeWindow } from '../../../shared/house-edit.js';
import { FRONTS, SLAB, WALL, frontOf, makeHouse, type House } from '../../../shared/house-maker.js';
import { gentlest } from '../../../shared/house-stages.js';
import {
  COVERS,
  COVER_NORM,
  EAVES_RANGE,
  FINISHES,
  FRAME_STYLES,
  MOST_ADDS,
  PARAPET_RANGE,
  PORCH_RANGE,
  ROOFS,
  ROOF_ADDS,
  ROOF_COLOURS,
  ROOF_KINDS,
  ROOF_SIDES,
  SIDES_BY_NAME,
  WALL_COLOURS,
  clampTo,
  coverOf,
  tangent,
  withOutside,
  withRoof,
  withWall,
  type OutsideWish,
  type RoofAdd,
  type RoofKind,
  type RoofSide,
} from '../../../shared/outside-look.js';
import { heightAt, roofShape } from '../../../shared/roof-shape.js';
import { Outside3D } from '../../components/House3D.js';
import { SheetCard, SheetSvg } from '../../components/SheetSvg.js';
import { SizeSlider } from '../../components/SizeSlider.js';
import { NumberInput } from '../../components/Stepper.js';
import { Notice, Segments } from '../../components/ui.js';
import type { HouseDraft } from '../../lib/house.js';
import type { Grip, OutsidePart } from '../../three/house-outside.js';

type Change = Pick<Partial<HouseDraft>, 'front' | 'outside' | 'gaps'>;
type Tab = 'uslub' | 'tom' | 'devor' | 'qism';
const TABS = [
  ['uslub', 'Uslub'],
  ['tom', 'Tom'],
  ['devor', 'Devorlar'],
  ['qism', 'Qismlar'],
] as const satisfies readonly (readonly [Tab, string])[];
const VIEWS = [
  ['3d', '3D'],
  ['old', 'Old'],
  ['orqa', 'Orqa'],
  ['ong', 'Yon'],
  ['kesim', 'Kesim'],
] as const;
type View = (typeof VIEWS)[number][0];
/** The outline of each roof, seen from its side. */
const ROOF_ICON: Record<RoofKind, string> = {
  flat: 'M6 15V9h36v6M8 15h32v13H8z',
  shed: 'M4 15L44 6v3L4 18zM8 17v11h32V10',
  gable: 'M4 18L24 5l20 13M8 16v12h32V16',
  hip: 'M4 17L15 6h18l11 11zM8 17v11h32V17',
  halfhip: 'M4 18L17 8h14l13 10M17 8l7-3 7 3M8 16v12h32V16',
  gambrel: 'M5 18L11 9 24 4l13 5 6 9M8 15v13h32V15',
  mansard: 'M4 18L10 8h28l6 10zM10 8l8-3h12l8 3M8 18v10h32V18',
  dutch: 'M4 18L16 10h16l12 8zM16 10l8-6 8 6M8 18v10h32V18',
  barrel: 'M5 17a19 13 0 0 1 38 0zM8 17v11h32V17',
};

export function Colours({ name, list, value, onPick }: { name: string; list: readonly string[]; value: string; onPick: (colour: string) => void }) {
  return (
    <div className="swatches" role="group" aria-label={name}>
      {list.map((c) => (
        <button key={c} type="button" className="swatch" aria-label={`${name}: ${c}`} aria-pressed={value === c} onClick={() => onPick(c)}>
          <i style={{ background: c }} />
        </button>
      ))}
      <label className="swatch mix" data-on={!list.includes(value) || undefined}>
        <i style={{ background: list.includes(value) ? undefined : value }} />
        <input type="color" aria-label={`${name}: boshqa rang`} value={/^#[0-9a-f]{6}$/.test(value) ? value : '#ffffff'} onChange={(e) => onPick(e.target.value.toLowerCase())} />
      </label>
    </div>
  );
}
function Chips<T extends string | number>({ name, list, value, onPick }: { name: string; list: readonly (readonly [T, string])[]; value: T | null; onPick: (value: T) => void }) {
  return (
    <div className="chips" role="group" aria-label={name}>
      {list.map(([id, words]) => (
        <button key={id} type="button" className="chip" aria-pressed={value === id} onClick={() => onPick(id)}>
          {words}
        </button>
      ))}
    </div>
  );
}
function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="group">
      <h2>{title}</h2>
      {children}
    </section>
  );
}
/** An angle in degrees: the same control as for a size. */
function Angle({ value, range: [least, most], onChange }: { value: number; range: readonly [number, number]; onChange: (value: number) => void }) {
  const part = ((value - least) / (most - least)) * 100;
  const set = (v: number) => onChange(clampTo(Math.round(v), [least, most]));
  return (
    <div className="size">
      <label htmlFor="roof-pitch">Qiyaligi</label>
      <span className="with-unit">
        <NumberInput name="Tom qiyaligi, gradus" text={formatNumber(value)} onText={set} />°
      </span>
      <input id="roof-pitch" type="range" min={least} max={most} value={value} aria-valuetext={`${value} gradus`} style={{ '--part': `${part}%` } as object} onChange={(e) => set(Number(e.target.value))} />
    </div>
  );
}

const SCOPE = 'hamma';
/** `0-old` of a tapped wall. */
const wallKey = (part: OutsidePart): string => part.split(':').slice(1).join('-');

/**
 * The outside changed freely: what is tapped on the house opens its choices, and its handles are pulled by finger.
 * `change` gets only what has changed; the same editor stands on its page and in the talk.
 */
export function OutsideEditor({ house, change }: { house: House; change: (part: Change) => void }) {
  const [view, setView] = useState<View>('3d');
  const [tab, setTab] = useState<Tab>('uslub');
  const [picked, setPicked] = useState<OutsidePart | null>(null);
  const [scope, setScope] = useState<string>(SCOPE);
  const [live, setLive] = useState<Change | null>(null);
  const [past, setPast] = useState<Change[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const shown = useMemo(() => (live && makeHouse({ ...house.input, ...live })) || house, [house, live]);
  const { input } = shown;
  const own = input.outside;
  const front = frontOf(shown);
  const look = frontLook(shown);
  const shape = roofShape(shown);
  const kind = shown.roof.kind as RoofKind;
  const two = shown.floors.length > 1;

  const commit = (part: Change) => {
    setLive(null);
    if (!makeHouse({ ...house.input, ...part })) return setProblem('Bu o‘zgarish shu uyga sig‘maydi.');
    setProblem(null);
    setPast([...past.slice(-30), { front: house.input.front, outside: house.input.outside, gaps: house.input.gaps }]);
    change(part);
  };
  const set = (part: Partial<OutsideWish>) => commit({ outside: withOutside(own, part) });
  const roof = (part: Parameters<typeof withRoof>[1]) => commit({ outside: withRoof(own, part) });
  const adds = own?.roof?.adds ?? [];
  const setAdd = (i: number, part: Partial<RoofAdd>) => withRoof(own, { adds: adds.map((a, k) => (k === i ? { ...a, ...part } : a)) });
  const undo = () => {
    change(past.at(-1)!);
    setPast(past.slice(0, -1));
    setLive(null);
    setProblem(null);
  };

  const pick = (part: OutsidePart | null) => {
    setPicked(part);
    if (!part) return;
    if (part === 'tom' || part.startsWith('tom:')) setTab('tom');
    else if (part.startsWith('devor')) {
      setTab('devor');
      setScope(wallKey(part));
    } else setTab('qism');
  };
  const thing = picked?.startsWith('tom:') ? shape?.things.find((t) => `tom:${t.index}` === picked) : undefined;
  const gap = picked?.startsWith('deraza:') ? gapIn(shown, picked.slice(7)) : undefined;
  const rules = gap && gapRules(shown, gap.id);
  // What was chosen may be gone after a change.
  useEffect(() => {
    if ((picked?.startsWith('tom:') && !adds[Number(picked.slice(4))]) || (picked?.startsWith('deraza:') && !gap)) setPicked(null);
  }, [picked, adds, gap]);

  const top = wallTop(shown);
  const pitch = own?.roof?.pitch ?? (kind === 'hip' || kind === 'gable' ? 22 : ROOFS[kind].pitch);
  const grips = useMemo((): Grip[] => {
    const list: Grip[] = [];
    const roofOpen = tab === 'tom' || picked === 'tom';
    if (thing && !thing.left) {
      const level = thing.side === 'old' || thing.side === 'orqa';
      const base = { x: thing.x, y: thing.y, up: top + thing.z + 500 };
      list.push({ ...base, id: 'joy', name: `${ROOF_ADDS[thing.kind].name}: yonga surish`, along: level ? 'x' : 'y' });
      if (thing.kind !== 'fronton') list.push({ ...base, up: base.up + 1700, id: 'balandroq', name: `${ROOF_ADDS[thing.kind].name}: nishab bo‘ylab surish`, along: level ? 'y' : 'x' });
    } else if (roofOpen && shape) {
      const high = shape.pieces.flatMap((p) => p.points.map((q) => ({ q, z: heightAt(p, q) }))).sort((a, b) => b.z - a.z);
      const tops = high.filter((h) => h.z > high[0]!.z - 60);
      const mid = [0, 1].map((k) => (Math.min(...tops.map((t) => t.q[k]!)) + Math.max(...tops.map((t) => t.q[k]!))) / 2);
      list.push({ id: 'qiyalik', name: 'Tom balandligi', x: mid[0]!, y: mid[1]!, up: top + high[0]!.z, along: 'up', step: 200 });
      list.push({ id: 'chiqish', name: 'Tom chetining chiqishi', x: shown.w + WALL.outer + shape.eaves, y: shown.d * 0.7, up: top, along: 'x', step: 50 });
    } else if (roofOpen) list.push({ id: 'parapet', name: 'Parapet balandligi', x: shown.w / 2, y: shown.d + WALL.outer, up: top + shown.roof.height, along: 'up', step: 50 });
    if (rules) {
      const at = { x: rules.gap.x, y: rules.gap.y, up: (shown.tall.ceiling + SLAB) * (shown.floors.findIndex((f) => f.gaps.some((g) => g.id === rules.gap.id))) + rules.gap.sill + rules.gap.height / 2 };
      list.push({ ...at, id: 'deraza', name: 'Derazani yonga surish', along: rules.gap.vertical ? 'y' : 'x' });
    }
    if (picked === 'ayvon' && shown.porch) list.push({ id: 'ayvon', name: 'Ayvon chuqurligi', x: shown.w / 2, y: shown.d + WALL.outer + shown.porch, up: 400, along: 'y' });
    return list;
  }, [shown, tab, picked]);

  const onGrip = (id: string, at: number, done: boolean) => {
    const to = (v: number, step: number) => Math.round(v / step) * step;
    let next: Change | null = null;
    if (id === 'qiyalik' && shape) {
      // The height grows with the slope; a pulled roof comes nearer with every move of the finger.
      const rise = Math.max(50, at - top) / Math.max(50, shape.height);
      next = { outside: withRoof(own, { pitch: clampTo(Math.round((Math.atan(tangent(pitch) * rise) * 180) / Math.PI), ROOFS[kind].range) }) };
    } else if (id === 'chiqish') next = { outside: withRoof(own, { eaves: clampTo(to(at - shown.w - WALL.outer, 50), EAVES_RANGE) }) };
    else if (id === 'parapet') next = { outside: withRoof(own, { parapet: clampTo(to(at - top, 50), PARAPET_RANGE) }) };
    else if (id === 'ayvon') next = { outside: withOutside(own, { porch: { depth: clampTo(to(at - shown.d - WALL.outer, 100), PORCH_RANGE) } }) };
    else if (id === 'joy' && thing) next = { outside: setAdd(thing.index, { at: to(at, 50) }) };
    else if (id === 'balandroq' && thing) {
      const level = thing.side === 'old' || thing.side === 'orqa';
      const by = (at - (level ? thing.y : thing.x)) * (level ? thing.up_[1] : thing.up_[0] );
      next = { outside: setAdd(thing.index, { up: Math.max(0, to(thing.up + by, 50)) }) };
    } else if (id === 'deraza' && gap) next = changeGap(shown, gap.id, { x: at });
    if (!next) {
      if (done && live) commit(live);
      return;
    }
    if (done) commit({ ...live, ...next });
    else setLive({ ...live, ...next });
  };

  const sheet = view === '3d' ? null : view === 'kesim' ? sectionSheet(shown) : frontSheet(shown, view);
  const scopes: [string, string][] = [[SCOPE, 'Butun uy'], ...(two ? ([['0', '1-qavat'], ['1', '2-qavat']] as [string, string][]) : [])];
  const storey = scope === SCOPE ? null : scope.slice(0, 1);
  const wall = wallLook(shown, Number(storey ?? 0), (scope.split('-')[1] as RoofSide | undefined) ?? 'old');
  const gentle = gentlest(shown);
  const cover = coverOf(shown);

  return (
    <div className="editor side-by-side outside-editor">
      <div className="side-part">
        <Segments label="Ko‘rinish" options={VIEWS} value={view} onChange={setView} />
        {sheet ? (
          <SheetCard key={view} sheet={sheet} note="Zanjirdagi raqamlar millimetrda, balandlik metrda" />
        ) : (
          <>
            <Outside3D house={shown} picked={picked} grips={grips} onPick={pick} onGrip={onGrip} />
            <p className="muted inset">O‘zgartirmoqchi bo‘lgan joyni bosing. Dumaloq tugmani tortsangiz, o‘lchami o‘zgaradi.</p>
          </>
        )}
        {past.length > 0 && (
          <button type="button" className="chip with-icon undo" onClick={undo}>
            <Undo2 size={18} aria-hidden="true" /> Qaytarish
          </button>
        )}
      </div>
      <div className="side-part">
        <Segments label="Nimani o‘zgartirasiz" options={TABS} value={tab} onChange={(t) => (setTab(t), setPicked(null))} />
        {problem && <p className="error">{problem}</p>}
        {tab === 'uslub' && (
          <Part title={`Tayyor uslub, ${FRONTS.length} xil`}>
            <p className="muted">Birini tanlang, keyin tomi, devori va ranglarini o‘zingiz o‘zgartiring.</p>
            <Styles house={house} onPick={(id) => commit({ front: id, outside: undefined })} />
          </Part>
        )}
        {tab === 'tom' && (
          <>
            {thing && (
              <div className="card stack">
                <div className="between">
                  <span className="row-text">
                    <b>{ROOF_ADDS[thing.kind].name}</b>
                    <span className={thing.left ? 'error' : 'muted'}>{thing.left ? 'Bu joyga sig‘madi. Suring yoki kichraytiring.' : ROOF_ADDS[thing.kind].about}</span>
                  </span>
                  <button type="button" className="chip with-icon" onClick={() => (setPicked(null), roof({ adds: adds.filter((_, i) => i !== thing.index) }))}>
                    <Trash2 size={18} aria-hidden="true" /> Olish
                  </button>
                </div>
                <Chips name="Tomonni tanlash" list={ROOF_SIDES.map((s) => [s, SIDES_BY_NAME[s]] as const)} value={thing.side} onPick={(side) => commit({ outside: setAdd(thing.index, { side, at: Math.round((side === 'old' || side === 'orqa' ? shown.w : shown.d) / 2) }) })} />
                <SizeSlider name="Eni" value={thing.w} range={ROOF_ADDS[thing.kind].range} digits={2} onChange={(w) => commit({ outside: setAdd(thing.index, { w }) })} />
                <SizeSlider name="Chapdan" value={clampTo(thing.at, [0, thing.side === 'old' || thing.side === 'orqa' ? shown.w : shown.d])} range={[0, thing.side === 'old' || thing.side === 'orqa' ? shown.w : shown.d]} onChange={(at) => commit({ outside: setAdd(thing.index, { at }) })} />
                {thing.kind !== 'fronton' && <SizeSlider name="Tom chetidan" value={thing.up} range={[0, Math.round(Math.max(shown.w, shown.d) / 2)]} onChange={(up) => commit({ outside: setAdd(thing.index, { up }) })} />}
              </div>
            )}
            <Part title="Tom shakli">
              <div className="picks roofs">
                {ROOF_KINDS.map((id) => (
                  <button key={id} type="button" className="style-pick" aria-pressed={kind === id} onClick={() => roof({ kind: id, pitch: undefined, turn: undefined })}>
                    <svg viewBox="0 0 48 32" aria-hidden="true">
                      <path d={ROOF_ICON[id]} />
                    </svg>
                    {ROOFS[id].name}
                  </button>
                ))}
              </div>
              <p className="muted">{ROOFS[kind].about}.</p>
            </Part>
            <div className="card stack">
              {kind === 'flat' ? (
                <SizeSlider name="Parapet balandligi" value={shown.roof.height} range={PARAPET_RANGE} step={50} digits={2} onChange={(parapet) => roof({ parapet })} />
              ) : (
                <>
                  <Angle value={pitch} range={ROOFS[kind].range} onChange={(p) => roof({ pitch: p })} />
                  <SizeSlider name="Chetining chiqishi" value={shown.roof.eaves} range={EAVES_RANGE} step={50} digits={2} onChange={(eaves) => roof({ eaves })} />
                  <div className="between">
                    <span className="row-text">
                      <b>{kind === 'shed' ? 'Qaysi tomonga qiya' : 'Tizma yo‘nalishi'}</b>
                      <span className="muted">Tom tepasi {metres(top + shown.roof.height, 2)} m</span>
                    </span>
                    <button type="button" className="chip" onClick={() => roof({ turn: (((own?.roof?.turn ?? 0) + 1) % (kind === 'shed' ? 4 : 2)) as 0 | 1 | 2 | 3 })}>
                      Burish
                    </button>
                  </div>
                </>
              )}
            </div>
            {kind !== 'flat' && (
              <>
                <Part title="Tom qoplamasi">
                  <Chips name="Tom qoplamasi" list={COVERS.map((c) => [c.id, c.name] as const)} value={cover.id} onPick={(id) => roof({ cover: id })} />
                  {gentle < cover.least - 0.05 && (
                    <Notice title={`${cover.name} uchun qiyalik kam`}>
                      Me’yor bo‘yicha kamida {cover.least}° kerak ({COVER_NORM}), bu tomning eng yotiq joyi {formatNumber(gentle, 1)}°. Tomni tikroq qiling yoki boshqa qoplama tanlang.
                    </Notice>
                  )}
                </Part>
                <Part title="Tom rangi">
                  <Colours name="Tom rangi" list={ROOF_COLOURS} value={look.roof} onPick={(colour) => roof({ colour })} />
                </Part>
                <Part title="Tomga qo‘shish">
                  <div className="chips">
                    {(Object.keys(ROOF_ADDS) as RoofAdd['kind'][]).map((id) => (
                      <button
                        key={id}
                        type="button"
                        className="chip"
                        disabled={adds.length >= MOST_ADDS}
                        onClick={() => {
                          // Beside what already stands on that side.
                          const same = adds.filter((a) => a.side === 'old').length;
                          roof({ adds: [...adds, { kind: id, side: 'old', at: Math.round((shown.w * ([0.5, 0.2, 0.8, 0.35, 0.65][same % 5] ?? 0.5)) / 50) * 50 }] });
                          setPicked(`tom:${adds.length}`);
                        }}
                      >
                        + {ROOF_ADDS[id].name}
                      </button>
                    ))}
                  </div>
                  {shape && shape.things.length > 0 && (
                    <div className="chips" role="group" aria-label="Tomdagi narsalar">
                      {shape.things.map((t) => (
                        <button key={t.index} type="button" className={t.left ? 'chip bad' : 'chip'} aria-pressed={picked === `tom:${t.index}`} onClick={() => setPicked(`tom:${t.index}`)}>
                          {ROOF_ADDS[t.kind].name}, {SIDES_BY_NAME[t.side].toLowerCase()}
                          {t.left && ', sig‘madi'}
                        </button>
                      ))}
                    </div>
                  )}
                </Part>
              </>
            )}
          </>
        )}
        {tab === 'devor' && (
          <>
            <Part title="Qaysi devor?">
              <Chips name="Qavat" list={scopes} value={scope === SCOPE || scope.length === 1 ? scope : two ? storey : null} onPick={(s) => (setScope(s), setPicked(null))} />
              <Chips name="Tomon" list={ROOF_SIDES.map((s) => [s, SIDES_BY_NAME[s]] as const)} value={(scope.split('-')[1] as RoofSide | undefined) ?? null} onPick={(s) => (setScope(`${storey ?? 0}-${s}`), setPicked(`devor:${Number(storey ?? 0)}:${s}`))} />
            </Part>
            <Part title="Pardozi">
              <Chips name="Pardozi" list={FINISHES.map((f) => [f.id, f.name] as const)} value={wall.finish} onPick={(finish) => set(withWall(own, scope, { finish }))} />
            </Part>
            <Part title="Rangi">
              <Colours name="Devor rangi" list={WALL_COLOURS} value={wall.colour} onPick={(colour) => set(withWall(own, scope, { colour }))} />
            </Part>
          </>
        )}
        {tab === 'qism' && (
          <>
            {gap && rules && (
              <div className="card stack">
                <b>Deraza</b>
                <SizeSlider name="Eni" value={gap.width} range={rules.width} onChange={(w) => ((e) => (e ? commit(e as Change) : setProblem('Boshqa deraza xalaqit beradi.')))(changeGap(shown, gap.id, { width: w }))} />
                <SizeSlider name="Balandligi" value={gap.height} range={[450, 2700]} digits={2} step={50} onChange={(height) => ((e) => e && commit(e as Change))(shapeWindow(shown, gap.id, { height }))} />
                <SizeSlider name="Poldan balandligi" value={gap.sill} range={[0, 1800]} digits={2} step={50} onChange={(sill) => ((e) => e && commit(e as Change))(shapeWindow(shown, gap.id, { sill }))} />
                <div className="chips">
                  <button type="button" className="chip" aria-pressed={Boolean(gap.arch)} onClick={() => ((e) => e && commit(e as Change))(shapeWindow(shown, gap.id, { form: gap.arch ? 'togri' : 'ark' }))}>
                    Arkali
                  </button>
                  <button type="button" className="chip" onClick={() => ((e) => e && commit(e as Change))(likeThis(shown, gap.id))}>
                    Hamma deraza shunday bo‘lsin
                  </button>
                </div>
              </div>
            )}
            {gap && !rules && <p className="muted">Zina va yo‘lak derazasi yorug‘lik tushadigan joyda turadi, u surilmaydi.</p>}
            <Part title="Ayvon va soyabon">
              <div className="chips">
                <button type="button" className="chip" aria-pressed={Boolean(shown.porch)} onClick={() => set({ porch: shown.porch ? false : { depth: 1800 } })}>
                  Ayvon
                </button>
                <button type="button" className="chip" aria-pressed={hasCanopy(shown)} disabled={Boolean(shown.porch)} onClick={() => set({ canopy: !hasCanopy(shown) })}>
                  Eshik usti soyaboni
                </button>
              </div>
              {shown.porch > 0 && <SizeSlider name="Ayvon chuqurligi" value={shown.porch} range={PORCH_RANGE} onChange={(depth) => set({ porch: { depth } })} />}
            </Part>
            <Part title="Deraza atrofi">
              <Chips name="Deraza atrofi" list={FRAME_STYLES.map((f) => [f.id, f.name] as const)} value={front.frames as string} onPick={(frames) => set({ frames: frames as OutsideWish['frames'] })} />
            </Part>
            <Part title="Hoshiya rangi">
              <Colours name="Hoshiya rangi" list={WALL_COLOURS} value={look.trim} onPick={(trim) => set({ trim })} />
            </Part>
            <Part title="Deraza romi rangi">
              <Colours name="Deraza romi rangi" list={FRAME_COLOURS} value={own?.frame ?? '#f4f3f0'} onPick={(frame) => set({ frame })} />
            </Part>
            <Part title="Kirish eshigi rangi">
              <Colours name="Kirish eshigi rangi" list={DOOR_COLOURS} value={look.door} onPick={(door) => set({ door })} />
            </Part>
            <Part title="Sokol rangi">
              <Colours name="Sokol rangi" list={PLINTH_COLOURS} value={look.plinth} onPick={(plinth) => set({ plinth })} />
            </Part>
          </>
        )}
      </div>
    </div>
  );
}
const FRAME_COLOURS = ['#f4f3f0', '#2e3336', '#5b4636', '#8a5a34', '#8d8f90', '#2f5d50'] as const;
const DOOR_COLOURS = ['#5b4636', '#8a5a34', '#2e3336', '#f4f3f0', '#2f5d50', '#7a2f2a', '#35526e'] as const;
const PLINTH_COLOURS = ['#8d8f90', '#6f7578', '#4a4d50', '#dccbb0', '#a9794f', '#8f4a38'] as const;

function Styles({ house, onPick }: { house: House; onPick: (front: (typeof FRONTS)[number]['id']) => void }) {
  const list = useMemo(
    () =>
      FRONTS.map(({ id, name }) => {
        const own = makeHouse({ ...house.input, front: id, outside: undefined });
        return { id, name, sheet: own && frontSheet(own, 'old', true) };
      }),
    [house],
  );
  return (
    <div className="picks">
      {list.map(({ id, name, sheet }) => (
        <button key={id} type="button" className="style-pick front-pick" aria-pressed={house.input.front === id} disabled={!sheet} onClick={() => onPick(id)}>
          {sheet && <SheetSvg sheet={sheet} />}
          {name}
          {!sheet && <span className="muted">Bu yerga sig‘maydi</span>}
        </button>
      ))}
    </div>
  );
}
