import { Bath } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { bathOf, isBath, type HouseRoom } from '../../shared/house-plan.js';
import { formatNumber } from '../../shared/format.js';
import { Button } from '../components/Button.js';
import { Chevron, Empty, Failed, Group, Loading, Notice, Page } from '../components/ui.js';
import { useSession } from '../lib/session.js';
import { emptyDraft, saveDraft, savedDraft, sizeText } from '../lib/sizes.js';
import { webApp } from '../lib/telegram.js';

/** Set by the editor itself: vendor/floorcery/src/aihome.ts. It has the same address, so it can be called directly. */
interface HousePlan {
  rooms(): Promise<HouseRoom[]>;
  save(): Promise<boolean>;
}
const WAIT = 30_000;

/** The whole house: walls, doors, furniture and 3D in the open source editor Floorcery. A drawn bathroom becomes a catalog. */
export function HousePlanPage() {
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const { config } = useSession();
  const frame = useRef<HTMLIFrameElement>(null);
  const [round, setRound] = useState(0);
  const [state, setState] = useState<'wait' | 'ready' | 'failed'>('wait');
  const [rooms, setRooms] = useState<HouseRoom[] | null>(null);
  /** The editor shows its list of ready plans, which has a main button of its own. */
  const [picking, setPicking] = useState(false);
  const choosing = search.get('step') === '2' && rooms !== null;

  const plan = () => (frame.current?.contentWindow as { aiHomePlan?: HousePlan } | null | undefined)?.aiHomePlan;
  useEffect(() => {
    setState('wait');
    const began = Date.now();
    const timer = setInterval(() => {
      if (plan()) setState('ready');
      else if (Date.now() - began < WAIT) return;
      else setState('failed');
      clearInterval(timer);
    }, 200);
    return () => clearInterval(timer);
  }, [round]);
  useEffect(() => {
    const change = (event: Event) => setPicking((event as CustomEvent<boolean>).detail);
    window.addEventListener('ai-home:choosing-plan', change);
    return () => window.removeEventListener('ai-home:choosing-plan', change);
  }, []);
  useEffect(() => {
    // Dragging a wall down must not close the app.
    webApp()?.disableVerticalSwipes?.();
    return () => {
      webApp()?.enableVerticalSwipes?.();
    };
  }, []);

  async function choose() {
    const editor = plan();
    if (!editor) return;
    try {
      await editor.save();
      setRooms(await editor.rooms());
      navigate('/tools/plan?step=2');
    } catch {
      setState('failed');
    }
  }
  function start(room: HouseRoom) {
    const { length, width, height, doorWidth, doorHeight, wet, layout, doorAt } = bathOf(room);
    const names = config.cities.map((c) => c.name);
    const { layout: _l, doorAt: _d, ...draft } = savedDraft(emptyDraft(config.cities), names);
    saveDraft({
      ...draft,
      wet,
      length: sizeText(length),
      width: sizeText(width),
      height: sizeText(height),
      ...(doorWidth && { doorWidth: sizeText(doorWidth) }),
      ...(doorHeight && { doorHeight: sizeText(doorHeight) }),
      ...(layout && { layout }),
      ...(doorAt !== undefined && { doorAt }),
    });
    navigate('/new');
  }

  if (state === 'failed')
    return <Failed text="Uy rejasi ochilmadi. Internetni tekshirib, qayta urinib ko‘ring." onRetry={() => setRound(round + 1)} />;
  const baths = rooms?.filter(isBath) ?? [];
  const others = rooms?.filter((r) => !isBath(r)) ?? [];
  const row = (room: HouseRoom) => {
    const { length, width, rectangular } = bathOf(room);
    return (
      <button key={room.id} type="button" className="row nav" onClick={() => start(room)}>
        <span className="row-text">
          <span>{room.name}</span>
          <span className="muted">
            {formatNumber(length, 2)} × {formatNumber(width, 2)} m
            {!rectangular && ', to‘g‘ri to‘rtburchak emas: eng katta tomonlari olinadi'}
          </span>
        </span>
        <Chevron />
      </button>
    );
  };
  return (
    <>
      {/* Hidden, not removed: the drawing stays open behind the list of rooms. */}
      <div className="house" hidden={choosing}>
        {state === 'wait' && <Loading />}
        <iframe
          key={round}
          ref={frame}
          src="/uy-rejasi/index.html"
          title="Uy rejasi va 3D"
          style={{ visibility: state === 'ready' ? 'visible' : 'hidden' }}
        />
        {!picking && (
          <div className="action">
            <Button disabled={state !== 'ready'} onClick={choose}>
              Rejadagi hammomga katalog tuzish
            </Button>
          </div>
        )}
      </div>
      {choosing && (
        <Page title="Qaysi xona hammom?" about="O‘lchami, eshigi va jihozlar joyi katalogga o‘tadi. Keyin o‘zgartirsa bo‘ladi.">
          {baths.length > 0 && <Group title="Hammom va hojatxona">{baths.map(row)}</Group>}
          {rooms.length === 0 && (
            <Empty icon={<Bath size={28} aria-hidden="true" />} title="Rejada xona yo‘q">
              Orqaga qaytib, xona devorlarini chizing.
            </Empty>
          )}
          {baths.length === 0 && rooms.length > 0 && (
            <Notice kind="info">Rejada hammom topilmadi. Uni pastdagi xonalardan tanlang.</Notice>
          )}
          {others.length > 0 && <Group title="Boshqa xonalar">{others.map(row)}</Group>}
        </Page>
      )}
    </>
  );
}
