import { AppRoot } from '@telegram-apps/telegram-ui';
import { useEffect, useMemo, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { api } from './api/client.js';
import { Failed, Loading } from './components/ui.js';
import { useAsync } from './hooks/useAsync.js';
import { parentOf } from './lib/back.js';
import { SessionContext } from './lib/session.js';
import { webApp } from './lib/telegram.js';
import { AdminHome } from './pages/admin/AdminHome.js';
import { AdminData } from './pages/admin/data.js';
import { ImportPage } from './pages/admin/ImportPage.js';
import { LabourPage } from './pages/admin/LabourPage.js';
import { LeadsPage } from './pages/admin/LeadsPage.js';
import { ShopFormPage, ShopPage, ShopsPage } from './pages/admin/ShopPages.js';
import { StatsPage } from './pages/admin/StatsPage.js';
import { HomePage } from './pages/HomePage.js';
import { HelpPage } from './pages/project/HelpPage.js';
import { LabourLinesPage, MaterialsPage, PhotosPage, PlanPage, ShopContactsPage } from './pages/project/ListPages.js';
import { ProjectData } from './pages/project/data.js';
import { ProjectPage } from './pages/project/ProjectPage.js';
import { WizardPage } from './pages/WizardPage.js';

function BackButton() {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
    const button = webApp()?.BackButton;
    if (!button) return;
    if (pathname === '/') return button.hide();
    const back = () => navigate(parentOf(pathname, search), { replace: true });
    button.onClick(back);
    button.show();
    return () => button.offClick(back);
  }, [pathname, search, navigate]);
  return null;
}

function Screens() {
  const { data, error, reload } = useAsync(async () => {
    const user = await api.signIn(webApp()?.initData ?? '');
    return { user, config: await api.config() };
  }, 'session');
  const session = useMemo(() => data, [data]);

  if (!webApp()?.initData) {
    return (
      <div className="center">
        <div className="narrow">
          <h1>Ilovani Telegramda oching</h1>
          <p className="muted">Botga kirib, “Katalog tayyorlash” tugmasini bosing.</p>
        </div>
      </div>
    );
  }
  if (error) return <Failed text={error} onRetry={reload} />;
  if (!session) return <Loading />;
  return (
    <SessionContext.Provider value={session}>
      <BackButton />
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/new" element={<WizardPage />} />
        <Route path="/projects/:id/edit" element={<WizardPage />} />
        <Route path="/projects/:id" element={<ProjectData />}>
          <Route index element={<ProjectPage />} />
          <Route path="materials" element={<MaterialsPage />} />
          <Route path="labour" element={<LabourLinesPage />} />
          <Route path="shops" element={<ShopContactsPage />} />
          <Route path="plan" element={<PlanPage />} />
          <Route path="photos" element={<PhotosPage />} />
          <Route path="help" element={<HelpPage />} />
        </Route>
        {session.user.isAdmin && (
          <Route path="/admin">
            <Route index element={<AdminHome />} />
            <Route path="leads" element={<LeadsPage />} />
            <Route path="stats" element={<StatsPage />} />
            <Route element={<AdminData />}>
              <Route path="labour" element={<LabourPage />} />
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
