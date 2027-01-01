import { Calculator as Icon } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { CALCULATORS, calculateWith, type CalcLine, type Calculator } from '../../shared/calculators.js';
import { packsNeeded } from '../../shared/estimate.js';
import { formatNumber, formatSom } from '../../shared/format.js';
import type { MaterialsData } from '../../shared/domain.js';
import { api } from '../api/client.js';
import { Empty, Group, NavRow, Page } from '../components/ui.js';
import { useAsync } from '../hooks/useAsync.js';
import { useCity } from '../lib/city.js';
import { offersFor } from './MaterialPages.js';

export function CalculatorsPage() {
  return (
    <Page title="Kalkulyatorlar" about="Har xil ish uchun material hisobi">
      <Group>
        {CALCULATORS.map((c) => (
          <NavRow key={c.id} to={`/tools/calc/${c.id}`} title={c.name} about={c.about} />
        ))}
      </Group>
    </Page>
  );
}

export function CalculatorPage() {
  const { id } = useParams();
  const calculator = CALCULATORS.find((c) => c.id === id);
  if (!calculator) {
    return (
      <Page>
        <Empty icon={<Icon size={28} aria-hidden="true" />} title="Bunday kalkulyator yo‘q" />
      </Page>
    );
  }
  return <Form key={calculator.id} calculator={calculator} />;
}

const toNumber = (text: string) =>
  text.trim() === ''
    ? NaN
    : Number(
        text
          .trim()
          .replace(/[\s\u00a0]/g, '')
          .replace(',', '.'),
      );

function Form({ calculator: c }: { calculator: Calculator }) {
  // The AI chat opens a calculator with the numbers of the talk in its address.
  const [given] = useSearchParams();
  const [texts, setTexts] = useState(() => Object.fromEntries(c.fields.map((f) => [f.key, (given.get(f.key) ?? String(f.value)).replace('.', ',')])));
  const [more, setMore] = useState(false);
  const [city] = useCity();
  // Prices are extra here: the calculator works without them.
  const { data } = useAsync(() => api.materials(city), city);
  const result = calculateWith(c, Object.fromEntries(c.fields.map((f) => [f.key, toNumber(texts[f.key] ?? '')])));
  const wrong = 'error' in result ? result : null;
  const hidden = c.fields.filter((f) => f.more);
  const open = more || hidden.some((f) => f.key === wrong?.key);
  return (
    <Page title={c.name} about={c.about}>
      <div className="card stack">
        <div className="fields">
          {c.fields
            .filter((f) => open || !f.more)
            .map((f) => (
              <label key={f.key} className="field">
                {f.label}
                <span className="unit">
                  <input
                    inputMode="decimal"
                    autoComplete="off"
                    value={texts[f.key] ?? ''}
                    aria-invalid={wrong?.key === f.key}
                    onChange={(e) => {
                      if (f.more) setMore(true);
                      setTexts({ ...texts, [f.key]: e.target.value });
                    }}
                  />
                  <span aria-hidden="true">{f.unit}</span>
                </span>
              </label>
            ))}
        </div>
        {hidden.length > 0 && !open && (
          <button type="button" className="link" onClick={() => setMore(true)}>
            <span className="muted">{hidden.map((f) => `${f.label} ${texts[f.key]} ${f.unit}`).join(', ')}</span>
            O‘zgartirish
          </button>
        )}
      </div>
      <section className="group" aria-live="polite">
        <h2>Natija</h2>
        {wrong ? (
          <p className="error">{wrong.error}</p>
        ) : (
          <div className="card stack">
            {'lines' in result && result.lines.map((l) => <Result key={l.label} line={l} data={data} />)}
          </div>
        )}
        <p className="muted">{c.note}</p>
      </section>
    </Page>
  );
}

function Result({ line, data }: { line: CalcLine; data: MaterialsData | null }) {
  const navigate = useNavigate();
  const material = data?.materials.find((m) => m.id === line.materialId);
  const offer = material && data ? offersFor(data, material.id)[0] : undefined;
  const packs = material ? packsNeeded(line.value, material.packSize) : 0;
  return (
    <div>
      <div className="result">
        <span>{line.label}</span>
        <b>
          {formatNumber(line.value, line.digits ?? 0)} {line.unit}
        </b>
      </div>
      {material && (
        <button type="button" className="link wide" onClick={() => navigate(`/materials/${material.id}`)}>
          <span className="muted">
            {material.packSize !== 1 && `${formatNumber(packs)} × ${material.packName}. `}
            {offer ? `${formatSom(packs * offer.price)} dan` : 'Narxi topilmagan'}
          </span>
          Do‘konlar
        </button>
      )}
    </div>
  );
}
