import { BookOpen, House, Images } from 'lucide-react';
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
      <div className="tagged">
        <div className="sheet-paper">
          <SheetSvg sheet={frontSheet(shown, 'old', true)} />
        </div>
        {!own && <span className="tag">Namuna</span>}
      </div>
      <div className="title">
        <h1>Uyingizni yerdan pardozgacha rejalang</h1>
        <p className="muted">Reja, tashqi ko‘rinish, xonalar va katalog. Butun uy yoki faqat keragi.</p>
      </div>
      <Button onClick={() => navigate('/start')}>Boshlash</Button>
      {(own || last) && (
        <Group title="Davom ettirish">
          {own && (
            <NavRow
              to="/house"
              icon={<House size={22} aria-hidden="true" />}
              title="Uyim"
              about={`${sizeText(own.outerW, own.outerD)}, ${own.input.storeys} qavat, ${own.input.bedrooms} yotoqxona`}
            />
          )}
          {last && (
            <NavRow
              to={`/projects/${last.id}`}
              icon={<BookOpen size={22} aria-hidden="true" />}
              title="Hammom katalogi"
              about={`${formatNumber(last.input.length, 2)} × ${formatNumber(last.input.width, 2)} m, ${styleById(last.input.style).name}`}
            />
          )}
        </Group>
      )}
      {stories.length > 0 && (
        <section className="group">
          <h2>Mijozlarimiz uylari</h2>
          <div className="strip">
            {stories.slice(0, SHOWN).map((s) => (
              <StoryCard key={s.id} story={s} />
            ))}
          </div>
        </section>
      )}
      {people > 0 && (
        <div className="card counts">
          <div>
            <b>{formatNumber(people)}</b>
            <span className="muted">odam foydalandi</span>
          </div>
          <div>
            <b>{formatNumber(catalogs)}</b>
            <span className="muted">katalog tuzildi</span>
          </div>
        </div>
      )}
      <Group>
        {stories.length > 0 ? (
          <NavRow
            to="/stories"
            icon={<Images size={22} aria-hidden="true" />}
            title="Hamma uylar va fikrlar"
            about="Rasm, video va mijozlar so‘zi"
          />
        ) : (
          <NavRow
            to="/stories"
            icon={<Images size={22} aria-hidden="true" />}
            title="Mijozlar uylari va fikrlari"
            about="Hali chiqmagan. Bu yerda faqat haqiqiy mijozlarniki ko‘rinadi"
          />
        )}
      </Group>
    </Page>
  );
}
