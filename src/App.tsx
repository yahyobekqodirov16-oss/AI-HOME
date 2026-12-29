import { AppRoot, Button, Placeholder, Spinner } from '@telegram-apps/telegram-ui';
import { useEffect, useMemo, useState } from 'react';
import { HashRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { api } from './api/client.js';
import { useAsync } from './hooks/useAsync.js';
import { SessionContext } from './lib/session.js';
import { webApp } from './lib/telegram.js';
import { AdminOverview } from './pages/AdminOverview.js';
import { AdminPage } from './pages/AdminPage.js';
import { HomePage } from './pages/HomePage.js';
import { ProjectPage } from './pages/ProjectPage.js';
import { WizardPage } from './pages/WizardPage.js';

function BackButton() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
    const button = webApp()?.BackButton;
    if (!button) return;
    if (pathname === '/') return button.hide();
    const back = () => navigate('/');
    button.onClick(back);
    button.show();
    return () => button.offClick(back);
  }, [pathname, navigate]);
  return null;
}

function Screens() {
  const { data, error, reload } = useAsync(async () => {
    const user = await api.signIn(webApp()?.initData ?? '');
    return { user, config: await api.config() };
  }, 'session');
  const session = useMemo(() => data, [data]);

  if (!webApp()?.initData) {
    return <Placeholder header="Ilovani Telegramda oching" description="Botga kirib, “Katalog tayyorlash” tugmasini bosing." />;
  }
  if (error) {
    return <Placeholder header="Ochib bo‘lmadi" description={error} action={<Button onClick={reload}>Qayta urinish</Button>} />;
  }
  if (!session)
    return (
      <div className="center">
        <Spinner size="l" />
      </div>
    );
  return (
    <SessionContext.Provider value={session}>
      <HashRouter>
        <BackButton />
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/new" element={<WizardPage />} />
          <Route path="/projects/:id" element={<ProjectPage />} />
          <Route path="/projects/:id/edit" element={<WizardPage />} />
          {session.user.isAdmin && <Route path="/admin" element={<AdminPage />} />}
          {session.user.isAdmin && <Route path="/admin/overview" element={<AdminOverview />} />}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </HashRouter>
    </SessionContext.Provider>
  );
}

export function App() {
  const [appearance, setAppearance] = useState(webApp()?.colorScheme ?? 'light');
  useEffect(() => {
    const update = () => setAppearance(webApp()?.colorScheme ?? 'light');
    webApp()?.onEvent('themeChanged', update);
    return () => webApp()?.offEvent('themeChanged', update);
  }, []);
  return (
    <AppRoot className="app" appearance={appearance} platform={webApp()?.platform === 'ios' ? 'ios' : 'base'}>
      <Screens />
    </AppRoot>
  );
}
