import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import type { House, HouseItem, HouseSpace } from '../../shared/house-maker.js';
import type { Building } from '../../shared/yard-things.js';
import { showHouse, viewerUrl, waitForViewer, type HouseViewer, type Part, type Way } from '../lib/house-pictures.js';
import type { Grip, OutsidePart, OutsideView, OutsideWants } from '../three/house-outside.js';
import { Spinner } from './Button.js';

const NO_3D = '3D ko‘rinish ochilmadi. Internetni tekshirib, qayta kiring. Chizmalar 3D siz ham to‘liq.';

const NONE: Grip[] = [];
/** The outside: three.js is loaded only here. A change of the same house is shown without moving the camera. */
export function Outside3D({ house, yard, picked = null, grips = NONE, onPick, onGrip }: { house: House; yard?: 'hovli' | Building; picked?: OutsidePart | null; grips?: Grip[] } & OutsideWants) {
  const host = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<OutsideView | null>(null);
  const [failed, setFailed] = useState(false);
  const shown = useRef(house);
  const wants = useRef<OutsideWants>({});
  wants.current = { onPick, onGrip };
  // Another size needs another place of the camera.
  const { plotWidth, plotLength, storeys } = house.input;
  const size = [house.outerW, house.outerD, storeys, plotWidth, plotLength, yard].join();
  useEffect(() => {
    let own: OutsideView | undefined;
    let gone = false;
    import('../three/house-outside.js')
      .then(({ showOutside }) => {
        if (gone || !host.current) return;
        own = showOutside(host.current, shown.current, yard, () => wants.current);
        setView(own);
      })
      .catch((error: unknown) => {
        console.error('3D view failed:', error);
        if (!gone) setFailed(true);
      });
    return () => {
      gone = true;
      own?.close();
      setView(null);
    };
  }, [size]);
  const drawn = useRef<[OutsideView | null, House]>([null, house]);
  useEffect(() => {
    shown.current = house;
    // A new view has drawn this house already.
    if (view && drawn.current[0] === view && drawn.current[1] !== house) view.show(house);
    drawn.current = [view, house];
  }, [view, house]);
  useEffect(() => view?.pick(picked), [view, picked]);
  useEffect(() => view?.grips(grips), [view, grips]);
  if (failed) return <p className="error">{NO_3D}</p>;
  return (
    <div ref={host} className="view3d outside" role={onPick ? 'group' : 'img'} aria-label={yard ? 'Hovlining 3D ko‘rinishi' : 'Uyning tashqi 3D ko‘rinishi'} aria-busy={!view}>
      {!view && (
        <div className="center">
          <Spinner />
        </div>
      )}
    </div>
  );
}

/** The inside: walls, floors and furniture as they are chosen, shown by the open source program OpenPlan3D. */
export function Inside3D({
  house,
  floor,
  room,
  way,
  onTap,
  picked = null,
  pickedName = '',
  onMove,
  viewer: out,
}: {
  house: House;
  floor: number;
  /** Fills the view with one room; null: the whole storey. */
  room: HouseSpace | null;
  way: Way;
  onTap?: (room: HouseSpace, part: Part, id?: string) => void;
  /** The thing that is being changed: the camera goes to it and a frame shows it. */
  picked?: HouseItem | null;
  pickedName?: string;
  /** Millimetres: where a finger has let the picked thing go. */
  onMove?: (id: string, x: number, y: number) => void;
  viewer?: MutableRefObject<HouseViewer | null>;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [viewer, setViewer] = useState<HouseViewer | null>(null);
  const [failed, setFailed] = useState(false);
  const [src] = useState(viewerUrl);
  useEffect(() => {
    let gone = false;
    if (!frame.current) return;
    waitForViewer(frame.current, () => gone)
      .then((v) => {
        if (gone) return;
        if (out) out.current = v;
        setViewer(v);
      })
      .catch(() => !gone && setFailed(true));
    return () => {
      gone = true;
    };
  }, []);
  useEffect(() => {
    if (viewer) showHouse(viewer, house, floor);
  }, [viewer, house, floor]);
  const pickedId = picked?.id ?? null;
  const area = room && [room.x, room.y, room.w, room.d].map((v) => v / 10).join();
  useEffect(() => {
    // Near the chosen thing, with a part of the room around it. It is not followed while it is moved.
    if (picked) {
      const [w, d] = picked.turn % 180 ? [picked.d, picked.w] : [picked.w, picked.d];
      const more = 90;
      return viewer?.focus({ x: (picked.x - w / 2) / 10 - more, y: (picked.y - d / 2) / 10 - more, w: w / 10 + 2 * more, d: d / 10 + 2 * more, h: 90 });
    }
    const [x = 0, y = 0, w = 0, d = 0] = area?.split(',').map(Number) ?? [];
    viewer?.focus(area ? { x, y, w, d } : null);
  }, [viewer, area, floor, pickedId]);
  useEffect(() => viewer?.select(pickedId, pickedName), [viewer, pickedId, pickedName, house]);
  useEffect(() => viewer?.view(way), [viewer, way]);
  useEffect(() => {
    if (!viewer) return;
    viewer.onTap = (x, y, part, id) => {
      const found = house.floors[floor]?.rooms.find((r) => x * 10 >= r.x - 200 && x * 10 <= r.x + r.w + 200 && y * 10 >= r.y - 130 && y * 10 <= r.y + r.d + 130);
      if (found) onTap?.(found, part, id);
    };
    viewer.onMove = (id, x, y) => onMove?.(id, Math.round(x * 10), Math.round(y * 10));
    return () => {
      viewer.onMove = null;
      viewer.onTap = null;
    };
  }, [viewer, house, floor, onTap, onMove]);
  if (failed) return <p className="error">{NO_3D}</p>;
  return (
    <div className="view3d" aria-busy={!viewer}>
      <iframe ref={frame} src={src} title="Uyning ichi 3D da" style={{ visibility: viewer ? 'visible' : 'hidden' }} />
      {!viewer && (
        <div className="center">
          <Spinner />
        </div>
      )}
    </div>
  );
}
