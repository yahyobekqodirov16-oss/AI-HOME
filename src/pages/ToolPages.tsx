import { Calculator, FolderCheck, Images, Lightbulb, LifeBuoy, Settings } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { STYLES } from '../../shared/domain.js';
import { GUIDES } from '../../shared/guides.js';
import { StylePhoto } from '../components/StylePhoto.js';
import { Empty, Group, NavRow, Page } from '../components/ui.js';
import { onWeb } from '../lib/web.js';
import { api } from '../api/client.js';
import { clearAllTalks } from '../lib/chat.js';
import { useSession } from '../lib/session.js';
import { emptyDraft, saveDraft, savedDraft } from '../lib/sizes.js';

export function ToolsPage() {
  const { user, guest } = useSession();
  return (
    <Page title="Yana" about="Hisoblash, maslahat va yordam" tabs>
      <Group title="Asboblar">
        <NavRow to="/ishlar" icon={<FolderCheck size={22} aria-hidden="true" />} title="Tayyor ishlar" about="Loyihalar, kataloglar va PDF" />
        <NavRow to="/tools/calc" icon={<Calculator size={22} aria-hidden="true" />} title="Kalkulyatorlar" about="Plitka, bo‘yoq, beton va boshqa" />
        <NavRow to="/tools/guides" icon={<Lightbulb size={22} aria-hidden="true" />} title="Maslahatlar" about="O‘lchash, usta, xarid" />
        <NavRow to="/stories" icon={<Images size={22} aria-hidden="true" />} title="Mijozlar uylari" about="Rasm, video va fikrlar" />
      </Group>
      <Group>
        <NavRow
          to="/tools/help"
          icon={<LifeBuoy size={22} aria-hidden="true" />}
          title="Yordam so‘rash"
          about="Telefon qoldiring, o‘zimiz qo‘ng‘iroq qilamiz"
        />
        {user.isAdmin && (
          <NavRow
            to="/admin"
            icon={<Settings size={22} aria-hidden="true" />}
            title="Boshqaruv"
            about="Arizalar, fikrlar, narxlar, statistika"
          />
        )}
      </Group>
      {onWeb() && (
        <Group title="Hisobim">
          <button
            type="button"
            className="row"
            onClick={() => {
              // The next person in this browser should not read the talk.
              if (!guest) {
                api.signOut();
                clearAllTalks();
              }
              else return void api.signInNow().then(() => window.location.reload(), () => undefined);
              window.location.reload();
            }}
          >
            <span className="row-text">
              <span>{guest ? 'Telegram orqali kirish' : 'Chiqish'}</span>
              <span className="muted">{guest ? 'Kataloglarni olish va saqlash uchun' : `${user.firstName} bo‘lib kirgansiz`}</span>
            </span>
          </button>
        </Group>
      )}
    </Page>
  );
}

export function StylesPage() {
  const navigate = useNavigate();
  const { config } = useSession();
  return (
    <Page title="Hammom uslublari" about="Birini tanlang va shu ko‘rinishda katalog tuzing. Rasmlarni AI chizgan.">
      <div className="cards">
        {STYLES.map((s) => (
          <button
            key={s.id}
            type="button"
            className="home-card"
            onClick={() => {
              const draft = savedDraft(
                emptyDraft(config.cities),
                config.cities.map((c) => c.name),
              );
              saveDraft({ ...draft, style: s.id });
              navigate('/new');
            }}
          >
            <span className="tagged">
              <StylePhoto style={s.id} />
              <span className="tag">AI chizgan</span>
            </span>
            <b>{s.name}</b>
            <span className="muted">{s.about}</span>
          </button>
        ))}
      </div>
    </Page>
  );
}

export function GuidesPage() {
  return (
    <Page title="Maslahatlar" about="Qisqa va oddiy">
      <Group>
        {GUIDES.map((g) => (
          <NavRow key={g.id} to={`/tools/guides/${g.id}`} title={g.title} about={g.about} />
        ))}
      </Group>
    </Page>
  );
}

export function GuidePage() {
  const { id } = useParams();
  const guide = GUIDES.find((g) => g.id === id);
  if (!guide) {
    return (
      <Page>
        <Empty icon={<Lightbulb size={28} aria-hidden="true" />} title="Bunday maslahat yo‘q" />
      </Page>
    );
  }
  return (
    <Page title={guide.title} about={guide.about}>
      {guide.parts.map((p) => (
        <section key={p.title} className="group">
          <h2>{p.title}</h2>
          <div className="card">
            <ul className="steps">
              {p.items.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </div>
        </section>
      ))}
    </Page>
  );
}
