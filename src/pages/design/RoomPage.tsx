import { useMemo, useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { metres } from '../../../shared/drawing.js';
import { formatNumber } from '../../../shared/format.js';
import { roomFinish, roomRows } from '../../../shared/house-lists.js';
import { lookInput, type LookInput } from '../../../shared/house-look.js';
import { CEILINGS, houseInput, makeRoom } from '../../../shared/house-maker.js';
import { Group, NavRow, Page } from '../../components/ui.js';
import { SizeSlider } from '../../components/SizeSlider.js';
import { ROOM_NAMES, roomKey, type RoomKind } from '../../lib/projects.js';
import { toMetres } from '../../lib/sizes.js';
import { Designer } from './Designer.js';

const ROOMS = { mehmonxona: 'living', yotoqxona: 'bedroom', oshxona: 'kitchen', 'ish-xonasi': 'office' } as const satisfies Record<RoomKind, string>;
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
function saved(kind: RoomKind): Saved {
  try {
    const { w, d, look, ceiling } = JSON.parse(localStorage.getItem(roomKey(kind)) ?? '{}') as Record<string, unknown>;
    if (typeof w === 'string' && typeof d === 'string' && mm(toMetres(w)) >= LEAST.w && mm(toMetres(d)) >= LEAST.d) return { w, d, look: lookInput.safeParse(look).data ?? {}, ceiling: houseInput.shape.ceiling.safeParse(ceiling).data };
  } catch {
    // Starts from the usual size.
  }
  return { w: '4,5', d: '4', look: {} };
}

/** One room without a house: its sizes, its look in 3D and what it needs. */
export function RoomPage() {
  const { kind = '' } = useParams();
  return kind in ROOMS ? <Room key={kind} kind={kind as RoomKind} /> : <Navigate to="/start/interior" replace />;
}
function Room({ kind }: { kind: RoomKind }) {
  const use = ROOMS[kind];
  const [state, setState] = useState(() => saved(kind));
  const change = (part: Partial<Saved>) => {
    const next = { ...state, ...part };
    setState(next);
    try {
      localStorage.setItem(roomKey(kind), JSON.stringify(next));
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
    <Page title={ROOM_NAMES[kind]}>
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
      <Group title="Keyin nima?">
        <NavRow to="/start/interior" title="Boshqa xona" about="Yotoqxona, oshxona, hammom va boshqalar" />
        <NavRow to="/start?goal=uy" title="Butun uyni loyihalash" about="Xonalar, tashqi ko‘rinish, hovli va katalog" />
      </Group>
    </Page>
  );
}
