import { useMemo, useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { metres } from '../../../shared/drawing.js';
import { formatNumber } from '../../../shared/format.js';
import { changeGap, gapRules } from '../../../shared/house-edit.js';
import { lookInput, type LookInput } from '../../../shared/house-look.js';
import { CEILINGS, ROOM_SIZE, houseInput, makeHouse, roomAnswers, type HouseInput } from '../../../shared/house-maker.js';
import { roomAmounts, roomOf } from '../../../shared/room-project.js';
import { roomSheet } from '../../../shared/stage-drawings.js';
import { SheetCard } from '../../components/SheetSvg.js';
import { SizeSlider } from '../../components/SizeSlider.js';
import { Group, NavRow, Notice } from '../../components/ui.js';
import { ROOM_NAMES, roomKey, type RoomKind } from '../../lib/projects.js';
import { toMetres } from '../../lib/sizes.js';
import { OrderPage } from '../house/CatalogPage.js';
import { Designer } from './Designer.js';

const ROOMS = { mehmonxona: 'living', yotoqxona: 'bedroom', oshxona: 'kitchen', 'ish-xonasi': 'office' } as const satisfies Record<RoomKind, string>;
const INSIDE = [
  ['Rasmlar', 'Eshikdan, derazadan va tepadan'],
  ['Mebelli reja', 'Har mebelning o‘lchami, rangi va soni'],
  ['To‘rtta devor', 'Rozetka, kalit va radiator joyi santimetrda'],
  ['Pardoz va material', 'Tanlangan ranglar va hamma miqdor'],
  ['Eshik, deraza, pol yaqindan', 'Rasm, chizma, aniq o‘lcham'],
  ['Ish tartibi', 'Nimadan keyin nima, necha kun, nimani tekshirish'],
] as const;
const mm = (metre: number) => Math.round(metre * 100) * 10;
interface Saved {
  w: string;
  d: string;
  look: LookInput;
  ceiling?: number;
  gaps?: HouseInput['gaps'];
}
const inside = (text: string, [least, most]: readonly [number, number]) => mm(toMetres(text)) >= least && mm(toMetres(text)) <= most;
function saved(kind: RoomKind): Saved {
  try {
    const { w, d, look, ceiling, gaps } = JSON.parse(localStorage.getItem(roomKey(kind)) ?? '{}') as Record<string, unknown>;
    if (typeof w === 'string' && typeof d === 'string' && inside(w, ROOM_SIZE.w) && inside(d, ROOM_SIZE.d))
      return { w, d, look: lookInput.safeParse(look).data ?? {}, ceiling: houseInput.shape.ceiling.safeParse(ceiling).data, gaps: houseInput.shape.gaps.safeParse(gaps).data };
  } catch {
    // Starts from the usual size.
  }
  return { w: '4,5', d: '4', look: {} };
}

/** One room without a house: its sizes, its look in 3D, and a catalog of its own. */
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
  const [w, d] = [mm(toMetres(state.w)), mm(toMetres(state.d))];
  const make = (look: LookInput) => makeHouse(roomAnswers({ use, w, d }, { look, ceiling: state.ceiling, gaps: state.gaps }));
  const house = useMemo(() => make(state.look), [w, d, state]);
  if (!house) return null;
  const { floor, room } = roomOf(house);
  const opening = (end: 'eshik' | 'deraza') => {
    const rules = gapRules(house, `${room.id}-${end}`);
    const set = (part: { x?: number; width?: number }) => {
      const edit = changeGap(house, `${room.id}-${end}`, part);
      if (edit) change({ gaps: edit.gaps });
    };
    if (!rules) return null;
    const { gap, at, width } = rules;
    // From the wall to the near edge of the opening: that is what one measures.
    const half = gap.width / 2;
    const name = end === 'eshik' ? 'Eshik' : 'Deraza';
    return (
      <>
        <SizeSlider name={`${name}: chap devordan`} value={Math.round(gap.x - half)} range={[Math.round(at[0] - half), Math.round(at[1] - half)]} step={50} digits={2} onChange={(v) => set({ x: v + half })} />
        {end === 'deraza' && <SizeSlider name="Deraza eni" value={gap.width} range={width} onChange={(v) => set({ width: v })} />}
      </>
    );
  };
  return (
    <OrderPage
      title={ROOM_NAMES[kind]}
      about="O‘lchamni kiriting, bezang va shu xonaning o‘z katalogini oling."
      wanted={{ house: house.input, part: 'xona' }}
      after={
        <>
          <Notice>Bu eskiz loyiha. Material va mebel olishdan oldin xonani joyida qayta o‘lchang.</Notice>
          <Group title="Keyin nima?">
            <NavRow to="/materials" title="Material narxlari" />
            <NavRow to="/start/interior" title="Boshqa xona" about="Yotoqxona, oshxona, hammom va boshqalar" />
            <NavRow to="/start?goal=uy" title="Butun uyni loyihalash" about="Xonalar, tashqi ko‘rinish, hovli va katalog" />
          </Group>
        </>
      }
    >
      <Designer house={house} make={make} onLook={(look) => change({ look })} single>
        <div className="card stack">
          <SizeSlider name="Deraza tomondan eni" value={w} range={ROOM_SIZE.w} onChange={(v) => change({ w: metres(v, 1) })} />
          <SizeSlider name="Eshikdan derazagacha" value={d} range={ROOM_SIZE.d} onChange={(v) => change({ d: metres(v, 1) })} />
          <SizeSlider name="Shift balandligi" value={state.ceiling ?? CEILINGS.least} range={[CEILINGS.least, CEILINGS.most]} step={CEILINGS.step} digits={2} onChange={(ceiling) => change({ ceiling })} />
        </div>
        <div className="card stack">
          {opening('eshik')}
          {opening('deraza')}
        </div>
      </Designer>
      <SheetCard sheet={roomSheet(floor, room)} note="Tepasi hovli, pasti ko‘cha tomon. O‘lchamlar millimetrda" />
      <Group title="Katalog ichida nima bor">
        {INSIDE.map(([name, about]) => (
          <div key={name} className="row">
            <span className="row-text">
              <span>{name}</span>
              <span className="muted">{about}</span>
            </span>
          </div>
        ))}
      </Group>
      <Group title="Kerakli material" note="Eshik va deraza ayirilgan, odatiy zaxira qo‘shilgan.">
        {roomAmounts(house).map((l) => (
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
      </Group>
    </OrderPage>
  );
}
