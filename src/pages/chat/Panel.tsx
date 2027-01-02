import { ArrowLeft, Maximize2, Undo2, X } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { MemoryRouter, Navigate, Route, Routes, UNSAFE_LocationContext, UNSAFE_RouteContext, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { SECTIONS } from '../../Sections.js';
import { canUndoHouse, undoHouse, useHouseDraft } from '../../lib/house.js';
import { setInnerBack } from '../../lib/panel.js';

const NO_ROUTE = { outlet: null, matches: [], isDataRoute: false } as never;
/** Screens with addresses of their own, so the chat around them is never left. */
const Inner = ({ to, children }: { to: string; children: ReactNode }) => (
  <UNSAFE_LocationContext.Provider value={null as never}>
    <UNSAFE_RouteContext.Provider value={NO_ROUTE}>
      <MemoryRouter initialEntries={[to]}>{children}</MemoryRouter>
    </UNSAFE_RouteContext.Provider>
  </UNSAFE_LocationContext.Provider>
);

interface PanelProps {
  to: string;
  /** Changes every time an address is asked for, also when it is the same one again. */
  turn: string;
  onClose: (last: string) => void;
  /** What the customer is looking at, for the questions in the talk. */
  onPlace: (path: string) => void;
}
/** A whole section over the talk, or beside it in a wide window. */
export const Panel = (props: PanelProps) => (
  <Inner to={props.to}>
    <Frame {...props} />
  </Inner>
);
/** The same screens inside a card of the talk. */
export const InTalk = ({ to, open }: { to: string; open: (to: string) => void }) => (
  <Inner to={to}>
    <Card open={open} />
  </Inner>
);

/** How deep one has gone from the first screen. */
function useDepth() {
  const { key } = useLocation();
  const how = useNavigationType();
  const [depth, setDepth] = useState(0);
  const seen = useRef('default');
  useEffect(() => {
    if (key === seen.current) return;
    seen.current = key;
    if (how !== 'REPLACE') setDepth((n) => Math.max(0, n + (how === 'PUSH' ? 1 : -1)));
  }, [key, how]);
  return depth;
}
function Undo() {
  useHouseDraft();
  const { pathname } = useLocation();
  if (!pathname.startsWith('/house') || !canUndoHouse()) return null;
  return (
    <button type="button" className="chip with-icon undo-house" aria-label="Oxirgi o‘zgarishni qaytarish" onClick={undoHouse}>
      <Undo2 size={18} aria-hidden="true" /> <span>Qaytarish</span>
    </button>
  );
}
const Screens = () => (
  <Routes>
    {SECTIONS}
    <Route path="*" element={<Navigate to="/house" replace />} />
  </Routes>
);

function Frame({ to, turn, onClose, onPlace }: PanelProps) {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const body = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLElement>(null);
  const depth = useDepth();
  // The chat button of a screen inside leads to the talk, which is right here.
  const leaves = pathname === '/' || pathname === '/chat';
  const place = useRef(pathname);
  if (!leaves) place.current = pathname;

  useEffect(() => {
    if (body.current) body.current.scrollTop = 0;
    if (leaves) return;
    onPlace(pathname);
    // The page loaded again opens what was open. The router need not know: the chat itself has not moved.
    window.history.replaceState(window.history.state, '', `#/chat?och=${encodeURIComponent(pathname + search)}`);
  }, [pathname, search]);
  const asked = useRef(turn);
  useEffect(() => {
    if (asked.current === turn) return;
    asked.current = turn;
    if (pathname + search !== to) void navigate(to, { replace: true });
  }, [turn]);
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
      aria-label="Chat yonida ochilgan ish"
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
        <Undo />
      </header>
      <div className="chat-panel-body" ref={body}>
        {!leaves && <Screens />}
      </div>
    </section>
  );
}

function Card({ open }: { open: (to: string) => void }) {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const depth = useDepth();
  const top = useRef<HTMLDivElement>(null);
  const shown = useRef(pathname + search);
  useEffect(() => {
    if (shown.current === pathname + search) return;
    shown.current = pathname + search;
    top.current?.scrollIntoView({ block: 'start' });
  }, [pathname, search]);
  return (
    <div className="card work in-talk" ref={top}>
      <div className="in-talk-top">
        {depth > 0 && (
          <button type="button" className="round-button talk-back" aria-label="Orqaga" onClick={() => navigate(-1)}>
            <ArrowLeft size={18} aria-hidden="true" />
          </button>
        )}
        <Undo />
        <button type="button" className="round-button" aria-label="Kattaroq ochish" title="Kattaroq ochish" onClick={() => open(pathname + search)}>
          <Maximize2 size={18} aria-hidden="true" />
        </button>
      </div>
      <Screens />
    </div>
  );
}
