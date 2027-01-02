import { Route } from 'react-router-dom';
import { BuildingPage, PlotPage } from './pages/house/YardPages.js';
import { AiPage } from './pages/AiPage.js';
import { CatalogsPage } from './pages/CatalogsPage.js';
import { MaterialPage, RawMaterialsPage } from './pages/MaterialPages.js';
import { GeneralHelpPage, HelpPage } from './pages/project/HelpPage.js';
import { BuyingPage, LabourLinesPage, MaterialsPage, PhotosPage, PlanPage, ShopContactsPage } from './pages/project/ListPages.js';
import { ProjectData } from './pages/project/data.js';
import { ProjectPage } from './pages/project/ProjectPage.js';
import { StudioPage } from './pages/project/StudioPage.js';
import { StoriesPage, StoryFilesPage, StoryFormPage, StoryPage } from './pages/StoryPages.js';
import { CalculatorPage, CalculatorsPage } from './pages/CalculatorPages.js';
import { GuidePage, GuidesPage, StylesPage, ToolsPage } from './pages/ToolPages.js';
import { RoomPage } from './pages/design/RoomPage.js';
import { WorksPage } from './pages/chat/Works.js';
import { HouseCatalogPage } from './pages/house/CatalogPage.js';
import { HouseData } from './pages/house/data.js';
import { HouseFrontPage, HouseDesignPage, HouseListsPage, HouseMaterialsPage, HousePage, HouseSchemePage } from './pages/house/HousePages.js';
import { HouseQuestionsPage } from './pages/house/QuestionsPage.js';
import { BuildingsPage, InteriorPage, StartPage } from './pages/StartPages.js';
import { WizardPage } from './pages/WizardPage.js';

/** Every section of the customer. The app shows them as screens, and the chat opens the same ones over the talk. */
export const SECTIONS = (
  <>
    <Route path="/ishlar" element={<WorksPage />} />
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
  </>
);
