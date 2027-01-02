import { ArrowRight, RotateCw } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { PLOT_SHAPES, cornersOf, groundOf, isOwnShape, shapedPlot } from '../../../shared/plot-shape.js';
import { placeOnPlot, sizeText } from '../../../shared/drawing.js';
import { formatNumber } from '../../../shared/format.js';
import { setFreeHouse, setFreeStoreys, whyNot } from '../../../shared/free-edit.js';
import { setCount } from '../../../shared/house-edit.js';
import { CEILINGS, SHAPES, STREET_SIDES, livingArea, makeHouse, plotSotix, type House, type ShapeId } from '../../../shared/house-maker.js';
import { Button } from '../../components/Button.js';
import { SizeSlider } from '../../components/SizeSlider.js';
import { StepBar } from '../../components/StepBar.js';
import { Stepper } from '../../components/Stepper.js';
import { Notice, Page } from '../../components/ui.js';
import { BY_HAND, EMPTY_HOUSE, changeHouse, readHouse, useHouseDraft, type HouseDraft } from '../../lib/house.js';
import { nextStep } from '../../lib/steps.js';
import { Counts } from './PlanEditor.js';
import { PlotPlan, Sided } from './PlotPlan.js';

const EXAMPLES = [
  ['4 sotix', '20', '20'],
  ['6 sotix', '30', '20'],
  ['8 sotix', '40', '20'],
  ['10 sotix', '40', '25'],
] as const;
const PLOT_SIDE = [8000, 100_000] as const;
/** The outline as seen on the plot: the yard above, the street below. */
const SHAPE_ICONS: Record<ShapeId, string> = {
  togri: 'M4 8h40v24H4z',
  'l-ong': 'M4 4h24v12h16v20H4z',
  'l-chap': 'M20 4h24v32H4V16h16z',
  u: 'M4 4h13v12h14V4h13v32H4z',
  t: 'M15 4h18v12h11v20H4V16h11z',
};
const typed = (mm: number) => String(Math.round(mm / 10) / 100).replace('.', ',');

export function HouseQuestionsPage() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [search] = useSearchParams();
  const draft = useHouseDraft();
  const [said, setSaid] = useState<string | null>(null);
  const input = readHouse(draft);
  const house = useMemo(() => (input.success ? makeHouse(input.data) : null), [draft]);
  const step = Number(search.get('step') ?? 1) >= 2 ? 2 : 1;
  const after = nextStep('size', draft.done ? 'uy' : draft.goal);
  const set = (part: Partial<HouseDraft>) => {
    const next = { ...draft, ...part };
    setSaid(null);
    changeHouse(next);
  };
  const plot = { w: input.success ? input.data.plotWidth * 1000 : 20_000, d: input.success ? input.data.plotLength * 1000 : 30_000 };

  const own = { plotWidth: plot.w / 1000, plotLength: plot.d / 1000, yard: draft.yard };
  const corners = isOwnShape(own) ? cornersOf(own) : undefined;
  const ground = corners ? groundOf(corners) : plot.w * plot.d;

  function next(event: FormEvent) {
    event.preventDefault();
    if (step === 1) return navigate(`${pathname}?step=2`);
    if (!house) return;
    set({ done: true, name: draft.name.trim() || EMPTY_HOUSE.name });
    if (after) navigate(after.to, { replace: true });
  }

  return (
    <form onSubmit={next} noValidate>
      <Page
        title={step === 1 ? 'Yeringiz' : 'Uy'}
        about={step === 1 ? 'Raqamni bosib yozing yoki − va + bilan o‘zgartiring' : 'Uyni barmoq yoki sichqoncha bilan kerakli joyga suring'}
        action={
          <Button type="submit" disabled={step === 2 && !house}>
            {step === 1 ? 'Davom etish: uy' : `Keyingi: ${after?.name}`} <ArrowRight size={20} aria-hidden="true" />
          </Button>
        }
      >
        <StepBar draft={draft} now="size" />
        {step === 1 ? (
          <div className="side-by-side">
            <div className="side-part">
            <Sided
              leftName="Ichkariga"
              left={<Stepper bare="beside" name="Yerning ko‘chadan ichkariga uzunligi" value={plot.d} range={PLOT_SIDE} step={500} onChange={(v) => set({ plotLength: typed(v) })} />}
              underName="Ko‘cha bo‘ylab"
              under={<Stepper bare="under" name="Yerning ko‘cha bo‘ylab eni" value={plot.w} range={PLOT_SIDE} step={500} onChange={(v) => set({ plotWidth: typed(v) })} />}
            >
              <PlotPlan house={null} w={plot.w} d={plot.d} street={draft.street} corners={corners} />
            </Sided>
            <p className="total">
              <b>{formatNumber(ground / 1e8, 1)} sotix</b> <span className="muted">{formatNumber(ground / 1e6, 0)} m²</span>
            </p>
            <section className="group">
              <h2>Yerning shakli</h2>
              <div className="picks roofs">
                {PLOT_SHAPES.map((s) => (
                  <button key={s.id} type="button" className="style-pick" onClick={() => set({ yard: { ...draft.yard, home: undefined, corners: s.id === PLOT_SHAPES[0].id ? undefined : shapedPlot(s.id, plot.w, plot.d) } })}>
                    <svg viewBox="-2 -2 44 34" aria-hidden="true">
                      <path d={`M${s.make(40, 30).join('L')}Z`} />
                    </svg>
                    {s.name}
                  </button>
                ))}
              </div>
              <p className="muted">Har bir burchakni keyin, Hovli qadamida barmoq bilan surasiz.</p>
            </section>
            </div>
            <div className="side-part">
            <section className="group">
              <h2>Tayyor o‘lchamlar</h2>
              <div className="chips">
                {EXAMPLES.map(([name, plotLength, plotWidth]) => (
                  <button key={name} type="button" className="chip" aria-pressed={draft.plotLength === plotLength && draft.plotWidth === plotWidth} onClick={() => set({ plotLength, plotWidth })}>
                    {name}, {plotWidth} × {plotLength} m
                  </button>
                ))}
              </div>
            </section>
            <section className="group">
              <h2>Ko‘cha uyning qaysi tomonida?</h2>
              <div className="chips">
                {STREET_SIDES.map(({ id, name }) => (
                  <button key={id} type="button" className="chip" aria-pressed={draft.street === id} onClick={() => set({ street: draft.street === id ? null : id })}>
                    {name}
                  </button>
                ))}
                <button type="button" className="chip" aria-pressed={!draft.street} onClick={() => set({ street: null })}>
                  Bilmayman
                </button>
              </div>
              <p className="muted">Quyosh qaysi xonaga tushishi shundan chiqadi. Telefondagi kompasdan qarasa bo‘ladi.</p>
            </section>
            {draft.done && (
              <Button mode="text" onClick={() => navigate('/start?goal=uy')}>
                Boshqa, yangi uy boshlash
              </Button>
            )}
            </div>
          </div>
        ) : house ? (
          <HouseStep house={house} draft={draft} plot={plot} set={set} said={said} say={setSaid} />
        ) : (
          <Notice title="Bunday uy bu yerga sig‘maydi">
            Yer {formatNumber(plot.w / 1000, 1)} × {formatNumber(plot.d / 1000, 1)} m. Quyidagilardan birini tanlang:
            <span className="chips">
              {draft.storeys === 1 && (
                <button type="button" className="chip" onClick={() => set({ storeys: 2, ...BY_HAND })}>
                  2 qavat qilish
                </button>
              )}
              <button type="button" className="chip" onClick={() => set({ bedrooms: 2, shape: 'togri', size: undefined, ...BY_HAND })}>
                Eng ixcham uy
              </button>
              <button type="button" className="chip" onClick={() => navigate(pathname, { replace: true })}>
                Yerni o‘zgartirish
              </button>
            </span>
          </Notice>
        )}
      </Page>
    </form>
  );
}

const CORNERS = [
  ['Orqada chap', 0, 0],
  ['Orqada o‘ng', 1, 0],
  ['O‘rtada', 0.5, 0.5],
  ['Oldda chap', 0, 1],
  ['Oldda o‘ng', 1, 1],
] as const;
function HouseStep({ house, draft, plot, set, said, say }: { house: House; draft: HouseDraft; plot: { w: number; d: number }; set: (part: Partial<HouseDraft>) => void; said: string | null; say: (text: string) => void }) {
  const { sideways, limits } = house;
  const shape = draft.shape ?? 'togri';
  const place = placeOnPlot(house);
  const input = house.input;
  /** Only what this plot takes is offered. */
  const shapes = useMemo(
    () =>
      SHAPES.map((s) => {
        const own = makeHouse({ ...input, ...(input.free && { ...BY_HAND, size: undefined }), shape: s.id, notch: undefined, notchAt: undefined, wide: undefined });
        return { ...s, fits: Boolean(own) && (s.id === 'togri' || own!.notches.length > 0) };
      }),
    [house],
  );
  const turnable = useMemo(() => {
    const other = makeHouse({ ...input, turned: !sideways });
    return Boolean(other) && other!.sideways !== sideways;
  }, [house]);
  const free = Boolean(input.free);
  const size = (part: { w?: number; d?: number }) => {
    if (!free) return grown(part);
    const edit = setFreeHouse(house, part);
    return edit ? set(edit) : say(whyNot('Bunday o‘lcham bu uyga to‘g‘ri kelmaydi.'));
  };
  const grown = (part: { w?: number; d?: number }) => set({ size: { w: part.w ?? house.outerW, d: part.d ?? house.outerD }, wide: undefined });
  const along = { name: 'Uyning eni', value: house.outerW, range: limits.w, onChange: (w: number) => size({ w }) };
  const deep = { name: 'Uyning bo‘yi', value: house.outerD, range: limits.d, onChange: (d: number) => size({ d }) };
  const [left, under] = sideways ? [along, deep] : [deep, along];
  const home = (x: number, y: number) => set({ yard: { ...draft.yard, home: { x: Math.max(0, Math.round(x)), y: Math.max(0, Math.round(y)) } } });
  const [freeW, freeD] = [plot.w - place.w, plot.d - place.d];
  return (
    <div className="side-by-side">
      <div className="side-part">
      <Sided leftName={left.name} left={<Stepper bare="beside" {...left} />} underName={under.name} under={<Stepper bare="under" {...under} />}>
        <PlotPlan house={house} w={plot.w} d={plot.d} street={draft.street} corners={isOwnShape(input) ? cornersOf(input) : undefined} onHome={({ x, y }) => home(x, y)} />
      </Sided>
      <p className="total">
        <b>{sizeText(house.outerW, house.outerD)}</b>
        <span className="muted">
          xonalari {formatNumber(livingArea(house), 1)} m², yer {formatNumber(plotSotix(input), 1)} sotix
        </span>
      </p>
      </div>
      <div className="side-part">
      <section className="group">
        <h2>Uy hovlining qayerida tursin?</h2>
        <div className="chips">
          {CORNERS.map(([name, x, y]) => (
            <button key={name} type="button" className="chip" onClick={() => home(freeW * x, freeD * y)}>
              {name}
            </button>
          ))}
          <button type="button" className="chip with-icon" disabled={!turnable} onClick={() => set({ turned: !sideways, yard: { ...draft.yard, home: undefined } })}>
            <RotateCw size={18} aria-hidden="true" /> 90° burish
          </button>
        </div>
        <p className="muted">Raqamlar uydan chegaragacha masofa. Qo‘shni chegarasidan 3 m qoldirish me’yor, tor yerda kamida 1 m saqlanadi.</p>
      </section>
      <section className="group">
        <h2>Uy shakli</h2>
        <div className="shape-picks" role="group" aria-label="Uy shakli">
          {shapes.map(({ id, name, fits }) => (
            <button key={id} type="button" aria-pressed={!free && shape === id && (id === 'togri' || house.notches.length > 0)} disabled={!fits} onClick={() => set({ ...(free && { ...BY_HAND, size: undefined }), shape: id, notch: undefined, notchAt: undefined, wide: undefined })}>
              <svg viewBox="0 0 48 40" aria-hidden="true">
                <path d={SHAPE_ICONS[id]} />
              </svg>
              {name}
            </button>
          ))}
        </div>
        <p className="muted">{free ? 'Hozir uy o‘zingiz chizgan shaklda. Tayyor shakl tanlansa, chizmadagi o‘zgarishlar o‘rniga o‘sha turadi.' : 'Bular faqat boshlanish. Keyingi bosqichda har bir devorni surib, uyga istalgan shaklni berasiz.'}</p>
        {house.notches.length > 0 && house.notchLimits && (
          <div className="card stack">
            <SizeSlider name={shape === 'u' ? 'Ichki hovlicha eni' : 'Kesilgan burchak eni'} value={Math.round(house.notches[0]!.x2 - house.notches[0]!.x1)} range={house.notchLimits} onChange={(notch) => set({ notch, wide: undefined })} />
            <p className="muted">Kesik joy hovli tomonda bo‘ladi. Chetlarini keyin chizmada barmoq bilan ham surasiz.</p>
          </div>
        )}
      </section>
      <section className="group">
        <h2>Qavat</h2>
        <div className="chips" role="group" aria-label="Qavat">
          {([1, 2] as const).map((n) => (
            <button key={n} type="button" className="chip" aria-pressed={draft.storeys === n} onClick={() => draft.storeys !== n && set((free && setFreeStoreys(house, n)) || { storeys: n, size: undefined, ...BY_HAND })}>
              {n} qavat
            </button>
          ))}
        </div>
      </section>
      <section className="group">
        <h2>Xonalar soni</h2>
        <div className="card stack">
          <Counts
            house={house}
            onCount={(use, count) => {
              // The ready plans are the best start; only what they do not have is put together from rooms.
              if (use === 'bedroom' && !draft.rooms && !free && (count === 2 || count === 3 || count === 4) && makeHouse({ ...input, ...BY_HAND, bedrooms: count })) return set({ bedrooms: count, ...BY_HAND });
              const edit = setCount(house, use, count);
              return edit ? set(edit) : say('Shuncha xona bu yerga sig‘maydi. 2 qavat qiling yoki uyni kattalashtiring.');
            }}
          />
          {said && <p className="error">{said}</p>}
          <p className="muted">Mehmonxona, oshxona, kirish va yo‘lak o‘zi qo‘yiladi. Keyingi bosqichda har xonani alohida o‘zgartirasiz, qo‘shasiz yoki o‘chirasiz.</p>
        </div>
      </section>
      <div className="card stack">
        <SizeSlider name="Shift balandligi" value={house.tall.ceiling} range={[CEILINGS.least, CEILINGS.most]} step={CEILINGS.step} digits={2} onChange={(ceiling) => set({ ceiling })} />
        <p className="muted">{house.tall.ceiling > CEILINGS.least ? '2,7 m dan baland: devorga temir-beton o‘zak qo‘shiladi, g‘isht va suvoq ko‘payadi.' : '2,7 m: me’yordagi eng past balandlik.'}</p>
      </div>
      <label className="field">
        Loyiha nomi
        <input value={draft.name} maxLength={40} onChange={(e) => set({ name: e.target.value })} />
      </label>
      </div>
    </div>
  );
}
