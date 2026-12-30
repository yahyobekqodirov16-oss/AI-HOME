import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import type { House, HouseItem, HouseSpace } from '../../shared/house-maker.js';
import type { Building } from '../../shared/yard-things.js';
import { showHouse, viewerUrl, waitForViewer, type HouseViewer, type Part, type Way } from '../lib/house-pictures.js';
import { Spinner } from './Button.js';

const NO_3D = '3D ko‘rinish ochilmadi. Internetni tekshirib, qayta kiring. Chizmalar 3D siz ham to‘liq.';

/** The outside: three.js is loaded only here. */
export function Outside3D({ house, yard }: { house: House; yard?: 'hovli' | Building }) {
  const host = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'wait' | 'ready' | 'failed'>('wait');
  useEffect(() => {
    let close: (() => void) | undefined;
    let gone = false;
    import('../three/house-outside.js')
      .then(({ showOutside }) => {
        if (gone || !host.current) return;
        const dark = document.documentElement.dataset.theme === 'dark';
        ({ close } = showOutside(host.current, house, dark ? '#39424a' : '#dfe9ee', yard));
        setState('ready');
      })
      .catch((error: unknown) => {
        console.error('3D view failed:', error);
        if (!gone) setState('failed');
      });
    return () => {
      gone = true;
      close?.();
    };
  }, [house, yard]);
  if (state === 'failed') return <p className="error">{NO_3D}</p>;
  return (
    <div ref={host} className="view3d" role="img" aria-label={yard ? 'Hovlining 3D ko‘rinishi' : 'Uyning tashqi 3D ko‘rinishi'} aria-busy={state === 'wait'}>
      {state === 'wait' && (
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
