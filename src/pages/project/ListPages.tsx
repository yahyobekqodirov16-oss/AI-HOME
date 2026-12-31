import { Button } from '../../components/Button.js';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { EstimateLine, Offer, Range } from '../../../shared/domain.js';
import { seasonAdvice } from '../../../shared/advice.js';
import { isOfferStale, isStale } from '../../../shared/estimate.js';
import { formatDate, formatNumber, formatRange, formatShort, formatSom } from '../../../shared/format.js';
import {
  TOOLS_NEEDED,
  TOOLS_NOTE,
  buyingOrder,
  masterChecks,
  totalDays,
  workDays,
  workOrder,
} from '../../../shared/work-plan.js';
import { api, errorText } from '../../api/client.js';
import { Chevron, Group, Notice, Page, Problem, Segments } from '../../components/ui.js';
import { useSession } from '../../lib/session.js';
import { openChat } from '../../lib/web.js';
import { useProject } from './data.js';

export const telLink = (phone: string): string => `tel:${phone.replace(/[^+\d]/g, '')}`;

export function OfferRow({ offer: o }: { offer: Offer }) {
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
        <Chevron />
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
  const [search, setSearch] = useSearchParams();
  const unpriced = estimate.lines.filter((l) => !l.cost);
  const only = search.has('narxsiz') && unpriced.length > 0;
  return (
    <Page
      title="Materiallar"
      about={`${estimate.missingPrices > 0 ? 'Narxi topilganlari' : 'Jami'} ${formatRange(estimate.materials)}`}
    >
      {unpriced.length > 0 && (
        <Segments
          label="Qaysi materiallar"
          options={[
            ['all', `Hammasi, ${estimate.lines.length}`],
            ['none', `Narxi yo‘q, ${unpriced.length}`],
          ]}
          value={only ? 'none' : 'all'}
          onChange={(v) => setSearch(v === 'none' ? { narxsiz: '' } : {}, { replace: true })}
        />
      )}
      {only && <Notice>Bular jamiga kirmagan. Narxini do‘kondan so‘rang.</Notice>}
      {project.result.isDemo && <Notice>Narx va do‘konlar namuna, haqiqiy emas.</Notice>}
      <Group note={national ? 'Ko‘p narxlar Toshkentdagi sotuvchilarniki, yetkazib berish kirmagan.' : ''}>
        {(only ? unpriced : estimate.lines).map((line) => (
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
      {result.labourIsDemo && <Notice>Bu raqamlar namuna, hali ustalardan olinmagan. Narxini ustadan so‘rang.</Notice>}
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

const dayText = (d: Range) => (d.min === d.max ? `${d.min} kun` : `${d.min}–${d.max} kun`);

/** What to buy first, with the reason. */
export function BuyingPage() {
  const { project, level } = useProject();
  return (
    <Page title="Xarid tartibi" about="Nimani qachon sotib olish kerak">
      {buyingOrder(project.result.levels[level].lines).map((step) => (
        <Group key={step.title} title={step.title} note={step.why}>
          {step.lines.map((l) => (
            <div key={l.materialId} className="row">
              <span className="row-text">
                <span>{l.name}</span>
                <span className="muted">
                  {l.packs} × {l.packName}
                </span>
              </span>
              <span className="muted value">{l.cost ? formatShort(l.cost) : 'narxi yo‘q'}</span>
            </div>
          ))}
        </Group>
      ))}
    </Page>
  );
}

export function PlanPage() {
  const { input, result } = useProject().project;
  const stages = workDays(result.measures);
  const list = (items: string[]) => items.map((x) => <li key={x}>{x}</li>);
  return (
    <Page title="Ish tartibi" about={`Taxminan ${dayText(totalDays(stages))}`}>
      <div className="card">
        <ol className="steps">{list(workOrder(input))}</ol>
      </div>
      <Group title="Ish kunlari" note="Bitta usta va yordamchi uchun taxmin. Aniq muddatni usta aytadi.">
        {stages.map((x) => (
          <div key={x.name} className="row">
            <span className="row-text">{x.name}</span>
            <span className="value">{dayText(x.days)}</span>
          </div>
        ))}
      </Group>
      <section className="group">
        <h2>Kerakli asboblar</h2>
        <div className="card">
          <ul className="steps">{list(TOOLS_NEEDED)}</ul>
        </div>
        <p className="muted">{TOOLS_NOTE}</p>
      </section>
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
      openChat(config.botUsername);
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
          <Button onClick={toBot}>Botga qaytib rasm yuborish</Button>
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
