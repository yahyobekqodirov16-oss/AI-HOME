import { Plus, RotateCw, Trash2, Undo2 } from 'lucide-react';
import { useMemo, useRef, useState, type PointerEvent } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { buildingAmounts, buildingSheet, planOf } from '../../../shared/buildings.js';
import { metres, placeOnPlot, sizeText } from '../../../shared/drawing.js';
import { FRONTS, makeHouse, type House, type HouseInput, type YardWish } from '../../../shared/house-maker.js';
import { plotShapes } from '../../../shared/system-drawings.js';
import { CAR_BODIES, CAR_COLOURS, CAR_NAMES, CAR_PAINT } from '../../../shared/car-shape.js';
import { SIZE_STEP, THINGS, THING_KINDS, isBuilding, isExtra, sized, type Building, type ThingKind } from '../../../shared/yard-things.js';
import { makeYard, yardRules, type Yard } from '../../../shared/yard.js';
import { Outside3D } from '../../components/House3D.js';
import { SheetCard, drawShape } from '../../components/SheetSvg.js';
import { SizeSlider } from '../../components/SizeSlider.js';
import { Group, NavRow, Notice, Page, Segments } from '../../components/ui.js';
import { OrderPage } from './CatalogPage.js';
import { buildingKey } from '../../lib/projects.js';
import { Next, Steps, useHouse } from './data.js';


type Thing = 'uy' | ThingKind;
type Things = NonNullable<YardWish['things']>;
/** The house does not change with its yard, so it is not worked out again while a finger moves. */
const withYard = (house: House, yard: YardWish): House => ({ ...house, input: { ...house.input, yard } });
const VIEWS = [
  ['2d', 'Reja'],
  ['3d', '3D ko‘rish'],
] as const;

export function PlotPage() {
  const { house, change } = useHouse();
  const [view, setView] = useState<(typeof VIEWS)[number][0]>('2d');
  const yard = useMemo(() => makeYard(house), [house]);
  return (
    <Page
      title="Hovli"
      action={<Next now="plot" />}
    >
      <Steps now="plot" />
      <Segments label="Ko‘rinish" options={VIEWS} value={view} onChange={setView} />
      {view === '3d' ? (
        <>
          <Outside3D house={house} yard="hovli" />
          <p className="muted inset">Barmoq bilan aylantiring, ikki barmoq bilan yaqinlashtiring.</p>
        </>
      ) : (
        <YardEditor house={house} yard={yard} change={(next) => change({ yard: next })} />
      )}
      <Distances house={house} yard={yard} />
      <Group title="Yer va uy">
        <NavRow to="/house/edit" title="Yer o‘lchami va ko‘cha tomoni" about={sizeText(yard.W, yard.D)} />
      </Group>
    </Page>
  );
}

/** Distances that are asked by the norm; only what is too near is shown at once. */
function Distances({ house, yard }: { house: House; yard: Yard }) {
  const rules = yardRules(house, yard);
  const near = rules.filter((r) => !r.fits);
  return (
    <>
      {near.length > 0 && (
        <Notice title="Me’yordan yaqin">
          {near.map((r) => (
            <span key={r.rule} className="block">
              {r.rule}: {r.here}, me’yor {r.norm}.
            </span>
          ))}
        </Notice>
      )}
      <details className="card rows">
        <summary className="row">
          <span className="row-text">
            <span>Masofalar me’yor bilan</span>
            <span className="muted">{near.length ? `${rules.length} tadan ${rules.length - near.length} tasi joyida` : 'Hammasi joyida'}</span>
          </span>
        </summary>
        {rules.map((r) => (
          <div key={r.rule} className="row">
            <span className="row-text">
              <span>{r.rule}</span>
              <span className="muted">
                Me’yor {r.norm}, {r.clause}
              </span>
            </span>
            <span className={r.fits ? 'value' : 'value error'}>{r.here}</span>
          </div>
        ))}
      </details>
    </>
  );
}

export function YardEditor({ house, yard: now, change }: { house: House; yard: Yard; change: (yard: YardWish | undefined) => void }) {
  const svg = useRef<SVGSVGElement>(null);
  const [picked, setPicked] = useState<Thing | null>(null);
  const [live, setLive] = useState<YardWish | null>(null);
  const [past, setPast] = useState<(YardWish | undefined)[]>([]);
  const drag = useRef<{ kind: Thing; dx: number; dy: number; moved: boolean } | null>(null);
  const wish = house.input.yard ?? {};
  const shown = useMemo(() => (live ? withYard(house, live) : house), [house, live]);
  const yard = useMemo(() => (live ? makeYard(shown) : now), [shown, live, now]);
  const { W, D } = yard;
  const spots = [{ kind: 'uy' as const, ...yard.house }, ...yard.spots];
  const chosen = spots.find((s) => s.kind === picked);

  const commit = (next: YardWish) => {
    setPast([...past.slice(-30), house.input.yard]);
    setLive(null);
    change(next);
  };
  const setThing = (kind: ThingKind, value: Things[ThingKind]) => commit({ ...wish, things: { ...wish.things, [kind]: value } });
  const garage = yard.sheds.some((s) => s.kind === 'garaj');
  /** A garage stands where the canopy would. */
  const has = (kind: ThingKind) => (kind === 'avto' && garage ? false : wish.things?.[kind] === undefined ? THINGS[kind].auto : wish.things[kind] !== false);
  const own = (kind: ThingKind) => wish.things?.[kind] || {};

  const margin = 1200;
  const view = { x: -margin, y: -margin, w: W + 2 * margin, h: D + yard.street.garden + yard.street.walk + 2 * margin };
  const u = view.w / 360;
  const point = (event: PointerEvent): { x: number; y: number } => {
    const matrix = svg.current?.getScreenCTM()?.inverse();
    return matrix ? new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix) : { x: 0, y: 0 };
  };
  const grab = (kind: Thing, x: number, y: number) => (event: PointerEvent<SVGElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    const p = point(event);
    drag.current = { kind, dx: p.x - x, dy: p.y - y, moved: false };
    setPicked(kind);
  };
  const move = (event: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const p = point(event);
    const to = (v: number) => Math.max(0, Math.round(v / 100) * 100);
    const [x, y] = [to(p.x - d.dx), to(p.y - d.dy)];
    const at = spots.find((s) => s.kind === d.kind);
    // A finger that only taps is never quite still.
    if (!d.moved && at && Math.hypot(x - at.x, y - at.y) < 6 * u) return;
    d.moved = true;
    setLive(d.kind === 'uy' ? { ...wish, home: { x, y } } : { ...wish, things: { ...wish.things, [d.kind]: { ...own(d.kind), x, y } } });
  };
  const release = () => {
    const d = drag.current;
    drag.current = null;
    if (!d?.moved || !live) return;
    // What is kept is where it really stands, not where the finger was.
    const at = spots.find((s) => s.kind === d.kind);
    if (!at) return setLive(null);
    commit(d.kind === 'uy' ? { ...wish, home: { x: at.x, y: at.y } } : { ...wish, things: { ...wish.things, [d.kind]: { ...own(d.kind), x: at.x, y: at.y } } });
  };
  /** Turned by a quarter, a piece has its two sides changed. */
  const angle = chosen && chosen.kind !== 'uy' ? (own(chosen.kind).turn ?? 0) : 0;
  const flat = angle % 180 !== 0;
  const turn = () => {
    if (!chosen || chosen.kind === 'uy') return;
    const to = (v: number) => Math.max(0, Math.round(v));
    setThing(chosen.kind, { ...own(chosen.kind), x: to(chosen.x + (chosen.w - chosen.d) / 2), y: to(chosen.y + (chosen.d - chosen.w) / 2), turn: ((angle + 90) % 360) as 0 | 90 | 180 | 270 });
  };
  const undo = () => {
    change(past.at(-1));
    setPast(past.slice(0, -1));
  };
  const side = yard.gates.find((g) => g.kind === 'darvoza');
  const gateSide = wish.gate ?? (placeOnPlot(house).right >= placeOnPlot(house).x ? 'ong' : 'chap');
  const line = (x1: number, y1: number, x2: number, y2: number) =>
    Math.hypot(x2 - x1, y2 - y1) < 300 ? null : (
      <g key={`${x1} ${y1} ${x2} ${y2}`} className="dim on" strokeWidth={u}>
        <line x1={x1} y1={y1} x2={x2} y2={y2} />
        <text x={(x1 + x2) / 2 + (x1 === x2 ? 16 * u : 0)} y={(y1 + y2) / 2 - (x1 === x2 ? -4 : 4) * u} fontSize={12 * u}>
          {metres(Math.hypot(x2 - x1, y2 - y1), 1)}
        </text>
      </g>
    );
  const chips = (kinds: readonly ThingKind[]) => (
    <div className="chips">
      {kinds.map((kind) => (
        <button
          key={kind}
          type="button"
          className="chip"
          aria-pressed={has(kind) && !yard.left.includes(kind)}
          onClick={() => {
            const on = has(kind) && !yard.left.includes(kind);
            commit({ ...wish, things: { ...wish.things, [kind]: on ? false : {}, ...(kind === 'avto' && garage && { garaj: false as const }) } });
            setPicked(on || !THINGS[kind].moves ? null : kind);
          }}
        >
          {THINGS[kind].name}
        </button>
      ))}
    </div>
  );
  return (
    <div className="editor side-by-side">
      <div className="editor-paper">
        <svg ref={svg} className="on-plot" viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} role="group" aria-label="Hovli rejasi" onPointerMove={move} onPointerUp={release} onPointerCancel={() => ((drag.current = null), setLive(null))}>
          <g>{plotShapes(yard).map(drawShape)}</g>
          <text x={W / 2} y={D + yard.street.garden + yard.street.walk * 0.75} fontSize={11 * u} textAnchor="middle">
            Ko‘cha
          </text>
          {spots.map((s) => {
            const name = s.kind === 'uy' ? 'Uy' : THINGS[s.kind].name;
            const grow = Math.max(0, (34 * u - Math.min(s.w, s.d)) / 2);
            const size = Math.min(12 * u, s.w / (name.length * 0.62), s.d * 0.7);
            const on = picked === s.kind;
            return (
              <g key={s.kind} className="handle" role="button" aria-label={name} aria-pressed={on} onPointerDown={grab(s.kind, s.x, s.y)}>
                <rect x={s.x - grow} y={s.y - grow} width={s.w + 2 * grow} height={s.d + 2 * grow} fill="transparent" />
                <path
                  d={s.kind === 'uy' ? `M${yard.outline.join('L')}Z` : `M${s.x} ${s.y}h${s.w}v${s.d}h${-s.w}Z`}
                  strokeLinejoin="round"
                  fill={on ? 'var(--brand-soft)' : 'transparent'}
                  fillOpacity={0.85}
                  stroke="var(--brand)"
                  strokeWidth={(on ? 2.5 : 1.3) * u}
                />
                {size > 5.5 * u && (
                  <text className="on-ground" x={s.x + s.w / 2} y={s.y + s.d / 2 + size * 0.35} fontSize={size} fontWeight={600} textAnchor="middle">
                    {name}
                  </text>
                )}
              </g>
            );
          })}
          {chosen && [
            line(200, chosen.y + chosen.d / 2, chosen.x, chosen.y + chosen.d / 2),
            line(chosen.x + chosen.w, chosen.y + chosen.d / 2, W - 200, chosen.y + chosen.d / 2),
            line(chosen.x + chosen.w / 2, 200, chosen.x + chosen.w / 2, chosen.y),
            line(chosen.x + chosen.w / 2, chosen.y + chosen.d, chosen.x + chosen.w / 2, D - 200),
          ]}
        </svg>
      </div>
      <div className="side-part">
      <div className="tool-panel" aria-live="polite">
        {!chosen ? (
          <p className="muted">Uy yoki boshqa narsani barmoq bilan suring. Bossangiz, o‘lchami va masofasi chiqadi.</p>
        ) : chosen.kind === 'uy' ? (
          <p>
            <b>Uy, {sizeText(chosen.w, chosen.d)}</b>
            <br />
            <span className="muted">Qo‘shni chegarasidan 3 m qoldirish me’yor, tor yerda kamida 1 m saqlanadi.</span>
          </p>
        ) : (
          <div className="stack">
            <div className="between">
              <span className="row-text">
                <b>{THINGS[chosen.kind].name}</b>
                <span className="muted">
                  {sizeText(chosen.w, chosen.d)}. {isBuilding(chosen.kind) ? planOf(chosen.kind, chosen.w, chosen.d).note : THINGS[chosen.kind].about}
                </span>
              </span>
              {isExtra(chosen.kind) && (
                <button type="button" className="chip with-icon" onClick={turn}>
                  <RotateCw size={18} aria-hidden="true" /> Burish
                </button>
              )}
              <button type="button" className="chip with-icon" onClick={() => (setThing(chosen.kind as ThingKind, false), setPicked(null))}>
                <Trash2 size={18} aria-hidden="true" /> Olish
              </button>
            </div>
            <Sizes kind={chosen.kind} w={flat ? chosen.d : chosen.w} d={flat ? chosen.w : chosen.d} onChange={(size) => setThing(chosen.kind as ThingKind, { ...own(chosen.kind as ThingKind), x: chosen.x, y: chosen.y, ...size })} />
          </div>
        )}
      </div>
      {past.length > 0 && (
        <button type="button" className="chip with-icon undo" onClick={undo}>
          <Undo2 size={18} aria-hidden="true" /> Qaytarish
        </button>
      )}
      {!house.sideways && (
        <section className="group">
          <h2>Mashina darvozasi</h2>
          <div className="chips">
            {(['chap', 'ong'] as const).map((id) => (
              <button key={id} type="button" className="chip" aria-pressed={gateSide === id} onClick={() => commit({ ...wish, gate: id })}>
                {id === 'chap' ? 'Chapda' : 'O‘ngda'}
              </button>
            ))}
          </div>
        </section>
      )}
      {side && <Cars yard={yard} cars={wish.cars ?? [{ body: 'sedan', colour: 'oq' }]} change={(cars) => commit({ ...wish, cars })} />}
      {!side && <Notice title="Mashina kirishiga joy yo‘q">Uyning yonida kamida 5,1 m kerak. Uyni suring yoki darvozani boshqa tomonga o‘tkazing.</Notice>}
      <section className="group">
        <h2>Hovlida nima bo‘lsin?</h2>
        {chips(THING_KINDS.filter((k) => !isExtra(k)))}
        {yard.left.length > 0 && <p className="error">Joy yetmadi: {yard.left.map((k) => THINGS[k].name.toLowerCase()).join(', ')}. Boshqa narsani oling yoki uyni suring.</p>}
      </section>
      <section className="group">
        <h2>Jihozlar</h2>
        {chips(THING_KINDS.filter(isExtra))}
      </section>
      </div>
    </div>
  );
}

type CarWish = NonNullable<YardWish['cars']>;
const PLACE_NAME = { garaj: 'garaj ichida', soyabon: 'soyabon ostida', 'ochiq joy': 'ochiq joyda', 'avto yo‘l': 'avto yo‘lda' } as const;
/** The cars of the family and where each of them stands. */
function Cars({ yard, cars, change }: { yard: Yard; cars: CarWish; change: (cars: CarWish) => void }) {
  const set = (i: number, more: Partial<CarWish[number]>) => change(cars.map((c, k) => (k === i ? { ...c, ...more } : c)));
  return (
    <section className="group">
      <h2>Mashinalar</h2>
      {cars.map((c, i) => {
        const stands = yard.cars[i];
        return (
          <details key={i} className="card rows">
            <summary className="row">
              <span className="row-text">
                <span>
                  {i + 1}-mashina: {CAR_NAMES[c.body].toLowerCase()}, {CAR_PAINT[c.colour][0].toLowerCase()}
                </span>
                <span className={stands ? 'muted' : 'error'}>{stands ? `Turadi: ${PLACE_NAME[stands.place]}` : 'Hovliga sig‘madi'}</span>
              </span>
            </summary>
            <div className="stack car-choice">
              <div className="chips">
                {CAR_BODIES.map((body) => (
                  <button key={body} type="button" className="chip" aria-pressed={c.body === body} onClick={() => set(i, { body })}>
                    {CAR_NAMES[body]}
                  </button>
                ))}
              </div>
              <div className="chips">
                {CAR_COLOURS.map((colour) => (
                  <button key={colour} type="button" className="chip with-icon" aria-pressed={c.colour === colour} onClick={() => set(i, { colour })}>
                    <i className="car-colour" style={{ background: CAR_PAINT[colour][1] }} />
                    {CAR_PAINT[colour][0]}
                  </button>
                ))}
              </div>
              <button type="button" className="chip with-icon" onClick={() => change(cars.filter((_, k) => k !== i))}>
                <Trash2 size={18} aria-hidden="true" /> Olish
              </button>
            </div>
          </details>
        );
      })}
      {cars.length < 3 && (
        <button type="button" className="chip with-icon" onClick={() => change([...cars, { body: (['sedan', 'krossover', 'miniven'] as const)[cars.length] ?? 'sedan', colour: (['oq', 'kulrang', 'ko‘k'] as const)[cars.length] ?? 'oq' }])}>
          <Plus size={18} aria-hidden="true" /> Mashina qo‘shish
        </button>
      )}
      {yard.carsOut > 0 && <p className="error">{yard.carsOut} ta mashinaga joy yetmadi. Ochiq mashina joyini qo‘shing yoki uyni suring.</p>}
    </section>
  );
}

function Sizes({ kind, w, d, onChange }: { kind: ThingKind; w: number; d: number; onChange: (size: { w: number; d: number }) => void }) {
  const { range } = THINGS[kind];
  if (range.w[0] === range.w[1]) return null;
  return (
    <>
      <SizeSlider name="Eni" value={w} range={range.w} step={SIZE_STEP} onChange={(v) => onChange({ w: v, d })} />
      <SizeSlider name="Uzunligi" value={d} range={range.d} step={SIZE_STEP} onChange={(v) => onChange({ w, d: v })} />
    </>
  );
}

interface Alone {
  w: number;
  d: number;
  front: HouseInput['front'];
}
function saved(kind: Building): Alone {
  try {
    const { w, d, front } = JSON.parse(localStorage.getItem(buildingKey(kind)) ?? '{}') as Partial<Alone>;
    return { ...sized(kind, { w: Number(w) || undefined, d: Number(d) || undefined }), front: FRONTS.find((f) => f.id === front)?.id ?? 'zamonaviy' };
  } catch {
    return { ...sized(kind), front: 'zamonaviy' };
  }
}
/** One building without a house: its sizes, 3D, drawing, material and an order of its own. */
export function BuildingPage() {
  const { kind = '' } = useParams();
  return isBuilding(kind) ? <Alone key={kind} kind={kind} /> : <Navigate to="/start/building" replace />;
}
function Alone({ kind }: { kind: Building }) {
  const [state, setState] = useState(() => saved(kind));
  const { w, d, front } = state;
  const change = (part: Partial<Alone>) => {
    const next = { ...state, ...part };
    setState(next);
    try {
      localStorage.setItem(buildingKey(kind), JSON.stringify(next));
    } catch {
      // Kept until the screen is closed.
    }
  };
  // The order goes the same way as a house; only the building is taken from it.
  const house = useMemo(() => makeHouse({ plotLength: 60, plotWidth: 50, storeys: 1, bedrooms: 2, front, yard: { things: { [kind]: { w, d } } } }), [kind, w, d, front]);
  const plan = planOf(kind, w, d);
  if (!house) return null;
  return (
    <OrderPage title={plan.name} about={plan.note} wanted={{ house: house.input, part: kind }} after={
        <>
          <Notice>Bu eskiz loyiha. Poydevor va armaturani tuproqqa qarab muhandis tasdiqlaydi.</Notice>
          <Group title="Keyin nima?">
            <NavRow to="/start/building" title="Boshqa bino" about="Garaj, molxona, tandir va boshqalar" />
            <NavRow to="/start?goal=hovli" title="Butun hovlini loyihalash" about="Uy, darvoza, bog‘ va binolar birga" />
          </Group>
        </>
      }>
      <div className="side-by-side">
        <Outside3D house={house} yard={kind} />
        <div className="side-part">
          {THINGS[kind].range.w[0] !== THINGS[kind].range.w[1] && (
            <div className="card stack">
              <Sizes kind={kind} w={w} d={d} onChange={change} />
            </div>
          )}
          {kind !== 'hovuz' && (
            <section className="group">
              <h2>Ko‘rinishi</h2>
              <div className="chips">
                {FRONTS.map((f) => (
                  <button key={f.id} type="button" className="chip" aria-pressed={front === f.id} onClick={() => change({ front: f.id })}>
                    {f.name}
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
      <SheetCard sheet={buildingSheet(plan)} note="O‘lchamlar millimetrda" />
      <Group title="Material va ish" note="Miqdor chizmadan hisoblangan, qalinliklar odatiy.">
        {buildingAmounts(plan).map((l) => (
          <div key={l.name} className="row">
            <span className="row-text">
              <span>{l.name}</span>
              <span className="muted">{l.how}</span>
            </span>
            <span className="value">{l.value}</span>
          </div>
        ))}
      </Group>
    </OrderPage>
  );
}
