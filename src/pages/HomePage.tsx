import { bedroomCount } from '../../shared/house-maker.js';
import { Armchair, Bath, Calculator, ChevronRight, FolderCheck, House, Images, MessageCircle, Plus, Trees, Warehouse } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { frontSheet, sizeText } from '../../shared/drawing.js';
import { formatNumber } from '../../shared/format.js';
import { api } from '../api/client.js';
import { Button } from '../components/Button.js';
import { OtherProjects } from '../components/OtherProjects.js';
import { SheetSvg } from '../components/SheetSvg.js';
import { FullscreenButton } from '../components/FullscreenButton.js';
import { Logo } from '../components/Logo.js';
import { StoryCard } from '../components/StoryCard.js';
import { Failed, Loading, NavRow, Page } from '../components/ui.js';
import { useAsync } from '../hooks/useAsync.js';
import { EMPTY_HOUSE, houseOf, savedHouse } from '../lib/house.js';

const SHOWN = 6;
/** Drawn by the same code as the customer's own house, until there is one. */
const EXAMPLE = houseOf({ ...EMPTY_HOUSE, plotLength: '30', plotWidth: '20', storeys: 2 })!;

/** Every kind of work has its own section; the chat does the same for those who would rather write. */
const waysOf = (hasHouse: boolean) =>
  [
    ['/chat', 'AI chat', 'Yozing, AI tuzib beradi', MessageCircle],
    ['/start/interior', 'Xona bezash', 'Devor, pol va mebel 3D da', Armchair],
    [hasHouse ? '/house/front' : '/start?goal=tashqi', 'Tashqi ko‘rinish', 'Fasad, tom va ranglar', House],
    [hasHouse ? '/house/plot' : '/start?goal=hovli', 'Hovli', 'Darvoza, yo‘lak, daraxt', Trees],
    ['/catalogs', 'Hammom', 'Jihoz, material va narx', Bath],
    ['/start/building', 'Bitta bino', 'Garaj, oshxona, hovuz', Warehouse],
    ['/tools/calc', 'Kalkulyatorlar', 'G‘isht, beton, plitka', Calculator],
    ['/ishlar', 'Tayyor ishlar', 'Loyiha va PDF kataloglar', FolderCheck],
  ] as const;

/** What the app gives, the way in, then proof from other customers. Every number is counted from the database. */
export function HomePage() {
  const navigate = useNavigate();
  const { data, error, reload } = useAsync(api.home, 'home');
  if (error) return <Failed text={error} onRetry={reload} />;
  if (!data) return <Loading />;
  const { people, catalogs, stories } = data;
  const draft = savedHouse();
  const own = draft.done ? houseOf(draft) : null;
  const shown = own ?? EXAMPLE;
  return (
    <Page tabs>
      <div className="between page-logo">
        <Logo />
        <FullscreenButton />
      </div>
      <div className="side-by-side">
        <button type="button" className="home-card" onClick={() => navigate(own ? '/house' : '/start')}>
          <span className="tagged">
            <span className="sheet-paper cover">
              <SheetSvg sheet={frontSheet(shown, 'old', true)} />
            </span>
            {!own && <span className="tag">Namuna</span>}
          </span>
          <span className="who">
            <span className="row-text">
              <b>{own ? draft.name : 'Uyingizni 0 dan loyihalang'}</b>
              <span className="muted">{own ? `${sizeText(own.outerW, own.outerD)}, ${own.input.storeys} qavat, ${bedroomCount(own.input)} yotoqxona` : 'Reja, tashqi ko‘rinish, xonalar va katalog'}</span>
            </span>
            <span className="round-button">
              <ChevronRight size={20} aria-hidden="true" />
            </span>
          </span>
        </button>
        <div className="side-part">
          <Button onClick={() => navigate('/start')}>
            <Plus size={20} aria-hidden="true" /> Yangi loyiha
          </Button>
          <div className="home-ways">
            {waysOf(Boolean(own)).map(([to, name, about, Icon]) => (
              <button key={name} type="button" onClick={() => navigate(to)}>
                <span className="row-icon">
                  <Icon size={24} aria-hidden="true" />
                </span>
                <b>{name}</b>
                <span className="muted">{about}</span>
              </button>
            ))}
          </div>
          <OtherProjects title="Davom ettirish" />
          {catalogs > 0 && (
            <div className="card between">
              <b>Tuzilgan kataloglar</b>
              <span className="count">{formatNumber(catalogs)} ta</span>
            </div>
          )}
        </div>
      </div>
      <section className="group">
        <h2>Mijozlar uylari</h2>
        {stories.length > 0 && (
          <div className="cards">
            {stories.slice(0, SHOWN).map((s) => (
              <StoryCard key={s.id} story={s} />
            ))}
          </div>
        )}
        <div className="card rows">
          {stories.length > 0 ? (
            <NavRow to="/stories" icon={<Images size={22} aria-hidden="true" />} title="Hamma uylar va fikrlar" about={people > 0 ? `${formatNumber(people)} odam foydalandi` : 'Rasm, video va mijozlar so‘zi'} />
          ) : (
            <NavRow to="/stories" icon={<Images size={22} aria-hidden="true" />} title="Birinchi bo‘lib uyingizni ko‘rsating" about="Bu yerda faqat haqiqiy mijozlar uyi va bahosi chiqadi" />
          )}
        </div>
      </section>
    </Page>
  );
}
