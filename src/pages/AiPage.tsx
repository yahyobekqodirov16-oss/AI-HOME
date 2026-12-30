import { Camera } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { aiDesignInput, projectInput } from '../../shared/domain.js';
import { formatNumber } from '../../shared/format.js';
import { api, errorText } from '../api/client.js';
import { Button } from '../components/Button.js';
import { Progress, SizeCard, firstProblem, type SizeProblem } from '../components/SizeCard.js';
import { Page, Problem } from '../components/ui.js';
import { smallPhoto } from '../lib/photo.js';
import { useSession } from '../lib/session.js';
import { emptyDraft, isSize, readDraft, saveDraft, savedDraft } from '../lib/sizes.js';

const IDEAS = [
  'Vanna kerak',
  'Dush kerak',
  'Oson tozalansin',
  'Iliq ranglar',
  'Och ranglar',
  'Yog‘och ko‘rinishi',
  'Arzonroq bo‘lsin',
];

/** The customer gives the sizes and says what they want; the app returns a finished catalog. */
export function AiPage() {
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const { config } = useSession();
  const [draft, setDraft] = useState(() =>
    savedDraft(
      emptyDraft(config.cities),
      config.cities.map((c) => c.name),
    ),
  );
  const [wish, setWish] = useState('');
  const [budget, setBudget] = useState('');
  const [consent, setConsent] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const [error, setError] = useState<SizeProblem | null>(null);
  const [busy, setBusy] = useState(false);
  const room = projectInput.safeParse({ ...readDraft(draft), wet: 'dush' });
  const step = room.success && search.get('step') === '2' ? 2 : 1;

  async function next(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!room.success) return setError(firstProblem(room.error));
    if (step === 1) return navigate('/ai?step=2');
    const { city, length, width, height, doorWidth, doorHeight } = room.data;
    const sum = budget.replace(/\D/g, '');
    const parsed = aiDesignInput.safeParse({
      ...{ city, length, width, height, doorWidth, doorHeight, wish, consent },
      budget: sum ? Number(sum) : null,
      photo: consent ? photo : null,
    });
    if (!parsed.success) return setError({ key: null, text: parsed.error.issues[0]?.message ?? 'Ma’lumotlarni tekshiring' });
    setError(null);
    setBusy(true);
    try {
      const project = await api.design(parsed.data);
      saveDraft(null);
      navigate(`/projects/${project.id}`, { replace: true });
    } catch (e) {
      setError({ key: null, text: errorText(e) });
      setBusy(false);
    }
  }
  async function pick(file: File | undefined) {
    if (!file) return;
    try {
      setPhoto(await smallPhoto(file));
      setError(null);
    } catch (e) {
      setError({ key: null, text: errorText(e) });
    }
  }
  const has = (idea: string) => wish.includes(idea);
  const toggle = (idea: string) =>
    setWish(
      has(idea)
        ? wish
            .replace(idea, '')
            .replace(/,\s*,/g, ',')
            .replace(/^[\s,]+|[\s,]+$/g, '')
        : wish.trim()
          ? `${wish.trim().replace(/,$/, '')}, ${idea}`
          : idea,
    );

  return (
    <form onSubmit={next} noValidate>
      <Page
        title={step === 1 ? 'Hammom o‘lchami qancha?' : 'Qanday hammom xohlaysiz?'}
        about={step === 1 ? 'Devordan devorgacha, metrda.' : 'O‘z so‘zingiz bilan yozing.'}
        action={
          <>
            <Problem text={isSize(error?.key) ? null : (error?.text ?? null)} />
            <Button type="submit" loading={busy}>
              {step === 1 ? 'Davom etish' : busy ? 'Katalog tuzilmoqda…' : 'Katalog tuzish'}
            </Button>
          </>
        }
      >
        <Progress step={step} of={2} />
        {step === 1 ? (
          <SizeCard
            draft={draft}
            problem={error}
            room={room.success ? room.data : null}
            onChange={(key, value) => {
              const changed = { ...draft, [key]: value };
              setDraft(changed);
              saveDraft(changed);
              setError(null);
            }}
          />
        ) : (
          <>
            <div className="card stack">
              <label className="field">
                Istagingiz
                <textarea
                  rows={4}
                  maxLength={1000}
                  value={wish}
                  placeholder="Masalan: vanna bo‘lsin, ranglari iliq, bolalar uchun sirpanmaydigan pol"
                  onChange={(e) => setWish(e.target.value)}
                />
              </label>
              <div className="chips">
                {IDEAS.map((idea) => (
                  <button key={idea} type="button" className="chip" aria-pressed={has(idea)} onClick={() => toggle(idea)}>
                    {idea}
                  </button>
                ))}
              </div>
              <label className="field">
                Byudjet (ixtiyoriy)
                <span className="unit">
                  <input
                    inputMode="numeric"
                    autoComplete="off"
                    value={budget}
                    placeholder="20 000 000"
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, '').slice(0, 10);
                      setBudget(digits ? formatNumber(Number(digits)) : '');
                    }}
                  />
                  <span aria-hidden="true">so‘m</span>
                </span>
              </label>
            </div>
            {config.aiEnabled ? (
              <div className="card stack">
                <label className="check between">
                  <span>
                    Yozganim Google Gemini AI xizmatiga yuborilsin
                    <span className="muted block">Belgilamasangiz, dastur oddiy qoidalar bilan tanlaydi.</span>
                  </span>
                  <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                </label>
                {consent &&
                  (photo ? (
                    <>
                      <img className="photo" src={photo} alt="Siz tanlagan rasm" />
                      <Button mode="text" onClick={() => setPhoto(null)}>
                        Rasmni olib tashlash
                      </Button>
                    </>
                  ) : (
                    <label className="button soft pick-file">
                      <Camera size={20} aria-hidden="true" />
                      Xona rasmini qo‘shish
                      <input type="file" accept="image/*" onChange={(e) => pick(e.target.files?.[0])} />
                    </label>
                  ))}
              </div>
            ) : (
              <p className="muted inset">AI xizmati hozir ulanmagan. Tanlovni dastur oddiy qoidalar bilan qiladi.</p>
            )}
          </>
        )}
      </Page>
    </form>
  );
}
