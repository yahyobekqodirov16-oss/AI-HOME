import { Button } from '@telegram-apps/telegram-ui';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { leadInput } from '../../../shared/domain.js';
import { api, errorText } from '../../api/client.js';
import { Page, Problem } from '../../components/ui.js';
import { useProject } from './data.js';

/** Asks for a call back about this catalog. */
export function HelpPage() {
  const navigate = useNavigate();
  const { project, saveLevel } = useProject();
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
      await saveLevel();
      await api.sendLead(project.id, parsed.data);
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
        action={
          <Button size="l" stretched onClick={() => navigate(`/projects/${project.id}`, { replace: true })}>
            Katalogga qaytish
          </Button>
        }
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
            <Button type="submit" size="l" stretched loading={state === 'busy'}>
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
