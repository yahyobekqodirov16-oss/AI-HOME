import { Button } from '@telegram-apps/telegram-ui';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { BATH_LENGTH, STYLES, bathFits, projectInput } from '../../shared/domain.js';
import { formatNumber } from '../../shared/format.js';
import { roomPlan } from '../../shared/room-plan.js';
import { api, errorText } from '../api/client.js';
import { RoomDrawing } from '../components/RoomDrawing.js';
import { StylePreview } from '../components/StylePreview.js';
import { WetPicture } from '../components/WetPicture.js';
import { Failed, Loading, Page, Problem } from '../components/ui.js';
import { useSession } from '../lib/session.js';
import {
  OTHER_SIZES,
  ROOM_SIZES,
  SIZES,
  isSize,
  readDraft,
  saveDraft,
  savedDraft,
  sizeText,
  type Draft,
  type SizeKey,
} from '../lib/sizes.js';

const SIZE_NAMES: Record<SizeKey, string> = {
  length: 'Uzunlik',
  width: 'Kenglik',
  height: 'Balandlik',
  doorWidth: 'Eshik eni',
  doorHeight: 'Eshik bo‘yi',
};
const ORDER = [...ROOM_SIZES, 'city', ...OTHER_SIZES] as const;
const STEPS = [
  { title: 'Xona o‘lchami qancha?', about: 'Devordan devorgacha, metrda.' },
  { title: 'Dush yoki vanna?', about: 'Keyin o‘zgartirsa bo‘ladi.' },
  { title: 'Qaysi uslub yoqadi?', about: 'Devor, pol va jihozlar rangi. Narxga ta’sir qilmaydi.' },
] as const;

/** Three short questions. The level is chosen later, next to its price. */
export function WizardPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const { config } = useSession();
  const [draft, setDraft] = useState<Draft | null>(
    id
      ? null
      : savedDraft(
          {
            city: config.cities.length === 1 ? (config.cities[0]?.name ?? '') : '',
            level: 'ortacha',
            style: 'oq-minimal',
            wet: 'dush',
            length: '',
            width: '',
            height: '2,7',
            doorWidth: '0,7',
            doorHeight: '2',
          },
          config.cities.map((c) => c.name),
        ),
  );
  const [error, setError] = useState<{ key: SizeKey | 'city' | null; text: string } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!id) return;
    setLoadError(null);
    api
      .project(id)
      .then(({ input }) => {
        const sizes = Object.fromEntries(SIZES.map((k) => [k, sizeText(input[k])])) as Record<SizeKey, string>;
        setDraft({ ...input, ...sizes });
      })
      .catch((e: unknown) => setLoadError(errorText(e)));
  }, [id, round]);
  // The field with the mistake can be under the closed "height and door" part, so wait until it is drawn.
  useEffect(() => {
    if (error?.key) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [error]);

  if (loadError) return <Failed text={loadError} onRetry={() => setRound(round + 1)} />;
  if (!draft) return <Loading />;

  const path = id ? `/projects/${id}/edit` : '/new';
  const answers = readDraft(draft);
  // The room can get too small for a bathtub that was chosen before.
  const noBath = !bathFits(answers);
  const wet = noBath ? 'dush' : draft.wet;
  const parsed = projectInput.safeParse({ ...answers, wet });
  // A later step makes sense only once the sizes are right.
  const asked = Math.min(3, Math.max(1, Math.trunc(Number(search.get('step') ?? 1)) || 1));
  const step = parsed.success ? asked : 1;
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    const changed = { ...draft, [key]: value };
    setDraft(changed);
    if (!id) saveDraft(changed);
    setError(null);
  };

  async function next(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!parsed.success) {
      // Name the topmost field first, as the customer reads the screen.
      const place = (key: unknown) => ORDER.findIndex((k) => k === key);
      const issue = [...parsed.error.issues].sort((a, b) => place(a.path[0]) - place(b.path[0]))[0];
      const key = issue?.path[0];
      if (isSize(key) && OTHER_SIZES.some((k) => k === key)) setMore(true);
      return setError({ key: isSize(key) || key === 'city' ? key : null, text: issue?.message ?? 'Ma’lumotlarni tekshiring' });
    }
    if (step < 3) return navigate(`${path}?step=${step + 1}`);
    setError(null);
    setBusy(true);
    try {
      const project = id ? await api.updateProject(id, parsed.data) : await api.createProject(parsed.data);
      if (!id) saveDraft(null);
      navigate(`/projects/${project.id}`, { replace: true });
    } catch (e) {
      setError({ key: null, text: errorText(e) });
      setBusy(false);
    }
  }

  const field = (key: SizeKey) => (
    <label key={key} className="field">
      {SIZE_NAMES[key]}
      <span className="unit">
        <input
          inputMode="decimal"
          autoComplete="off"
          value={draft[key]}
          aria-invalid={error?.key === key}
          placeholder={key === 'length' ? '2,5' : key === 'width' ? '1,7' : ''}
          onChange={(e) => set(key, e.target.value)}
        />
        <span aria-hidden="true">m</span>
      </span>
    </label>
  );
  const about = STEPS[step - 1] ?? STEPS[0];

  return (
    <form ref={form} onSubmit={next} noValidate>
      <Page
        title={about.title}
        about={about.about}
        action={
          <>
            <Problem text={error?.text ?? null} />
            <Button type="submit" size="l" stretched loading={busy}>
              {step < 3 ? 'Davom etish' : 'Narxni hisoblash'}
            </Button>
          </>
        }
      >
        <div className="progress" role="img" aria-label={`3 qadamdan ${step}-qadam`}>
          {STEPS.map((s, i) => (
            <i key={s.title} className={i < step ? 'done' : ''} />
          ))}
        </div>
        {step === 1 && (
          <>
            <div className="card stack">
              <div className="fields">{ROOM_SIZES.map(field)}</div>
              {(config.cities.length !== 1 || draft.city !== config.cities[0]?.name) && (
                <label className="field">
                  Shahar
                  <select value={draft.city} aria-invalid={error?.key === 'city'} onChange={(e) => set('city', e.target.value)}>
                    <option value="">Tanlang</option>
                    {draft.city && !config.cities.some((c) => c.name === draft.city) && (
                      <option value={draft.city}>{draft.city}</option>
                    )}
                    {config.cities.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name}
                        {c.isDemo ? ' (namuna)' : ''}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {more ? (
                <div className="fields">{OTHER_SIZES.map(field)}</div>
              ) : (
                <button type="button" className="link" onClick={() => setMore(true)}>
                  <span className="muted">
                    Balandlik {draft.height} m, eshik {draft.doorWidth} × {draft.doorHeight} m
                  </span>
                  O‘zgartirish
                </button>
              )}
            </div>
            {parsed.success && (
              <div className="card">
                <RoomDrawing input={parsed.data} />
                <p className="muted centered">
                  Pol {formatNumber(parsed.data.length * parsed.data.width, 1)} m². Narxlar: {parsed.data.city}
                </p>
              </div>
            )}
          </>
        )}
        {step === 2 && (
          <>
            <div className="options">
              {(['dush', 'vanna'] as const).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  className="option"
                  aria-pressed={wet === kind}
                  disabled={kind === 'vanna' && noBath}
                  onClick={() => set('wet', kind)}
                >
                  <WetPicture kind={kind} />
                  <b>{kind === 'dush' ? 'Dush' : 'Vanna'}</b>
                </button>
              ))}
            </div>
            {noBath ? (
              <p className="notice">Vanna sig‘maydi: uning uchun kamida {formatNumber(BATH_LENGTH, 1)} m li devor kerak.</p>
            ) : (
              parsed.success &&
              !roomPlan(parsed.data).fits && (
                <p className="notice">Bu o‘lchamda hamma jihoz sig‘masligi mumkin. Joylashuvni usta tekshirsin.</p>
              )
            )}
          </>
        )}
        {step === 3 && (
          <div className="options">
            {STYLES.map((s) => (
              <button
                key={s.id}
                type="button"
                className="option"
                aria-pressed={draft.style === s.id}
                onClick={() => set('style', s.id)}
              >
                <StylePreview style={s} />
                <b>{s.name}</b>
              </button>
            ))}
          </div>
        )}
      </Page>
    </form>
  );
}
