import { ArrowLeft, X } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { MemoryRouter, Navigate, Route, Routes, UNSAFE_LocationContext, UNSAFE_RouteContext, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { SECTIONS } from '../../Sections.js';
import { setInnerBack } from '../../lib/panel.js';

const NO_ROUTE = { outlet: null, matches: [], isDataRoute: false } as never;

/**
 * A whole section over the talk, or beside it in a wide window: the same screens and editors as everywhere,
 * with addresses of their own, so the chat underneath is never left.
 */
export function Panel({ to, onClose }: { to: string; onClose: (last: string) => void }) {
  return (
    <UNSAFE_LocationContext.Provider value={null as never}>
      <UNSAFE_RouteContext.Provider value={NO_ROUTE}>
        <MemoryRouter key={to} initialEntries={[to]}>
          <Frame onClose={onClose} />
        </MemoryRouter>
      </UNSAFE_RouteContext.Provider>
    </UNSAFE_LocationContext.Provider>
  );
}

function Frame({ onClose }: { onClose: (last: string) => void }) {
  const { pathname, search, key } = useLocation();
  const how = useNavigationType();
  const navigate = useNavigate();
  const body = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLElement>(null);
  const [depth, setDepth] = useState(0);
  const seen = useRef('default');
  // The chat button of a screen inside leads to the talk, which is right here.
  const leaves = pathname === '/' || pathname === '/chat';
  const place = useRef(pathname);
  if (!leaves) place.current = pathname;

  useEffect(() => {
    if (body.current) body.current.scrollTop = 0;
    if (key === seen.current) return;
    seen.current = key;
    if (how !== 'REPLACE') setDepth((n) => Math.max(0, n + (how === 'PUSH' ? 1 : -1)));
  }, [key, how, pathname, search]);
  const close = useCallback(() => onClose(place.current), [onClose]);
  const back = useCallback(() => (depth > 0 ? navigate(-1) : close()), [depth, navigate, close]);
  useEffect(() => {
    if (leaves) close();
  }, [leaves, close]);
  const latest = useRef(back);
  latest.current = back;
  useEffect(() => setInnerBack(() => latest.current()), []);
  useLayoutEffect(() => {
    const before = document.activeElement;
    frame.current?.focus({ preventScroll: true });
    return () => {
      if (before instanceof HTMLElement) before.focus({ preventScroll: true });
    };
  }, []);

  return (
    <section
      ref={frame}
      className="chat-panel"
      tabIndex={-1}
      aria-label="Chat ustida ochilgan bo‘lim"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !e.defaultPrevented && !(e.target instanceof HTMLInputElement)) close();
      }}
    >
      <header className="chat-panel-top">
        {depth > 0 && (
          <button type="button" className="round-button" aria-label="Orqaga" onClick={back}>
            <ArrowLeft size={20} aria-hidden="true" />
          </button>
        )}
        <button type="button" className="chat-return" onClick={close}>
          <X size={18} aria-hidden="true" /> Yopish, chatga qaytish
        </button>
      </header>
      <div className="chat-panel-body" ref={body}>
        {!leaves && (
          <Routes>
            {SECTIONS}
            <Route path="*" element={<Navigate to="/chat" replace />} />
          </Routes>
        )}
      </div>
    </section>
  );
}
