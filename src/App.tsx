import { BuildingPage, PlotPage } from './pages/house/YardPages.js';
import { useEffect, useLayoutEffect, useMemo } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { api } from './api/client.js';
import { Failed, Loading } from './components/ui.js';
import { useAsync } from './hooks/useAsync.js';
import { Trail } from './lib/back.js';
import { SessionContext } from './lib/session.js';
import { webApp } from './lib/telegram.js';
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
import { HomePage } from './pages/HomePage.js';
import { AiPage } from './pages/AiPage.js';
import { CatalogsPage } from './pages/CatalogsPage.js';
import { MaterialPage, RawMaterialsPage } from './pages/MaterialPages.js';
import { GeneralHelpPage, HelpPage } from './pages/project/HelpPage.js';
import { BuyingPage, LabourLinesPage, MaterialsPage, PhotosPage, PlanPage, ShopContactsPage } from './pages/project/ListPages.js';
import { LeadProjectData, ProjectData } from './pages/project/data.js';
import { ProjectPage } from './pages/project/ProjectPage.js';
import { StudioPage } from './pages/project/StudioPage.js';
import { StoriesPage, StoryFilesPage, StoryFormPage, StoryPage } from './pages/StoryPages.js';
import { CalculatorPage, CalculatorsPage } from './pages/CalculatorPages.js';
import { GuidePage, GuidesPage, StylesPage, ToolsPage } from './pages/ToolPages.js';
import { RoomPage } from './pages/design/RoomPage.js';
import { HouseCatalogPage } from './pages/house/CatalogPage.js';
import { HouseData } from './pages/house/data.js';
import {
  HouseFrontPage,
  HouseDesignPage,
  HouseListsPage,
  HouseMaterialsPage,
  HousePage,
  HouseSchemePage,
 
} from './pages/house/HousePages.js';
import { HouseQuestionsPage } from './pages/house/QuestionsPage.js';
import { BuildingsPage, InteriorPage, StartPage } from './pages/StartPages.js';
import { WizardPage } from './pages/WizardPage.js';

const MAIN_SCREENS = ['/', '/house', '/materials', '/tools'];

const trail = new Trail();
let shown: string | null = null;

function BackButton() {
  const navigate = useNavigate();
  const { pathname, search, state } = useLocation();
  const how = useNavigationType();
  useEffect(() => {
    window.scrollTo(0, 0);
    const now = pathname + search;
    if ((state as { tab?: boolean } | null)?.tab) trail.restart();
    else if (how === 'PUSH' && shown !== null) trail.opened(shown, now);
    shown = now;
    const button = webApp()?.BackButton;
    if (!button) return;
    if (MAIN_SCREENS.includes(pathname) && !trail.cameFrom(pathname)) {
      button.hide();
      return;
    }
    const back = () => navigate(trail.back(pathname, search), { replace: true });
    button.onClick(back);
    button.show();
    return () => {
      button.offClick(back);
    };
  }, [pathname, search, state, how, navigate]);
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
          <p className="muted">Botga kirib, “Ilovani ochish” tugmasini bosing.</p>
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
        <Route path="/start" element={<StartPage />} />
        <Route path="/start/interior" element={<InteriorPage />} />
        <Route path="/start/building" element={<BuildingsPage />} />
        <Route path="/building/:kind" element={<BuildingPage />} />
        <Route path="/room/:kind" element={<RoomPage />} />
        <Route path="/house/new" element={<HouseQuestionsPage />} />
        <Route path="/house/edit" element={<HouseQuestionsPage />} />
        <Route path="/house" element={<HouseData />}>
          <Route index element={<HousePage />} />
          <Route path="plan" element={<HouseSchemePage />} />
          <Route path="front" element={<HouseFrontPage />} />
          <Route path="design" element={<HouseDesignPage />} />
          <Route path="plot" element={<PlotPage />} />
          <Route path="materials/rooms" element={<HouseListsPage />} />
          <Route path="materials" element={<HouseMaterialsPage />} />
          <Route path="catalog" element={<HouseCatalogPage />} />
        </Route>
        <Route path="/catalogs" element={<CatalogsPage />} />
        <Route path="/materials" element={<RawMaterialsPage />} />
        <Route path="/materials/:id" element={<MaterialPage />} />
        <Route path="/tools" element={<ToolsPage />} />
        <Route path="/tools/calc" element={<CalculatorsPage />} />
        <Route path="/tools/calc/:id" element={<CalculatorPage />} />
        <Route path="/tools/styles" element={<StylesPage />} />
        <Route path="/tools/guides" element={<GuidesPage />} />
        <Route path="/tools/guides/:id" element={<GuidePage />} />
        <Route path="/tools/help" element={<GeneralHelpPage />} />
        <Route path="/stories" element={<StoriesPage />} />
        <Route path="/stories/new" element={<StoryFormPage />} />
        <Route path="/stories/:id" element={<StoryPage />} />
        <Route path="/stories/:id/files" element={<StoryFilesPage />} />
        <Route path="/ai" element={<AiPage />} />
        <Route path="/new" element={<WizardPage />} />
        <Route path="/projects/:id/edit" element={<WizardPage />} />
        <Route path="/projects/:id" element={<ProjectData />}>
          <Route index element={<ProjectPage />} />
          <Route path="studio" element={<StudioPage />} />
          <Route path="buying" element={<BuyingPage />} />
          <Route path="materials" element={<MaterialsPage />} />
          <Route path="labour" element={<LabourLinesPage />} />
          <Route path="shops" element={<ShopContactsPage />} />
          <Route path="plan" element={<PlanPage />} />
          <Route path="photos" element={<PhotosPage />} />
          <Route path="help" element={<HelpPage />} />
        </Route>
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

/** Telegram's own parts of the window take the page colour. */
function applyTheme() {
  const dark = webApp()?.colorScheme === 'dark';
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const color = dark ? '#161412' : '#f8f7f3';
  webApp()?.setHeaderColor?.(color);
  webApp()?.setBackgroundColor?.(color);
}

export function App() {
  useLayoutEffect(() => {
    applyTheme();
    webApp()?.onEvent('themeChanged', applyTheme);
    return () => webApp()?.offEvent('themeChanged', applyTheme);
  }, []);
  return (
    <div className="app">
      <Screens />
    </div>
  );
}
