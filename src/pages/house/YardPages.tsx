import { Plus, RotateCw, Trash2, Undo2 } from 'lucide-react';
import { useMemo, useRef, useState, type PointerEvent } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { buildingAmounts, buildingSheet, planOf } from '../../../shared/buildings.js';
import { metres, sizeText } from '../../../shared/drawing.js';
import { formatNumber } from '../../../shared/format.js';
import { FRONTS, makeHouse, plotSotix, type House, type HouseInput, type YardWish } from '../../../shared/house-maker.js';
import { FENCES, FENCE_COLOURS, FENCE_RANGE, GATES, GATE_COLOURS, GATE_RANGE, GATE_USUAL, fenceWish, withFence, type EntranceWish } from '../../../shared/fence-look.js';
import { SIDES_BY_NAME } from '../../../shared/outside-look.js';
import { reshapePlot, withSide, type PlotEdit } from '../../../shared/plot-edit.js';
import { MOST_CORNERS, PLOT_SHAPES, cornersProblem, edgesOf, settleCorners, shapedPlot, type Corner, type PlotSide } from '../../../shared/plot-shape.js';
import { plotShapes } from '../../../shared/system-drawings.js';
import { CAR_BODIES, CAR_COLOURS, CAR_NAMES, CAR_PAINT } from '../../../shared/car-shape.js';
import { SIZE_STEP, THINGS, THING_KINDS, isBuilding, isExtra, sized, type Building, type ThingKind } from '../../../shared/yard-things.js';
import { makeYard, yardRules, type Yard } from '../../../shared/yard.js';
import { Outside3D } from '../../components/House3D.js';
import { SheetCard, drawShape } from '../../components/SheetSvg.js';
import { SizeSlider } from '../../components/SizeSlider.js';
import { useUnit } from '../../components/unit.js';
import { Stepper } from '../../components/Stepper.js';
import { Colours } from './OutsideEditor.js';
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
        <YardEditor house={house} yard={yard} change={(next, plot) => change({ yard: next, ...plotText(plot) })} />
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

/** The sizes of the plot as they are typed. */
export const plotText = (plot?: Plot) => (plot ? { plotWidth: String(plot.plotWidth).replace('.', ','), plotLength: String(plot.plotLength).replace('.', ',') } : {});
type Plot = Pick<PlotEdit, 'plotWidth' | 'plotLength'>;
type Part = 'narsa' | 'shakl' | 'darvoza' | 'devor';
const PARTS = [
  ['narsa', 'Hovlida'],
  ['shakl', 'Yer'],
  ['darvoza', 'Darvoza'],
  ['devor', 'Devor'],
] as const satisfies readonly (readonly [Part, string])[];
export function YardEditor({ house, yard: now, change }: { house: House; yard: Yard; change: (yard: YardWish | undefined, plot?: Plot) => void }) {
  const svg = useRef<SVGSVGElement>(null);
  const [picked, setPicked] = useState<Thing | null>(null);
  const [live, setLive] = useState<YardWish | null>(null);
  const [past, setPast] = useState<{ yard: YardWish | undefined; plot: Plot }[]>([]);
  const [part, setPart] = useState<Part>('narsa');
  const [side, setSide] = useState<PlotSide | 'hamma'>('hamma');
  /** The outline while a corner is pulled. */
  const [pulled, setPulled] = useState<Corner[] | null>(null);
  const [edge, setEdge] = useState<number | null>(null);
  const [corner, setCorner] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const pull = useRef<{ kind: 'burchak' | 'darvoza' | 'eshikcha'; index: number; dx: number; dy: number; from: Corner[] } | null>(null);
  const drag = useRef<{ kind: Thing; dx: number; dy: number; moved: boolean } | null>(null);
  const wish = house.input.yard ?? {};
  const shown = useMemo(() => (live ? withYard(house, live) : house), [house, live]);
  const yard = useMemo(() => (live ? makeYard(shown) : now), [shown, live, now]);
  const { W, D } = yard;
  const spots = [{ kind: 'uy' as const, ...yard.house }, ...yard.spots];
  const chosen = spots.find((s) => s.kind === picked);

  const commit = (next: YardWish, plot?: Plot) => {
    setPast([...past.slice(-30), { yard: house.input.yard, plot: { plotWidth: house.input.plotWidth, plotLength: house.input.plotLength } }]);
    setLive(null);
    setProblem(null);
    change(next, plot);
  };
  const reshape = (points: Corner[]) => {
    setPulled(null);
    const edit = reshapePlot(house, points);
    if (typeof edit === 'string') return setProblem(edit);
    commit(edit.yard, { plotWidth: edit.plotWidth, plotLength: edit.plotLength });
  };
  const corners = pulled ?? yard.corners;
  const entrance = wish.entrance ?? {};
  const setGate = (more: EntranceWish) => commit({ ...wish, entrance: { ...entrance, ...more } });
  const setFence = (more: Parameters<typeof withFence>[2]) => commit({ ...wish, fence: withFence(wish.fence, side, more) });
  const setThing = (kind: ThingKind, value: Things[ThingKind]) => commit({ ...wish, things: { ...wish.things, [kind]: value } });
  const garage = yard.sheds.some((s) => s.kind === 'garaj');
  /** A garage stands where the canopy would. */
  const has = (kind: ThingKind) => (kind === 'avto' && garage ? false : wish.things?.[kind] === undefined ? THINGS[kind].auto : wish.things[kind] !== false);
  const own = (kind: ThingKind) => wish.things?.[kind] || {};

  // Room around the plot to pull its corners outwards.
  const margin = part === 'shakl' ? Math.max(4000, W * 0.14) : 1200;
  const view = { x: -margin, y: -margin, w: W + 2 * margin, h: D + yard.street.garden + yard.street.walk + 2 * margin };
  const u = useUnit(svg, view.w, view.h);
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
  const pullFrom = (kind: 'burchak' | 'darvoza' | 'eshikcha', index: number, x: number, y: number, from: Corner[] = yard.corners) => (event: PointerEvent<SVGElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    const p = point(event);
    pull.current = { kind, index, dx: p.x - x, dy: p.y - y, from };
    if (kind === 'burchak') {
      setCorner(index);
      setEdge(null);
    }
  };
  const move = (event: PointerEvent) => {
    const q = pull.current;
    if (q) {
      const p = point(event);
      let [x, y] = [Math.round((p.x - q.dx) / 100) * 100, Math.round((p.y - q.dy) / 100) * 100];
      if (q.kind !== 'burchak') return setLive({ ...wish, entrance: { ...entrance, [q.kind === 'darvoza' ? 'at' : 'wicketAt']: Math.max(0, x) } });
      // In line with its neighbours where it is nearly so.
      const n = q.from.length;
      for (const k of [q.from[(q.index + 1) % n]!, q.from[(q.index + n - 1) % n]!]) {
        if (Math.abs(k[0] - x) < 5 * u) x = k[0];
        if (Math.abs(k[1] - y) < 5 * u) y = k[1];
      }
      return setPulled(q.from.map((c, i): Corner => (i === q.index ? [x, y] : c)));
    }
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
    const q = pull.current;
    pull.current = null;
    if (q) {
      if (pulled) reshape(pulled);
      else if (live) commit(live);
      return;
    }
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
    const last = past.at(-1)!;
    change(last.yard, last.plot);
    setProblem(null);
    setCorner(null);
    setEdge(null);
    setPast(past.slice(0, -1));
  };
  const gate = yard.gates.find((g) => g.kind === 'darvoza');
  const wicket = yard.gates.find((g) => g.kind === 'eshikcha')!;
  const edges = edgesOf(corners);
  const fence = fenceWish(wish.fence, side === 'hamma' ? 'old' : side);
  const wrong = pulled ? cornersProblem(settleCorners(pulled).corners) : null;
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
        <svg ref={svg} className="on-plot" viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} role="group" aria-label="Hovli rejasi" onPointerMove={move} onPointerUp={release} onPointerCancel={() => ((drag.current = null), (pull.current = null), setPulled(null), setLive(null))}>
          <g>{plotShapes(yard).map(drawShape)}</g>
          <text x={yard.front[1] - 8 * u} y={D + yard.street.garden + yard.street.walk * 0.75} fontSize={11 * u} style={{ textAnchor: 'end' }}>
            Ko‘cha
          </text>
          {part === 'narsa' && spots.map((s) => {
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
          {part === 'narsa' && chosen && [
            line(200, chosen.y + chosen.d / 2, chosen.x, chosen.y + chosen.d / 2),
            line(chosen.x + chosen.w, chosen.y + chosen.d / 2, W - 200, chosen.y + chosen.d / 2),
            line(chosen.x + chosen.w / 2, 200, chosen.x + chosen.w / 2, chosen.y),
            line(chosen.x + chosen.w / 2, chosen.y + chosen.d, chosen.x + chosen.w / 2, D - 200),
          ]}
          {(part === 'shakl' || part === 'devor') && (
            <>
              {pulled && <path d={`M${corners.join('L')}Z`} className={wrong ? 'plot-line bad' : 'plot-line'} strokeWidth={2.5 * u} />}
              {edges.map((e) => {
                const on = part === 'devor' ? side === 'hamma' || side === (e.street ? 'old' : e.side) : edge === e.index;
                const [mx, my] = [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2];
                const text = `${metres(e.long, 1)} m`;
                // The number stands outside the plot.
                const [tx, ty] = [mx - e.into[0] * 36 * u, my - e.into[1] * 21 * u];
                return (
                  <g
                    key={e.index}
                    className="handle"
                    role="button"
                    aria-label={`${SIDES_BY_NAME[e.street ? 'old' : e.side]} tomon, ${text}`}
                    aria-pressed={on}
                    onClick={() => (part === 'devor' ? setSide(e.street ? 'old' : e.side) : (setEdge(e.index), setCorner(null)))}
                  >
                    <line x1={e.a[0]} y1={e.a[1]} x2={e.b[0]} y2={e.b[1]} stroke="transparent" strokeWidth={26 * u} />
                    <line x1={e.a[0]} y1={e.a[1]} x2={e.b[0]} y2={e.b[1]} stroke="var(--brand)" strokeWidth={(on ? 4 : 1.4) * u} strokeLinecap="round" />
                    {part === 'shakl' && (
                      <>
                        <rect x={tx - 24 * u} y={ty - 9 * u} width={48 * u} height={18 * u} rx={9 * u} fill="var(--sheet)" stroke="var(--muted)" strokeWidth={0.6 * u} />
                        <text x={tx} y={ty + 4.2 * u} fontSize={12 * u} fontWeight={600} textAnchor="middle">
                          {text}
                        </text>
                      </>
                    )}
                  </g>
                );
              })}
            </>
          )}
          {part === 'shakl' && (
            <>
              {corners.length < MOST_CORNERS && !pulled &&
                edges.map((e) => {
                  const p: Corner = [Math.round((e.a[0] + e.b[0]) / 200) * 100, Math.round((e.a[1] + e.b[1]) / 200) * 100];
                  const more = [...corners.slice(0, e.index + 1), p, ...corners.slice(e.index + 1)];
                  return e.long < 60 * u ? null : (
                    <g key={e.index} className="handle" role="button" aria-label={`${e.index + 1}-tomonga burchak qo‘shish`} onPointerDown={pullFrom('burchak', e.index + 1, p[0], p[1], more)}>
                      <circle cx={p[0]} cy={p[1]} r={17 * u} fill="transparent" />
                      <circle cx={p[0]} cy={p[1]} r={7 * u} fill="var(--surface)" stroke="var(--brand)" strokeWidth={1.5 * u} />
                      <path d={`M${p[0] - 3.5 * u} ${p[1]}h${7 * u}M${p[0]} ${p[1] - 3.5 * u}v${7 * u}`} stroke="var(--brand)" strokeWidth={1.5 * u} />
                    </g>
                  );
                })}
              {corners.map(([x, y], i) => (
                <g key={i} className="handle" role="button" aria-label={`${i + 1}-burchak`} aria-pressed={corner === i} onPointerDown={pullFrom('burchak', i, x, y)}>
                  <circle cx={x} cy={y} r={20 * u} fill="transparent" />
                  <circle cx={x} cy={y} r={(corner === i ? 10 : 8) * u} fill="var(--brand)" stroke="var(--on-brand)" strokeWidth={2 * u} />
                </g>
              ))}
            </>
          )}
          {part === 'darvoza' &&
            [gate, wicket].map(
              (g) =>
                g && (
                  <g key={g.kind} className="handle" role="button" aria-label={g.kind === 'darvoza' ? 'Darvozani surish' : 'Kichik eshikni surish'} onPointerDown={pullFrom(g.kind, 0, g.x, D)}>
                    <rect x={g.x - Math.max(g.w / 2, 16 * u)} y={D - 22 * u} width={Math.max(g.w, 32 * u)} height={44 * u} fill="transparent" />
                    <rect x={g.x - g.w / 2} y={D - 5 * u} width={g.w} height={10 * u} rx={3 * u} fill="var(--brand)" stroke="var(--on-brand)" strokeWidth={1.2 * u} />
                    <text className="on-ground" x={g.x} y={D + (g.kind === 'darvoza' ? -12 : 20) * u} fontSize={11 * u} fontWeight={600} textAnchor="middle">
                      {g.kind === 'darvoza' ? `Darvoza ${metres(g.w, 1)} m` : 'Eshik'}
                    </text>
                  </g>
                ),
            )}
        </svg>
      </div>
      <div className="side-part">
      <Segments label="Nimani o‘zgartirasiz" options={PARTS} value={part} onChange={(p) => (setPart(p), setPicked(null), setEdge(null), setCorner(null), setProblem(null))} />
      {(problem ?? wrong) && <p className="error">{problem ?? wrong}</p>}
      {part === 'narsa' && (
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
      )}
      {past.length > 0 && (
        <button type="button" className="chip with-icon undo" onClick={undo}>
          <Undo2 size={18} aria-hidden="true" /> Qaytarish
        </button>
      )}
      {part === 'shakl' && (
        <>
          <p className="muted">Burchakni barmoq bilan torting. Kichik plyusni tortsangiz, yangi burchak chiqadi. Tomonni bossangiz, uzunligini yozasiz.</p>
          <p>
            <b>Yer: {formatNumber(plotSotix(house.input), 1)} sotix</b>, {corners.length} burchak
          </p>
          {edge !== null && edges[edge] && (
            <div className="card stack">
              <Stepper name={`${edges[edge].street ? 'Ko‘cha' : SIDES_BY_NAME[edges[edge].side]} tomon uzunligi`} value={Math.round(edges[edge].long)} range={[1000, 100_000]} step={500} digits={2} onChange={(long) => reshape(withSide(yard.corners, edge, long))} />
            </div>
          )}
          {corner !== null && corners.length > 3 && corner < corners.length && (
            <button type="button" className="chip with-icon self-start" onClick={() => (setCorner(null), reshape(yard.corners.filter((_, i) => i !== corner)))}>
              <Trash2 size={18} aria-hidden="true" /> {corner + 1}-burchakni olish
            </button>
          )}
          <section className="group">
            <h2>Tayyor shakllar</h2>
            <div className="picks roofs">
              {PLOT_SHAPES.map((s) => (
                <button key={s.id} type="button" className="style-pick" onClick={() => (setEdge(null), setCorner(null), reshape(shapedPlot(s.id, W, D)))}>
                  <svg viewBox="-2 -2 44 34" aria-hidden="true">
                    <path d={`M${s.make(40, 30).join('L')}Z`} />
                  </svg>
                  {s.name}
                </button>
              ))}
            </div>
          </section>
        </>
      )}
      {part === 'darvoza' && (
        <>
          <p className="muted">Darvoza va eshikni ko‘cha bo‘ylab barmoq bilan suring.</p>
          {!gate && <Notice title="Darvoza turmagan">Uyning yonida mashinaga joy qolmagan. Darvozani uyning old tomoniga qo‘ysa bo‘ladi, buning uchun uy ko‘chadan kamida 1,5 m ichkarida tursin.</Notice>}
          {!gate && (
            <button type="button" className="chip self-start" onClick={() => setGate({ at: Math.round(wish.gate === 'chap' ? yard.front[0] + 3000 : yard.front[1] - 3000) })}>
              Darvozani old tomonga qo‘yish
            </button>
          )}
          <div className="chips">
            {(['chap', 'ong'] as const).map((id) => (
              <button key={id} type="button" className="chip" aria-pressed={(gate ? gate.x > yard.house.x + yard.house.w / 2 : wish.gate === 'ong') === (id === 'ong')} onClick={() => commit({ ...wish, gate: id, entrance: { ...entrance, at: house.sideways ? (id === 'ong' ? yard.front[1] - 3000 : yard.front[0] + 3000) : undefined } })}>
                {id === 'chap' ? 'Chapda' : 'O‘ngda'}
              </button>
            ))}
          </div>
          <section className="group">
            <h2>Ko‘rinishi</h2>
            <div className="chips" role="group" aria-label="Darvoza ko‘rinishi">
              {GATES.map((g) => (
                <button key={g.id} type="button" className="chip" aria-pressed={(entrance.style ?? 'temir') === g.id} onClick={() => setGate({ style: g.id, colour: undefined })}>
                  {g.name}
                </button>
              ))}
            </div>
            <Colours name="Darvoza rangi" list={GATE_COLOURS} value={wicket.colour} onPick={(colour) => setGate({ colour })} />
          </section>
          <div className="card stack">
            <SizeSlider name="Darvoza eni" value={entrance.w ?? GATE_USUAL.w} range={GATE_RANGE.w} onChange={(w) => setGate({ w })} />
            <SizeSlider name="Darvoza balandligi" value={entrance.h ?? GATE_USUAL.h} range={GATE_RANGE.h} onChange={(h) => setGate({ h })} />
            <SizeSlider name="Kichik eshik eni" value={entrance.wicketW ?? GATE_USUAL.wicket} range={GATE_RANGE.wicket} digits={2} step={50} onChange={(wicketW) => setGate({ wicketW })} />
          </div>
          <div className="chips">
            <button type="button" className="chip" aria-pressed={entrance.roof ?? true} onClick={() => setGate({ roof: !(entrance.roof ?? true) })}>
              Darvoza usti tomi
            </button>
            <button type="button" className="chip" aria-pressed={entrance.lamps ?? true} onClick={() => setGate({ lamps: !(entrance.lamps ?? true) })}>
              Ustun chiroqlari
            </button>
          </div>
        </>
      )}
      {part === 'devor' && (
        <>
          <p className="muted">Devorning bir tomonini chizmada bosing yoki hammasini birga o‘zgartiring.</p>
          <div className="chips" role="group" aria-label="Qaysi tomon">
            {([['hamma', 'Hammasi'], ['old', 'Ko‘cha'], ['ong', 'O‘ng'], ['orqa', 'Orqa'], ['chap', 'Chap']] as const).map(([id, name]) => (
              <button key={id} type="button" className="chip" aria-pressed={side === id} onClick={() => setSide(id)}>
                {name}
              </button>
            ))}
          </div>
          <section className="group">
            <h2>Devor turi</h2>
            <div className="chips" role="group" aria-label="Devor turi">
              {FENCES.map((f) => (
                <button key={f.id} type="button" className="chip" aria-pressed={fence.kind === f.id} onClick={() => setFence({ kind: f.id })}>
                  {f.name}
                </button>
              ))}
            </div>
          </section>
          {fence.kind !== 'yoq' && (
            <>
              <section className="group">
                <h2>Rangi</h2>
                <Colours name="Devor rangi" list={FENCE_COLOURS} value={fence.colour} onPick={(colour) => setFence({ colour })} />
              </section>
              <div className="card stack">
                <SizeSlider name="Balandligi" value={fence.height} range={FENCE_RANGE} onChange={(height) => setFence({ height })} />
              </div>
            </>
          )}
        </>
      )}
      {part === 'narsa' && (
        <>
      {gate && <Cars yard={yard} cars={wish.cars ?? [{ body: 'sedan', colour: 'oq' }]} change={(cars) => commit({ ...wish, cars })} />}
      {!gate && <Notice title="Mashina kirishiga joy yo‘q">Uyning yonida kamida 5,1 m kerak. Uyni suring yoki darvozani boshqa tomonga o‘tkazing.</Notice>}
      <section className="group">
        <h2>Hovlida nima bo‘lsin?</h2>
        {chips(THING_KINDS.filter((k) => !isExtra(k)))}
        {yard.left.length > 0 && <p className="error">Joy yetmadi: {yard.left.map((k) => THINGS[k].name.toLowerCase()).join(', ')}. Boshqa narsani oling yoki uyni suring.</p>}
      </section>
      <section className="group">
        <h2>Jihozlar</h2>
        {chips(THING_KINDS.filter(isExtra))}
      </section>
        </>
      )}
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
