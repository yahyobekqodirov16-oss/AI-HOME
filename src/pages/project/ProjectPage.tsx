import { Button, Spinner } from '@telegram-apps/telegram-ui';
import { Component, lazy, Suspense, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { LEVELS, LEVEL_NAMES, styleById } from '../../../shared/domain.js';
import { missingNames, totalName } from '../../../shared/estimate.js';
import { formatNumber, formatShort } from '../../../shared/format.js';
import { api, errorText } from '../../api/client.js';
import { RoomDrawing } from '../../components/RoomDrawing.js';
import { Group, NavRow, Page, Problem, Segments } from '../../components/ui.js';
import { useProject } from './data.js';

const Room3D = lazy(() => import('../../components/Room3D.js'));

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

export function ProjectPage() {
  const navigate = useNavigate();
  const { project, level, pickLevel, saveLevel } = useProject();
  const [pdf, setPdf] = useState<'idle' | 'busy' | 'sent'>('idle');
  const [view, setView] = useState<'plan' | '3d'>('plan');
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const { id, input, result } = project;
  const estimate = result.levels[level];
  const missing = missingNames(estimate);
  const national = estimate.lines.some((l) => l.offers.some((o) => o.national));

  async function sendPdf() {
    if (pdf === 'busy') return;
    setPdf('busy');
    setProblem(null);
    try {
      await saveLevel();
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
    <Page
      action={
        <>
          <Problem text={problem} />
          <Button size="l" stretched loading={pdf === 'busy'} disabled={pdf === 'sent'} onClick={sendPdf}>
            {pdf === 'sent' ? 'PDF chatga yuborildi' : 'PDF ni chatga yuborish'}
          </Button>
        </>
      }
    >
      <div className="card stack">
        <div>
          <p className="muted">{totalName(estimate)}</p>
          <h1 className="total">{formatShort(estimate.total)}</h1>
          {estimate.missingPrices > 0 && (
            <p className="muted">
              Haqiqiy jami bundan baland bo‘ladi. Narxi topilmagan: {missing.slice(0, 3).join(', ')}
              {missing.length > 3 && ` va yana ${missing.length - 3} ta`}.
            </p>
          )}
        </div>
        <Segments
          label="Smeta darajasi"
          options={LEVELS.map((l) => [l, LEVEL_NAMES[l]] as const)}
          value={level}
          onChange={(l) => {
            pickLevel(l);
            setPdf((s) => (s === 'sent' ? 'idle' : s));
          }}
        />
        {result.isDemo ? (
          <p className="notice">
            <b>Namuna.</b> Narx va do‘konlar o‘ylab topilgan. Shu hisob bo‘yicha xarid qilmang.
          </p>
        ) : (
          result.labourIsDemo && (
            <p className="notice">
              <b>Ish haqi namuna.</b> Haqiqiy narxini ustadan so‘rang.
            </p>
          )
        )}
      </div>
      <div className="card stack">
        <div className="between">
          <b>
            {formatNumber(input.length, 2)} × {formatNumber(input.width, 2)} m, {styleById(input.style).name}
          </b>
          <Segments
            label="Xona ko‘rinishi"
            options={[
              ['plan', 'Chizma'],
              ['3d', '3D'],
            ]}
            value={view}
            onChange={setView}
          />
        </div>
        {view === '3d' ? (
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
        {result.warnings.map((w) => (
          <p key={w} className="error">
            {w}
          </p>
        ))}
      </div>
      <Group>
        <NavRow
          to="materials"
          title="Materiallar"
          about={`${estimate.lines.length} ta${national ? ', ko‘pi Toshkent narxi' : ''}`}
          value={formatShort(estimate.materials)}
        />
        <NavRow
          to="labour"
          title="Ish haqi"
          about={`${result.labourLines.length} xil ish`}
          value={formatShort(estimate.labour)}
        />
        {result.localShops && result.localShops.length > 0 && (
          <NavRow to="shops" title="Yaqin do‘konlar" about={input.city} value={`${result.localShops.length} ta`} />
        )}
        <NavRow to="plan" title="Ish tartibi" about="Qadamlar va foydali maslahatlar" />
        <NavRow
          to="photos"
          title="Hammom rasmi"
          about={project.photoCount > 0 ? `${project.photoCount} ta rasm bor` : 'Ixtiyoriy'}
        />
      </Group>
      <Group>
        <NavRow to="help" title="Yordam so‘rash" about="Telefon qoldiring, o‘zimiz qo‘ng‘iroq qilamiz" />
      </Group>
      <Group>
        <NavRow to="edit" title="O‘lcham yoki uslubni o‘zgartirish" />
        {asking ? (
          <div className="row ask">
            <span>Katalog o‘chirilsinmi?</span>
            <button type="button" className="plain-button" onClick={() => setAsking(false)}>
              Yo‘q
            </button>
            <button type="button" className="plain-button bad" onClick={remove}>
              Ha
            </button>
          </div>
        ) : (
          <button type="button" className="row bad" onClick={() => setAsking(true)}>
            Katalogni o‘chirish
          </button>
        )}
      </Group>
    </Page>
  );
}
