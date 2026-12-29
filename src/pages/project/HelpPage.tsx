import { Button } from '../../components/Button.js';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { leadInput, type LeadInput } from '../../../shared/domain.js';
import { api, errorText } from '../../api/client.js';
import { Page, Problem } from '../../components/ui.js';
import { useProject } from './data.js';

/** Asks for a call back about this catalog. */
export function HelpPage() {
  const { project, saveLevel } = useProject();
  return (
    <HelpForm
      back={`/projects/${project.id}`}
      send={async (lead) => {
        await saveLevel();
        await api.sendLead(project.id, lead);
      }}
    />
  );
}
/** Asks for a call back about anything. */
export const GeneralHelpPage = () => <HelpForm back="/tools" send={api.askHelp} />;

function HelpForm({ back, send }: { back: string; send: (lead: LeadInput) => Promise<void> }) {
  const navigate = useNavigate();
  const [phone, setPhone] = useState('');
  const [note, setNote] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'sent'>('idle');
  const [error, setError] = useState<string | null>(null);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (state === 'busy') return;
    const parsed = leadInput.safeParse({ phone, note });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Ma’lumotlarni tekshiring');
    setError(null);
    setState('busy');
    try {
      await send(parsed.data);
      setState('sent');
    } catch (e) {
      setError(errorText(e));
      setState('idle');
    }
  }
  if (state === 'sent') {
    return (
      <Page
        title="Arizangiz qabul qilindi"
        about="Ko‘rsatilgan raqamga qo‘ng‘iroq qilamiz."
        action={<Button onClick={() => navigate(back, { replace: true })}>Orqaga qaytish</Button>}
      >
        {null}
      </Page>
    );
  }
  return (
    <form onSubmit={submit} noValidate>
      <Page
        title="Yordam so‘rash"
        about="Material va usta bo‘yicha savollaringizga javob beramiz."
        action={
          <>
            <Problem text={error} />
            <Button type="submit" loading={state === 'busy'}>
              Ariza qoldirish
            </Button>
          </>
        }
      >
        <div className="card stack">
          <label className="field">
            Telefon
            <input
              type="tel"
              autoComplete="tel"
              value={phone}
              placeholder="90 123 45 67"
              onChange={(e) => setPhone(e.target.value)}
            />
          </label>
          <label className="field">
            Savolingiz (ixtiyoriy)
            <textarea rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
        </div>
        <p className="muted inset">Raqamingiz faqat shu ariza uchun saqlanadi. O‘chirish: botda /maxfiylik.</p>
      </Page>
    </form>
  );
}
