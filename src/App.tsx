import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import type { SessionUser } from '../shared/domain.js';
import { ApiClientError, api, signInWith } from './api/client.js';
import { SignIn } from './components/SignIn.js';
import { TopBar } from './components/TopBar.js';
import { Failed, Loading } from './components/ui.js';
import { useAsync } from './hooks/useAsync.js';
import { Trail } from './lib/back.js';
import { takeBotHouse } from './lib/bot-house.js';
import { SessionContext } from './lib/session.js';
import { webApp } from './lib/telegram.js';
import { keep, kept, onWeb } from './lib/web.js';
import { paintWindow } from './lib/look.js';
import { useOpenPdf } from './lib/pdf.js';
import { PdfView } from './components/PdfView.js';
import { useInnerBack } from './lib/panel.js';
import { useWide } from './lib/wide.js';
import { LandingPage } from './pages/LandingPage.js';
import { AdminFrame } from './pages/admin/Frame.js';
import { AdminHome } from './pages/admin/AdminHome.js';
import { AdminData } from './pages/admin/data.js';
import { ImportPage } from './pages/admin/ImportPage.js';
import { CustomerPage, CustomersPage } from './pages/admin/CustomersPages.js';
import { LimitsPage } from './pages/admin/LimitsPage.js';
import { OrdersPage } from './pages/admin/OrdersPage.js';
import { StalePage } from './pages/admin/StalePage.js';
import { LabourPage } from './pages/admin/LabourPage.js';
import { LeadsPage } from './pages/admin/LeadsPage.js';
import { AdminStoriesPage } from './pages/admin/StoriesPage.js';
import { UnpricedPage } from './pages/admin/UnpricedPage.js';
import { ShopFormPage, ShopPage, ShopsPage } from './pages/admin/ShopPages.js';
import { StatsPage } from './pages/admin/StatsPage.js';
import { SECTIONS } from './Sections.js';
import { ChatPage } from './pages/ChatPage.js';
import { BuyingPage, LabourLinesPage, MaterialsPage, PlanPage, ShopContactsPage } from './pages/project/ListPages.js';
import { LeadProjectData } from './pages/project/data.js';
import { ProjectPage } from './pages/project/ProjectPage.js';

/** Everything the customer does happens in the chat: another address opens over the talk. */
const OWN_SCREENS = /^\/(chat|admin|sayt)(\/|$)/;
const MAIN_SCREENS = ['/', '/chat'];

const trail = new Trail();
let shown: string | null = null;

/** Telegram shows its own back button; elsewhere the bar above the screen has one. Null on a main screen. */
function useBack(): (() => void) | null {
  const navigate = useNavigate();
  const { pathname, search, state } = useLocation();
  const how = useNavigationType();
  // While drawing the trail is still that of the screen before, so what was found afterwards is kept.
  const [deep, setDeep] = useState(false);
  const back = useCallback(() => navigate(trail.back(pathname, search), { replace: true }), [navigate, pathname, search]);
  // A section that is open over the chat has its own way back.
  const inner = useInnerBack();
  useEffect(() => {
    const now = pathname + search;
    // Opening and closing a section over the chat leaves the talk where it was.
    if (!(pathname === '/chat' && shown?.split('?')[0] === pathname)) window.scrollTo(0, 0);
    if ((state as { tab?: boolean } | null)?.tab) trail.restart();
    else if (how === 'PUSH' && shown !== null) trail.opened(shown, now);
    shown = now;
    const main = MAIN_SCREENS.includes(pathname) && !trail.cameFrom(pathname);
    setDeep(!main);
  }, [pathname, search, state, how]);
  const go = inner ?? (deep ? back : null);
  useEffect(() => {
    const button = webApp()?.BackButton;
    if (!button || onWeb()) return;
    if (!go) {
      button.hide();
      return;
    }
    button.onClick(go);
    button.show();
    return () => {
      button.offClick(go);
    };
  }, [go]);
  return deep ? back : null;
}

const CANCELLED = new ApiClientError(401, 'not_signed_in', 'Buning uchun Telegram orqali kirish kerak.');
const ENTERED = 'ai-home:kirdi';
const GUEST: SessionUser = { telegramId: 0, firstName: '', isAdmin: false };

function Screens() {
  const { pathname } = useLocation();
  const web = onWeb();
  const landing = web && pathname === '/sayt';
  // The introduction comes first, once a visit; an address of one screen opens that screen.
  if (web && pathname === '/' && !kept('sessionStorage', ENTERED)) return <Navigate to="/sayt" replace />;
  if (landing) return <LandingPage onEnter={() => keep('sessionStorage', ENTERED, '1')} />;
  return <Inside />;
}

function Inside() {
  const web = onWeb();
  const { pathname, search } = useLocation();
  const wide = useWide();
  const { data, error, reload } = useAsync(async () => {
    if (!web) {
      const user = await api.signIn(webApp()?.initData ?? '');
      await takeBotHouse();
      return { user, config: await api.config(), guest: false };
    }
    keep('sessionStorage', ENTERED, '1');
    const [user, config] = await Promise.all([api.webUser(), api.config()]);
    return { user: user ?? GUEST, config, guest: !user };
  }, 'session');
  const [signedIn, setSignedIn] = useState<SessionUser | null>(null);
  const session = useMemo(() => data && (signedIn ? { ...data, user: signedIn, guest: false } : data), [data, signedIn]);

  // Somebody is being asked to sign in: what they wanted goes on afterwards.
  const [asking, setAsking] = useState<{ done: () => void; stop: (why: Error) => void } | null>(null);
  useEffect(() => {
    if (!web) return;
    signInWith(
      () =>
        new Promise<void>((done, stop) =>
          setAsking((before) => {
            before?.stop(CANCELLED);
            return { done, stop };
          }),
        ),
    );
    return () => signInWith(null);
  }, [web]);

  const back = useBack();
  const pdf = useOpenPdf();
  if (error) return <Failed text={error} onRetry={reload} />;
  if (!session) return <Loading />;
  if (!OWN_SCREENS.test(pathname)) return <Navigate to={pathname === '/' ? '/chat' : `/chat?och=${encodeURIComponent(pathname + search)}`} replace />;
  // The admin's wide screens have their own menu.
  const bar = (web || wide) && /^\/admin(\/|$)/.test(pathname) && !(wide && /^\/admin(\/|$)/.test(pathname) && session.user.isAdmin);
  return (
    <SessionContext.Provider value={session}>
      {bar && (
        <TopBar
          onBack={web ? back : null}
          // Everything on the screen may look different for this customer, so it is loaded again.
          onSignIn={() => setAsking({ done: () => window.location.reload(), stop: () => undefined })}
        />
      )}
      {asking && (
        <SignIn
          onDone={(user) => {
            setSignedIn(user);
            setAsking(null);
            asking.done();
          }}
          onClose={() => {
            setAsking(null);
            asking.stop(CANCELLED);
          }}
        />
      )}
      {pdf && <PdfView key={JSON.stringify(pdf)} source={pdf} />}
      <Routes>
        <Route path="/" element={<Navigate to="/chat" replace />} />
        <Route path="/chat" element={<ChatPage />} />
        {SECTIONS}
        {session.user.isAdmin && (
          <Route path="/admin" element={<AdminFrame />}>
            <Route index element={<AdminHome />} />
            <Route path="leads" element={<LeadsPage />} />
            <Route path="stories" element={<AdminStoriesPage />} />
            <Route path="leads/:id/project" element={<LeadProjectData />}>
              <Route index element={<ProjectPage />} />
              <Route path="buying" element={<BuyingPage />} />
              <Route path="materials" element={<MaterialsPage />} />
              <Route path="labour" element={<LabourLinesPage />} />
              <Route path="shops" element={<ShopContactsPage />} />
              <Route path="plan" element={<PlanPage />} />
            </Route>
            <Route path="stats" element={<StatsPage />} />
            <Route path="orders" element={<OrdersPage />} />
            <Route path="customers" element={<CustomersPage />} />
            <Route path="customers/:id" element={<CustomerPage />} />
            <Route path="limits" element={<LimitsPage />} />
            <Route element={<AdminData />}>
              <Route path="labour" element={<LabourPage />} />
              <Route path="stale" element={<StalePage />} />
              <Route path="unpriced" element={<UnpricedPage />} />
              <Route path="shops" element={<ShopsPage />} />
              <Route path="shops/new" element={<ShopFormPage />} />
              <Route path="shops/:shopId" element={<ShopPage />} />
              <Route path="shops/:shopId/edit" element={<ShopFormPage />} />
              <Route path="shops/:shopId/import" element={<ImportPage />} />
            </Route>
          </Route>
        )}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </SessionContext.Provider>
  );
}

const NIGHT = window.matchMedia('(prefers-color-scheme: dark)');
/** Telegram's own parts of the window take the page colour. A browser says itself whether it is dark. */
function applyTheme() {
  const dark = onWeb() ? NIGHT.matches : webApp()?.colorScheme === 'dark';
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  paintWindow();
}

export function App() {
  useLayoutEffect(() => {
    applyTheme();
    webApp()?.onEvent('themeChanged', applyTheme);
    NIGHT.addEventListener('change', applyTheme);
    return () => {
      webApp()?.offEvent('themeChanged', applyTheme);
      NIGHT.removeEventListener('change', applyTheme);
    };
  }, []);
  return (
    <div className={onWeb() ? 'app web' : 'app'}>
      <Screens />
    </div>
  );
}
