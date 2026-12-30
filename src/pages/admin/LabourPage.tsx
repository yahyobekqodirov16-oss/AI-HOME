import { Button } from '../../components/Button.js';
import { useState } from 'react';
import type { LabourRate } from '../../../shared/domain.js';
import { api, errorText } from '../../api/client.js';
import { Page } from '../../components/ui.js';
import { digits, useAdmin, type Status } from './data.js';

function LabourCard({ rate, onSaved }: { rate: LabourRate; onSaved: () => void }) {
  const [min, setMin] = useState(String(rate.min));
  const [max, setMax] = useState(String(rate.max));
  const [status, setStatus] = useState<Status>(null);
  // Confirming a sample rate as it stands is also a change, so the button stays while the rate is a sample.
  const changed = digits(min) !== rate.min || digits(max) !== rate.max || rate.isDemo;
  async function save() {
    try {
      await api.setLabour(rate.id, digits(min), digits(max));
      setStatus({ text: 'Saqlandi', bad: false });
      onSaved();
    } catch (e) {
      setStatus({ text: errorText(e), bad: true });
    }
  }
  return (
    <div className="card stack">
      <div>
        <b>{rate.name}</b>
        <p className="muted">
          1 {rate.unit} uchun, so‘mda{rate.isDemo ? '. Hozirgi raqam namuna' : ''}
        </p>
      </div>
      <div className="fields">
        <label className="field">
          Eng kam
          <input inputMode="numeric" value={min} onChange={(e) => setMin(e.target.value)} />
        </label>
        <label className="field">
          Eng ko‘p
          <input inputMode="numeric" value={max} onChange={(e) => setMax(e.target.value)} />
        </label>
      </div>
      {changed && (
        <Button mode="soft" onClick={save}>
          Saqlash
        </Button>
      )}
      {status && <p className={status.bad ? 'error' : 'muted'}>{status.text}</p>}
    </div>
  );
}

export function LabourPage() {
  const { data, reload } = useAdmin();
  return (
    <Page title="Ish haqi">
      <div className="tiles even">
        {data.labour.map((r) => (
          <LabourCard key={r.id} rate={r} onSaved={reload} />
        ))}
      </div>
    </Page>
  );
}
