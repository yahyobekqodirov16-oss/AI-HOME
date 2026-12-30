import { ArrowRight } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { frontSheet, metres, plotSheet, sizeText } from '../../../shared/drawing.js';
import { formatNumber } from '../../../shared/format.js';
import { CEILINGS, FRONTS, STREET_SIDES, livingArea, makeHouse, plotSotix } from '../../../shared/house-maker.js';
import { Button } from '../../components/Button.js';
import { Progress } from '../../components/SizeCard.js';
import { SizeBox, SizeSlider } from '../../components/SizeSlider.js';
import { SheetSvg } from '../../components/SheetSvg.js';
import { Notice, Page, Problem } from '../../components/ui.js';
import { BY_HAND, EMPTY_HOUSE, readHouse, saveHouse, savedHouse, type HouseDraft } from '../../lib/house.js';

const STEPS = ['O‘lchamlarni kiritish', 'Yeringiz qancha?', 'Tashqi ko‘rinishi qanday bo‘lsin?'] as const;
const ABOUT = ['1-bosqich: uyning o‘zi', '2-bosqich: uy turadigan yer', '3-bosqich: fasad'] as const;
/** Before the plot is known the house may be as large as on a wide one. */
const WIDE_PLOT = { plotLength: 40, plotWidth: 40 };
const EXAMPLES = [
  ['4 sotix', '20', '20'],
  ['6 sotix', '30', '20'],
  ['8 sotix', '40', '20'],
  ['10 sotix', '40', '25'],
] as const;
const KINDS = [
  ['uy', 'Butun uy'],
  ['mehmonxona', 'Mehmonxona'],
  ['oshxona', 'Oshxona'],
  ['yotoqxona', 'Yotoqxona'],
] as const;

export function HouseQuestionsPage() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [search] = useSearchParams();
  const [draft, setDraft] = useState(savedHouse);
  const [asked, setAsked] = useState(false);
  const input = readHouse(draft);
  const { storeys, bedrooms, front, plan, size: wish, ceiling } = draft;
  /** The house by itself, whatever the plot is. */
  const free = makeHouse({ ...WIDE_PLOT, storeys, bedrooms, front, ...(plan && { plan }), ...(wish && { size: wish }), ...(ceiling && { ceiling }) });
  const house = input.success ? makeHouse(input.data) : null;
  const wanted = Math.min(3, Math.max(1, Math.trunc(Number(search.get('step') ?? 1)) || 1));
  /** Only the yard: the house is asked for its size, its look can wait. */
  const yard = draft.goal === 'hovli' && pathname === '/house/new';
  const step = wanted > 2 && (!house || yard) ? 2 : wanted;
  const set = (part: Partial<HouseDraft>) => {
    const next = { ...draft, ...part };
    setDraft(next);
    saveHouse(next);
  };
  const problem = (key: 'plotLength' | 'plotWidth') =>
    asked && !input.success && input.error.issues.some((i) => i.path[0] === key);

  function next(event: FormEvent) {
    event.preventDefault();
    if (step === 1) return navigate(`${pathname}?step=2`);
    if (!input.success) return setAsked(true);
    if (!house) return;
    if (step === 2 && !yard) return navigate(`${pathname}?step=3`);
    set({ done: true, name: draft.name.trim() || EMPTY_HOUSE.name });
    navigate(yard ? '/house/plot' : draft.goal === 'tashqi' && pathname === '/house/new' ? '/house/front' : '/house/plan', { replace: true });
  }
  const size = (key: 'plotLength' | 'plotWidth', name: string) => (
    <label className="field">
      {name}
      <span className="unit">
        <input inputMode="decimal" autoComplete="off" value={draft[key]} aria-invalid={problem(key)} onChange={(e) => set({ [key]: e.target.value })} />
        <span>m</span>
      </span>
    </label>
  );
  const sizeProblem =
    asked && !input.success
      ? draft.plotLength && draft.plotWidth
        ? input.error.issues[0]?.message
        : 'Ikkala tomonini metrda yozing'
      : null;
  const smaller = house && free && (house.outerW < free.outerW - 50 || house.outerD < free.outerD - 50);

  return (
    <form onSubmit={next} noValidate>
      <Page
        title={yard && step === 1 ? 'Uyingiz o‘lchami' : (STEPS[step - 1] ?? STEPS[0])}
        about={yard ? (step === 1 ? 'Hovlida uy qancha joy olishini bilish uchun' : '2-bosqich: uy turadigan yer') : (ABOUT[step - 1] ?? '')}
        action={
          <Button type="submit" disabled={step === 2 && input.success && !house}>
            {yard && step === 2 ? 'Hovlini loyihalash' : step < 3 ? 'Davom etish' : '2D chizmaga o‘tish'} <ArrowRight size={20} aria-hidden="true" />
          </Button>
        }
      >
        <Progress step={step} of={yard ? 2 : 3} />
        {step === 1 && free && (
          <>
            <SizeBox w={free.outerW} d={free.outerD} h={free.tall.ceiling} />
            <label className="field">
              Loyiha nomi
              <input value={draft.name} maxLength={40} onChange={(e) => set({ name: e.target.value })} />
            </label>
            <div className="card stack">
              <SizeSlider name="Kengligi (eni)" value={free.outerW} range={free.limits.w} onChange={(w) => set({ size: { w, d: free.outerD }, ...BY_HAND })} />
              <SizeSlider name="Uzunligi (bo‘yi)" value={free.outerD} range={free.limits.d} onChange={(d) => set({ size: { w: free.outerW, d }, ...BY_HAND })} />
              <SizeSlider name="Shift balandligi" value={free.tall.ceiling} range={[CEILINGS.least, CEILINGS.most]} step={CEILINGS.step} digits={2} onChange={(ceiling) => set({ ceiling })} />
              <p className="muted">
                Eni ko‘cha tomondan. Xonalari {formatNumber(livingArea(free), 1)} m². {free.tall.ceiling > CEILINGS.least ? 'Shift 2,7 m dan baland: devorga temir-beton o‘zak qo‘shiladi, g‘isht va suvoq ko‘payadi.' : 'Shift 2,7 m: me’yordagi eng past balandlik.'}
              </p>
            </div>
            <Choice name="Qavat" options={[[1, '1 qavat'], [2, '2 qavat']] as const} value={storeys} onPick={(v) => set({ storeys: v, ...BY_HAND })} />
            <Choice name="Yotoqxona" options={[[2, '2 ta'], [3, '3 ta'], [4, '4 ta']] as const} value={bedrooms} onPick={(v) => set({ bedrooms: v, ...BY_HAND })} />
            {pathname === '/house/new' && !yard && (
              <section className="group">
                <h2>Nima loyihalanadi</h2>
                <div className="chips line">
                  {KINDS.map(([id, name]) => (
                    <button key={id} type="button" className="chip" aria-pressed={id === 'uy'} onClick={() => id !== 'uy' && navigate(`/room/${id}`)}>
                      {name}
                    </button>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
        {step === 2 && (
          <>
            <div className="card stack">
              <div className="fields">
                {size('plotLength', 'Uzunligi')}
                {size('plotWidth', 'Ko‘cha tomondan eni')}
              </div>
              <Problem text={sizeProblem ?? null} />
              {input.success && <p className="muted">{formatNumber(plotSotix(input.data), 1)} sotix</p>}
            </div>
            <section className="group">
              <h2>Aniq bilmasangiz, o‘xshashini tanlang</h2>
              <div className="chips">
                {EXAMPLES.map(([name, plotLength, plotWidth]) => (
                  <button
                    key={name}
                    type="button"
                    className="chip"
                    aria-pressed={draft.plotLength === plotLength && draft.plotWidth === plotWidth}
                    onClick={() => set({ plotLength, plotWidth })}
                  >
                    {name}, {plotLength} × {plotWidth} m
                  </button>
                ))}
              </div>
            </section>
            <section className="group">
              <h2>Ko‘cha qaysi tomonda? Bilmasangiz, bosmang</h2>
              <div className="chips">
                {STREET_SIDES.map(({ id, name }) => (
                  <button key={id} type="button" className="chip" aria-pressed={draft.street === id} onClick={() => set({ street: draft.street === id ? null : id })}>
                    {name}
                  </button>
                ))}
              </div>
              <p className="muted">Quyosh qaysi xonaga tushishi shundan chiqadi. Telefondagi kompasdan qarasa bo‘ladi.</p>
            </section>
            {house ? (
              <>
                {smaller && (
                  <Notice title={`Bu yerga uy ${sizeText(house.outerW, house.outerD)} bo‘lib sig‘adi`}>
                    Chegaradan {metres(house.setback, 0)} m joy qoldirildi. Siz tanlagan {sizeText(free.outerW, free.outerD)} uchun yer torlik qiladi.
                  </Notice>
                )}
                <div className="sheet-paper">
                  <SheetSvg sheet={plotSheet(house)} />
                </div>
              </>
            ) : (
              input.success && (
                <Notice title="Bunday uy bu yerga sig‘maydi">
                  Oldingi bosqichda yotoqxonani kamaytiring{storeys === 1 ? ' yoki 2 qavat tanlang' : ''}
                  {front === 'milliy' ? ', yoki ayvonsiz ko‘rinish oling' : ''}.
                  {front === 'milliy' && (
                    <button type="button" className="link" onClick={() => set({ front: 'zamonaviy' })}>
                      Ayvonsiz qilish
                    </button>
                  )}
                </Notice>
              )
            )}
          </>
        )}
        {step === 3 && input.success && (
          <div className="stack">
            {FRONTS.map(({ id, name }) => {
              const own = makeHouse({ ...input.data, front: id });
              return (
                <button
                  key={id}
                  type="button"
                  className="pick"
                  aria-pressed={draft.front === id}
                  disabled={!own}
                  onClick={() => set({ front: id })}
                >
                  {own && <SheetSvg sheet={frontSheet(own, 'old', true)} />}
                  <span className="row-text">
                    <b>{name}</b>
                    {!own && <span className="muted">Bu yerga sig‘maydi</span>}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </Page>
    </form>
  );
}

function Choice<T extends number>({ name, options, value, onPick }: { name: string; options: readonly (readonly [T, string])[]; value: T; onPick: (value: T) => void }) {
  return (
    <section className="group">
      <h2>{name}</h2>
      <div className="chips" role="group" aria-label={name}>
        {options.map(([id, text]) => (
          <button key={id} type="button" className="chip" aria-pressed={id === value} onClick={() => onPick(id)}>
            {text}
          </button>
        ))}
      </div>
    </section>
  );
}
