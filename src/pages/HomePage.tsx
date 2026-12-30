import { BookOpen, ChevronRight, Images, Plus } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { frontSheet, sizeText } from '../../shared/drawing.js';
import { styleById } from '../../shared/domain.js';
import { formatNumber } from '../../shared/format.js';
import { api } from '../api/client.js';
import { Button } from '../components/Button.js';
import { SheetSvg } from '../components/SheetSvg.js';
import { Logo } from '../components/Logo.js';
import { StoryCard } from '../components/StoryCard.js';
import { Failed, Group, Loading, NavRow, Page } from '../components/ui.js';
import { useAsync } from '../hooks/useAsync.js';
import { EMPTY_HOUSE, houseOf, savedHouse } from '../lib/house.js';

const SHOWN = 6;
/** Drawn by the same code as the customer's own house, until there is one. */
const EXAMPLE = houseOf({ ...EMPTY_HOUSE, plotLength: '30', plotWidth: '20', storeys: 2 })!;

/** What the app gives, the way in, then proof from other customers. Every number is counted from the database. */
export function HomePage() {
  const navigate = useNavigate();
  const { data, error, reload } = useAsync(api.home, 'home');
  // Only a shortcut: the screen is complete without it.
  const last = useAsync(api.projects, 'last-catalog').data?.[0];
  if (error) return <Failed text={error} onRetry={reload} />;
  if (!data) return <Loading />;
  const { people, catalogs, stories } = data;
  const draft = savedHouse();
  const own = draft.done ? houseOf(draft) : null;
  const shown = own ?? EXAMPLE;
  return (
    <Page tabs>
      <Logo />
      {catalogs > 0 && (
        <div className="card between">
          <b>Tuzilgan kataloglar</b>
          <span className="count">{formatNumber(catalogs)} ta</span>
        </div>
      )}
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
            <span className="muted">{own ? `${sizeText(own.outerW, own.outerD)}, ${own.input.storeys} qavat, ${own.input.bedrooms} yotoqxona` : 'Reja, tashqi ko‘rinish, xonalar va katalog'}</span>
          </span>
          <span className="round-button">
            <ChevronRight size={20} aria-hidden="true" />
          </span>
        </span>
      </button>
      <Button onClick={() => navigate('/start')}>
        <Plus size={20} aria-hidden="true" /> Yangi loyiha
      </Button>
      {last && (
        <Group title="Davom ettirish">
          <NavRow
            to={`/projects/${last.id}`}
            icon={<BookOpen size={22} aria-hidden="true" />}
            title="Hammom katalogi"
            about={`${formatNumber(last.input.length, 2)} × ${formatNumber(last.input.width, 2)} m, ${styleById(last.input.style).name}`}
          />
        </Group>
      )}
      <section className="group">
        <h2>Mijozlar uylari</h2>
        {stories.slice(0, SHOWN).map((s) => (
          <StoryCard key={s.id} story={s} />
        ))}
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
