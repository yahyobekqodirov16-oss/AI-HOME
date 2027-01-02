import { AlignVerticalJustifyEnd, AppWindow, ArrowLeft, ArrowRight, ArrowUpDown, BrickWall, DoorOpen, Plus, SquareDashed, SquareSplitHorizontal, SquareSplitVertical, Trash2, Undo2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { furniture, metres, opening } from '../../../shared/drawing.js';
import { addBeside, freeRooms, freeWalls, joinFree, moveFreeWall, placeGap, placesOf, pushSide, setFreeUse, splitFree, stoppedBy, straighten, swapFree, toFree, whyNot } from '../../../shared/free-edit.js';
import { isPassage, type FreeSide } from '../../../shared/free-plan.js';
import { formatNumber } from '../../../shared/format.js';
import { HALL_WAYS, setHall, type HallWay } from '../../../shared/hall-plan.js';
import {
  ROOM_USES_NAMED,
  addWindow,
  changeGap,
  gapRules,
  isMovable,
  likeThis,
  removeRoom,
  removeWindow,
  renameRoom,
  setCount,
  setDepth,
  setRoomUse,
  setWidth,
  setWindows,
  shapeWindow,
  shiftRoom,
  windowCount,
  type HouseEdit,
  type PlannedUse,
} from '../../../shared/house-edit.js';
import { MOST_WINDOWS, WALL, makeHouse, windowTop, type House, type HouseSpace } from '../../../shared/house-maker.js';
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
  room: 'Xonani bosing. Chetidagi doirani torting: shu xonaning o‘zi kattalashadi yoki uydan chiqib turadi. Xonani boshqa xona ustiga sudrang: ikkisi joy almashadi.',
  wall: 'Istalgan devorni suring, tashqisini ham. Xonani bo‘lish uchun ichiga bosing.',
  door: 'Eshikni xonaning istalgan ichki devoriga suring yoki bosib enini tanlang.',
  window: 'Derazani xonaning istalgan tashqi devoriga suring. Yana bitta qo‘shish uchun o‘sha devor yoniga bosing.',
  remove: 'Qizil belgilanganini bosing: xona, devor yoki deraza. Xato bo‘lsa, qaytarish mumkin.',
};
const USES = [...Object.entries(ROOM_USES_NAMED), ['hallway', 'Yo‘lak']] as [PlannedUse | 'hallway', string][];
/** A passage can be cut, turned into a room and taken away like any room. */
const canChange = (r: HouseSpace) => isMovable(r) || r.id.endsWith('q') || isPassage(r);
/** The house as a small plan: where the passage goes. */
const HALL_MARKS: Record<HallWay, string> = { kondalang: 'M1 10H23', boyiga: 'M12 1V19', burilgan: 'M8 19V9H23', tarmoqli: 'M1 12H23M12 12V1', kalta: 'M7 10H17', yoq: '' };
const SIDES = ['orqa', 'ong', 'old', 'chap'] as const;
const SIDE_WORDS: Record<FreeSide, string> = { orqa: 'hovli tomoniga', ong: 'o‘ng yoniga', old: 'ko‘cha tomoniga', chap: 'chap yoniga' };
const NO_PLACE = 'Bunday qilib bo‘lmaydi: joy yetmaydi.';
type Drag = { kind: 'wall' | 'side' | 'gap' | 'room'; id: string; side?: FreeSide; way: 'x' | 'y'; line: number; x: number; y: number; moved: boolean };
/** How far the drawing has moved on its own sheet: its corner goes along when a wall on the left or at the back is pulled. */
function slipped(before: House, after: House): [number, number] {
  const was = new Map(freeRooms(before).map((r) => [r.id, r]));
  const most = (pick: (r: { x: number; y: number; w: number; d: number }) => number[]) => {
    const count = new Map<number, number>();
    for (const r of freeRooms(after)) {
      const old = was.get(r.id);
      if (old) pick(r).forEach((v, i) => ((by) => count.set(by, (count.get(by) ?? 0) + 1))(v - pick(old)[i]!));
    }
    return [...count].sort((a, b) => b[1] - a[1] || Math.abs(a[0]) - Math.abs(b[0]))[0]?.[0] ?? 0;
  };
  return [most((r) => [r.x, r.x + r.w]), most((r) => [r.y, r.y + r.d])];
}

/** The plan under the fingers: every change is a new answer, and the house is drawn from the answers again. */
export function PlanEditor({ house: given, floor: level, change }: { house: House; floor: number; change: (edit: HouseEdit) => void }) {
  const svg = useRef<SVGSVGElement>(null);
  /** From the first change on every room stands by itself. */
  const house = useMemo(() => toFree(given), [given]);
  const [tool, setTool] = useState<Tool>('room');
  const [picked, setPicked] = useState<string | null>(null);
  /** Where a new wall would stand. */
  const [spot, setSpot] = useState<{ room: string; way: 'x' | 'y'; at: number } | null>(null);
  const [adding, setAdding] = useState<{ room: string; side: FreeSide } | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [live, setLive] = useState<HouseEdit | null>(null);
  /** The room over which another one is held now. */
  const [over, setOver] = useState<string | null>(null);
  const [past, setPast] = useState<HouseEdit[]>([]);
  const drag = useRef<Drag | null>(null);
  const dragged = useRef(false);
  const shown = useMemo(() => (live && makeHouse({ ...house.input, ...live })) || house, [house, live]);
  const slip = useMemo(() => (live ? slipped(house, shown) : [0, 0]), [house, shown, live]);
  const floor = shown.floors[level] ?? shown.floors[0]!;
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
    const { wide, gaps, split, rooms, free, notch, notchAt, back, size } = given.input;
    setPast([...past.slice(-30), { wide, gaps, split, rooms, free, notch, notchAt, back, size }]);
    setSaid(null);
    // The house was not free before: what stands for its rows goes, its rooms as they are come.
    const own = house.input;
    change(given === house ? edit : { wide: own.wide, split: own.split, rooms: own.rooms, notch: own.notch, notchAt: own.notchAt, back: own.back, size: own.size, free: own.free, gaps: own.gaps, ...edit });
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
  /** One pixel of a 360 px wide drawing, in millimetres. */
  const u = Math.max(house.outerW, (house.outerD + porch) * 0.72) / 268;
  const view = { x: -o - 50 * u, y: -o - 60 * u, w: house.outerW + 92 * u, h: house.outerD + porch + 104 * u };
  const point = (event: PointerEvent): { x: number; y: number } => {
    const matrix = svg.current?.getScreenCTM()?.inverse();
    if (!matrix) return { x: 0, y: 0 };
    const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix);
    return { x, y };
  };
  const roomAt = ({ x, y }: { x: number; y: number }) => floor.rooms.find((r) => x >= r.x && x <= r.x + r.w && y >= r.y - o && y <= r.y + r.d + o);

  const grab = (now: Pick<Drag, 'kind' | 'id' | 'side'> & Partial<Pick<Drag, 'way' | 'line'>>) => (event: PointerEvent<SVGElement>) => {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { way: 'x', line: 0, ...now, ...point(event), moved: false };
    if (now.kind !== 'room') setPicked(now.id);
    setSpot(null);
    setAdding(null);
    setSaid(null);
  };
  const move = (event: PointerEvent) => {
    const now = drag.current;
    if (!now) return;
    const at = point(event);
    const [dx, dy] = [at.x - now.x, at.y - now.y];
    if (!now.moved && Math.hypot(dx, dy) < 5 * u) return;
    now.moved = true;
    if (now.kind === 'room') {
      const other = roomAt(at);
      return setOver(other && other.id !== now.id ? other.id : null);
    }
    // Half a tenth of a metre at a time: sizes that a builder can measure.
    const by = Math.round((now.way === 'x' ? dx : dy) / 50) * 50;
    const edit = now.kind === 'wall' ? moveFreeWall(house, level, now.id, now.line + by) : now.kind === 'side' ? pushSide(house, now.id, now.side!, by) : placeGap(house, now.id, at.x, at.y);
    if (edit) (setLive(edit), setSaid(now.kind === 'gap' ? null : stoppedBy()));
    else if (!by) setLive(null);
    else if (!live && now.kind !== 'gap') setSaid(whyNot());
  };
  const release = () => {
    const now = drag.current;
    drag.current = null;
    dragged.current = Boolean(now);
    setOver(null);
    if (!now) return;
    if (now.kind === 'room') {
      const other = over && floor.rooms.find((r) => r.id === over);
      if (!now.moved) return void (clear(), setPicked(now.id));
      if (other) commit(swapFree(house, now.id, other.id), whyNot('Bu ikki xona joy almasha olmaydi.'));
    } else if (now.moved && live) {
      if (now.kind === 'wall') setPicked(null);
      commit(live);
      // Why it went no further stays to be read.
      setSaid(said);
    }
  };
  const tap = (event: PointerEvent) => {
    // The click that ends a drag is no tap.
    if (drag.current || dragged.current) return void (dragged.current = false);
    const at = point(event);
    const room = roomAt(at);
    clear();
    if (!room) return;
    if (tool === 'room') return setPicked(room.id);
    if (tool === 'window') return commit(addWindow(house, room.id, at.x, at.y), `${room.name}: bu yerga yana deraza sig‘maydi.`);
    if (tool !== 'wall') return;
    if (!canChange(room)) return setSaid(`${room.name} bo‘linmaydi: undan o‘tib yuriladi.`);
    const way = room.w >= room.d ? 'x' : 'y';
    setSpot({ room: room.id, way, at: Math.round((way === 'x' ? at.x - room.x : at.y - room.y) / 50) * 50 });
  };

  const thickness = new Map(floor.walls.map((x) => [x.id, x.thickness]));
  const chosenGap = picked && (tool === 'door' || tool === 'window') ? gapRules(shown, picked) : null;
  const chosenRoom = tool === 'room' ? floor.rooms.find((r) => r.id === picked) : undefined;
  const spotRoom = spot && floor.rooms.find((r) => r.id === spot.room);
  /** What the new room can be there, and why it cannot be when nothing fits. */
  const parts = useMemo(() => {
    if (!spot) return { uses: [], no: null };
    const uses = USES.filter(([use]) => splitFree(house, spot.room, spot.way, spot.at, use));
    return { uses, no: uses.length ? null : (splitFree(house, spot.room, spot.way, spot.at, 'storage'), whyNot('Bu yerda devor turmaydi.')) };
  }, [house, spot]);
  /** Walls without which two rooms are one. */
  const joins = useMemo(
    () =>
      tool !== 'remove'
        ? []
        : freeWalls(house, level).flatMap((w) => {
            const edit = w.outer || w.edges.length !== 2 ? null : joinFree(house, w.edges[0]!.id, w.edges[1]!.id);
            return edit ? [{ w, edit }] : [];
          }),
    [house, level, tool],
  );
  /** The outer walls without the small steps that were left in them. */
  /** On a phone the plan may be above the screen when the whole of it changes. */
  const look = () => void svg.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  const even = useMemo(() => straighten(house), [house]);
  const moving = drag.current?.kind === 'room' && over !== null;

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
  const alone = (r: HouseSpace, back: boolean) => !floor.rooms.some((q) => q !== r && q.x < r.x + r.w - 1 && q.x + q.w > r.x + 1 && (back ? q.y < r.y : q.y > r.y));
  const top = floor.rooms.filter((r) => alone(r, true));
  const bottom = floor.rooms.filter((r) => alone(r, false));
  const ends = (rows: HouseSpace[]) => rows.flatMap((r) => [r.x, r.x + r.w]);
  const left = floor.rooms.filter((r) => !floor.rooms.some((q) => q !== r && q.y < r.y + r.d - 1 && q.y + q.d > r.y + 1 && q.x < r.x));
  const south = shown.d + o + porch;
  /** A box along the wall of an opening, whichever way the wall goes. */
  const bar = (g: { x: number; y: number; vertical: boolean }, long: number, across: number) => (g.vertical ? { x: g.x - across / 2, y: g.y - long / 2, width: across, height: long } : { x: g.x - long / 2, y: g.y - across / 2, width: long, height: across });
  const cross = (key: string, x: number, y: number, name: string, take: () => void) => (
    <g key={key} className="handle" role="button" aria-label={name} onClick={(e) => (e.stopPropagation(), take())}>
      <circle cx={x} cy={y} r={20 * u} fill="transparent" />
      <circle cx={x} cy={y} r={10 * u} fill="var(--error)" />
      <path d={`M${x - 4 * u} ${y - 4 * u}l${8 * u} ${8 * u}m0 ${-8 * u}l${-8 * u} ${8 * u}`} stroke="var(--surface)" strokeWidth={2 * u} />
    </g>
  );
  const around = (r: HouseSpace) =>
    SIDES.map((side) => {
      const upright = side === 'ong' || side === 'chap';
      const out = side === 'ong' || side === 'old' ? 1 : -1;
      const [x, y] = [side === 'ong' ? r.x + r.w : side === 'chap' ? r.x : r.x + r.w / 2, side === 'old' ? r.y + r.d : side === 'orqa' ? r.y : r.y + r.d / 2];
      return { side, upright, out, x, y };
    });
  /** A circle with arrows on a wall: it goes where the finger goes. */
  const pull = (key: string, x: number, y: number, upright: boolean, name: string, take: (event: PointerEvent<SVGElement>) => void) => (
    <g key={key} className="handle" role="button" aria-label={name} onPointerDown={take} onClick={(e) => e.stopPropagation()}>
      <circle cx={x} cy={y} r={20 * u} fill="transparent" />
      <circle cx={x} cy={y} r={11 * u} fill="var(--brand)" stroke="var(--surface)" strokeWidth={2 * u} />
      <path d={`M-6 0H6M-3.5 -2.8L-6 0L-3.5 2.8M3.5 -2.8L6 0L3.5 2.8`} transform={`translate(${x} ${y}) scale(${u})${upright ? '' : ' rotate(90)'}`} stroke="var(--on-brand)" strokeWidth={1.8} fill="none" />
    </g>
  );
  const outsideOf = useMemo(() => {
    const room = tool === 'room' && picked && floor.rooms.find((r) => r.id === picked);
    const walls = room ? freeWalls(house, level).filter((w) => w.outer) : [];
    return new Set(walls.flatMap((w) => w.edges.filter((e) => e.id === picked).map((e) => e.side)));
  }, [house, level, tool, picked]);
  return (
    <div className="editor side-by-side">
      <div className="editor-paper">
        <svg ref={svg} viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} role="group" aria-label="Uy rejasi" onPointerMove={move} onPointerUp={release} onPointerCancel={() => ((drag.current = null), setOver(null), setLive(null))} onClick={(e) => tap(e as unknown as PointerEvent)}>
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
          <g transform={`translate(${-slip[0]!} ${-slip[1]!})`}>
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
            <rect key={r.id} className={`floor ${r.use}${picked === r.id || spot?.room === r.id || over === r.id ? ' on' : ''}`} {...(tool === 'room' && r.use !== 'stairs' && !r.id.startsWith('yolak') && { onPointerDown: grab({ kind: 'room', id: r.id }), style: { touchAction: 'none', cursor: 'grab' } })} x={r.x} y={r.y} width={r.w} height={r.use === 'stairs' ? r.d + WALL.middle : r.d} />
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
          {chain([...new Set(left.flatMap((r) => [r.y, r.y + r.d]))], -o - 12 * u, true)}
          {chosenRoom && !moving &&
            around(chosenRoom).flatMap(({ side, upright, out, x, y }) => {
              if (chosenRoom.use === 'stairs' && side === 'old') return [];
              const far = 30 * u * out;
              const [px, py] = upright ? [x + far, y] : [x, y + far];
              const on = adding?.room === chosenRoom.id && adding.side === side;
              return [
                pull(side, x, y, upright, `${chosenRoom.name}: ${upright ? 'yon' : side === 'old' ? 'ko‘cha' : 'hovli'} devori`, grab({ kind: 'side', id: chosenRoom.id, side, way: upright ? 'x' : 'y' })),
                ...(outsideOf.has(side) && !live
                  ? [
                      <g key={`${side}+`} className="handle" role="button" aria-label={`${chosenRoom.name} ${SIDE_WORDS[side]} xona qo‘shish`} onPointerDown={(e) => e.stopPropagation()} onClick={(e) => (e.stopPropagation(), setSaid(null), setAdding({ room: chosenRoom.id, side }))}>
                        <circle cx={px} cy={py} r={16 * u} fill="transparent" />
                        <circle cx={px} cy={py} r={11 * u} fill={on ? 'var(--brand)' : 'var(--surface)'} stroke="var(--brand)" strokeWidth={2 * u} />
                        <path d={`M${px - 5 * u} ${py}h${10 * u}m${-5 * u} ${-5 * u}v${10 * u}`} stroke={on ? 'var(--on-brand)' : 'var(--brand)'} strokeWidth={2 * u} fill="none" />
                      </g>,
                    ]
                  : []),
              ];
            })}

          {tool === 'wall' &&
            freeWalls(shown, level).map((w) => {
              const [mid, half, long] = [(w.from + w.to) / 2, 16 * u, w.to - w.from];
              const at = w.outer ? w.at + (w.edges[0]!.side === 'ong' || w.edges[0]!.side === 'old' ? 1 : -1) * (o / 2) : w.at;
              const names = [...new Set(w.edges.map((e) => floor.rooms.find((r) => r.id === e.id)?.name))].join(', ');
              const thick = w.outer ? 5 * u : WALL.part;
              return (
                <g key={w.id} className="handle" role="button" aria-label={`${w.outer ? 'Tashqi devor' : 'Ichki devor'}: ${names}`} onPointerDown={grab({ kind: 'wall', id: w.id, way: w.way, line: w.at })} onClick={(e) => e.stopPropagation()}>
                  <rect {...(w.way === 'x' ? { x: at - half, y: w.from, width: 2 * half, height: long } : { x: w.from, y: at - half, width: long, height: 2 * half })} fill="transparent" />
                  <line {...(w.way === 'x' ? { x1: at, x2: at, y1: w.from, y2: w.to } : { x1: w.from, x2: w.to, y1: at, y2: at })} stroke="var(--brand)" strokeWidth={thick} />
                  <circle cx={w.way === 'x' ? at : mid} cy={w.way === 'x' ? mid : at} r={7 * u} fill={w.outer ? 'var(--brand)' : 'var(--surface)'} stroke={w.outer ? 'var(--surface)' : 'var(--brand)'} strokeWidth={2.2 * u} />
                </g>
              );
            })}
          {spot && spotRoom && (
            <line
              {...(spot.way === 'x' ? { x1: spotRoom.x + spot.at + WALL.part / 2, y1: spotRoom.y, x2: spotRoom.x + spot.at + WALL.part / 2, y2: spotRoom.y + spotRoom.d } : { x1: spotRoom.x, y1: spotRoom.y + spot.at + WALL.part / 2, x2: spotRoom.x + spotRoom.w, y2: spotRoom.y + spot.at + WALL.part / 2 })}
              stroke={parts.uses.length ? 'var(--brand)' : 'var(--error)'}
              strokeWidth={WALL.part}
              strokeDasharray={`${8 * u} ${5 * u}`}
              pointerEvents="none"
            />
          )}
          {/* While an opening is held, the walls it can go to are shown. */}
          {picked && live && (tool === 'door' || tool === 'window') &&
            placesOf(shown, picked).map((c) => {
              const upright = c.side === 'ong' || c.side === 'chap';
              return <line key={`${c.side}${c.from}`} {...(upright ? { x1: c.at, x2: c.at, y1: c.from, y2: c.to } : { x1: c.from, x2: c.to, y1: c.at, y2: c.at })} stroke="var(--brand-soft)" strokeWidth={6 * u} pointerEvents="none" />;
            })}
          {(tool === 'door' || tool === 'window') &&
            floor.gaps.filter((g) => (g.kind === 'window') === (tool === 'window') && gapRules(shown, g.id)).map((g) => (
              <g key={g.id} className="handle" role="button" aria-label={tool === 'door' ? 'Eshik' : 'Deraza'} onPointerDown={grab({ kind: 'gap', id: g.id })} onClick={(e) => e.stopPropagation()}>
                <rect {...bar(g, Math.max(g.width, 40 * u), 40 * u)} fill="transparent" />
                {/* As thick as the wall and as long as the opening, so that the leaf beside it stays to be seen. */}
                <rect {...bar(g, g.width, thickness.get(g.wall) ?? o)} fill={picked === g.id ? 'var(--brand)' : 'var(--brand-soft)'} stroke="var(--brand)" strokeWidth={1.5 * u} />
                {picked === g.id && <circle cx={g.x} cy={g.y} r={3.5 * u} fill="var(--on-brand)" pointerEvents="none" />}
              </g>
            ))}
          {tool === 'remove' && [
            ...floor.rooms.filter(canChange).map((r) => cross(r.id, r.x + r.w / 2, r.y + r.d / 2 - 24 * u, `${r.name}ni o‘chirish`, () => commit(removeRoom(house, r.id), whyNot(`${r.name}ni o‘chirib bo‘lmaydi.`)))),
            ...joins.map(({ w, edit }) => cross(w.id, w.way === 'x' ? w.at : (w.from + w.to) / 2, w.way === 'x' ? (w.from + w.to) / 2 : w.at, 'Devorni o‘chirish', () => commit(edit))),
            ...floor.gaps.filter((g) => g.kind === 'window' && removeWindow(shown, g.id)).map((g) => cross(g.id, g.x, g.y, 'Derazani o‘chirish', () => commit(removeWindow(house, g.id)))),
          ]}
          </g>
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
          <div className="card stack room-panel">
            <b>{spotRoom.name}ni bo‘lish</b>
            <div className="chips" role="group" aria-label="Devor yo‘nalishi">
              {(['x', 'y'] as const).map((way) => (
                <button key={way} type="button" className="chip with-icon" aria-pressed={spot.way === way} onClick={() => spot.way !== way && setSpot({ room: spot.room, way, at: Math.round((way === 'x' ? spotRoom.w : spotRoom.d) / 100) * 50 })}>
                  {way === 'x' ? <SquareSplitHorizontal size={18} aria-hidden="true" /> : <SquareSplitVertical size={18} aria-hidden="true" />} {way === 'x' ? 'Tik devor' : 'Yotiq devor'}
                </button>
              ))}
            </div>
            <Stepper name={`${spotRoom.name}da qoladi`} digits={2} value={spot.at} range={[500, (spot.way === 'x' ? spotRoom.w : spotRoom.d) - 600]} onChange={(at) => setSpot({ ...spot, at: Math.round(at / 50) * 50 })} />
            <p className="muted">{parts.no ?? `Yangi xona ${metres((spot.way === 'x' ? spotRoom.w : spotRoom.d) - spot.at - WALL.part)} m bo‘ladi. U nima bo‘lsin?`}</p>
            <div className="chips">
              {parts.uses.map(([use, name]) => (
                <button key={use} type="button" className="chip" onClick={() => (commit(splitFree(house, spot.room, spot.way, spot.at, use)), setSpot(null))}>
                  {name}
                </button>
              ))}
              <button type="button" className="chip" onClick={() => setSpot(null)}>
                Bekor qilish
              </button>
            </div>
          </div>
        ) : adding ? (
          <Ask text={`${floor.rooms.find((r) => r.id === adding.room)?.name ?? 'Uy'} ${SIDE_WORDS[adding.side]} qaysi xona qo‘shilsin?${house.floors.length > 1 ? ' Ikkinchi qavatda ham shu joyda xona chiqadi.' : ''}`} onCancel={() => setAdding(null)}>
            {USES.map(([use, name]) => (
              <button key={use} type="button" className="chip" onClick={() => (commit(addBeside(house, adding.room, adding.side, use), whyNot('Bu tomonga xona sig‘maydi: yer tugadi yoki deraza yopilib qoladi.')), setAdding(null))}>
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
        {tool === 'room' && !adding && (!chosenRoom || isPassage(chosenRoom)) && <HallPanel onPick={(way) => (commit(setHall(house, way), way === 'yoq' && house.floors.length > 1 ? 'Ikki qavatli uyda zina oldida yo‘lak kerak. “Kalta” yoki “Burilgan”ni tanlang.' : 'Xonalar bunday yo‘lakka sig‘madi: uyni kattalashtiring yoki xonani kamaytiring.'), setPicked(null), look())} />}
        {tool === 'room' && !chosenRoom && !adding && even && (
          <button type="button" className="chip with-icon" onClick={() => (commit(even), look())}>
            <AlignVerticalJustifyEnd size={18} aria-hidden="true" /> Devordagi kichik zinapoyani tekislash
          </button>
        )}
        {tool === 'room' && !chosenRoom && !adding && <Counts house={house} onCount={(use, count) => commit(setCount(house, use, count), 'Shuncha xona sig‘maydi: yer yoki uy kichik. Uyni kattalashtiring yoki 2 qavat qiling.')} />}
      </div>
      </div>
    </div>
  );
}

function HallPanel({ onPick }: { onPick: (way: HallWay) => void }) {
  return (
    <div className="stack tight">
      <b>Yo‘lak qanday tursin?</b>
      <div className="chips">
        {HALL_WAYS.map(({ id, name }) => (
          <button key={id} type="button" className="chip with-icon" onClick={() => onPick(id)}>
            <svg viewBox="0 0 24 20" width="22" height="18" fill="none" stroke="currentColor" aria-hidden="true">
              <rect x="1" y="1" width="22" height="18" rx="2" strokeWidth="1.6" />
              <path d={HALL_MARKS[id]} strokeWidth="4" stroke="var(--brand)" />
            </svg>
            {name}
          </button>
        ))}
      </div>
      <p className="muted">Xonalar yangi yo‘lak atrofida qayta joylashadi, uy maydoni deyarli o‘zgarmaydi. Har bir xonani “Yo‘lak”ka aylantirish ham mumkin.</p>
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
  const free = canChange(room);
  const passage = isPassage(room);
  const windows = windowCount(house, room.id);
  const [left, right, over] = useMemo(() => [shiftRoom(house, room.id, 'chap'), shiftRoom(house, room.id, 'ong'), shiftRoom(house, room.id, 'narigi')], [house, room.id]);
  const about = `${formatNumber((room.w * room.d) / 1e6, 1)} m²`;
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
      <Stepper name="Eni" about="chapdan o‘ngga" digits={2} value={room.w} range={[1000, 20_000]} onChange={(w) => commit(setWidth(house, level, room.id, Math.round(w / 50) * 50), whyNot('Buncha eni sig‘maydi.'))} />
      <Stepper name="Bo‘yi" about="hovlidan ko‘chaga" digits={2} value={room.d} range={[1000, 20_000]} onChange={(d) => commit(setDepth(house, room.id, Math.round(d / 50) * 50), whyNot('Buncha bo‘yi sig‘maydi.'))} />
      {room.use !== 'stairs' && room.id !== 'kirish' && !passage && (
        <Stepper name="Deraza soni" count value={windows} step={1} range={[room.use === 'storage' ? 0 : 1, MOST_WINDOWS]} onChange={(n) => commit(n ? setWindows(house, room.id, n) : removeWindow(house, `${room.id}-deraza`), 'Yana deraza sig‘maydi: tashqi devori yetmaydi.')} />
      )}
      {free && (
        <div className="stack tight">
          <b>Bu xona nima bo‘lsin?</b>
          <div className="chips">
            {USES.map(([use, text]) => (
              <button key={use} type="button" className="chip" aria-pressed={room.use === use} onClick={() => room.use !== use && commit(use === 'hallway' || passage ? setFreeUse(house, room.id, use) : setRoomUse(house, room.id, use), whyNot(`${text} uchun joy yetmaydi.`))}>
                {text}
              </button>
            ))}
          </div>
        </div>
      )}
      {room.use !== 'stairs' && <div className="chips">
        {!passage && (
          <>
            <button type="button" className="chip with-icon" disabled={!left} onClick={() => commit(left)}>
              <ArrowLeft size={18} aria-hidden="true" /> Chapga
            </button>
            <button type="button" className="chip with-icon" disabled={!right} onClick={() => commit(right)}>
              O‘ngga <ArrowRight size={18} aria-hidden="true" />
            </button>
          </>
        )}
        {free && !passage && (
          <button type="button" className="chip with-icon" disabled={!over} onClick={() => commit(over)}>
            <ArrowUpDown size={18} aria-hidden="true" /> Yo‘lakning narigi tomoniga
          </button>
        )}
        {free && (
          <button type="button" className="chip with-icon danger" onClick={() => (onGone(), commit(removeRoom(house, room.id), whyNot(`${room.name}ni o‘chirib bo‘lmaydi.`)))}>
            <Trash2 size={18} aria-hidden="true" /> O‘chirish
          </button>
        )}
      </div>}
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
