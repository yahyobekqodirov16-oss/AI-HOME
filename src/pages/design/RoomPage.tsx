import { useMemo, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { metres } from '../../../shared/drawing.js';
import { formatNumber } from '../../../shared/format.js';
import { roomFinish, roomRows } from '../../../shared/house-lists.js';
import { lookInput, type LookInput } from '../../../shared/house-look.js';
import { CEILINGS, houseInput, makeRoom } from '../../../shared/house-maker.js';
import { Button } from '../../components/Button.js';
import { Group, NavRow, Page } from '../../components/ui.js';
import { SizeSlider } from '../../components/SizeSlider.js';
import { toMetres } from '../../lib/sizes.js';
import { Designer } from './Designer.js';

const ROOMS = { mehmonxona: ['living', 'Mehmonxona'], yotoqxona: ['bedroom', 'Yotoqxona'], oshxona: ['kitchen', 'Oshxona'], 'ish-xonasi': ['office', 'Ish xonasi'] } as const;
type Kind = keyof typeof ROOMS;
/** The furniture needs this much; smaller rooms are not drawn wrongly, they are refused. */
const LEAST = { w: 3300, d: 3700 };
const MOST = 8000;
const mm = (metre: number) => Math.round(metre * 100) * 10;
interface Saved {
  w: string;
  d: string;
  look: LookInput;
  ceiling?: number;
}
const key = (kind: Kind) => `ai-home:xona:${kind}`;
function saved(kind: Kind): Saved {
  try {
    const { w, d, look, ceiling } = JSON.parse(localStorage.getItem(key(kind)) ?? '{}') as Record<string, unknown>;
    if (typeof w === 'string' && typeof d === 'string' && mm(toMetres(w)) >= LEAST.w && mm(toMetres(d)) >= LEAST.d) return { w, d, look: lookInput.safeParse(look).data ?? {}, ceiling: houseInput.shape.ceiling.safeParse(ceiling).data };
  } catch {
    // Starts from the usual size.
  }
  return { w: '4,5', d: '4', look: {} };
}

/** One room without a house: its sizes, its look in 3D and what it needs. */
export function RoomPage() {
  const { kind = '' } = useParams();
  return kind in ROOMS ? <Room key={kind} kind={kind as Kind} /> : <Navigate to="/start/interior" replace />;
}
function Room({ kind }: { kind: Kind }) {
  const navigate = useNavigate();
  const [use, name] = ROOMS[kind];
  const [state, setState] = useState(() => saved(kind));
  const change = (part: Partial<Saved>) => {
    const next = { ...state, ...part };
    setState(next);
    try {
      localStorage.setItem(key(kind), JSON.stringify(next));
    } catch {
      // Kept until the screen is closed.
    }
  };
  const [w, d] = [toMetres(state.w), toMetres(state.d)];
  const fits = mm(w) >= LEAST.w && mm(w) <= MOST && mm(d) >= LEAST.d && mm(d) <= MOST;
  const make = (look: LookInput) => makeRoom(use, mm(w), mm(d), look, state.ceiling);
  const house = useMemo(() => (fits ? make(state.look) : null), [fits, w, d, state.look, state.ceiling]);
  const row = house && roomRows(house)[0];
  return (
    <Page title={name}>
      {house && <Designer house={house} make={make} onLook={(look) => change({ look })} single />}
      <div className="card stack">
        <SizeSlider name="Deraza tomondan eni" value={mm(w)} range={[LEAST.w, MOST]} onChange={(v) => change({ w: metres(v, 1) })} />
        <SizeSlider name="Eshikdan derazagacha" value={mm(d)} range={[LEAST.d, MOST]} onChange={(v) => change({ d: metres(v, 1) })} />
        <SizeSlider name="Shift balandligi" value={state.ceiling ?? CEILINGS.least} range={[CEILINGS.least, CEILINGS.most]} step={CEILINGS.step} digits={2} onChange={(ceiling) => change({ ceiling })} />
      </div>
      {house && row && (
        <Group title="Pardoz uchun material" note="Eshik va deraza ayirilgan, odatiy zaxira qo‘shilgan.">
          {roomFinish(house, row).map((l) => (
            <div key={l.name} className="row">
              <span className="row-text">
                <span>{l.name}</span>
                {l.packs && <span className="muted">{l.packs}</span>}
              </span>
              <span className="value">
                {formatNumber(l.value, l.digits)} {l.unit}
              </span>
            </div>
          ))}
          <NavRow to="/materials" title="Material narxlari" />
        </Group>
      )}
      <Button mode="soft" onClick={() => navigate('/start')}>
        Butun uyni loyihalash
      </Button>
    </Page>
  );
}
