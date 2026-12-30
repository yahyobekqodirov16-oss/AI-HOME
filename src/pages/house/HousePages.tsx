import { ArrowRight, Bath, BookOpen, Box, House as HouseIcon, LayoutPanelLeft, ListChecks, MapPinned, Pencil, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { frontSheet, planSheet, sectionSheet, sizeText, type Sheet } from '../../../shared/drawing.js';
import { formatNumber } from '../../../shared/format.js';
import { FOR_ENGINEER, houseAreas, quantities, roomRows } from '../../../shared/house-lists.js';
import { outline } from '../../../shared/house-shape.js';
import { FRONTS, PLANS, WALL, bedroomCount, makeHouse, plotSotix, type House, type HouseSpace } from '../../../shared/house-maker.js';
import { AdviceList } from '../../components/Advice.js';
import { Button } from '../../components/Button.js';
import { Outside3D } from '../../components/House3D.js';
import { OtherProjects } from '../../components/OtherProjects.js';
import { SheetCard, SheetSvg } from '../../components/SheetSvg.js';
import { Chevron, Group, NavRow, Notice, Page, Segments } from '../../components/ui.js';
import { BY_HAND } from '../../lib/house.js';
import { useSession } from '../../lib/session.js';
import { emptyDraft, saveDraft, savedDraft, sizeText as typed } from '../../lib/sizes.js';
import { Designer } from '../design/Designer.js';
import { HOUSE_STEPS, stepsOf, type HouseStep } from '../../lib/steps.js';
import { Next, Steps, useHouse } from './data.js';
import { PlanEditor } from './PlanEditor.js';

const IN_MM = 'Zanjirdagi raqamlar millimetrda';
const m2 = (value: number) => `${formatNumber(value, 1)} m²`;
const icon = (Icon: typeof Bath) => <Icon size={24} aria-hidden="true" />;

/** The house's bathroom with its real sizes becomes the start of a bathroom catalog. */
function useBathCatalog() {
  const navigate = useNavigate();
  const { config } = useSession();
  return (house: House, room: HouseSpace) => {
    const {
      layout: _layout,
      doorAt: _door,
      ...draft
    } = savedDraft(
      emptyDraft(config.cities),
      config.cities.map((c) => c.name),
    );
    const door = house.floors.flatMap((f) => f.gaps).find((g) => g.id === `${room.id}-eshik`);
    saveDraft({
      ...draft,
      length: typed(Math.max(room.w, room.d) / 1000),
      width: typed(Math.min(room.w, room.d) / 1000),
      height: '2,7',
      ...(door && { doorWidth: typed(door.width / 1000), doorHeight: typed(door.height / 1000) }),
    });
    navigate('/new');
  };
}
const bathsOf = (house: House) => house.floors.flatMap((f) => f.rooms.filter((r) => r.use === 'bathroom'));

const STEP_ICONS = { size: Pencil, rooms: LayoutPanelLeft, front: HouseIcon, plot: MapPinned, catalog: BookOpen } satisfies Record<HouseStep, typeof Bath>;

export function HousePage() {
  const navigate = useNavigate();
  const { house, draft, change } = useHouse();
  const { input } = house;
  const steps = stepsOf(draft.goal);
  const open = steps.find((s) => s.id === draft.at) ?? steps[1] ?? HOUSE_STEPS[1];
  const areas = houseAreas(house);
  const openBath = useBathCatalog();
  return (
    <Page title={draft.name} tabs>
      <button
        type="button"
        className="sheet-paper block plain"
        aria-label="Tashqi ko‘rinishni ochish"
        onClick={() => navigate('/house/front')}
      >
        <SheetSvg sheet={frontSheet(house, 'old', true)} />
      </button>
      <dl className="facts card">
        <div>
          <dt>Uy o‘lchami</dt>
          <dd>{sizeText(house.outerW, house.outerD)}</dd>
        </div>
        <div>
          <dt>Xonalar maydoni</dt>
          <dd>{m2(areas.living)}</dd>
        </div>
        <div>
          <dt>Qavat va yotoqxona</dt>
          <dd>
            {input.storeys} qavat, {bedroomCount(input)} ta
          </dd>
        </div>
        <div>
          <dt>Yer</dt>
          <dd>{formatNumber(plotSotix(input), 1)} sotix</dd>
        </div>
      </dl>
      <Button onClick={() => navigate(open.to)}>
        Davom etish: {open.name} <ArrowRight size={20} aria-hidden="true" />
      </Button>
      <Group title="Loyiha qadamlari">
        {steps.map((s, i) => (
          <NavRow key={s.id} to={s.to} icon={icon(STEP_ICONS[s.id])} title={`${i + 1}. ${s.name}`} about={s.about} />
        ))}
        {steps.length < HOUSE_STEPS.length && (
          <button type="button" className="row nav" onClick={() => change({ goal: 'uy' })}>
            <span className="row-icon">{icon(Plus)}</span>
            <span className="row-text">
              <span>Qolgan qadamlarni ham qo‘shish</span>
              <span className="muted">Butun uy loyihasi bo‘ladi</span>
            </span>
          </button>
        )}
      </Group>
      <Group title="Shu uy uchun">
        <NavRow to="/house/materials" icon={icon(ListChecks)} title="Material miqdori" about="G‘isht, suvoq, bo‘yoq, laminat, plitka" />
        {bathsOf(house).map((room) => (
          <button key={room.id} type="button" className="row nav" onClick={() => openBath(house, room)}>
            <span className="row-icon">{icon(Bath)}</span>
            <span className="row-text">
              <span>{room.name} jihozi va narxi</span>
              <span className="muted">{sizeText(room.w, room.d)}, alohida katalog</span>
            </span>
            <Chevron />
          </button>
        ))}
      </Group>
      <OtherProjects title="Boshqa loyihalarim" />
    </Page>
  );
}

function Floors({ house, value, onChange }: { house: House; value: number; onChange: (floor: number) => void }) {
  if (house.floors.length < 2) return null;
  return (
    <Segments
      label="Qavat"
      options={house.floors.map((_, i) => [String(i), `${i + 1}-qavat`] as const)}
      value={String(value)}
      onChange={(v) => onChange(Number(v))}
    />
  );
}

const VIEWS_OF_HOME = [
  ['plan', '2D Chizma', LayoutPanelLeft],
  ['design', '3D Ko‘rish', Box],
] as const;
/** The same house twice: the drawing and the model. Changing one changes the other. */
function PlanOrModel({ now }: { now: 'plan' | 'design' }) {
  const navigate = useNavigate();
  return <Segments label="Ko‘rinish" options={VIEWS_OF_HOME} value={now} onChange={(to) => navigate(`/house/${to}`, { replace: true })} />;
}
export function HouseSchemePage() {
  const navigate = useNavigate();
  const { house, change } = useHouse();
  const [floor, setFloor] = useState(0);
  const plans = useMemo(() => PLANS.flatMap((p) => makeHouse({ ...house.input, ...BY_HAND, plan: p.id }) ?? []), [house]);
  return (
    <Page
      title="Xonalar"
      action={
        <Button onClick={() => navigate('/house/design', { replace: true })}>
          3D rejimga o‘tish <ArrowRight size={20} aria-hidden="true" />
        </Button>
      }
    >
      <Steps now="rooms" />
      <PlanOrModel now="plan" />
      <Floors house={house} value={floor} onChange={setFloor} />
      <PlanEditor house={house} floor={floor} change={change} />
      <AdviceList house={house} change={change} />
      <section className="group">
        <h2>Tayyor shablonlar</h2>
        <div className="picks">
          {plans.map((own) => (
            <button key={own.input.plan} type="button" className="style-pick plan-pick" aria-pressed={!house.input.rooms && (house.input.plan ?? 'kocha') === own.input.plan} onClick={() => change({ plan: own.input.plan, ...BY_HAND })}>
              <MiniPlan house={own} />
              {PLANS.find((p) => p.id === own.input.plan)?.short}
            </button>
          ))}
        </div>
        <p className="muted">Ko‘cha pastda, hovli tepada. Shablon tanlansa, qo‘lda qo‘shilgan xona, devor va derazalar o‘rniga shablonniki keladi.</p>
      </section>
      <details className="card rows">
        <summary className="row">
          <span className="row-text">
            <span>Usta uchun to‘liq chizma</span>
            <span className="muted">Hamma o‘lcham millimetrda, o‘qlar va belgilar bilan</span>
          </span>
          <Chevron />
        </summary>
        <div className="inside">
          <SheetCard key={floor} sheet={planSheet(house, floor)} note={IN_MM} />
        </div>
      </details>
      <Notice kind="info">Bu eskiz reja. Qurilishdan oldin uni arxitektor va muhandis tasdiqlashi shart.</Notice>
    </Page>
  );
}
/** The ground floor with names only: what is where. */
function MiniPlan({ house }: { house: House }) {
  const o = WALL.outer;
  return (
    <svg className="mini-plan" viewBox={`${-o} ${-o} ${house.outerW} ${house.outerD}`} role="img" aria-label="Joylashuv">
      <polygon points={outline(house).map((p) => p.join()).join(' ')} fill="var(--wall)" />
      {house.floors[0]?.rooms.map((r) => (
        <g key={r.id}>
          <rect className={`floor ${r.use}`} x={r.x} y={r.y} width={r.w} height={r.d} />
          {!r.id.startsWith('yolak') && r.w > 1500 && r.use !== 'storage' && (
            <text x={r.x + r.w / 2} y={r.y + r.d / 2 + 260} fontSize={Math.min(780, (r.w - 200) / (r.name.length * 0.6))}>
              {r.name}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}

const VIEWS = [
  ['3d', '3D'],
  ['old', 'Old'],
  ['orqa', 'Orqa'],
  ['ong', 'Yon'],
  ['kesim', 'Kesim'],
] as const;
type View = (typeof VIEWS)[number][0];
export function HouseFrontPage() {
  const { house, change } = useHouse();
  const [view, setView] = useState<View>('3d');
  const sheet: Sheet | null = view === '3d' ? null : view === 'kesim' ? sectionSheet(house) : frontSheet(house, view);
  return (
    <Page title="Tashqi ko‘rinish" action={<Next now="front" />}>
      <Steps now="front" />
      <div className="side-by-side">
      <div className="side-part">
      <Segments label="Ko‘rinish" options={VIEWS} value={view} onChange={setView} />
      {sheet ? (
        <SheetCard key={view} sheet={sheet} note={`${IN_MM}, balandlik metrda`} />
      ) : (
        <>
          <Outside3D house={house} />
          <p className="muted inset">Yonga surib aylantiring.</p>
        </>
      )}
      </div>
      <section className="group">
        <h2>Uslub, {FRONTS.length} xil</h2>
        <div className="picks">
          {FRONTS.map(({ id, name }) => {
            const own = makeHouse({ ...house.input, front: id });
            return (
              <button key={id} type="button" className="style-pick front-pick" aria-pressed={house.input.front === id} disabled={!own} onClick={() => change({ front: id })}>
                {own && <SheetSvg sheet={frontSheet(own, 'old', true)} />}
                {name}
                {!own && <span className="muted">Bu yerga sig‘maydi</span>}
              </button>
            );
          })}
        </div>
      </section>
      </div>
    </Page>
  );
}

export function HouseDesignPage() {
  const { house, change } = useHouse();
  return (
    <Page title="Xonalar" action={<Next now="rooms" />}>
      <Steps now="rooms" />
      <PlanOrModel now="design" />
      <Designer house={house} make={(look) => makeHouse({ ...house.input, look })} onLook={(look) => change({ look })} />
      <p className="muted inset">Telefonda sodda ko‘rinadi. Kompyuter shu tanlovdan yorug‘lik va soyali rasm chizib, katalogga qo‘yadi.</p>
    </Page>
  );
}
export function HouseListsPage() {
  const { house } = useHouse();
  return (
    <Page title="Xonalar va pardoz">
      <Group>
        {roomRows(house).map((r) => (
          <div key={r.number} className="row">
            <span className="row-text">
              <span>
                {r.number}. {r.name}
              </span>
              <span className="muted">
                Pol {m2(r.floor)}, {r.floorFinish.toLowerCase()}. Devor {m2(r.walls)}, {r.wallFinish.toLowerCase()}
              </span>
            </span>
          </div>
        ))}
      </Group>
    </Page>
  );
}

export function HouseMaterialsPage() {
  const { house } = useHouse();
  return (
    <Page title="Material miqdori" about="Shu uy chizmasidagi devor va xonalardan hisoblangan.">
      {quantities(house).map((g) => (
        <Group key={g.name} title={g.name} note={g.about}>
          {g.lines.map((l) => (
            <div key={l.name} className="row">
              <span className="row-text">
                <span>{l.name}</span>
                {l.packs && <span className="muted">{l.packs}</span>}
              </span>
              <span className="value">
                {formatNumber(l.value, l.digits)} {l.unit}
              </span>
            </div>
          ))}
        </Group>
      ))}
      <Group>
        <NavRow to="/house/materials/rooms" title="Xonalar va pardoz" about="Har xonaning pol va devor maydoni" />
        <NavRow to="/materials" title="Material narxlari" />
      </Group>
      <Notice>{FOR_ENGINEER}</Notice>
    </Page>
  );
}
