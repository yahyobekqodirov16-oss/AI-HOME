import { useState, type FormEvent } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { frontSheet, plotSheet, sizeText } from '../../../shared/drawing.js';
import { formatNumber } from '../../../shared/format.js';
import { FRONTS, STREET_SIDES, makeHouse, plotSotix, type HouseInput } from '../../../shared/house-maker.js';
import { livingArea } from '../../../shared/house-maker.js';
import { Button } from '../../components/Button.js';
import { Progress } from '../../components/SizeCard.js';
import { SheetSvg } from '../../components/SheetSvg.js';
import { Notice, Page, Problem, Segments } from '../../components/ui.js';
import { readHouse, saveHouse, savedHouse, type HouseDraft } from '../../lib/house.js';

const STEPS = ['Yeringiz qancha?', 'Qanday uy kerak?', 'Tashqi ko‘rinishi qanday bo‘lsin?'] as const;
const EXAMPLES = [
  ['4 sotix', '20', '20'],
  ['6 sotix', '30', '20'],
  ['8 sotix', '40', '20'],
] as const;

export function HouseQuestionsPage() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [search] = useSearchParams();
  const [draft, setDraft] = useState(savedHouse);
  const [asked, setAsked] = useState(false);
  const input = readHouse(draft);
  const house = input.success ? makeHouse(input.data) : null;
  const wanted = Math.min(3, Math.max(1, Math.trunc(Number(search.get('step') ?? 1)) || 1));
  const step = !input.success ? 1 : !house && wanted > 2 ? 2 : wanted;
  const set = (part: Partial<HouseDraft>) => {
    const next = { ...draft, ...part };
    setDraft(next);
    saveHouse(next);
  };
  const problem = (key: 'plotLength' | 'plotWidth') =>
    asked && !input.success && input.error.issues.some((i) => i.path[0] === key);

  function next(event: FormEvent) {
    event.preventDefault();
    if (!input.success) return setAsked(true);
    if (step === 1) return navigate(`${pathname}?step=2`);
    if (!house) return;
    if (step === 2) return navigate(`${pathname}?step=3`);
    set({ done: true });
    navigate(draft.goal === 'tashqi' && pathname === '/house/new' ? '/house/front' : '/house', { replace: true });
  }
  const size = (key: 'plotLength' | 'plotWidth', name: string) => (
    <label className="field">
      {name}
      <span className="unit">
        <input
          inputMode="decimal"
          autoComplete="off"
          value={draft[key]}
          aria-invalid={problem(key)}
          onChange={(e) => set({ [key]: e.target.value })}
        />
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

  return (
    <form onSubmit={next} noValidate>
      <Page
        title={STEPS[step - 1] ?? STEPS[0]}
        action={
          <Button type="submit" disabled={step === 2 && !house}>
            {step < 3 ? 'Davom etish' : 'Uyimni ko‘rish'}
          </Button>
        }
      >
        <Progress step={step} of={3} />
        {step === 1 && (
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
          </>
        )}
        {step === 2 && (
          <>
            <section className="group">
              <h2>Necha qavat?</h2>
              <Segments
                label="Qavatlar"
                options={[
                  ['1', '1 qavat'],
                  ['2', '2 qavat'],
                ]}
                value={String(draft.storeys) as '1' | '2'}
                onChange={(v) => set({ storeys: Number(v) as HouseInput['storeys'] })}
              />
            </section>
            <section className="group">
              <h2>Nechta yotoqxona?</h2>
              <Segments
                label="Yotoqxonalar"
                options={[
                  ['2', '2 ta'],
                  ['3', '3 ta'],
                  ['4', '4 ta'],
                ]}
                value={String(draft.bedrooms) as '2' | '3' | '4'}
                onChange={(v) => set({ bedrooms: Number(v) as HouseInput['bedrooms'] })}
              />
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
                <p className="inset">
                  Uy {sizeText(house.outerW, house.outerD)} chiqadi, xonalari {formatNumber(livingArea(house), 1)} m².
                </p>
                <div className="sheet-paper">
                  <SheetSvg sheet={plotSheet(house)} />
                </div>
              </>
            ) : (
              <Notice title="Bunday uy bu yerga sig‘maydi">
                Yotoqxonani kamaytiring{draft.storeys === 1 ? ', 2 qavat tanlang' : ''}
                {draft.front === 'milliy' ? ' yoki ayvonsiz ko‘rinish oling' : ''}.
                {draft.front === 'milliy' && (
                  <button type="button" className="link" onClick={() => set({ front: 'zamonaviy' })}>
                    Ayvonsiz qilish
                  </button>
                )}
              </Notice>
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
