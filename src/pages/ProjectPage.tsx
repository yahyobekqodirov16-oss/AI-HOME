import { Button, List, Placeholder, Section, Spinner } from '@telegram-apps/telegram-ui';
import { Component, lazy, Suspense, useState, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { LEVELS, LEVEL_NAMES, styleById, type EstimateLine, type Level } from '../../shared/domain.js';
import { formatDate, formatNumber, formatRange, formatSom } from '../../shared/format.js';
import { isOfferStale, isStale, totalName } from '../../shared/estimate.js';
import { seasonAdvice } from '../../shared/advice.js';
import { masterChecks, workOrder } from '../../shared/work-plan.js';
import { api, errorText } from '../api/client.js';
import { LeadForm } from '../components/LeadForm.js';
import { RoomDrawing } from '../components/RoomDrawing.js';
import { useAsync } from '../hooks/useAsync.js';
import { useSession } from '../lib/session.js';
import { webApp } from '../lib/telegram.js';

const Room3D = lazy(() => import('../components/Room3D.js'));

/** The 3D part is a separate download, so a lost connection must not break the page. */
class LoadGuard extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? (
      <p className="error">3D ko‘rinish yuklanmadi. Internetni tekshirib, ilovani qayta oching.</p>
    ) : (
      this.props.children
    );
  }
}

function MaterialLine({ line }: { line: EstimateLine }) {
  return (
    <div className="line">
      <div className="line-top">
        <span>{line.name}</span>
        <span>
          {line.packs} × {line.packName}
        </span>
      </div>
      <div className="line-top muted">
        <span>
          {formatNumber(line.quantity, 1)} {line.unit} kerak
        </span>
        <span>{line.cost ? formatRange(line.cost) : 'narx yo‘q'}</span>
      </div>
      {line.offers.length > 0 && (
        <details>
          <summary>Do‘konlardagi narx</summary>
          {line.offers.map((o) => (
            <div key={o.shopId} className="offer">
              <span>
                {o.shopName}
                {o.national && <span className="muted">, {o.shopCity} narxi</span>}
                <br />
                {o.product && (
                  <span className="muted">
                    {o.product}
                    <br />
                  </span>
                )}
                {o.note && (
                  <span className="stale">
                    Diqqat: {o.note}
                    <br />
                  </span>
                )}
                {o.isDemo || !o.shopPhone ? (
                  <span className="muted">{o.shopPhone || 'telefoni topilmadi'}</span>
                ) : (
                  <a href={`tel:${o.shopPhone.replace(/[^+\d]/g, '')}`}>{o.shopPhone}</a>
                )}
                {o.sourceUrl && (
                  <>
                    <br />
                    <a href={o.sourceUrl} target="_blank" rel="noreferrer">
                      Narx manbasi
                    </a>
                  </>
                )}
              </span>
              <span style={{ textAlign: 'right' }}>
                {formatSom(o.price)}
                {o.priceFrom && ' dan'}
                <br />
                <span className={isOfferStale(o, new Date()) ? 'stale' : 'muted'}>
                  {o.undated ? 'sanasi noma’lum' : formatDate(o.updatedAt)}
                  {!o.undated && isStale(o.updatedAt, new Date()) ? ', eskirgan' : ''}
                </span>
              </span>
            </div>
          ))}
        </details>
      )}
    </div>
  );
}

export function ProjectPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { config } = useSession();
  const { data: project, error, reload } = useAsync(() => api.project(id), id);
  const [picked, setPicked] = useState<Level | null>(null);
  const [pdf, setPdf] = useState<'idle' | 'busy' | 'sent'>('idle');
  const [view3d, setView3d] = useState(false);
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  if (error) return <Placeholder description={error} action={<Button onClick={reload}>Qayta urinish</Button>} />;
  if (!project)
    return (
      <div className="center">
        <Spinner size="l" />
      </div>
    );

  const { input, result, aiNotes } = project;
  const level = picked ?? input.level;
  const estimate = result.levels[level];

  async function sendPdf() {
    setPdf('busy');
    setProblem(null);
    try {
      await api.sendPdf(id);
      setPdf('sent');
    } catch (e) {
      setProblem(errorText(e));
      setPdf('idle');
    }
  }
  async function remove() {
    try {
      await api.deleteProject(id);
      navigate('/', { replace: true });
    } catch (e) {
      setProblem(errorText(e));
    }
  }

  return (
    <List className="page">
      {result.isDemo && (
        <div className="demo">
          <b>Namuna.</b> Narxlar, do‘konlar va telefonlar o‘ylab topilgan. Shu hisob bo‘yicha xarid qilmang.
        </div>
      )}
      {!result.isDemo && result.labourIsDemo && (
        <div className="demo">
          <b>Ish haqi namuna.</b> Bu raqamlar hali haqiqiy ustalardan olinmagan, ustadan so‘rang.
        </div>
      )}
      <Section header={`${styleById(input.style).name}, ${input.city}`}>
        <div className="block stack">
          <div className="choices">
            <button type="button" className="choice" aria-pressed={!view3d} onClick={() => setView3d(false)}>
              Chizma
            </button>
            <button type="button" className="choice" aria-pressed={view3d} onClick={() => setView3d(true)}>
              3D ko‘rinish
            </button>
          </div>
          {view3d ? (
            <LoadGuard>
              <Suspense
                fallback={
                  <div className="room3d loading">
                    <Spinner size="m" />
                  </div>
                }
              >
                <Room3D input={input} level={level} lines={estimate.lines} />
              </Suspense>
            </LoadGuard>
          ) : (
            <RoomDrawing input={input} />
          )}
          <div className="muted">
            Pol {formatNumber(result.measures.floorArea, 2)} m², devor {formatNumber(result.measures.wallArea, 2)} m², balandlik{' '}
            {formatNumber(input.height, 2)} m. Jihozlar joyi taxminiy.
          </div>
          {result.warnings.map((w) => (
            <p key={w} className="error">
              {w}
            </p>
          ))}
        </div>
      </Section>
      <Section header="Taxminiy smeta">
        <div className="block stack">
          <div className="choices">
            {LEVELS.map((l) => (
              <button key={l} type="button" className="choice" aria-pressed={l === level} onClick={() => setPicked(l)}>
                {LEVEL_NAMES[l]}
              </button>
            ))}
          </div>
          {estimate.missingPrices > 0 && <div>{totalName(estimate)}</div>}
          <div className="total">{formatRange(estimate.total)}</div>
          {estimate.lines.some((l) => l.offers.some((o) => o.national)) && (
            <div className="muted">Ko‘p narxlar Toshkentdagi sotuvchilarniki, yetkazib berish kirmagan.</div>
          )}
          <div className="muted">
            Materiallar {formatRange(estimate.materials)}
            <br />
            Ish haqi {formatRange(estimate.labour)}
            {estimate.missingPrices > 0 && (
              <>
                <br />
                {estimate.missingPrices} ta material narxi yo‘q va jamiga kirmagan.
              </>
            )}
          </div>
          <Button size="l" stretched loading={pdf === 'busy'} disabled={pdf === 'sent'} onClick={sendPdf}>
            {pdf === 'sent' ? 'PDF chatga yuborildi' : 'PDF ni chatga yuborish'}
          </Button>
          {level !== input.level && (
            <div className="muted">
              PDF {LEVEL_NAMES[input.level].toLowerCase()} daraja uchun tayyorlanadi. Boshqasi kerak bo‘lsa, ma’lumotlarni
              o‘zgartiring.
            </div>
          )}
          {problem && (
            <p className="error" role="alert">
              {problem}
            </p>
          )}
        </div>
      </Section>
      <Section header="Yordam kerakmi?">
        <LeadForm projectId={id} />
      </Section>
      <Section header={`Materiallar, ${estimate.lines.length} ta`}>
        <div>
          {estimate.lines.map((line) => (
            <MaterialLine key={line.materialId} line={line} />
          ))}
        </div>
      </Section>
      {result.localShops && result.localShops.length > 0 && (
        <Section header={`${input.city}dagi do‘konlar`} footer="Narxini internetda e’lon qilmagan, telefon qilib so‘rang.">
          <div>
            {result.localShops.map((x) => (
              <div key={x.name} className="line shop">
                <span>
                  {x.name}
                  <br />
                  <span className="muted">{[x.sells, x.address].filter(Boolean).join(', ')}</span>
                </span>
                {x.phone && <a href={`tel:${x.phone.replace(/[^+\d]/g, '')}`}>{x.phone}</a>}
              </div>
            ))}
          </div>
        </Section>
      )}
      <Section header="Ish haqi">
        <div>
          {result.labourLines.map((l) => (
            <div key={l.id} className="line">
              <div className="line-top">
                <span>{l.name}</span>
                <span>
                  {formatNumber(l.quantity, 1)} {l.unit}
                </span>
              </div>
              <div className="muted">{formatRange(l.cost)}</div>
            </div>
          ))}
        </div>
      </Section>
      <Section header="Ish tartibi">
        <ol className="steps">
          {workOrder(input).map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ol>
      </Section>
      <Section header="Usta albatta tekshirsin">
        <ul className="steps">
          {masterChecks(input).map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      </Section>
      <Section header="Fasl va hududga oid maslahat">
        <ul className="steps">
          {seasonAdvice(input.city, new Date()).map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      </Section>
      <Section header="Hammom rasmi">
        <div className="block stack">
          {aiNotes ? (
            <>
              <div>{aiNotes.summary}</div>
              <ul className="steps" style={{ padding: '0 0 0 20px' }}>
                {aiNotes.observations.map((x) => (
                  <li key={x}>{x}</li>
                ))}
                {aiNotes.askMaster.map((x) => (
                  <li key={x}>Usta tekshirsin: {x}</li>
                ))}
              </ul>
              <div className="muted">Buni sun’iy intellekt yozgan, xato bo‘lishi mumkin.</div>
            </>
          ) : (
            <div className="muted">
              Botga 1–3 ta rasm yuboring, ular eng oxirgi katalogingizga biriktiriladi
              {config.aiEnabled ? ' va xohlasangiz sun’iy intellekt qisqa izoh yozadi' : ''}. Bu majburiy emas.
              {project.photoCount > 0 && ` Hozir ${project.photoCount} ta rasm bor.`}
            </div>
          )}
          <Button mode="bezeled" stretched onClick={() => webApp()?.close()}>
            Botga qaytish
          </Button>
        </div>
      </Section>
      <div className="block stack">
        <Button mode="bezeled" size="l" stretched onClick={() => navigate(`/projects/${id}/edit`)}>
          Ma’lumotlarni o‘zgartirish
        </Button>
        {asking ? (
          <div className="choices">
            <button type="button" className="choice" onClick={() => setAsking(false)}>
              Bekor qilish
            </button>
            <button type="button" className="choice stale" onClick={remove}>
              Ha, o‘chirilsin
            </button>
          </div>
        ) : (
          <Button mode="plain" size="l" stretched onClick={() => setAsking(true)}>
            Katalogni o‘chirish
          </Button>
        )}
      </div>
    </List>
  );
}
