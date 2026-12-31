import { ArrowLeft, ArrowRight, RotateCw, WandSparkles } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  LEVELS,
  LEVEL_NAMES,
  PICKS,
  STYLES,
  SURFACES,
  lookOf,
  type FixtureKind,
  type Placed,
  type ProjectInput,
  type WallSide,
} from '../../../shared/domain.js';
import { estimate, totalName } from '../../../shared/estimate.js';
import { formatRange, formatShort } from '../../../shared/format.js';
import { roomPlan, snapToWall, startLayout } from '../../../shared/room-plan.js';
import { api, errorText } from '../../api/client.js';
import { Button } from '../../components/Button.js';
import { Lazy3D } from '../../components/Lazy3D.js';
import { RoomDrawing } from '../../components/RoomDrawing.js';
import { StylePhoto } from '../../components/StylePhoto.js';
import { Group, Notice, Page, Problem, Segments } from '../../components/ui.js';
import { useAsync } from '../../hooks/useAsync.js';
import { useProject } from './data.js';

const WALL_NAMES: Record<WallSide, string> = {
  top: 'eshik qarshisida',
  right: 'kirganda o‘ngda',
  bottom: 'eshik devorida',
  left: 'kirganda chapda',
};
const ROUND: WallSide[] = ['top', 'right', 'bottom', 'left'];
const NAMES: Record<FixtureKind, string> = { dush: 'Dush', vanna: 'Vanna', unitaz: 'Unitaz', rakovina: 'Rakovina' };
const STEP = 0.1;

/** Changes that are not saved yet, kept on this phone for the same room only. */
const draftKey = (id: string) => `ai-home:studio:${id}`;
const roomOf = (x: ProjectInput) => [x.length, x.width, x.height, x.doorWidth, x.doorHeight, x.wet, x.city].join();
function readChanges(id: string, saved: ProjectInput): ProjectInput {
  try {
    const kept = JSON.parse(localStorage.getItem(draftKey(id)) ?? 'null') as { input: ProjectInput; base: string } | null;
    if (kept && kept.base === JSON.stringify(saved) && roomOf(kept.input) === roomOf(saved)) return kept.input;
  } catch {
    // Start from the saved catalog.
  }
  return saved;
}
function keepChanges(id: string, input: ProjectInput | null, saved: ProjectInput) {
  try {
    if (input) localStorage.setItem(draftKey(id), JSON.stringify({ input, base: JSON.stringify(saved) }));
    else localStorage.removeItem(draftKey(id));
  } catch {
    // The workshop works without it.
  }
}

/** The 3D workshop: place the fixtures, choose colours and the level of each thing, and see the price at once. */
export function StudioPage() {
  const navigate = useNavigate();
  const { project, level, saveInput } = useProject();
  const saved = useMemo(() => ({ ...project.input, level }), [project.input, level]);
  const [input, setInput] = useState(() => readChanges(project.id, saved));
  const [view, setView] = useState<'3d' | 'plan'>('3d');
  const [tab, setTab] = useState<'joy' | 'rang' | 'jihoz'>('joy');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const prices = useAsync(() => api.materials(input.city), input.city);
  const changed = input !== saved;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) first.current = false;
    else keepChanges(project.id, changed ? input : null, saved);
  }, [input, changed, project.id, saved]);

  const { data } = prices;
  const live = useMemo(() => (data ? estimate(input, data, new Date()).levels[input.level] : null), [input, data]);
  const lines = live?.lines ?? project.result.levels[input.level].lines;
  const plan = roomPlan(input);
  const layout = startLayout(input);

  const change = (part: Partial<ProjectInput>) => setInput((old) => ({ ...old, ...part }));
  const place = (next: Placed) =>
    setInput((old) => {
      const now = startLayout(old);
      const moved = startLayout({ ...old, layout: now.map((p) => (p.kind === next.kind ? next : p)) });
      return JSON.stringify(moved) === JSON.stringify(old.layout) ? old : { ...old, layout: moved };
    });
  const drag = (kind: FixtureKind, point: { x: number; y: number }) => place(snapToWall(kind, point, plan.width, plan.height));
  const without = (key: 'colors' | 'layout') =>
    setInput(({ [key]: _gone, ...rest }) => {
      if (key === 'layout') delete rest.doorAt;
      return rest;
    });

  async function save() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await saveInput(input);
      keepChanges(project.id, null, saved);
      navigate(`/projects/${project.id}`, { replace: true });
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }

  const look = lookOf(input);
  return (
    <Page
      action={
        <>
          <Problem text={error} />
          <Button loading={busy} onClick={save}>
            Katalogni tayyorlash
          </Button>
        </>
      }
    >
      <div className="side-by-side">
        <div className="studio-top stack">
          <div className="between">
            <div>
              <p className="muted">{live ? totalName(live) : prices.error ? 'Narx yuklanmadi' : 'Narx hisoblanmoqda…'}</p>
              <b className="number">{live ? formatShort(live.total) : '—'}</b>
            </div>
            <Segments
              label="Ko‘rinish"
              options={[
                ['3d', '3D'],
                ['plan', 'Chizma'],
              ]}
              value={view}
              onChange={setView}
            />
          </div>
          {view === '3d' ? (
            <Lazy3D input={input} level={input.level} lines={lines} onMove={drag} />
          ) : (
            <RoomDrawing input={input} onMove={drag} />
          )}
        </div>
        <div className="side-part">
          <Segments
            label="Nimani o‘zgartirasiz"
            options={[
              ['joy', 'Joylash'],
              ['rang', 'Rang'],
              ['jihoz', 'Jihoz'],
            ]}
            value={tab}
            onChange={setTab}
          />
          {tab === 'joy' && (
            <>
              {!plan.fits && (
                <Notice title="Jihozlar bir-biriga yoki eshikka tegib turibdi">Suring yoki “O‘zi joylasin” tugmasini bosing.</Notice>
              )}
              <Group note="Jihozni rasmda ushlab ham surish mumkin. Quvur joyini usta tekshirsin.">
                {layout.map((p) => (
                  <div key={p.kind} className="row nudge">
                    <span className="row-text">
                      <span className={plan.clashes.includes(p.kind) ? 'bad' : ''}>{NAMES[p.kind]}</span>
                      <span className="muted">{WALL_NAMES[p.wall]}</span>
                    </span>
                    <button
                      type="button"
                      aria-label={`${NAMES[p.kind]}: orqaga surish`}
                      onClick={() => place({ ...p, at: Math.max(0, p.at - STEP) })}
                    >
                      <ArrowLeft size={20} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label={`${NAMES[p.kind]}: oldinga surish`}
                      onClick={() => place({ ...p, at: p.at + STEP })}
                    >
                      <ArrowRight size={20} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label={`${NAMES[p.kind]}: keyingi devorga`}
                      onClick={() => place(onNextWall(p, input))}
                    >
                      <RotateCw size={20} aria-hidden="true" />
                    </button>
                  </div>
                ))}
                <div className="row nudge">
                  <span className="row-text">Eshik</span>
                  <button
                    type="button"
                    aria-label="Eshik: orqaga surish"
                    onClick={() => change({ doorAt: Math.max(0, plan.door.x - STEP) })}
                  >
                    <ArrowLeft size={20} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label="Eshik: oldinga surish"
                    onClick={() => change({ doorAt: Math.min(plan.width - plan.door.width, plan.door.x + STEP) })}
                  >
                    <ArrowRight size={20} aria-hidden="true" />
                  </button>
                </div>
              </Group>
              <Button mode="soft" onClick={() => without('layout')}>
                <WandSparkles size={20} aria-hidden="true" />
                O‘zi joylasin
              </Button>
            </>
          )}
          {tab === 'rang' && (
            <>
              <div className="strip">
                {STYLES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className="style-pick"
                    aria-pressed={input.style === s.id}
                    onClick={() => setInput(({ colors: _colors, ...rest }) => ({ ...rest, style: s.id }))}
                  >
                    <StylePhoto style={s.id} />
                    {s.name}
                  </button>
                ))}
              </div>
              <div className="card stack">
                {SURFACES.map(([id, name, colors]) => (
                  <div key={id} role="group" aria-label={name}>
                    <p className="muted">{name}</p>
                    <div className="swatches">
                      {[...new Set([lookOf({ style: input.style })[id], ...colors])].map((color, i) => (
                        <button
                          key={color}
                          type="button"
                          className="swatch"
                          aria-label={`${name}, ${i + 1}-rang`}
                          aria-pressed={look[id] === color}
                          onClick={() => change({ colors: { ...input.colors, [id]: color } })}
                        >
                          <i style={{ background: color }} />
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              <p className="muted inset">Rang narxga ta’sir qilmaydi. Do‘konda aynan shu rang bo‘lmasligi mumkin.</p>
            </>
          )}
          {tab === 'jihoz' && (
            <>
              <section className="group">
                <h2>Umumiy daraja</h2>
                <Segments
                  label="Umumiy daraja"
                  options={LEVELS.map((l) => [l, LEVEL_NAMES[l]] as const)}
                  value={input.level}
                  onChange={(l) => change({ level: l })}
                />
              </section>
              <h2 className="inset">Alohida tanlash</h2>
              {PICKS.map(([role, name]) => {
                const line = lines.find((l) => l.role === role);
                if (!line) return null;
                return (
                  <div key={role} className="card stack">
                    <div>
                      <b>{name}</b>
                      <p className="muted">
                        {line.name}. {line.cost ? formatRange(line.cost) : 'Narxi topilmadi'}
                      </p>
                    </div>
                    <Segments
                      label={name}
                      options={LEVELS.map((l) => [l, LEVEL_NAMES[l]] as const)}
                      value={input.picks?.[role] ?? input.level}
                      onChange={(l) => change({ picks: { ...input.picks, [role]: l } })}
                    />
                  </div>
                );
              })}
            </>
          )}
          {changed && (
            <Button mode="text" onClick={() => setInput(saved)}>
              O‘zgarishlarni bekor qilish
            </Button>
          )}
        </div>
      </div>
    </Page>
  );
}

/** The next wall, clockwise, that is long enough for this fixture; at a free place there when there is one. */
function onNextWall(p: Placed, input: ProjectInput): Placed {
  const W = Math.max(input.length, input.width);
  const H = Math.min(input.length, input.width);
  const middle = { top: [W / 2, 0], bottom: [W / 2, H], left: [0, H / 2], right: [W, H / 2] } as const;
  const others = startLayout(input).filter((x) => x.kind !== p.kind);
  for (let i = 1; i < 4; i++) {
    const wall = ROUND[(ROUND.indexOf(p.wall) + i) % 4] ?? p.wall;
    // A point on that wall snaps to it only when the fixture fits there.
    const [x, y] = middle[wall];
    const there = snapToWall(p.kind, { x, y }, W, H);
    if (there.wall !== wall) continue;
    for (let at = 0; at < W; at += STEP) {
      const tried = { ...p, wall, at };
      if (roomPlan({ ...input, layout: [...others, tried] }).fits) return tried;
    }
    return there;
  }
  return p;
}
