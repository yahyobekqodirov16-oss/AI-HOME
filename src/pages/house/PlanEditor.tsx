import { AppWindow, ArrowLeft, ArrowRight, ArrowUpDown, BrickWall, DoorOpen, Plus, SquareDashed, Trash2, Undo2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { furniture, metres, opening } from '../../../shared/drawing.js';
import { formatNumber } from '../../../shared/format.js';
import {
  ROOM_USES_NAMED,
  addRoom,
  addWall,
  addWindow,
  changeGap,
  gapRules,
  isMovable,
  likeThis,
  moveOutline,
  moveWall,
  outlineWalls,
  planWalls,
  removeRoom,
  removeWall,
  removeWindow,
  renameRoom,
  setCount,
  setDepth,
  setRoomUse,
  setWidth,
  setWindows,
  shapeWindow,
  shiftRoom,
  splitUses,
  windowCount,
  type HouseEdit,
  type PlannedUse,
} from '../../../shared/house-edit.js';
import { MOST_WINDOWS, WALL, leastWidth, makeHouse, windowTop, type House, type HouseSpace } from '../../../shared/house-maker.js';
import { outline } from '../../../shared/house-shape.js';
import { drawShape } from '../../components/SheetSvg.js';
import { Stepper } from '../../components/Stepper.js';

const TOOLS = [
  ['room', 'Xona', SquareDashed],
  ['wall', 'Devor', BrickWall],
  ['door', 'Eshik', DoorOpen],
  ['window', 'Deraza', AppWindow],
  ['remove', 'O‘chirish', Trash2],
] as const;
type Tool = (typeof TOOLS)[number][0];
const HINT: Record<Tool, string> = {
  room: 'Xonani bosing: o‘lchami, turi, joyi va derazasi chiqadi. Yangi xona uchun + ni bosing.',
  wall: 'Ajratilgan devorni suring. Xonani bo‘lish uchun ichiga bosing.',
  door: 'Eshikni devor bo‘ylab suring yoki bosib enini tanlang.',
  window: 'Derazani suring yoki bosing. Yana bitta qo‘shish uchun xonaga bosing.',
  remove: 'Qizil belgilanganini bosing. Xato bo‘lsa, qaytarish mumkin.',
};
const PARTS = { storage: 'Omborxona', office: 'Ish xonasi', bedroom: 'Yotoqxona', living: 'Dam olish xonasi' } as const;
const USES = Object.entries(ROOM_USES_NAMED) as [PlannedUse, string][];
type Row = 'top' | 'bottom';
const NO_PLACE = 'Bunday qilib bo‘lmaydi: joy yetmaydi.';

/** The plan under the fingers: every change is a new answer, and the house is drawn from the answers again. */
export function PlanEditor({ house, floor: level, change }: { house: House; floor: number; change: (edit: HouseEdit) => void }) {
  const svg = useRef<SVGSVGElement>(null);
  const [tool, setTool] = useState<Tool>('room');
  const [picked, setPicked] = useState<string | null>(null);
  /** Where a new wall would stand. */
  const [spot, setSpot] = useState<{ room: string; at: number } | null>(null);
  const [adding, setAdding] = useState<Row | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [live, setLive] = useState<HouseEdit | null>(null);
  const [past, setPast] = useState<HouseEdit[]>([]);
  const drag = useRef<{ kind: 'wall' | 'gap' | 'outline'; id: string; way: 'x' | 'y'; grip: number; moved: boolean } | null>(null);
  const shown = useMemo(() => (live && makeHouse({ ...house.input, ...live })) || house, [house, live]);
  const floor = shown.floors[level] ?? shown.floors[0]!;
  const walls = planWalls(shown, level);
  const clear = () => {
    setPicked(null);
    setSpot(null);
    setAdding(null);
    setSaid(null);
  };
  useEffect(clear, [tool, level]);

  const commit = (edit: HouseEdit | null, no = NO_PLACE) => {
    setLive(null);
    if (!edit) return setSaid(no);
    const { wide, gaps, split, rooms, notch, notchAt, back, size } = house.input;
    setPast([...past.slice(-30), { wide, gaps, split, rooms, notch, notchAt, back, size }]);
    setSaid(null);
    change(edit);
  };
  const undo = () => {
    const last = past.at(-1);
    if (!last) return;
    setPast(past.slice(0, -1));
    clear();
    change(last);
  };

  const o = WALL.outer;
  const porch = level === 0 ? shown.porch : 0;
  const adds = tool === 'room';
  /** One pixel of a 360 px wide drawing, in millimetres. */
  const u = shown.outerW / 268;
  const view = { x: -o - 50 * u, y: -o - 60 * u, w: shown.outerW + 92 * u, h: shown.outerD + porch + 104 * u };
  const point = (event: PointerEvent): { x: number; y: number } => {
    const matrix = svg.current?.getScreenCTM()?.inverse();
    return matrix ? new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix) : { x: 0, y: 0 };
  };
  const roomAt = ({ x, y }: { x: number; y: number }) => floor.rooms.find((r) => x >= r.x && x <= r.x + r.w && y >= r.y - o && y <= r.y + r.d + o);

  const grab = (kind: 'wall' | 'gap' | 'outline', id: string, middle: number, way: 'x' | 'y' = 'x') => (event: PointerEvent<SVGElement>) => {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { kind, id, way, grip: point(event)[way] - middle, moved: false };
    setPicked(id);
    setSpot(null);
    setSaid(null);
  };
  const move = (event: PointerEvent) => {
    const now = drag.current;
    if (!now) return;
    // Half a tenth of a metre at a time: sizes that a builder can measure.
    const to = Math.round((point(event)[now.way] - now.grip) / 50) * 50;
    const edit = now.kind === 'wall' ? moveWall(house, level, now.id, to) : now.kind === 'gap' ? changeGap(house, now.id, { x: to }) : moveOutline(house, now.id, to);
    if (!edit) return;
    now.moved = true;
    setLive(edit);
  };
  const release = () => {
    if (drag.current?.moved && live) commit(live);
    drag.current = null;
  };
  const tap = (event: PointerEvent) => {
    if (drag.current) return;
    const at = point(event);
    const room = roomAt(at);
    clear();
    if (!room) return;
    if (tool === 'room') return setPicked(room.id);
    if (tool === 'window') return commit(addWindow(house, room.id, at.x), `${room.name}: bu yerga yana deraza sig‘maydi.`);
    if (tool !== 'wall') return;
    const most = room.w - WALL.part - leastWidth('storage');
    const wanted = Math.round(Math.max(leastWidth(room.use), Math.min(most, at.x - room.x)) / 50) * 50;
    if (splitUses(room, wanted).length) return setSpot({ room: room.id, at: wanted });
    setSaid(`${room.name}: bo‘lish uchun eni kamida ${metres(leastWidth(room.use) + leastWidth('storage') + WALL.part, 1)} m bo‘lishi kerak.`);
  };

  const thickness = new Map(floor.walls.map((x) => [x.id, x.thickness]));
  const chosenGap = picked && (tool === 'door' || tool === 'window') ? gapRules(shown, picked) : null;
  const chosenRoom = tool === 'room' ? floor.rooms.find((r) => r.id === picked) : undefined;
  const spotRoom = spot && floor.rooms.find((r) => r.id === spot.room);

  /** A dimension line along the drawing: ticks at every point, the metres between them. */
  const chain = (points: number[], line: number, upright: boolean, bold = false) => {
    const list = [...new Set(points)].sort((a, b) => a - b);
    const tick = (p: number) => {
      const [x, y] = upright ? [line, p] : [p, line];
      return <line key={p} x1={x - 3 * u} y1={y + 3 * u} x2={x + 3 * u} y2={y - 3 * u} />;
    };
    return (
      <g className="dim" strokeWidth={u}>
        {upright ? <line x1={line} y1={list[0]} x2={line} y2={list.at(-1)} /> : <line x1={list[0]} y1={line} x2={list.at(-1)} y2={line} />}
        {list.map(tick)}
        {list.slice(1).map((p, i) => {
          const from = list[i]!;
          if (p - from < 700) return null;
          const [mx, my] = upright ? [line - 4 * u, (p + from) / 2] : [(p + from) / 2, line - 4 * u];
          return (
            <text key={p} x={mx} y={my} fontSize={(bold ? 12 : 10) * u} fontWeight={bold ? 700 : 500} transform={upright ? `rotate(-90 ${mx} ${my})` : undefined}>
              {metres(p - from, bold ? 1 : 2)}
            </text>
          );
        })}
      </g>
    );
  };
  const top = floor.rooms.filter((r) => r.y === 0);
  const bottom = floor.rooms.filter((r) => !r.id.startsWith('yolak') && r.y !== 0);
  const ends = (rows: HouseSpace[]) => rows.flatMap((r) => [r.x, r.x + r.w]);
  const south = shown.d + o + porch;
  const cross = (key: string, x: number, y: number, name: string, take: () => void) => (
    <g key={key} className="handle" role="button" aria-label={name} onClick={(e) => (e.stopPropagation(), take())}>
      <circle cx={x} cy={y} r={20 * u} fill="transparent" />
      <circle cx={x} cy={y} r={10 * u} fill="var(--error)" />
      <path d={`M${x - 4 * u} ${y - 4 * u}l${8 * u} ${8 * u}m0 ${-8 * u}l${-8 * u} ${8 * u}`} stroke="var(--surface)" strokeWidth={2 * u} />
    </g>
  );
  const plus = (row: Row, y: number) => (
    <g className="handle" role="button" aria-label={row === 'top' ? 'Hovli tomonga xona qo‘shish' : 'Ko‘cha tomonga xona qo‘shish'} onClick={(e) => (e.stopPropagation(), clear(), setAdding(row))}>
      <circle cx={shown.w + o + 21 * u} cy={y} r={21 * u} fill="transparent" />
      <circle cx={shown.w + o + 21 * u} cy={y} r={13 * u} fill={adding === row ? 'var(--brand-pressed)' : 'var(--brand)'} />
      <path d={`M${shown.w + o + 15 * u} ${y}h${12 * u}m${-6 * u} ${-6 * u}v${12 * u}`} stroke="var(--on-brand)" strokeWidth={2 * u} fill="none" />
    </g>
  );
  return (
    <div className="editor side-by-side">
      <div className="editor-paper">
        <svg ref={svg} viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} role="group" aria-label="Uy rejasi" onPointerMove={move} onPointerUp={release} onPointerCancel={() => ((drag.current = null), setLive(null))} onClick={(e) => tap(e as unknown as PointerEvent)}>
          <defs>
            <pattern id="metre" width="1000" height="1000" patternUnits="userSpaceOnUse">
              <path d="M1000 0H0V1000" fill="none" stroke="var(--grid)" strokeWidth={u} />
            </pattern>
          </defs>
          <rect {...{ x: view.x, y: view.y, width: view.w, height: view.h }} fill="url(#metre)" />
          <text className="side-name" x={shown.w / 2} y={view.y + 10 * u} fontSize={9 * u}>
            HOVLI
          </text>
          <text className="side-name" x={shown.w / 2} y={view.y + view.h - 3 * u} fontSize={9 * u}>
            KO‘CHA
          </text>
          {porch > 0 && (
            <>
              <rect className="floor hallway" x={-o} y={shown.d + o} width={shown.outerW} height={porch} stroke="var(--wall)" strokeWidth={u} />
              <text className="side-name" x={shown.w / 2} y={shown.d + o + porch / 2 + 4 * u} fontSize={10 * u}>
                Ayvon
              </text>
            </>
          )}
          <polygon points={outline(shown).map((p) => p.join()).join(' ')} fill="var(--wall)" />
          {floor.rooms.map((r) => (
            <rect key={r.id} className={`floor ${r.use}${picked === r.id || spot?.room === r.id ? ' on' : ''}`} x={r.x} y={r.y} width={r.w} height={r.use === 'stairs' ? r.d + WALL.middle : r.d} />
          ))}
          <g className="quiet">{floor.items.flatMap(furniture).map(drawShape)}</g>
          {floor.gaps.flatMap((g) => opening(g, thickness.get(g.wall) ?? o)).map(drawShape)}
          {floor.rooms.map((r) => (
            <Name key={r.id} room={r} u={u} />
          ))}
          {chain([-o, shown.w + o], -o - 28 * u, false, true)}
          {chain(ends(top), -o - 11 * u, false)}
          {chain(ends(bottom), south + 17 * u, false)}
          {chain([-o, shown.d + o], -o - 32 * u, true, true)}
          {chain([...new Set(floor.rooms.flatMap((r) => [r.y, r.y + r.d]))], -o - 12 * u, true)}
          {adds && plus('top', (top[0]?.d ?? 0) / 2)}
          {adds && plus('bottom', (bottom[0]?.y ?? 0) + (bottom[0]?.d ?? 0) / 2)}

          {tool === 'wall' &&
            outlineWalls(shown).map((w) => {
              const [mid, half] = [(w.from + w.to) / 2, 18 * u];
              const long = w.to - w.from;
              return (
                <g key={w.id} className="handle" role="button" aria-label="Uy chetidagi devor" onPointerDown={grab('outline', w.id, w.at, w.way)} onClick={(e) => e.stopPropagation()}>
                  <rect {...(w.way === 'x' ? { x: w.at - half, y: w.from, width: 2 * half, height: long } : { x: w.from, y: w.at - half * 0.6, width: long, height: 1.2 * half })} fill="transparent" />
                  <line {...(w.way === 'x' ? { x1: w.at, x2: w.at, y1: w.from, y2: w.to } : { x1: w.from, x2: w.to, y1: w.at, y2: w.at })} stroke="var(--brand)" strokeWidth={4 * u} />
                  <circle cx={w.way === 'x' ? w.at : mid} cy={w.way === 'x' ? mid : w.at} r={(picked === w.id ? 9 : 7) * u} fill="var(--brand)" stroke="var(--surface)" strokeWidth={2 * u} />
                </g>
              );
            })}
          {tool === 'wall' &&
            walls.filter((w) => w.range[1] - w.range[0] >= 50).map((w) => (
              <g key={w.id} className="handle" role="button" aria-label={`${w.left.name} va ${w.right.name} orasidagi devor`} onPointerDown={grab('wall', w.id, w.x)} onClick={(e) => e.stopPropagation()}>
                <rect x={w.x - 18 * u} y={w.left.y} width={36 * u} height={w.left.d} fill="transparent" />
                <rect x={w.x - WALL.part / 2} y={w.left.y} width={WALL.part} height={w.left.d} fill="var(--brand)" />
                <circle cx={w.x} cy={w.left.y + w.left.d * 0.8} r={(picked === w.id ? 9 : 7) * u} fill="var(--surface)" stroke="var(--brand)" strokeWidth={2.5 * u} />
              </g>
            ))}
          {spot && spotRoom && <line x1={spotRoom.x + spot.at + WALL.part / 2} y1={spotRoom.y} x2={spotRoom.x + spot.at + WALL.part / 2} y2={spotRoom.y + spotRoom.d} stroke="var(--brand)" strokeWidth={WALL.part} strokeDasharray={`${8 * u} ${5 * u}`} />}
          {(tool === 'door' || tool === 'window') &&
            floor.gaps.filter((g) => (g.kind === 'window') === (tool === 'window') && gapRules(shown, g.id)).map((g) => (
              <g key={g.id} className="handle" role="button" aria-label={tool === 'door' ? 'Eshik' : 'Deraza'} onPointerDown={grab('gap', g.id, g.x)} onClick={(e) => e.stopPropagation()}>
                <rect x={g.x - Math.max(g.width / 2, 22 * u)} y={g.y - 22 * u} width={Math.max(g.width, 44 * u)} height={44 * u} fill="transparent" />
                <rect x={g.x - g.width / 2} y={g.y - 5 * u} width={g.width} height={10 * u} rx={3 * u} fill={picked === g.id ? 'var(--brand)' : 'var(--brand-soft)'} stroke="var(--brand)" strokeWidth={2 * u} />
              </g>
            ))}
          {tool === 'remove' && [
            ...floor.rooms.filter(isMovable).map((r) => cross(r.id, r.x + r.w / 2, r.y + r.d / 2 - 24 * u, `${r.name}ni o‘chirish`, () => commit(removeRoom(house, r.id), `${r.name}ni o‘chirib bo‘lmaydi: qatorda kamida bitta xona qoladi.`))),
            ...walls.filter((w) => w.extra).map((w) => cross(w.id, w.x, w.left.y + w.left.d / 2, 'Devorni o‘chirish', () => commit(removeWall(house, level, w.id)))),
            ...floor.gaps.filter((g) => g.kind === 'window' && removeWindow(shown, g.id)).map((g) => cross(g.id, g.x, g.y, 'Derazani o‘chirish', () => commit(removeWindow(house, g.id)))),
          ]}
        </svg>
      </div>
      <div className="side-part">
      <div className="tools" role="group" aria-label="Asboblar">
        {TOOLS.map(([id, name, Icon]) => (
          <button key={id} type="button" aria-pressed={tool === id} onClick={() => setTool(id)}>
            <Icon size={22} aria-hidden="true" />
            {name}
          </button>
        ))}
      </div>
      {past.length > 0 && (
        <button type="button" className="chip with-icon undo" onClick={undo}>
          <Undo2 size={18} aria-hidden="true" /> Qaytarish
        </button>
      )}
      <div className="tool-panel" aria-live="polite">
        {said && <p className="error">{said}</p>}
        {spot && spotRoom ? (
          <Ask text={`${spotRoom.name}: ${metres(spot.at)} m qoladi, yangi xona ${metres(spotRoom.w - spot.at - WALL.part)} m. U nima bo‘lsin?`} onCancel={() => setSpot(null)}>
            {splitUses(spotRoom, spot.at).map((use) => (
              <button key={use} type="button" className="chip" onClick={() => (commit(addWall(house, spot.room, spot.at, use)), setSpot(null))}>
                {PARTS[use]}
              </button>
            ))}
          </Ask>
        ) : adding ? (
          <Ask text={`${adding === 'top' ? 'Hovli' : 'Ko‘cha'} tomonga qaysi xona qo‘shilsin? Qolganini dastur o‘zi joylaydi.`} onCancel={() => setAdding(null)}>
            {USES.map(([use, name]) => (
              <button key={use} type="button" className="chip" onClick={() => (commit(addRoom(house, level, adding, use), 'Yana xona sig‘maydi: yer yoki qator to‘ldi. Boshqa tomonga qo‘shing yoki uyni kattalashtiring.'), setAdding(null))}>
                {name}
              </button>
            ))}
          </Ask>
        ) : chosenGap ? (
          tool === 'window' ? (
            <WindowPanel house={house} id={chosenGap.gap.id} commit={commit} onGone={() => setPicked(null)} />
          ) : (
            <Stepper
              name={`${chosenGap.room.name}, eshik eni`}
              about={`Balandligi ${metres(chosenGap.gap.height, 1)} m`}
              value={chosenGap.gap.width}
              range={chosenGap.width}
              onChange={(width) => commit(changeGap(house, chosenGap.gap.id, { width: Math.round(width / 100) * 100 }))}
            />
          )
        ) : chosenRoom ? (
          <RoomPanel key={chosenRoom.id} house={house} level={level} room={chosenRoom} commit={commit} onGone={() => setPicked(null)} />
        ) : (
          !said && <p className="muted">{HINT[tool]}</p>
        )}
        {tool === 'room' && !chosenRoom && !adding && <Counts house={house} onCount={(use, count) => commit(setCount(house, use, count), 'Shuncha xona sig‘maydi: yer yoki uy kichik. Uyni kattalashtiring yoki 2 qavat qiling.')} />}
      </div>
      </div>
    </div>
  );
}

/** How many bedrooms and bathrooms: the program finds their places. */
export function Counts({ house, onCount }: { house: House; onCount: (use: 'bedroom' | 'bathroom', count: number) => void }) {
  const count = (use: HouseSpace['use']) => house.floors.flatMap((f) => f.rooms).filter((r) => r.use === use && !r.id.endsWith('q')).length;
  return (
    <>
      <Stepper name="Yotoqxona" count value={count('bedroom')} step={1} range={[1, 10]} onChange={(n) => onCount('bedroom', n)} />
      <Stepper name="Hammom" count value={count('bathroom')} step={1} range={[1, 6]} onChange={(n) => onCount('bathroom', n)} />
    </>
  );
}

function Ask({ text, children, onCancel }: { text: string; children: ReactNode; onCancel: () => void }) {
  return (
    <>
      <p>{text}</p>
      <div className="chips">
        {children}
        <button type="button" className="chip" onClick={onCancel}>
          Bekor qilish
        </button>
      </div>
    </>
  );
}

function Name({ room, u }: { room: HouseSpace; u: number }) {
  const long = room.id.startsWith('yolak');
  const size = Math.min(12 * u, (room.w - 240) / (room.name.length * 0.68));
  // Too small to read is worse than nothing: the panel has the sizes anyway.
  const sized = !long && room.w > 40 * u;
  const [x, y] = [room.x + room.w / 2, room.y + room.d / 2];
  const wide = Math.min(room.w - 60, Math.max(room.name.length * size * 0.6, sized ? 40 * u : 0) + 8 * u);
  return (
    <g className="room-name">
      <rect className={`floor ${room.use}`} x={x - wide / 2} y={y - (sized ? 14 * u : size * 0.85)} width={wide} height={sized ? 28 * u : size * 1.6} rx={4 * u} />
      <text x={x} y={y + (sized ? -2 * u : 0.32 * size)} fontSize={size} fontWeight={600}>
        {room.name}
      </text>
      {sized && (
        <text className="soft" x={x} y={y + 10 * u} fontSize={10 * u}>
          {formatNumber((room.w * room.d) / 1e6, 1)} m²
        </text>
      )}
    </g>
  );
}

type Commit = (edit: HouseEdit | null, no?: string) => void;
function RoomPanel({ house, level, room, commit, onGone }: { house: House; level: number; room: HouseSpace; commit: Commit; onGone: () => void }) {
  const [name, setName] = useState(room.name);
  useEffect(() => setName(room.name), [room.name]);
  const free = isMovable(room);
  const part = room.id.endsWith('q');
  const passage = room.id.startsWith('yolak');
  const windows = windowCount(house, room.id);
  const [left, right, over] = useMemo(() => [shiftRoom(house, room.id, 'chap'), shiftRoom(house, room.id, 'ong'), shiftRoom(house, room.id, 'narigi')], [house, room.id]);
  const about = `${formatNumber((room.w * room.d) / 1e6, 1)} m²`;
  if (passage) return <p>{`${room.name}: eni ${metres(room.d)} m. Hamma xonaga shu yerdan kiriladi, uzunligi uy bilan birga o‘zgaradi.`}</p>;
  return (
    <div className="card stack room-panel">
      <div className="between">
        {free ? (
          <input
            className="plain-name"
            aria-label="Xona nomi"
            value={name}
            maxLength={24}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => name.trim() && name !== room.name && commit(renameRoom(house, room.id, name))}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          />
        ) : (
          <b>{room.name}</b>
        )}
        <span className="muted">{about}</span>
      </div>
      <Stepper name="Eni" about="chapdan o‘ngga" digits={2} value={room.w} range={[1500, 12_000]} onChange={(w) => commit(setWidth(house, level, room.id, Math.round(w / 10) * 10), 'Buncha eni sig‘maydi: qo‘shni xona ham, uy ham bunga yo‘l bermaydi.')} />
      <Stepper name="Bo‘yi" about="yo‘lakdan derazagacha, qatordagi hamma xona uchun bitta" digits={2} value={room.d} range={[3000, 6000]} onChange={(d) => commit(setDepth(house, room.id, Math.round(d / 50) * 50), 'Buncha bo‘yi sig‘maydi: uy yerdan chiqib ketadi.')} />
      {!part && room.use !== 'stairs' && room.id !== 'kirish' && (
        <Stepper name="Deraza soni" count value={windows} step={1} range={[room.use === 'storage' ? 0 : 1, MOST_WINDOWS]} onChange={(n) => commit(n ? setWindows(house, room.id, n) : removeWindow(house, `${room.id}-deraza`), 'Yana deraza sig‘maydi: xonaning eni yetmaydi.')} />
      )}
      {free && (
        <div className="stack tight">
          <b>Bu xona nima bo‘lsin?</b>
          <div className="chips">
            {USES.map(([use, text]) => (
              <button key={use} type="button" className="chip" aria-pressed={room.use === use} onClick={() => room.use !== use && commit(setRoomUse(house, room.id, use), `${text} uchun joy yetmaydi.`)}>
                {text}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="chips">
        <button type="button" className="chip with-icon" disabled={!left} onClick={() => commit(left)}>
          <ArrowLeft size={18} aria-hidden="true" /> Chapga
        </button>
        <button type="button" className="chip with-icon" disabled={!right} onClick={() => commit(right)}>
          O‘ngga <ArrowRight size={18} aria-hidden="true" />
        </button>
        {free && (
          <button type="button" className="chip with-icon" disabled={!over} onClick={() => commit(over)}>
            <ArrowUpDown size={18} aria-hidden="true" /> Yo‘lakning narigi tomoniga
          </button>
        )}
        {free && (
          <button type="button" className="chip with-icon danger" onClick={() => (onGone(), commit(removeRoom(house, room.id), `${room.name}ni o‘chirib bo‘lmaydi: qatorda kamida bitta xona qoladi.`))}>
            <Trash2 size={18} aria-hidden="true" /> O‘chirish
          </button>
        )}
      </div>
    </div>
  );
}

function WindowPanel({ house, id, commit, onGone }: { house: House; id: string; commit: Commit; onGone: () => void }) {
  const rules = gapRules(house, id);
  if (!rules) return null;
  const { gap, room, width } = rules;
  const highest = windowTop(house.input);
  const more = setWindows(house, room.id, windowCount(house, room.id) + 1);
  const gone = removeWindow(house, id);
  const low = gap.sill < 900;
  const form = gap.sill === 0 ? 'pol' : gap.arch ? 'ark' : 'togri';
  return (
    <div className="card stack room-panel">
      <b>{room.name} derazasi</b>
      <div className="chips" role="group" aria-label="Deraza shakli">
        {(
          [
            ['togri', 'To‘g‘ri', { form: 'togri', sill: 900, height: 1500 }],
            ['ark', 'Arkali', { form: 'ark', sill: gap.sill || 900, height: gap.sill ? gap.height : 1500 }],
            ['pol', 'Polgacha', { sill: 0, height: Math.min(2250, highest) }],
          ] as const
        ).map(([key, name, part]) => (
          <button key={key} type="button" className="chip with-icon" aria-pressed={form === key} onClick={() => commit(shapeWindow(house, id, part), 'Deraza shundoq ham shu shaklda.')}>
            <svg viewBox="0 0 16 20" width="15" height="18" aria-hidden="true">
              <path d={key === 'togri' ? 'M2 4h12v12H2zM8 4v12' : key === 'ark' ? 'M2 18V8a6 6 0 0 1 12 0v10zM8 2v16' : 'M2 1h12v18H2zM8 1v18'} fill="none" stroke="currentColor" strokeWidth="1.6" />
            </svg>
            {name}
          </button>
        ))}
      </div>
      <Stepper name="Eni" value={gap.width} range={width} onChange={(v) => commit(changeGap(house, id, { width: Math.round(v / 100) * 100 }))} />
      <Stepper name="Balandligi" digits={2} step={75} value={gap.height} range={[450, highest]} onChange={(v) => commit(shapeWindow(house, id, { height: Math.round(v / 75) * 75 }))} />
      <Stepper name="Poldan balandligi" digits={2} step={75} value={gap.sill} range={[0, highest - gap.height]} onChange={(v) => commit(shapeWindow(house, id, { sill: Math.round(v / 75) * 75 }))} />
      {low && <p className="muted">Pastki cheti 0,9 m dan past: bola yiqilmasligi uchun panjara yoki mustahkam oyna kerak.</p>}
      <div className="chips">
        <button type="button" className="chip with-icon" disabled={!more} onClick={() => commit(more)}>
          <Plus size={18} aria-hidden="true" /> Yana bitta
        </button>
        <button type="button" className="chip" onClick={() => commit(likeThis(house, id))}>
          Hamma xonaga shunday
        </button>
        {gone && (
          <button type="button" className="chip with-icon danger" onClick={() => (onGone(), commit(gone))}>
            <Trash2 size={18} aria-hidden="true" /> O‘chirish
          </button>
        )}
      </div>
    </div>
  );
}
