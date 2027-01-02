import { ArrowRight, BookOpen, Check, Maximize2, Undo2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { wishedHouse, type ChatCard, type HouseWish } from '../../../shared/chat.js';
import { frontSheet, sizeText } from '../../../shared/drawing.js';
import { formatNumber } from '../../../shared/format.js';
import { FOR_ENGINEER, quantities } from '../../../shared/house-lists.js';
import { FRONTS, bedroomCount, makeHouse, plotSotix, type House } from '../../../shared/house-maker.js';
import { makeYard } from '../../../shared/yard.js';
import { api } from '../../api/client.js';
import { Button, Spinner } from '../../components/Button.js';
import { Outside3D } from '../../components/House3D.js';
import { SheetSvg } from '../../components/SheetSvg.js';
import { Stepper } from '../../components/Stepper.js';
import { Problem, Segments } from '../../components/ui.js';
import { useAsync } from '../../hooks/useAsync.js';
import { show } from '../../lib/chat.js';
import { useCity } from '../../lib/city.js';
import { EMPTY_HOUSE, canUndoHouse, changeHouse, draftWith, houseOf, savedHouse, undoHouse, useHouseDraft, type HouseDraft } from '../../lib/house.js';
import { Designer } from '../design/Designer.js';
import { OrderState, PARTS, useOrder, type Part } from '../house/CatalogPage.js';
import { PlanEditor } from '../house/PlanEditor.js';
import { YardEditor } from '../house/YardPages.js';
import { offersFor } from '../MaterialPages.js';
import { OfferRow } from '../project/ListPages.js';

export type Open = (to: string) => void;
type HouseTab = Extract<ChatCard, { card: 'uy' }>['tab'];

/** One piece of work inside the talk. */
export function Card({ card, open }: { card: ChatCard; open: Open }) {
  const top = useRef<HTMLDivElement>(null);
  const draft = useHouseDraft();
  const house = useMemo(() => (draft.done ? houseOf(draft) : null), [draft]);
  // The start has become a house: its top comes into sight.
  const had = useRef(draft.done);
  useEffect(() => {
    if (draft.done && !had.current) top.current?.scrollIntoView({ block: 'start' });
    had.current = draft.done;
  }, [draft.done]);
  return (
    <div className="work-top" ref={top}>
      {inside()}
    </div>
  );
  function inside() {
  if (card.card === 'narx') return <PriceCard id={card.id} open={open} />;
  if (card.card === 'boshlash' || !house) return house ? <HouseCard house={house} draft={draft} first={card.card === 'boshlash' ? tabOf(card.goal) : 'reja'} open={open} /> : <StartCard goal={card.card === 'boshlash' ? card.goal : 'uy'} />;
  if (card.card === 'miqdor') return <AmountsCard house={house} open={open} />;
  if (card.card === 'buyurtma') return <OrderCard house={house} goal={draft.goal} open={open} />;
  return <HouseCard house={house} draft={draft} first={card.tab} open={open} />;
  }
}
const tabOf = (goal: 'uy' | 'tashqi' | 'hovli'): HouseTab => (goal === 'uy' ? 'reja' : goal);

const PLOTS = [
  ['4 sotix', 20, 20],
  ['6 sotix', 20, 30],
  ['8 sotix', 20, 40],
  ['10 sotix', 25, 40],
] as const;
/** The few answers a house needs; everything else is changed on the house itself. */
function StartCard({ goal }: { goal: 'uy' | 'tashqi' | 'hovli' }) {
  const [plot, setPlot] = useState({ w: 20_000, d: 30_000 });
  const [storeys, setStoreys] = useState<1 | 2>(1);
  const [bedrooms, setBedrooms] = useState(3);
  const house = useMemo(() => wishedHouse(null, { plotWidth: plot.w / 1000, plotLength: plot.d / 1000, storeys, bedrooms }), [plot, storeys, bedrooms]);
  return (
    <div className="card stack work">
      <h2>Yeringiz qancha?</h2>
      <div className="chips">
        {PLOTS.map(([name, w, d]) => (
          <button key={name} type="button" className="chip" aria-pressed={plot.w === w * 1000 && plot.d === d * 1000} onClick={() => setPlot({ w: w * 1000, d: d * 1000 })}>
            {name}
          </button>
        ))}
      </div>
      <Stepper name="Ko‘cha bo‘ylab" value={plot.w} range={[8000, 100_000]} step={500} onChange={(w) => setPlot({ ...plot, w })} />
      <Stepper name="Ichkariga" value={plot.d} range={[8000, 100_000]} step={500} onChange={(d) => setPlot({ ...plot, d })} />
      <Stepper count name="Yotoqxona" value={bedrooms} step={1} range={[1, 8]} onChange={setBedrooms} />
      <Segments label="Qavat" options={[['1', '1 qavat'], ['2', '2 qavat']] as const} value={String(storeys) as '1' | '2'} onChange={(v) => setStoreys(v === '2' ? 2 : 1)} />
      {!house && <Problem text="Bu yerga shuncha xona sig‘maydi. 2 qavat qiling yoki yotoqxonani kamaytiring." />}
      <Button disabled={!house} onClick={() => house && changeHouse(draftWith({ ...EMPTY_HOUSE, goal }, house, goal))}>
        Tuzib ber <ArrowRight size={20} aria-hidden="true" />
      </Button>
    </div>
  );
}

const TABS = [
  ['reja', 'Reja'],
  ['ichi', 'Ichi 3D'],
  ['tashqi', 'Tashqi'],
  ['hovli', 'Hovli'],
] as const satisfies readonly (readonly [HouseTab, string])[];
const EDITORS = {
  reja: ['/house/plan', 'Shablon va maslahatlar'],
  ichi: ['/house/design', 'Kattaroq ochish'],
  tashqi: ['/house/front', 'Fasad chizmalari'],
  hovli: ['/house/plot', 'Me’yor va masofalar'],
} as const satisfies Record<HouseTab, readonly [string, string]>;

/** The house itself in the talk: looked at, changed and led on to the next step without leaving. */
function HouseCard({ house, draft, first, open }: { house: House; draft: HouseDraft; first: HouseTab; open: Open }) {
  const [tab, setTab] = useState<HouseTab>(first);
  const top = useRef<HTMLDivElement>(null);
  const shown = useRef(tab);
  useEffect(() => {
    if (shown.current !== tab) top.current?.scrollIntoView({ block: 'start' });
    shown.current = tab;
  }, [tab]);
  const [floor, setFloor] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const { input } = house;
  const level = Math.min(floor, house.floors.length - 1);
  const take = (part: Partial<HouseDraft>) => {
    const next = { ...savedHouse(), ...part };
    if (!houseOf(next)) return setProblem('Bu o‘zgarish sig‘maydi.');
    setProblem(null);
    changeHouse(next);
  };
  const wish = (part: HouseWish) => {
    const next = wishedHouse(input, part);
    if (!next) return setProblem('Bu yerga sig‘maydi. 2 qavat qiling yoki xonani kamaytiring.');
    setProblem(null);
    changeHouse(draftWith(draft, next));
  };
  const at = TABS.findIndex(([id]) => id === tab);
  const next = TABS[at + 1];
  return (
    <div className="card stack work" ref={top}>
      <div className="between">
        <span className="row-text">
          <b>{draft.name}</b>
          <span className="muted">
            {sizeText(house.outerW, house.outerD)}, {input.storeys} qavat, {bedroomCount(input)} yotoqxona, yer {formatNumber(plotSotix(input), 1)} sotix
          </span>
        </span>
        {canUndoHouse() && (
          <button type="button" className="round-button" aria-label="Oxirgi o‘zgarishni qaytarish" title="Qaytarish" onClick={() => (undoHouse(), setProblem(null))}>
            <Undo2 size={20} aria-hidden="true" />
          </button>
        )}
      </div>
      <Segments label="Uyning qaysi tomoni" options={TABS} value={tab} onChange={setTab} />
      {house.floors.length > 1 && (tab === 'reja' || tab === 'ichi') && (
        <Segments label="Qavat" options={house.floors.map((_, i) => [String(i), `${i + 1}-qavat`] as const)} value={String(level)} onChange={(v) => setFloor(Number(v))} />
      )}
      {tab === 'reja' && (
        <>
          <PlanEditor house={house} floor={level} change={take} />
          <Stepper count name="Qavat" value={input.storeys} step={1} range={[1, 2]} onChange={(v) => wish({ storeys: v === 2 ? 2 : 1 })} />
        </>
      )}
      {tab === 'ichi' && (
        <Designer house={house} make={(look) => makeHouse({ ...input, look })} onLook={(look) => take({ look })} />
      )}
      {tab === 'tashqi' && (
        <>
          <Outside3D house={house} />
          <Fronts house={house} onPick={(front) => take({ front })} />
        </>
      )}
      {tab === 'hovli' && <YardTab house={house} take={take} />}
      <Problem text={problem} />
      <div className="work-foot">
        <button type="button" className="chip with-icon" onClick={() => open(EDITORS[tab][0])}>
          <Maximize2 size={16} aria-hidden="true" /> {EDITORS[tab][1]}
        </button>
        {next ? (
          <button type="button" className="chat-act main" onClick={() => setTab(next[0])}>
            Keyingi: {next[1]} <ArrowRight size={18} aria-hidden="true" />
          </button>
        ) : (
          <button type="button" className="chat-act main" onClick={() => show('Katalog olaman', 'Uyingiz tayyor. Qaysi katalog kerakligini tanlang.', [{ kind: 'och', name: 'Katalog', to: '/house/catalog' }])}>
            Keyingi: Katalog <BookOpen size={18} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
const Tick = ({ on }: { on: boolean }) =>
  on ? (
    <span className="tick">
      <Check size={14} aria-hidden="true" />
    </span>
  ) : null;

/** Every style on the customer's own house. */
function Fronts({ house, onPick }: { house: House; onPick: (front: (typeof FRONTS)[number]['id']) => void }) {
  const list = useMemo(
    () =>
      FRONTS.map(({ id, name }) => {
        const own = makeHouse({ ...house.input, front: id });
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
          {!sheet && <span className="muted">Sig‘maydi</span>}
          <Tick on={house.input.front === id} />
        </button>
      ))}
    </div>
  );
}

function YardTab({ house, take }: { house: House; take: (part: Partial<HouseDraft>) => void }) {
  const [view, setView] = useState<'2d' | '3d'>('2d');
  const yard = useMemo(() => makeYard(house), [house]);
  return (
    <>
      <Segments label="Hovli ko‘rinishi" options={[['2d', 'Chizma'], ['3d', '3D']] as const} value={view} onChange={setView} />
      {view === '3d' ? <Outside3D house={house} yard="hovli" /> : <YardEditor house={house} yard={yard} change={(next) => take({ yard: next })} />}
    </>
  );
}

function AmountsCard({ house, open }: { house: House; open: Open }) {
  const groups = useMemo(() => quantities(house), [house]);
  return (
    <div className="card stack work">
      <h2>Uyga ketadigan material</h2>
      {groups.map((g, i) => (
        <details key={g.name} open={i === 0} className="work-list">
          <summary>{g.name}</summary>
          {g.lines.map((l) => (
            <div key={l.name} className="between">
              <span>{l.name}</span>
              <b className="number">
                {formatNumber(l.value, l.digits)} {l.unit}
              </b>
            </div>
          ))}
        </details>
      ))}
      <p className="muted">{FOR_ENGINEER}</p>
      <div className="work-foot">
        <button type="button" className="chip" onClick={() => open('/materials')}>
          Material narxlari
        </button>
      </div>
    </div>
  );
}

const SHOWN = 3;
function PriceCard({ id, open }: { id: string; open: Open }) {
  const [city] = useCity();
  const { data, error, reload } = useAsync(() => api.materials(city), city);
  const material = data?.materials.find((m) => m.id === id);
  if (error)
    return (
      <Framed>
        <Problem text={error} />
        <button type="button" className="chip" onClick={reload}>
          Qayta urinish
        </button>
      </Framed>
    );
  if (!data) return <Framed><Spinner /></Framed>;
  if (!material) return null;
  const offers = offersFor(data, id);
  return (
    <Framed>
      <div className="between">
        <b>{material.name}</b>
        <span className="muted">{material.packName}</span>
      </div>
      {offers.slice(0, SHOWN).map((o) => (
        <OfferRow key={o.shopId} offer={o} />
      ))}
      {offers.length === 0 && <p className="muted">Narxi topilmagan, do‘kondan so‘rash kerak.</p>}
      {offers.some((o) => o.isDemo) && <p className="error">Bu narxlar namuna, haqiqiy emas.</p>}
      <div className="work-foot">
        <button type="button" className="chip" onClick={() => open(`/materials/${id}`)}>
          {offers.length > SHOWN ? `Hamma ${offers.length} ta taklif va maslahat` : 'Yaqin do‘konlar va maslahat'}
        </button>
      </div>
    </Framed>
  );
}
const Framed = ({ children }: { children: ReactNode }) => <div className="card stack work">{children}</div>;

const LOOK_AGAIN = 60_000;
function OrderCard({ house, goal, open }: { house: House; goal: HouseDraft['goal']; open: Open }) {
  const [part, setPart] = useState<Part>(goal === 'tashqi' ? 'eksteryer' : goal === 'hovli' ? 'hovli' : 'uy');
  const { last, waits, busy, sent, problem, order, drawings, cancel } = useOrder({ house: house.input, part });
  // The pictures are drawn one by one, and the talk stays open meanwhile.
  useEffect(() => {
    if (!waits) return;
    const timer = setInterval(last.reload, LOOK_AGAIN);
    return () => clearInterval(timer);
  }, [waits, last.reload]);
  return (
    <Framed>
      <h2>PDF katalog</h2>
      {last.data && <OrderState order={last.data} />}
      {waits ? (
        <Button mode="text" loading={busy === 'cancel'} disabled={busy !== null} onClick={cancel}>
          Buyurtmani bekor qilish
        </Button>
      ) : (
        <>
          <Segments label="Qaysi katalog" options={PARTS} value={part} onChange={setPart} />
          <p className="muted">Rasmli PDF odatda bir kun ichida Telegramdagi botga keladi. Hozir bepul.</p>
          <Button loading={busy === 'order'} disabled={busy !== null} onClick={order}>
            Buyurtma berish
          </Button>
        </>
      )}
      <Problem text={problem} />
      {sent ? (
        <p className="muted">Chizmalar Telegramdagi botga yuborildi.</p>
      ) : (
        <Button mode="soft" loading={busy === 'drawings'} disabled={busy !== null} onClick={drawings}>
          Hozir faqat chizmalarni olish
        </Button>
      )}
      <div className="work-foot">
        <button type="button" className="chip" onClick={() => open('/house/catalog')}>
          Ichida nima bor
        </button>
      </div>
    </Framed>
  );
}
