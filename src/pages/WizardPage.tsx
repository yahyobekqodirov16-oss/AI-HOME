import { Button, List, Section, Spinner } from '@telegram-apps/telegram-ui';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { LEVELS, LEVEL_NAMES, STYLES, projectInput, type ProjectInput } from '../../shared/domain.js';
import { api, errorText } from '../api/client.js';
import { StylePreview } from '../components/StylePreview.js';
import { useSession } from '../lib/session.js';

const SIZES = ['length', 'width', 'height', 'doorWidth', 'doorHeight'] as const;
type SizeKey = (typeof SIZES)[number];
const SIZE_NAMES: Record<SizeKey, string> = {
  length: 'Uzunlik, m',
  width: 'Kenglik, m',
  height: 'Balandlik, m',
  doorWidth: 'Eshik eni, m',
  doorHeight: 'Eshik bo‘yi, m',
};
type Draft = Omit<ProjectInput, SizeKey> & Record<SizeKey, string>;

const toNumber = (text: string): number => (text.trim() === '' ? NaN : Number(text.replace(',', '.')));

function Choice({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="choice" aria-pressed={active} onClick={onClick}>
      {children}
    </button>
  );
}

export function WizardPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { config } = useSession();
  const [draft, setDraft] = useState<Draft | null>(
    id
      ? null
      : {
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
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!id) return;
    api
      .project(id)
      .then(({ input }) => {
        const sizes = Object.fromEntries(SIZES.map((k) => [k, String(input[k]).replace('.', ',')])) as Record<SizeKey, string>;
        setDraft({ ...input, ...sizes });
      })
      .catch((e: unknown) => setError(errorText(e)));
  }, [id]);

  if (!draft) return <div className="center">{error ? <p className="error">{error}</p> : <Spinner size="l" />}</div>;
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft({ ...draft, [key]: value });

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!draft || busy) return;
    const sizes = Object.fromEntries(SIZES.map((k) => [k, toNumber(draft[k])]));
    const parsed = projectInput.safeParse({ ...draft, ...sizes });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Ma’lumotlarni tekshiring');
    setError(null);
    setBusy(true);
    try {
      const project = id ? await api.updateProject(id, parsed.data) : await api.createProject(parsed.data);
      navigate(`/projects/${project.id}`, { replace: true });
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <List className="page">
        <Section header="Shahar">
          <div className="block">
            <label className="field">
              Narxlar shu shahar bo‘yicha olinadi
              <select value={draft.city} onChange={(e) => set('city', e.target.value)}>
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
          </div>
        </Section>
        <Section header="Xona o‘lchami">
          <div className="block fields">
            {SIZES.map((key) => (
              <label key={key} className="field">
                {SIZE_NAMES[key]}
                <input
                  inputMode="decimal"
                  autoComplete="off"
                  value={draft[key]}
                  placeholder={key === 'length' ? '2,5' : key === 'width' ? '1,7' : ''}
                  onChange={(e) => set(key, e.target.value)}
                />
              </label>
            ))}
          </div>
        </Section>
        <Section header="Nima o‘rnatiladi">
          <div className="block choices">
            <Choice active={draft.wet === 'dush'} onClick={() => set('wet', 'dush')}>
              Dush
            </Choice>
            <Choice active={draft.wet === 'vanna'} onClick={() => set('wet', 'vanna')}>
              Vanna
            </Choice>
          </div>
        </Section>
        <Section header="Smeta darajasi">
          <div className="block choices">
            {LEVELS.map((l) => (
              <Choice key={l} active={draft.level === l} onClick={() => set('level', l)}>
                {LEVEL_NAMES[l]}
              </Choice>
            ))}
          </div>
        </Section>
        <Section header="Uslub">
          <div className="block styles">
            {STYLES.map((s) => (
              <button
                key={s.id}
                type="button"
                className="style"
                aria-pressed={draft.style === s.id}
                onClick={() => set('style', s.id)}
              >
                <StylePreview style={s} />
                <b>{s.name}</b>
                <span className="muted">{s.about}</span>
              </button>
            ))}
          </div>
        </Section>
        <div className="block stack">
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <Button type="submit" size="l" stretched loading={busy}>
            {id ? 'Qayta hisoblash' : 'Katalogni tayyorlash'}
          </Button>
        </div>
      </List>
    </form>
  );
}
