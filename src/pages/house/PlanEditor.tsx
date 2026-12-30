import { AppWindow, BrickWall, DoorOpen, Minus, Plus, Ruler, Trash2, Undo2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { furniture, metres, opening, sizeText } from '../../../shared/drawing.js';
import { addWall, addWindow, changeGap, gapRules, moveWall, planWalls, removeWall, removeWindow, splitUses, type HouseEdit } from '../../../shared/house-edit.js';
import { WALL, leastWidth, makeHouse, type House, type HouseSpace } from '../../../shared/house-maker.js';
import { drawShape } from '../../components/SheetSvg.js';

const TOOLS = [
  ['wall', 'Devor', BrickWall],
  ['door', 'Eshik', DoorOpen],
  ['window', 'Deraza', AppWindow],
  ['size', 'O‘lcham', Ruler],
  ['remove', 'O‘chirish', Trash2],
] as const;
type Tool = (typeof TOOLS)[number][0];
const HINT: Record<Tool, string> = {
  wall: 'To‘q sariq devorni suring. Yangi devor uchun xona ichiga bosing.',
  door: 'Eshikni devor bo‘ylab suring yoki bosib enini tanlang.',
  window: 'Derazani suring. Yana bitta qo‘shish uchun xonaga bosing.',
  size: 'Xonaga bosing: o‘lchami va enini o‘zgartirish chiqadi.',
  remove: 'Qizil belgilanganini bosing.',
};
const PARTS = { storage: 'Omborxona', office: 'Ish xonasi', bedroom: 'Yotoqxona', living: 'Dam olish xonasi' } as const;

/** The plan under the fingers: every change is a new answer, and the house is drawn from the answers again. */
export function PlanEditor({ house, floor: level, change }: { house: House; floor: number; change: (edit: HouseEdit) => void }) {
  const svg = useRef<SVGSVGElement>(null);
  const [tool, setTool] = useState<Tool>('wall');
  const [picked, setPicked] = useState<string | null>(null);
  /** Where a new wall would stand. */
  const [spot, setSpot] = useState<{ room: string; at: number } | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [live, setLive] = useState<HouseEdit | null>(null);
  const [past, setPast] = useState<HouseEdit[]>([]);
  const drag = useRef<{ kind: 'wall' | 'gap'; id: string; grip: number; moved: boolean } | null>(null);
  const shown = useMemo(() => (live && makeHouse({ ...house.input, ...live })) || house, [house, live]);
  const floor = shown.floors[level] ?? shown.floors[0]!;
  const walls = planWalls(shown, level);
  useEffect(() => {
    setPicked(null);
    setSpot(null);
    setSaid(null);
  }, [tool, level]);

  const commit = (edit: HouseEdit | null, no = 'Bunday qilib bo‘lmaydi: joy yetmaydi.') => {
    setLive(null);
    if (!edit) return setSaid(no);
    const { wide, gaps, split } = house.input;
    setPast([...past.slice(-30), { wide, gaps, split }]);
    setSaid(null);
    change(edit);
  };
  const undo = () => {
    const last = past.at(-1);
    if (!last) return;
    setPast(past.slice(0, -1));
    setSpot(null);
    change(last);
  };

  const o = WALL.outer;
  const porch = level === 0 ? shown.porch : 0;
  const view = { x: -o - 1500, y: -o - 1500, w: shown.outerW + 2100, h: shown.outerD + porch + 2100 };
  /** One pixel of a 360 px wide drawing, in millimetres. */
  const u = view.w / 360;
  const point = (event: PointerEvent): { x: number; y: number } => {
    const matrix = svg.current?.getScreenCTM()?.inverse();
    return matrix ? new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix) : { x: 0, y: 0 };
  };
  const roomAt = ({ x, y }: { x: number; y: number }) => floor.rooms.find((r) => x >= r.x && x <= r.x + r.w && y >= r.y - o && y <= r.y + r.d + o);

  const grab = (kind: 'wall' | 'gap', id: string, middle: number) => (event: PointerEvent<SVGElement>) => {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { kind, id, grip: point(event).x - middle, moved: false };
    setPicked(id);
    setSpot(null);
    setSaid(null);
  };
  const editTo = (x: number): HouseEdit | null => {
    const now = drag.current;
    if (!now) return null;
    // A tenth of a metre at a time: sizes that a builder can measure.
    const to = Math.round((x - now.grip) / 50) * 50;
    return now.kind === 'wall' ? moveWall(house, level, now.id, to) : changeGap(house, now.id, { x: to });
  };
  const move = (event: PointerEvent) => {
    if (!drag.current) return;
    const edit = editTo(point(event).x);
    if (!edit) return;
    drag.current.moved = true;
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
    setSpot(null);
    setSaid(null);
    setPicked(null);
    if (!room) return;
    if (tool === 'size') return setPicked(room.id);
    if (tool === 'window') return commit(addWindow(house, room.id, at.x), `${room.name}: bu yerga yana deraza sig‘maydi.`);
    if (tool !== 'wall') return;
    const most = room.w - WALL.part - leastWidth('storage');
    const wanted = Math.round(Math.max(leastWidth(room.use), Math.min(most, at.x - room.x)) / 50) * 50;
    if (splitUses(room, wanted).length) return setSpot({ room: room.id, at: wanted });
    setSaid(`${room.name}: bo‘lish uchun eni kamida ${metres(leastWidth(room.use) + leastWidth('storage') + WALL.part, 1)} m bo‘lishi kerak.`);
  };

  const thickness = new Map(floor.walls.map((x) => [x.id, x.thickness]));
  const removable = (id: string) => removeWindow(shown, id) !== null;
  const chosenGap = picked && (tool === 'door' || tool === 'window') ? gapRules(shown, picked) : null;
  const chosenRoom = tool === 'size' ? floor.rooms.find((r) => r.id === picked) : undefined;
  const spotRoom = spot && floor.rooms.find((r) => r.id === spot.room);
  const line = (x1: number, y1: number, x2: number, y2: number, text: string, on = false) => {
    const upright = x1 === x2;
    const [mx, my] = [(x1 + x2) / 2, (y1 + y2) / 2];
    return (
      <g key={`${x1} ${y1} ${x2} ${y2}`} className={on ? 'dim on' : 'dim'} strokeWidth={u}>
        <line x1={x1} y1={y1} x2={x2} y2={y2} />
        {[[x1, y1], [x2, y2]].map(([x = 0, y = 0]) => (
          <line key={`${x} ${y}`} x1={x - 4 * u} y1={y + 4 * u} x2={x + 4 * u} y2={y - 4 * u} />
        ))}
        <text x={mx} y={my - 5 * u} fontSize={11 * u} transform={upright ? `rotate(-90 ${mx} ${my})` : undefined}>
          {text}
        </text>
      </g>
    );
  };
  return (
    <div className="editor">
      <div className="editor-paper">
        <svg ref={svg} viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} role="group" aria-label="Uy rejasi" onPointerMove={move} onPointerUp={release} onPointerCancel={() => ((drag.current = null), setLive(null))} onClick={(e) => tap(e as unknown as PointerEvent)}>
          <defs>
            <pattern id="metre" width="1000" height="1000" patternUnits="userSpaceOnUse">
              <path d="M1000 0H0V1000" fill="none" stroke="var(--grid)" strokeWidth={u} />
              <path d="M500 0V1000M0 500H1000" fill="none" stroke="var(--grid)" strokeWidth={u / 2} />
            </pattern>
          </defs>
          <rect {...{ x: view.x, y: view.y, width: view.w, height: view.h }} fill="url(#metre)" />
          {porch > 0 && <rect x={-o} y={shown.d + o} width={shown.outerW} height={porch} fill="var(--field)" stroke="var(--wall)" strokeWidth={u} />}
          <rect x={-o} y={-o} width={shown.outerW} height={shown.outerD} fill="var(--wall)" />
          {floor.rooms.map((r) => (
            <rect key={r.id} x={r.x} y={r.y} width={r.w} height={r.use === 'stairs' ? r.d + WALL.middle : r.d} fill={picked === r.id || spot?.room === r.id ? 'var(--brand-soft)' : 'var(--sheet)'} />
          ))}
          <g className="quiet">{floor.items.flatMap(furniture).map(drawShape)}</g>
          {floor.gaps.flatMap((g) => opening(g, thickness.get(g.wall) ?? o)).map(drawShape)}
          {floor.rooms.map((r) => (
            <Name key={r.id} room={r} u={u} sized={tool === 'size' || tool === 'wall'} />
          ))}
          {line(-o, -o - 900, shown.w + o, -o - 900, `${metres(shown.outerW, 1)} m`)}
          {line(-o - 900, -o, -o - 900, shown.d + o, `${metres(shown.outerD, 1)} m`)}
          {(tool === 'wall' || tool === 'size') && floor.rooms.filter((r) => !r.id.startsWith('yolak')).map((r) => line(r.x, r.y ? r.y + r.d - 14 * u : r.y + 26 * u, r.x + r.w, r.y ? r.y + r.d - 14 * u : r.y + 26 * u, `${metres(r.w, 2)}`, picked === r.id))}

          {tool === 'wall' &&
            walls.filter((w) => w.range[1] - w.range[0] >= 50).map((w) => (
              <g key={w.id} className="handle" role="button" aria-label={`${w.left.name} va ${w.right.name} orasidagi devor`} onPointerDown={grab('wall', w.id, w.x)} onClick={(e) => e.stopPropagation()}>
                <rect x={w.x - 18 * u} y={w.left.y} width={36 * u} height={w.left.d} fill="transparent" />
                <rect x={w.x - WALL.part / 2} y={w.left.y} width={WALL.part} height={w.left.d} fill="var(--brand)" />
                <circle cx={w.x} cy={w.left.y + w.left.d / 2} r={(picked === w.id ? 9 : 7) * u} fill="var(--surface)" stroke="var(--brand)" strokeWidth={2.5 * u} />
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
            ...walls.filter((w) => w.extra).map((w) => ({ id: w.id, x: w.x, y: w.left.y + w.left.d / 2, take: () => removeWall(house, level, w.id) })),
            ...floor.gaps.filter((g) => removable(g.id)).map((g) => ({ id: g.id, x: g.x, y: g.y, take: () => removeWindow(house, g.id) })),
          ].map((x) => (
            <g key={x.id} className="handle" role="button" aria-label="O‘chirish" onClick={(e) => (e.stopPropagation(), commit(x.take()))}>
              <circle cx={x.x} cy={x.y} r={22 * u} fill="transparent" />
              <circle cx={x.x} cy={x.y} r={11 * u} fill="var(--error)" />
              <path d={`M${x.x - 4 * u} ${x.y - 4 * u}l${8 * u} ${8 * u}m0 ${-8 * u}l${-8 * u} ${8 * u}`} stroke="var(--surface)" strokeWidth={2 * u} />
            </g>
          ))}
        </svg>
      </div>
      <div className="tools" role="group" aria-label="Asboblar">
        {TOOLS.map(([id, name, Icon]) => (
          <button key={id} type="button" aria-pressed={tool === id} onClick={() => setTool(id)}>
            <Icon size={22} aria-hidden="true" />
            {name}
          </button>
        ))}
      </div>
      <div className="tool-panel" aria-live="polite">
        {said ? (
          <p className="error">{said}</p>
        ) : spot && spotRoom ? (
          <>
            <p>
              {spotRoom.name}: {metres(spot.at)} m qoladi, yangi xona {metres(spotRoom.w - spot.at - WALL.part)} m. U nima bo‘lsin?
            </p>
            <div className="chips">
              {splitUses(spotRoom, spot.at).map((use) => (
                <button key={use} type="button" className="chip" onClick={() => (commit(addWall(house, spot.room, spot.at, use)), setSpot(null))}>
                  {PARTS[use]}
                </button>
              ))}
              <button type="button" className="chip" onClick={() => setSpot(null)}>
                Bekor qilish
              </button>
            </div>
          </>
        ) : chosenGap ? (
          <Stepper
            name={`${chosenGap.room.name}, ${tool === 'door' ? 'eshik' : 'deraza'} eni`}
            value={`${metres(chosenGap.gap.width, 1)} m`}
            about={tool === 'window' ? `Balandligi ${metres(chosenGap.gap.height, 1)} m, poldan ${metres(chosenGap.gap.sill, 1)} m` : `Balandligi ${metres(chosenGap.gap.height, 1)} m`}
            less={chosenGap.gap.width > chosenGap.width[0] ? () => commit(changeGap(house, chosenGap.gap.id, { width: chosenGap.gap.width - 100 })) : null}
            more={chosenGap.gap.width < chosenGap.width[1] ? () => commit(changeGap(house, chosenGap.gap.id, { width: chosenGap.gap.width + 100 })) : null}
          />
        ) : chosenRoom ? (
          <RoomSize house={house} level={level} room={chosenRoom} commit={commit} />
        ) : (
          <p className="muted">{tool === 'remove' && !walls.some((w) => w.extra) && !floor.gaps.some((g) => removable(g.id)) ? 'O‘chiriladigan narsa yo‘q: faqat qo‘shilgan devor va derazalar olinadi.' : HINT[tool]}</p>
        )}
      </div>
      {past.length > 0 && (
        <button type="button" className="chip with-icon undo" onClick={undo}>
          <Undo2 size={18} aria-hidden="true" /> Qaytarish
        </button>
      )}
    </div>
  );
}

function Name({ room, u, sized: asked }: { room: HouseSpace; u: number; sized: boolean }) {
  // Too small to read is worse than nothing: the dimension line has the width anyway.
  const sized = asked && room.w / 8.5 > 7.5 * u;
  const long = room.id.startsWith('yolak');
  const size = Math.min(12 * u, room.w / (room.name.length * 0.72));
  const [x, y] = [room.x + room.w / 2, room.y + room.d / 2];
  const wide = Math.min(room.w - 100, Math.max(room.name.length * size * 0.6, sized && !long ? 62 * u : 0) + 8 * u);
  return (
    <g className="room-name">
      <rect x={x - wide / 2} y={y - size * (sized && !long ? 1.25 : 0.85)} width={wide} height={size * (sized && !long ? 2.6 : 1.6)} rx={4 * u} />
      <text x={x} y={y + (sized && !long ? -0.15 : 0.32) * size} fontSize={size} fontWeight={600}>
        {room.name}
      </text>
      {sized && !long && (
        <text className="soft" x={x} y={y + size} fontSize={Math.min(10 * u, room.w / 8.5)}>
          {sizeText(room.w, room.d).replace(' m', '')}
        </text>
      )}
    </g>
  );
}
function Stepper({ name, value, about, less, more }: { name: string; value: string; about?: string; less: (() => void) | null; more: (() => void) | null }) {
  return (
    <div className="between">
      <span className="row-text">
        <b>{name}</b>
        {about && <span className="muted">{about}</span>}
      </span>
      <span className="size-set">
        <button type="button" aria-label={`${name}: kamaytirish`} disabled={!less} onClick={() => less?.()}>
          <Minus size={18} aria-hidden="true" />
        </button>
        <output>{value}</output>
        <button type="button" aria-label={`${name}: oshirish`} disabled={!more} onClick={() => more?.()}>
          <Plus size={18} aria-hidden="true" />
        </button>
      </span>
    </div>
  );
}
/** A wider room takes from its neighbour: the wall between them moves. */
function RoomSize({ house, level, room, commit }: { house: House; level: number; room: HouseSpace; commit: (edit: HouseEdit | null) => void }) {
  const by = (step: number): HouseEdit | null => {
    const walls = planWalls(house, level);
    const right = walls.find((w) => w.left.id === room.id);
    const left = walls.find((w) => w.right.id === room.id);
    const go = (wall: typeof right, dx: number): HouseEdit | null => (wall && wall.x + dx >= wall.range[0] && wall.x + dx <= wall.range[1] ? moveWall(house, level, wall.id, wall.x + dx) : null);
    return go(right, step) ?? go(left, -step);
  };
  const [less, more] = [by(-100), by(100)];
  return (
    <Stepper
      name={room.name}
      value={`${metres(room.w)} m`}
      about={`${sizeText(room.w, room.d)}, ${metres(room.w * room.d / 1000, 1)} m², shifti ${metres(house.tall.ceiling)} m`}
      less={less && (() => commit(less))}
      more={more && (() => commit(more))}
    />
  );
}
