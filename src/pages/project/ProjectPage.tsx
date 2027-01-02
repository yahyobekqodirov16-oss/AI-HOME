import { Boxes, CalendarDays, HardHat, Images, LifeBuoy, Package, Ruler, ShoppingCart, Store, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LEVELS, LEVEL_NAMES, styleById } from '../../../shared/domain.js';
import { missingNames, totalName } from '../../../shared/estimate.js';
import { formatNumber, formatShort } from '../../../shared/format.js';
import { api, errorText } from '../../api/client.js';
import { Button } from '../../components/Button.js';
import { RoomDrawing } from '../../components/RoomDrawing.js';
import { Lazy3D } from '../../components/Lazy3D.js';
import { Chevron, Group, NavRow, Notice, Page, Problem, Segments } from '../../components/ui.js';
import { useSession } from '../../lib/session.js';
import { openPdf } from '../../lib/pdf.js';
import { openChat } from '../../lib/web.js';
import { useProject } from './data.js';

export function ProjectPage() {
  const navigate = useNavigate();
  const { project, level, pickLevel, saveLevel, saveInput, readOnly } = useProject();
  const [pdf, setPdf] = useState<'idle' | 'busy' | 'sent'>('idle');
  const [view, setView] = useState<'plan' | '3d'>('plan');
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [updating, setUpdating] = useState(false);
  const { id, input, result, aiDesign } = project;
  const estimate = result.levels[level];
  const missing = missingNames(estimate);
  const national = estimate.lines.some((l) => l.offers.some((o) => o.national));

  const { config } = useSession();
  async function sendPdf() {
    if (pdf === 'busy') return;
    setPdf('busy');
    setProblem(null);
    try {
      await saveLevel();
      // The catalog is complete without the picture, for phones that cannot draw in 3D.
      const picture = await import('../../three/picture.js')
        .then((m) => m.roomPicture(input, level, estimate.lines))
        .catch(() => undefined);
      await api.sendPdf(id, picture);
      setPdf('sent');
    } catch (e) {
      setProblem(errorText(e));
      setPdf('idle');
    }
  }
  async function openHere() {
    try {
      await saveLevel();
      openPdf({ kind: 'hammom', name: 'Hammom katalogi', id });
    } catch (e) {
      setProblem(errorText(e));
    }
  }
  async function update() {
    setUpdating(true);
    setProblem(null);
    try {
      await saveInput({ ...input, level });
      setPdf('idle');
    } catch (e) {
      setProblem(errorText(e));
    } finally {
      setUpdating(false);
    }
  }
  async function remove() {
    try {
      await api.deleteProject(id);
      navigate('/catalogs', { replace: true });
    } catch (e) {
      setProblem(errorText(e));
    }
  }

  return (
    <Page
      action={
        !readOnly && (
          <>
            <Problem text={problem} />
            {pdf === 'sent' && (
              <p className="saved centered" role="status">
                PDF katalog botga yuborildi
              </p>
            )}
            {pdf === 'sent' ? (
              <Button mode="text" onClick={() => openChat(config.botUsername)}>
                Botni ochish
              </Button>
            ) : (
              <Button mode="text" loading={pdf === 'busy'} onClick={sendPdf}>
                Botga yuborish
              </Button>
            )}
            <Button onClick={openHere}>PDF ni ochish</Button>
          </>
        )
      }
    >
      {project.outdated && !readOnly && (
        <div className="card stack">
          <Notice title="Narxlar o‘zgargan">Bu katalog eski narx bilan hisoblangan.</Notice>
          <Button mode="soft" loading={updating} onClick={update}>
            Yangi narx bilan hisoblash
          </Button>
        </div>
      )}
      <div className="card stack">
        <div>
          <p className="muted">{totalName(estimate)}</p>
          <h1 className="total">{formatShort(estimate.total)}</h1>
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
        {estimate.missingPrices > 0 && (
          <button type="button" className="notice warn" onClick={() => navigate('materials?narxsiz')}>
            <TriangleAlert size={20} aria-hidden="true" />
            <div>
              <b>Haqiqiy jami bundan baland bo‘ladi</b>
              <p>
                Narxi topilmagan: {missing.slice(0, 3).join(', ')}
                {missing.length > 3 && ` va yana ${missing.length - 3} ta`}
              </p>
            </div>
            <Chevron />
          </button>
        )}
        {result.isDemo ? (
          <Notice title="Narxlar namuna">Narx va do‘konlar o‘ylab topilgan. Shu hisob bo‘yicha xarid qilmang.</Notice>
        ) : (
          result.labourIsDemo && <Notice title="Ish haqi namuna">Haqiqiy narxini ustadan so‘rang.</Notice>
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
        {view === '3d' ? <Lazy3D input={input} level={level} lines={estimate.lines} /> : <RoomDrawing input={input} />}
        {result.warnings.map((w) => (
          <p key={w} className="error">
            {w}
          </p>
        ))}
        {!readOnly && (
          <Button mode="soft" onClick={() => navigate('studio')}>
            <Boxes size={20} aria-hidden="true" />
            3D ustaxonada o‘zgartirish
          </Button>
        )}
      </div>
      <Group>
        <NavRow
          to="materials"
          icon={<Package size={22} aria-hidden="true" />}
          title="Materiallar"
          about={`${estimate.lines.length} ta${national ? ', ko‘pi Toshkent narxi' : ''}`}
          value={formatShort(estimate.materials)}
        />
        <NavRow
          to="labour"
          icon={<HardHat size={22} aria-hidden="true" />}
          title="Ish haqi"
          about={`${result.labourLines.length} xil ish`}
          value={formatShort(estimate.labour)}
        />
        {result.localShops && result.localShops.length > 0 && (
          <NavRow
            to="shops"
            icon={<Store size={22} aria-hidden="true" />}
            title="Yaqin do‘konlar"
            about={input.city}
            value={`${result.localShops.length} ta`}
          />
        )}
        <NavRow
          to="buying"
          icon={<ShoppingCart size={22} aria-hidden="true" />}
          title="Xarid tartibi"
          about="Nimani qachon olish kerak"
        />
        <NavRow
          to="plan"
          icon={<CalendarDays size={22} aria-hidden="true" />}
          title="Ish tartibi"
          about="Qadamlar, kunlar va asboblar"
        />
        {!readOnly && (
          <NavRow
            to="photos"
            icon={<Images size={22} aria-hidden="true" />}
            title="Hammom rasmi"
            about={project.photoCount > 0 ? `${project.photoCount} ta rasm bor` : 'Ixtiyoriy'}
          />
        )}
      </Group>
      {aiDesign && (
        <section className="group">
          <h2>{aiDesign.by === 'gemini' ? 'AI nega shuni tanladi' : 'Nega shular tanlandi'}</h2>
          <div className="card stack">
            {aiDesign.wish && <p className="muted words">Siz yozdingiz: “{aiDesign.wish}”</p>}
            <ul className="steps">
              {aiDesign.reasons.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
            <p className="muted">
              {aiDesign.by === 'gemini'
                ? 'Tanlovni AI qilgan. Miqdor va narxni dastur hisoblagan.'
                : 'Tanlov dasturning oddiy qoidalari bilan qilingan.'}
            </p>
          </div>
        </section>
      )}
      {!readOnly && (
        <>
          <Group>
            <NavRow
              to="help"
              icon={<LifeBuoy size={22} aria-hidden="true" />}
              title="Yordam so‘rash"
              about="Telefon qoldiring, o‘zimiz qo‘ng‘iroq qilamiz"
            />
          </Group>
          <Group>
            <NavRow to="edit" icon={<Ruler size={22} aria-hidden="true" />} title="O‘lcham yoki uslubni o‘zgartirish" />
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
        </>
      )}
    </Page>
  );
}
