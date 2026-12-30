import { useEffect, useRef, useState } from 'react';
import type { House } from '../../shared/house-maker.js';
import { VIEWER_URL, lightPhone, prepareViewer, waitForViewer, type HouseViewer } from '../lib/house-pictures.js';
import { Spinner } from './Button.js';

const NO_3D = '3D ko‘rinish ochilmadi. Internetni tekshirib, qayta kiring. Chizmalar 3D siz ham to‘liq.';

/** The outside: three.js is loaded only here. */
export function Outside3D({ house }: { house: House }) {
  const host = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'wait' | 'ready' | 'failed'>('wait');
  useEffect(() => {
    let close: (() => void) | undefined;
    let gone = false;
    import('../three/house-outside.js')
      .then(({ showOutside }) => {
        if (gone || !host.current) return;
        const dark = document.documentElement.dataset.theme === 'dark';
        ({ close } = showOutside(host.current, house, dark ? '#39424a' : '#dfe9ee'));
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
  }, [house]);
  if (state === 'failed') return <p className="error">{NO_3D}</p>;
  return (
    <div ref={host} className="view3d" role="img" aria-label="Uyning tashqi 3D ko‘rinishi" aria-busy={state === 'wait'}>
      {state === 'wait' && (
        <div className="center">
          <Spinner />
        </div>
      )}
    </div>
  );
}

/** The inside with furniture and room sizes, shown by the open source editor Floorcery. */
export function Inside3D({ house, onReady }: { house: House; onReady: (viewer: HouseViewer) => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [state, setState] = useState<'wait' | 'ready' | 'failed'>('wait');
  // Before the frame starts loading: it reads the house at once.
  const [src] = useState(() => {
    prepareViewer(house);
    return lightPhone() ? `${VIEWER_URL}&yengil` : VIEWER_URL;
  });
  useEffect(() => {
    let gone = false;
    if (!frame.current) return;
    waitForViewer(frame.current, () => gone)
      .then((viewer) => {
        if (gone) return;
        setState('ready');
        onReady(viewer);
      })
      .catch(() => !gone && setState('failed'));
    return () => {
      gone = true;
    };
  }, []);
  if (state === 'failed') return <p className="error">{NO_3D}</p>;
  return (
    <div className="view3d" aria-busy={state === 'wait'}>
      <iframe ref={frame} src={src} title="Uyning ichi 3D da" style={{ visibility: state === 'ready' ? 'visible' : 'hidden' }} />
      {state === 'wait' && (
        <div className="center">
          <Spinner />
        </div>
      )}
    </div>
  );
}
