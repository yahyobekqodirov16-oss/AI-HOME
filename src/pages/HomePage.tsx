import { Boxes, House, Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { formatNumber } from '../../shared/format.js';
import { api } from '../api/client.js';
import hero from '../assets/hero-xona.webp';
import { Logo } from '../components/Logo.js';
import { StoryCard } from '../components/StoryCard.js';
import { Chevron, Failed, Group, Loading, NavRow, Page } from '../components/ui.js';
import { useAsync } from '../hooks/useAsync.js';

const SHOWN = 6;

/** Other customers' homes first, then the two ways to make a catalog. Every number is counted from the database. */
export function HomePage() {
  const navigate = useNavigate();
  const { data, error, reload } = useAsync(api.home, 'home');
  if (error) return <Failed text={error} onRetry={reload} />;
  if (!data) return <Loading />;
  const { people, catalogs, stories } = data;
  return (
    <Page tabs>
      <Logo />
      {stories.length > 0 ? (
        <section className="group">
          <h1>Mijozlarimiz uylari</h1>
          <div className="strip">
            {stories.slice(0, SHOWN).map((s) => (
              <StoryCard key={s.id} story={s} />
            ))}
          </div>
        </section>
      ) : (
        <>
          <div className="tagged">
            <img className="photo hero" src={hero} alt="Yorug‘ hammom" width={800} height={600} />
            <span className="tag">AI chizgan namuna</span>
          </div>
          <div className="title">
            <h1>Hammom ta’miri: dizayn, material va narx bitta katalogda</h1>
          </div>
        </>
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
      <section className="group">
        <h2>Katalogni qanday tuzasiz?</h2>
        <div className="ways">
          <button type="button" className="way first" onClick={() => navigate('/ai')}>
            <span className="disc">
              <Sparkles size={26} aria-hidden="true" />
            </span>
            <span className="row-text">
              <b>AI tuzib bersin</b>
              <span className="muted">Istagingiz va byudjetni yozasiz, qolganini AI tanlaydi</span>
            </span>
            <Chevron />
          </button>
          <button type="button" className="way" onClick={() => navigate('/new')}>
            <span className="disc">
              <Boxes size={26} aria-hidden="true" />
            </span>
            <span className="row-text">
              <b>O‘zim tuzaman</b>
              <span className="muted">3D ustaxonada jihoz, rang va materialni o‘zingiz tanlaysiz</span>
            </span>
            <Chevron />
          </button>
        </div>
      </section>
      <Group>
        <NavRow
          to="/tools/plan"
          icon={<House size={22} aria-hidden="true" />}
          title="Uy rejasi va 3D"
          about="Butun uyni chizing, jihozlang va ichida yuring"
        />
        {stories.length > 0 ? (
          <NavRow to="/stories" title="Hamma uylar va fikrlar" about="Rasm, video va mijozlar so‘zi" />
        ) : (
          <NavRow
            to="/stories"
            title="Mijozlar uylari va fikrlari"
            about="Hali chiqmagan. Bu yerda faqat haqiqiy mijozlarniki ko‘rinadi"
          />
        )}
        <NavRow to="/stories/new" title="Uyingizni ko‘rsating" about="Rasm, video yoki fikr qoldiring" />
      </Group>
    </Page>
  );
}
