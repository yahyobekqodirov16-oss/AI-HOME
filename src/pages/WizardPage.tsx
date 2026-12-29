import { Button } from '../components/Button.js';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { BATH_LENGTH, STYLES, bathFits, projectInput } from '../../shared/domain.js';
import { formatNumber } from '../../shared/format.js';
import { roomPlan } from '../../shared/room-plan.js';
import { api, errorText } from '../api/client.js';
import dush from '../assets/dush.webp';
import vanna from '../assets/vanna.webp';
import { Progress, SizeCard, firstProblem, type SizeProblem } from '../components/SizeCard.js';
import { StylePhoto } from '../components/StylePhoto.js';
import { Failed, Loading, Notice, Page, Problem } from '../components/ui.js';
import { useSession } from '../lib/session.js';
import { SIZES, emptyDraft, readDraft, saveDraft, savedDraft, sizeText, type Draft, type SizeKey } from '../lib/sizes.js';

const STEPS = [
  { title: 'Xona o‘lchami qancha?', about: 'Devordan devorgacha, metrda.' },
  { title: 'Dush yoki vanna?', about: 'Keyin o‘zgartirsa bo‘ladi.' },
  { title: 'Qaysi uslub yoqadi?', about: 'Devor, pol va jihozlar rangi. Narxga ta’sir qilmaydi.' },
] as const;

const names = (cities: { name: string }[]) => cities.map((c) => c.name);

/** Three short questions. The level is chosen later, next to its price. */
export function WizardPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const { config } = useSession();
  const [draft, setDraft] = useState<Draft | null>(id ? null : savedDraft(emptyDraft(config.cities), names(config.cities)));
  const [error, setError] = useState<SizeProblem | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [round, setRound] = useState(0);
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
    // What was arranged in the 3D workshop fits only the room and the style it was made for.
    if (key === 'wet' || SIZES.some((k) => k === key)) {
      delete changed.layout;
      delete changed.doorAt;
    }
    if (key === 'style') delete changed.colors;
    setDraft(changed);
    if (!id) saveDraft(changed);
    setError(null);
  };

  async function next(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!parsed.success) return setError(firstProblem(parsed.error));
    if (step < 3) return navigate(`${path}?step=${step + 1}`);
    setError(null);
    setBusy(true);
    try {
      const project = id ? await api.updateProject(id, parsed.data) : await api.createProject(parsed.data);
      if (!id) saveDraft(null);
      navigate(id ? `/projects/${id}` : `/projects/${project.id}/studio`, { replace: true });
    } catch (e) {
      setError({ key: null, text: errorText(e) });
      setBusy(false);
    }
  }

  const about = STEPS[step - 1] ?? STEPS[0];

  return (
    <form ref={form} onSubmit={next} noValidate>
      <Page
        title={about.title}
        about={about.about}
        action={
          <>
            <Problem text={error?.text ?? null} />
            <Button type="submit" loading={busy}>
              {step < 3 ? 'Davom etish' : id ? 'Saqlash' : '3D ustaxonaga o‘tish'}
            </Button>
          </>
        }
      >
        <Progress step={step} of={3} />
        {step === 1 && <SizeCard draft={draft} problem={error} room={parsed.success ? parsed.data : null} onChange={set} />}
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
                  <img className="photo" src={kind === 'dush' ? dush : vanna} alt="" width={480} height={360} />
                  <b>{kind === 'dush' ? 'Dush' : 'Vanna'}</b>
                </button>
              ))}
            </div>
            {noBath ? (
              <Notice>Vanna sig‘maydi: uning uchun kamida {formatNumber(BATH_LENGTH, 1)} m li devor kerak.</Notice>
            ) : (
              parsed.success &&
              !roomPlan(parsed.data).fits && (
                <Notice>Bu o‘lchamda hamma jihoz sig‘masligi mumkin. Joylashuvni usta tekshirsin.</Notice>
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
                <StylePhoto style={s.id} />
                <b>{s.name}</b>
              </button>
            ))}
          </div>
        )}
        {step > 1 && <p className="muted inset">Rasmlarni AI chizgan, haqiqiy uylar emas.</p>}
      </Page>
    </form>
  );
}
