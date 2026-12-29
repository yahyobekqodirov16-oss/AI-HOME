import { Button } from '@telegram-apps/telegram-ui';
import { useState } from 'react';
import type { EstimateLine, Offer } from '../../../shared/domain.js';
import { seasonAdvice } from '../../../shared/advice.js';
import { isOfferStale, isStale } from '../../../shared/estimate.js';
import { formatDate, formatNumber, formatRange, formatSom } from '../../../shared/format.js';
import { masterChecks, workOrder } from '../../../shared/work-plan.js';
import { api, errorText } from '../../api/client.js';
import { Group, Page, Problem } from '../../components/ui.js';
import { useSession } from '../../lib/session.js';
import { webApp } from '../../lib/telegram.js';
import { useProject } from './data.js';

const telLink = (phone: string): string => `tel:${phone.replace(/[^+\d]/g, '')}`;

function OfferRow({ offer: o }: { offer: Offer }) {
  const now = new Date();
  return (
    <div className="offer">
      <div className="between">
        <span>
          {o.shopName}
          {o.national && <span className="muted">, {o.shopCity}</span>}
        </span>
        <span className="number">
          {formatSom(o.price)}
          {o.priceFrom && ' dan'}
        </span>
      </div>
      {o.product && <div className="muted">{o.product}</div>}
      {o.note && <div className="error">Diqqat: {o.note}</div>}
      <div className="between muted">
        <span>
          {o.isDemo || !o.shopPhone ? o.shopPhone || 'telefoni topilmadi' : <a href={telLink(o.shopPhone)}>{o.shopPhone}</a>}
          {o.sourceUrl && (
            <>
              {', '}
              <a href={o.sourceUrl} target="_blank" rel="noreferrer">
                manba
              </a>
            </>
          )}
        </span>
        <span className={isOfferStale(o, now) ? 'bad' : ''}>
          {o.undated ? 'sanasi noma’lum' : formatDate(o.updatedAt)}
          {!o.undated && isStale(o.updatedAt, now) ? ', eskirgan' : ''}
        </span>
      </div>
    </div>
  );
}

function MaterialRow({ line }: { line: EstimateLine }) {
  const text = (
    <>
      <span className="row-text">
        <span>{line.name}</span>
        <span className="muted">
          {line.packs} × {line.packName}
        </span>
        <span className={line.cost ? 'number' : 'muted'}>{line.cost ? formatRange(line.cost) : 'Narxi topilmadi'}</span>
      </span>
    </>
  );
  if (line.offers.length === 0) return <div className="row">{text}</div>;
  return (
    <details>
      <summary className="row">
        {text}
        <span className="muted value">{line.offers.length} do‘kon</span>
        <svg className="chevron" viewBox="0 0 8 14" aria-hidden="true">
          <path d="m1 1 6 6-6 6" />
        </svg>
      </summary>
      <div className="offers">
        <p className="muted">
          Kerak: {formatNumber(line.quantity, 1)} {line.unit}. Narx bitta qadoq uchun.
        </p>
        {line.offers.map((o) => (
          <OfferRow key={o.shopId} offer={o} />
        ))}
      </div>
    </details>
  );
}

export function MaterialsPage() {
  const { project, level } = useProject();
  const estimate = project.result.levels[level];
  const national = estimate.lines.some((l) => l.offers.some((o) => o.national));
  return (
    <Page title="Materiallar" about={`Jami ${formatRange(estimate.materials)}`}>
      {project.result.isDemo && <p className="notice">Narx va do‘konlar namuna, haqiqiy emas.</p>}
      <Group note={national ? 'Ko‘p narxlar Toshkentdagi sotuvchilarniki, yetkazib berish kirmagan.' : ''}>
        {estimate.lines.map((line) => (
          <MaterialRow key={line.materialId} line={line} />
        ))}
      </Group>
    </Page>
  );
}

export function LabourLinesPage() {
  const { project, level } = useProject();
  const { result } = project;
  return (
    <Page title="Ish haqi" about={`Jami ${formatRange(result.levels[level].labour)}`}>
      {result.labourIsDemo && <p className="notice">Bu raqamlar namuna, hali ustalardan olinmagan. Narxini ustadan so‘rang.</p>}
      <Group>
        {result.labourLines.map((l) => (
          <div key={l.id} className="row">
            <span className="row-text">
              <span>{l.name}</span>
              <span className="muted">
                {formatNumber(l.quantity, 1)} {l.unit}
              </span>
              <span className="number">{formatRange(l.cost)}</span>
            </span>
          </div>
        ))}
      </Group>
    </Page>
  );
}

export function ShopContactsPage() {
  const { project } = useProject();
  return (
    <Page title="Yaqin do‘konlar" about="Narxini internetda e’lon qilmagan, telefon qilib so‘rang.">
      <Group>
        {(project.result.localShops ?? []).map((x) => (
          <div key={x.name} className="row">
            <span className="row-text">
              <span>{x.name}</span>
              <span className="muted">{[x.sells, x.address].filter(Boolean).join(', ')}</span>
              {x.phone && <a href={telLink(x.phone)}>{x.phone}</a>}
            </span>
          </div>
        ))}
      </Group>
    </Page>
  );
}

export function PlanPage() {
  const { input } = useProject().project;
  const list = (items: string[]) => items.map((x) => <li key={x}>{x}</li>);
  return (
    <Page title="Ish tartibi">
      <div className="card">
        <ol className="steps">{list(workOrder(input))}</ol>
      </div>
      <section className="group">
        <h2>Usta albatta tekshirsin</h2>
        <div className="card">
          <ul className="steps">{list(masterChecks(input))}</ul>
        </div>
      </section>
      <section className="group">
        <h2>Hozirgi fasl uchun maslahat</h2>
        <div className="card">
          <ul className="steps">{list(seasonAdvice(input.city, new Date()))}</ul>
        </div>
      </section>
    </Page>
  );
}

export function PhotosPage() {
  const { config } = useSession();
  const { id, aiNotes, photoCount } = useProject().project;
  const [error, setError] = useState<string | null>(null);
  async function toBot() {
    try {
      // The bot puts the next photos into the catalog chosen here.
      await api.choosePhotoProject(id);
      webApp()?.close();
    } catch (e) {
      setError(errorText(e));
    }
  }
  return (
    <Page
      title="Hammom rasmi"
      about={photoCount > 0 ? `${photoCount} ta rasm biriktirilgan` : 'Majburiy emas'}
      action={
        <>
          <Problem text={error} />
          <Button size="l" stretched onClick={toBot}>
            Botga qaytib rasm yuborish
          </Button>
        </>
      }
    >
      {aiNotes ? (
        <div className="card stack">
          <p>{aiNotes.summary}</p>
          <ul className="steps">
            {aiNotes.observations.map((x) => (
              <li key={x}>{x}</li>
            ))}
            {aiNotes.askMaster.map((x) => (
              <li key={x}>Usta tekshirsin: {x}</li>
            ))}
          </ul>
          <p className="muted">Buni sun’iy intellekt yozgan, xato bo‘lishi mumkin.</p>
        </div>
      ) : (
        <div className="card">
          <p>
            Pastdagi tugmani bosing va botga 1–3 ta rasm yuboring. Ular shu katalogga biriktiriladi.
            {config.aiEnabled && ' Xohlasangiz, sun’iy intellekt qisqa izoh yozadi.'}
          </p>
        </div>
      )}
    </Page>
  );
}
