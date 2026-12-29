import { BookOpen, Boxes, House, Images, Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { styleById } from '../../shared/domain.js';
import { formatNumber } from '../../shared/format.js';
import { api } from '../api/client.js';
import hero from '../assets/hero-xona.webp';
import { Logo } from '../components/Logo.js';
import { StoryCard } from '../components/StoryCard.js';
import { Chevron, Failed, Group, Loading, NavRow, Page } from '../components/ui.js';
import { useAsync } from '../hooks/useAsync.js';
import { useSession } from '../lib/session.js';

const SHOWN = 6;

/** What the app gives, proof from other customers, then the two ways to make a catalog. Every number is counted from the database. */
export function HomePage() {
  const navigate = useNavigate();
  const { config } = useSession();
  const { data, error, reload } = useAsync(api.home, 'home');
  // Only a shortcut: the screen is complete without it.
  const last = useAsync(api.projects, 'last-catalog').data?.[0];
  if (error) return <Failed text={error} onRetry={reload} />;
  if (!data) return <Loading />;
  const { people, catalogs, stories } = data;
  return (
    <Page tabs>
      <Logo />
      <div className="title">
        <h1>Hammom ta’miriga nima kerak va qancha turadi</h1>
        <p className="muted">
          O‘lchamni yozasiz, ko‘rinishni tanlaysiz va materiallar, narx, do‘konlar yozilgan PDF katalog olasiz.
        </p>
      </div>
      {stories.length > 0 ? (
        <section className="group">
          <h2>Mijozlarimiz uylari</h2>
          <div className="strip">
            {stories.slice(0, SHOWN).map((s) => (
              <StoryCard key={s.id} story={s} />
            ))}
          </div>
        </section>
      ) : (
        <div className="tagged">
          <img className="photo hero" src={hero} alt="Yorug‘ hammom" width={800} height={600} />
          <span className="tag">AI chizgan namuna</span>
        </div>
      )}
      {last && (
        <Group>
          <NavRow
            to={`/projects/${last.id}`}
            icon={<BookOpen size={22} aria-hidden="true" />}
            title="Oxirgi katalogingiz"
            about={`${formatNumber(last.input.length, 2)} × ${formatNumber(last.input.width, 2)} m, ${styleById(last.input.style).name}`}
          />
        </Group>
      )}
      <section className="group">
        <h2>Katalogni qanday tuzasiz?</h2>
        <div className="ways">
          <button type="button" className="way first" onClick={() => navigate('/ai')}>
            <span className="disc">
              <Sparkles size={26} aria-hidden="true" />
            </span>
            <span className="row-text">
              <b>{config.aiEnabled ? 'AI tuzib bersin' : 'Dastur tuzib bersin'}</b>
              <span className="muted">Istagingizni yozasiz, qolganini {config.aiEnabled ? 'AI' : 'dastur'} tanlaydi</span>
            </span>
            <Chevron />
          </button>
          <button type="button" className="way" onClick={() => navigate('/new')}>
            <span className="disc">
              <Boxes size={26} aria-hidden="true" />
            </span>
            <span className="row-text">
              <b>O‘zim tuzaman</b>
              <span className="muted">Jihoz, rang va darajani 3D ichida o‘zingiz tanlaysiz</span>
            </span>
            <Chevron />
          </button>
        </div>
      </section>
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
        <NavRow
          to="/tools/plan"
          icon={<House size={22} aria-hidden="true" />}
          title="Uy rejasi va 3D"
          about="Butun uyni chizing, jihozlang va ichida yuring"
        />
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
