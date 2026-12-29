import { Button } from '@telegram-apps/telegram-ui';
import { useState, type FormEvent } from 'react';
import { leadInput } from '../../shared/domain.js';
import { api, errorText } from '../api/client.js';

/** Asks for a call back about this catalog. */
export function LeadForm({ projectId }: { projectId: string }) {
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
      await api.sendLead(projectId, parsed.data);
      setState('sent');
    } catch (e) {
      setError(errorText(e));
      setState('idle');
    }
  }
  if (state === 'sent') {
    return (
      <div className="block" role="status">
        Arizangiz qabul qilindi. Ko‘rsatilgan raqamga qo‘ng‘iroq qilamiz.
      </div>
    );
  }
  return (
    <form className="block stack" onSubmit={submit} noValidate>
      <div className="muted">Telefon qoldiring, material va usta bo‘yicha savollaringizga javob beramiz.</div>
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
        Izoh (ixtiyoriy)
        <textarea rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <Button type="submit" size="l" stretched mode="bezeled" loading={state === 'busy'}>
        Ariza qoldirish
      </Button>
      <div className="muted">Raqamingiz faqat shu ariza bo‘yicha bog‘lanish uchun saqlanadi. O‘chirish: botda /maxfiylik.</div>
    </form>
  );
}
