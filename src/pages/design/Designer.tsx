import { Check, Footprints, Minus, Plus, Rotate3d, RotateCw, Scan, Square, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { carpet } from '../../../shared/carpet.js';
import { furniture, sizeText } from '../../../shared/drawing.js';
import { DOORS, DOOR_COLORS, FIXED, FLOORS, FRAMES, GROUPS, HAS_SOFT, HAS_WOOD, PIECES, PLACES, RUGS, SOFTS, STYLES, WALLS, WOODS, choicesIn, isPiece, lookOf, modelOf, modelsOf, openingsLook, styleOf, type GroupId, type LookInput, type PieceChoice, type PieceType, type RoomChoice } from '../../../shared/house-look.js';
import { addPiece, dressPiece, keyOf, movePiece, withPiece } from '../../../shared/house-edit.js';
import { readyIn, readyOf } from '../../../shared/ready-models.js';
import type { House, HouseItem, HouseSpace } from '../../../shared/house-maker.js';
import { Inside3D } from '../../components/House3D.js';
import { SheetSvg } from '../../components/SheetSvg.js';
import { Button } from '../../components/Button.js';
import type { HouseViewer, Part, Way } from '../../lib/house-pictures.js';
import { Models, PICTURE, READY_PICTURE, type Body } from './Models.js';

type RoomTab = Exclude<keyof RoomChoice, 'pieces'> | 'add';
type HouseTab = 'style' | 'door' | 'frame';
type Tab = RoomTab | HouseTab;
const TAB: Record<Tab, string> = {
  add: 'Mebel',
  style: 'Uslub',
  door: 'Eshik',
  frame: 'Deraza',
  wall: 'Devor',
  floor: 'Pol',
  rug: 'Gilam',
  soft: 'Mato',
  wood: 'Yog‘och',
  place: 'Joylashuv',
};
const nameOf = (type: string) => (isPiece(type) ? PIECES[type].name : 'Buyum');

function Swatch({ name, on, onPick, children }: { name: string; on: boolean; onPick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="sample" aria-pressed={on} onClick={onPick}>
      <span className="sample-face">{children}</span>
      {name}
    </button>
  );
}
const Colour = ({ color, map }: { color: string; map?: string }) => <i className={map ? `grain ${map}` : undefined} style={{ backgroundColor: color }} />;
const RugFace = ({ colors }: { colors: (typeof RUGS)[number]['colors'] }) =>
  colors ? (
    <svg viewBox="-1230 -880 2460 1760" aria-hidden="true">
      {carpet(2400, 1700, colors).map((p, i) => (
        <polygon key={i} points={p.points.map((q) => q.join()).join(' ')} fill={p.color} />
      ))}
    </svg>
  ) : (
    <i className="none" />
  );
const DoorFace = ({ id, color }: { id: string; color: string }) => (
  <svg viewBox="0 0 60 72" aria-hidden="true">
    <rect x="16" y="4" width="28" height="64" fill={color} stroke="var(--muted)" />
    {id === 'panel' && [[20, 9, 27], [20, 41, 22]].map(([x, y, h]) => <rect key={y} x={x} y={y} width="20" height={h} fill="none" stroke="var(--muted)" />)}
    {id === 'oynali' && <rect x="20" y="9" width="20" height="52" fill="var(--glass)" stroke="var(--muted)" />}
    <circle cx="40" cy="38" r="1.6" fill="var(--muted)" />
  </svg>
);
/** The furniture of a room as on the plan, to see an arrangement before it is taken. */
function PlaceFace({ house, room }: { house: House; room: HouseSpace }) {
  const items = house.floors.flatMap((f) => (f.rooms.includes(room) ? f.items : [])).filter((t) => t.id.startsWith(`${room.id}-`));
  const pad = 60;
  return (
    <SheetSvg
      sheet={{
        name: 'Joylashuv',
        x: room.x - pad,
        y: room.y - pad,
        w: room.w + 2 * pad,
        h: room.d + 2 * pad,
        shapes: [
          { t: 'poly', points: [[room.x, room.y], [room.x + room.w, room.y], [room.x + room.w, room.y + room.d], [room.x, room.y + room.d]], fill: 'paper', stroke: 'ink', width: 60 },
          ...items.flatMap(furniture),
        ],
      }}
    />
  );
}

/** The house in 3D above, what can be chosen for the tapped room below; on a computer beside it, together with `children`. `make` builds the same house with another look. */
export function Designer({ house, make, onLook, single = false, children }: { house: House; make: (look: LookInput) => House | null; onLook: (look: LookInput) => void; single?: boolean; children?: ReactNode }) {
  const look = house.input.look ?? {};
  const [floor, setFloor] = useState(0);
  const [roomId, setRoomId] = useState<string | null>(single ? (house.floors[0]?.rooms[0]?.id ?? null) : null);
  const [way, setWay] = useState<Way>('orbit');
  const [wanted, setWanted] = useState<Tab>('style');
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [group, setGroup] = useState<GroupId | null>(null);
  const [kind, setKind] = useState<PieceType | null>(null);
  const [allModels, setAllModels] = useState(false);
  const viewer = useRef<HouseViewer | null>(null);
  const rooms = house.floors[floor]?.rooms ?? [];
  const room = rooms.find((r) => r.id === roomId) ?? null;
  const offered = room ? (Object.keys(PIECES) as PieceType[]).filter((type) => (PIECES[type].uses as readonly string[]).includes(room.use) && !room.id.startsWith('yolak')) : [];
  const ofRoom: Tab[] = room ? [...(offered.length ? (['add'] as const) : []), ...choicesIn(room.use)] : [];
  const tabs: Tab[] = room ? (single ? ['style', ...ofRoom, 'door', 'frame'] : ofRoom) : ['style', 'door', 'frame'];
  const picked = house.floors[floor]?.items.find((t) => t.id === pickedId) ?? null;
  const pickedRoom = picked && rooms.find((r) => picked.id.startsWith(`${r.id}-`));
  const tab = tabs.includes(wanted) ? wanted : (tabs[0] ?? 'style');

  useEffect(() => (setPickedId(null), setKind(null), setGroup(null)), [floor, roomId]);
  useEffect(() => setAllModels(false), [pickedId]);
  useEffect(() => setSaid(null), [house, pickedId, tab]);

  const tapped = useCallback(
    (next: HouseSpace, part: Part, id?: string) => {
      const item = id ? house.floors[floor]?.items.find((t) => t.id === id) : undefined;
      if (item && item.type !== 'rug' && item.type !== 'stair-u') return setPickedId(item.id);
      setPickedId(null);
      if (part === 'door' || part === 'window') {
        if (!single) setRoomId(null);
        return setWanted(part === 'door' ? 'door' : 'frame');
      }
      setRoomId(next.id);
      setWanted(item?.type === 'rug' ? 'rug' : part === 'furniture' ? 'floor' : part);
    },
    [single, house, floor],
  );
  const piece = (part: PieceChoice) => picked && pickedRoom && onLook(withPiece(look, pickedRoom.id, keyOf(pickedRoom.id, picked), part));
  const goTo = (to: Parameters<typeof movePiece>[3]) => {
    if (!picked || !pickedRoom) return;
    const next = movePiece(house, pickedRoom.id, picked, to);
    if (next) onLook(next);
    else setSaid('Bu yerga sig‘maydi: devor, eshik yoki boshqa mebel xalal beradi.');
  };
  const moved = useCallback(
    (id: string, x: number, y: number) => {
      if (id === picked?.id) goTo({ x, y });
    },
    [picked, pickedRoom, house],
  );
  const add = (type: PieceType, body?: Body) => {
    if (!room) return;
    const found = addPiece(house, room.id, type, body);
    if (!found) return setSaid('Bu model uchun xonada bo‘sh joy yo‘q. Kichikrog‘ini tanlang.');
    onLook(found.look);
    setKind(null);
    setPickedId(found.id);
  };
  const dress = (body: Body) => {
    if (!picked || !pickedRoom) return;
    const next = dressPiece(house, pickedRoom.id, picked, body);
    if (next) onLook(next);
    else setSaid('Bu model o‘rniga sig‘maydi: devor, eshik yoki boshqa mebel xalal beradi.');
  };
  /** The same shape and cloth for every sofa of the house. */
  const alike = () => {
    if (!picked || !pickedRoom) return;
    const { type } = picked;
    const paint = { ...(picked.model && { model: picked.model }), ...(HAS_SOFT.has(type) && { soft: softOf(picked, pickedRoom) }), ...(HAS_WOOD.has(type) && { wood: woodOf(picked, pickedRoom) }) } as PieceChoice;
    let next: LookInput = look;
    for (const f of house.floors)
      for (const t of f.items.filter((x) => x.type === type && !x.ready)) {
        const r = f.rooms.find((x) => t.id.startsWith(`${x.id}-`));
        if (r) next = withPiece(next, r.id, keyOf(r.id, t), paint);
      }
    onLook(next);
    setPickedId(null);
  };
  const softOf = (t: HouseItem, r: HouseSpace) => t.soft ?? lookOf(house.input, r).soft;
  const woodOf = (t: HouseItem, r: HouseSpace) => t.wood ?? lookOf(house.input, r).wood;
  const same = picked ? house.floors.flatMap((f) => f.items).filter((t) => t.type === picked.type && !t.ready).length : 0;
  const choose = (part: RoomChoice) => room && onLook({ ...look, rooms: { ...look.rooms, [room.id]: { ...look.rooms?.[room.id], ...part } } });
  const own = room && lookOf(house.input, room);
  const openings = openingsLook(house.input);
  const places = useMemo(() => {
    if (!room || tab !== 'place') return [];
    return Array.from({ length: PLACES }, (_, place) => {
      const next = make({ ...look, rooms: { ...look.rooms, [room.id]: { ...look.rooms?.[room.id], place, pieces: added(look.rooms?.[room.id]?.pieces) } } });
      const same = next?.floors.flatMap((f) => f.rooms).find((r) => r.id === room.id);
      return next && same ? { place, house: next, room: same } : null;
    }).flatMap((x) => x ?? []);
  }, [house, room, tab]);
  /** The same wall or floor in every room of the house where it can be chosen. */
  const everywhere = () => {
    if (!own || (tab !== 'wall' && tab !== 'floor')) return;
    const all = house.floors.flatMap((f) => f.rooms).filter((r) => r.use !== 'bathroom');
    onLook({ ...look, rooms: { ...look.rooms, ...Object.fromEntries(all.map((r) => [r.id, { ...look.rooms?.[r.id], [tab]: own[tab] }])) } });
  };

  return (
    <div className="side-by-side">
      <div className="stage">
        <Inside3D house={house} floor={floor} room={room} way={way} onTap={tapped} picked={picked} pickedName={picked ? nameOf(picked.type) : ''} onMove={moved} viewer={viewer} />
        <div className="on-view left">
          <button type="button" className="round-button" aria-label="Bir marta aylantirib ko‘rsatish" onClick={() => (setWay('orbit'), viewer.current?.spin())}>
            <Rotate3d size={22} aria-hidden="true" />
          </button>
          <button type="button" className="round-button" aria-label="Tepadan ko‘rish" aria-pressed={way === 'top'} onClick={() => setWay(way === 'top' ? 'orbit' : 'top')}>
            <Square size={20} aria-hidden="true" />
          </button>
          <button type="button" className="round-button" aria-label="Ichida yurish" aria-pressed={way === 'walk'} onClick={() => setWay(way === 'walk' ? 'orbit' : 'walk')}>
            <Footprints size={20} aria-hidden="true" />
          </button>
        </div>
        {way !== 'walk' && (
          <div className="on-view right">
            <span className="zoom">
              <button type="button" aria-label="Yaqinlashtirish" onClick={() => viewer.current?.zoom(1.3)}>
                <Plus size={20} aria-hidden="true" />
              </button>
              <button type="button" aria-label="Uzoqlashtirish" onClick={() => viewer.current?.zoom(1 / 1.3)}>
                <Minus size={20} aria-hidden="true" />
              </button>
            </span>
            {(room || picked) && !single && (
              <button type="button" className="round-button" aria-label="Butun uyni ko‘rish" onClick={() => (setPickedId(null), setRoomId(null))}>
                <Scan size={20} aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>
      <div className="side-part">
        {picked && pickedRoom ? (
          <section className="card stack piece">
            <div className="between">
              <span className="row-text">
                <b>{nameOf(picked.type)}</b>
                <span className="muted">
                  {pickedRoom.name}, {sizeText(picked.w, picked.d)}
                </span>
              </span>
              <button type="button" className="round-button" aria-label="Yopish" onClick={() => setPickedId(null)}>
                <X size={20} aria-hidden="true" />
              </button>
            </div>
            {allModels && isPiece(picked.type) ? (
              <Models type={picked.type} room={pickedRoom} value={picked.ready ?? picked.model ?? modelOf(house.input, picked.type)} onPick={dress} onBack={() => setAllModels(false)} />
            ) : (
              modelsOf(picked.type).length + readyIn(picked.type).length > 0 && (
                <>
                  <h2>Modelni o‘zgartirish</h2>
                  <div className="strip in-card">
                    {picked.ready && (
                      <button type="button" className="picture-card" aria-pressed onClick={() => setAllModels(true)}>
                        <img src={READY_PICTURE(picked.ready)} alt="" width="104" height="78" />
                        {nameOf(picked.type)} {readyOf(picked.ready)?.n}
                      </button>
                    )}
                    {modelsOf(picked.type).map((m) => (
                      <button key={m.id} type="button" className="picture-card" aria-pressed={!picked.ready && (picked.model ?? modelOf(house.input, picked.type)) === m.id} onClick={() => dress({ model: m.id })}>
                        <img src={PICTURE(picked.type, m.id)} alt="" width="104" height="78" />
                        {m.name}
                      </button>
                    ))}
                  </div>
                  {readyIn(picked.type).length > 0 && (
                    <Button mode="soft" onClick={() => setAllModels(true)}>
                      Hamma modellar ({modelsOf(picked.type).length + readyIn(picked.type).length} ta)
                    </Button>
                  )}
                </>
              )
            )}
            {!picked.ready && HAS_SOFT.has(picked.type) && <Dots name="Matolar" list={SOFTS} value={softOf(picked, pickedRoom)} onPick={(soft) => piece({ soft })} />}
            {!picked.ready && HAS_WOOD.has(picked.type) && <Dots name="Yog‘och" list={WOODS} value={woodOf(picked, pickedRoom)} onPick={(wood) => piece({ wood })} />}
            {said && <p className="error">{said}</p>}
            {!FIXED.has(picked.type) ? (
              <>
                <div className="chips">
                  <button type="button" className="chip with-icon" onClick={() => goTo({ turn: ((picked.turn + 90) % 360) as HouseItem['turn'] })}>
                    <RotateCw size={18} aria-hidden="true" /> Burish
                  </button>
                  <button type="button" className="chip with-icon" onClick={() => (piece({ off: true }), setPickedId(null))}>
                    <Trash2 size={18} aria-hidden="true" /> Olib tashlash
                  </button>
                </div>
                <p className="muted">Ko‘chirish uchun rasmdagi mebelni barmoq bilan suring.</p>
              </>
            ) : (
              <p className="muted">Joyi suv va gaz quvuriga bog‘liq. Boshqa joylashuv “Joylashuv” bo‘limida.</p>
            )}
            <div className="two">
              {same > 1 && !picked.ready && (HAS_SOFT.has(picked.type) || HAS_WOOD.has(picked.type)) && (
                <Button mode="soft" onClick={alike}>
                  Hammasiga ({same} ta)
                </Button>
              )}
              <Button onClick={() => setPickedId(null)}>
                <Check size={20} aria-hidden="true" /> Tayyor
              </Button>
            </div>
          </section>
        ) : (
          <>
        {!single && (
          <div className="chips line" role="group" aria-label="Xona">
            {house.floors.length > 1 &&
              house.floors.map((_, i) => (
                <button key={i} type="button" className="chip" aria-pressed={!room && floor === i} onClick={() => (setFloor(i), setRoomId(null))}>
                  {i + 1}-qavat
                </button>
              ))}
            {house.floors.length === 1 && (
              <button type="button" className="chip" aria-pressed={!room} onClick={() => setRoomId(null)}>
                Butun uy
              </button>
            )}
            {rooms
              .filter((r) => r.use !== 'stairs')
              .map((r) => (
                <button key={r.id} type="button" className="chip" aria-pressed={room === r} onClick={() => setRoomId(r.id)}>
                  {r.name}
                </button>
              ))}
          </div>
        )}
        <section className="card stack">
          {room && tabs.includes('add') && <h2>{room.name}</h2>}
          <div className="kinds" role="group" aria-label="Nimani tanlaysiz">
            {tabs.map((t) => (
              <button key={t} type="button" aria-pressed={t === tab} onClick={() => setWanted(t)}>
                {TAB[t]}
              </button>
            ))}
          </div>
          {room && tab === 'add' && kind && (
            <>
              {said && <p className="error">{said}</p>}
              <Models key={kind} type={kind} room={room} onPick={(body) => add(kind, body)} onBack={() => setKind(null)} />
            </>
          )}
          {tab === 'add' && !kind && (
            <>
              <div className="chips line" role="group" aria-label="Mebel turi">
                {GROUPS.filter((g) => offered.some((type) => PIECES[type].group === g.id)).map((g) => (
                  <button key={g.id} type="button" className="chip" aria-pressed={group === g.id} onClick={() => setGroup(group === g.id ? null : g.id)}>
                    {g.name}
                  </button>
                ))}
              </div>
              <div className="model-grid">
                {offered
                  .filter((type) => !group || PIECES[type].group === group)
                  .map((type) => (
                    <button key={type} type="button" className="picture-card" onClick={() => (modelsOf(type).length + readyIn(type).length ? setKind(type) : add(type))}>
                      <img src={PICTURE(type, modelOf(house.input, type))} alt="" width="104" height="78" loading="lazy" />
                      {PIECES[type].name}
                      <small className="muted">{Math.max(1, modelsOf(type).length) + readyIn(type).length} ta model</small>
                    </button>
                  ))}
              </div>
              {said && <p className="error">{said}</p>}
              <p className="muted">Mebel bo‘sh joyga qo‘yiladi. O‘zgartirish uchun 3D dagi mebelga bosing.</p>
            </>
          )}
          {tab === 'style' && (
            <div className="styles">
              {STYLES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className="style-row"
                  aria-pressed={styleOf(house.input).id === s.id}
                  onClick={() => {
                    // A new style starts clean; only what stands where is kept.
                    const kept = Object.entries(look.rooms ?? {}).flatMap(([id, r]) => ([[id, { ...(r.place !== undefined && { place: r.place }), ...(r.pieces && { pieces: Object.fromEntries(Object.entries(r.pieces).map(([key, { soft: _s, wood: _w, model: _m, ...where }]) => [key, where])) }) }] as const]));
                    onLook({ style: s.id, rooms: Object.fromEntries(kept) });
                  }}
                >
                  <span className="palette">
                    {[
                      WALLS.find((x) => x.id === s.rooms.rest.wall)?.color,
                      FLOORS.find((x) => x.id === s.rooms.rest.floor)?.color,
                      WOODS.find((x) => x.id === s.rooms.rest.wood)?.color,
                      SOFTS.find((x) => x.id === s.rooms.rest.soft)?.color,
                    ].map((color, i) => (
                      <i key={i} style={{ background: color }} />
                    ))}
                  </span>
                  <span className="row-text">
                    <b>{s.name}</b>
                    <span className="muted">{s.about}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
          {tab === 'door' && (
            <>
              <div className="samples">
                {DOORS.map((x) => (
                  <Swatch key={x.id} name={x.name} on={openings.door === x.id} onPick={() => onLook({ ...look, door: x.id })}>
                    <DoorFace id={x.id} color={openings.doorColor.color} />
                  </Swatch>
                ))}
              </div>
              <div className="samples">
                {DOOR_COLORS.map((x) => (
                  <Swatch key={x.id} name={x.name} on={openings.doorColor.id === x.id} onPick={() => onLook({ ...look, doorColor: x.id })}>
                    <Colour color={x.color} />
                  </Swatch>
                ))}
              </div>
            </>
          )}
          {tab === 'frame' && (
            <div className="samples">
              {FRAMES.map((x) => (
                <Swatch key={x.id} name={x.name} on={openings.frame?.id === x.id} onPick={() => onLook({ ...look, frame: x.id })}>
                  <Colour color={x.color} />
                </Swatch>
              ))}
            </div>
          )}
          {own && tab === 'wall' && (
            <div className="samples">
              {WALLS.map((x) => (
                <Swatch key={x.id} name={x.name} on={own.wall === x.id} onPick={() => choose({ wall: x.id })}>
                  <Colour color={x.color} {...('map' in x && { map: x.map })} />
                </Swatch>
              ))}
            </div>
          )}
          {own && tab === 'floor' && (
            <div className="samples">
              {FLOORS.filter((x) => room?.use !== 'bathroom' || x.kind === 'Plitka').map((x) => (
                <Swatch key={x.id} name={x.name} on={own.floor === x.id} onPick={() => choose({ floor: x.id })}>
                  <Colour color={x.color} map={x.map} />
                </Swatch>
              ))}
            </div>
          )}
          {own && tab === 'rug' && (
            <div className="samples">
              {RUGS.map((x) => (
                <Swatch key={x.id} name={x.name} on={own.rug === x.id} onPick={() => choose({ rug: x.id })}>
                  <RugFace colors={x.colors} />
                </Swatch>
              ))}
            </div>
          )}
          {own && tab === 'soft' && (
            <div className="samples">
              {SOFTS.map((x) => (
                <Swatch key={x.id} name={x.name} on={own.soft === x.id} onPick={() => choose({ soft: x.id })}>
                  <Colour color={x.color} />
                </Swatch>
              ))}
            </div>
          )}
          {own && tab === 'wood' && (
            <div className="samples">
              {WOODS.map((x) => (
                <Swatch key={x.id} name={x.name} on={own.wood === x.id} onPick={() => choose({ wood: x.id })}>
                  <Colour color={x.color} map="oak_veneer_01" />
                </Swatch>
              ))}
            </div>
          )}
          {room && tab === 'place' && (
            <div className="places">
              {places.map((p) => (
                <button key={p.place} type="button" className="sample" aria-pressed={(look.rooms?.[room.id]?.place ?? 0) === p.place} onClick={() => room && onLook({ ...look, rooms: { ...look.rooms, [room.id]: { ...look.rooms?.[room.id], place: p.place, pieces: added(look.rooms?.[room.id]?.pieces) } } })}>
                  <PlaceFace house={p.house} room={p.room} />
                  {p.place + 1}-variant
                </button>
              ))}
            </div>
          )}
          {room && !single && (tab === 'wall' || tab === 'floor') && (
            <button type="button" className="link" onClick={everywhere}>
              {tab === 'wall' ? 'Bu devorni hamma xonaga' : 'Bu polni hamma xonaga'}
            </button>
          )}
          {room && (
            <p className="muted">
              {room.name}, {sizeText(room.w, room.d)}
            </p>
          )}
        </section>
          </>
        )}
        {children}
      </div>
    </div>
  );
}
/** Another arrangement: things that were moved in the old one would stand wrongly, added ones stay. */
const added = (pieces: RoomChoice['pieces']) => Object.fromEntries(Object.entries(pieces ?? {}).filter(([, p]) => p.type));
function Dots<T extends string>({ name, list, value, onPick }: { name: string; list: readonly { readonly id: T; readonly name: string; readonly color: string }[]; value: string; onPick: (id: T) => void }) {
  return (
    <div className="dots" role="group" aria-label={name}>
      <span>{name}</span>
      {list.map((x) => (
        <button key={x.id} type="button" aria-label={x.name} aria-pressed={x.id === value} onClick={() => onPick(x.id)}>
          <i style={{ background: x.color }} />
        </button>
      ))}
    </div>
  );
}
