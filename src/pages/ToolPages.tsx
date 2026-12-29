import {
  Boxes,
  Calculator,
  House,
  Images,
  Lightbulb,
  LifeBuoy,
  Palette,
  Settings,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { STYLES } from '../../shared/domain.js';
import { GUIDES } from '../../shared/guides.js';
import { StylePhoto } from '../components/StylePhoto.js';
import { Empty, Group, NavRow, Page } from '../components/ui.js';
import { useSession } from '../lib/session.js';
import { emptyDraft, saveDraft, savedDraft } from '../lib/sizes.js';

const TOOLS: [string, LucideIcon, string, string][] = [
  ['/tools/plan', House, 'Uy rejasi va 3D', 'Butun uyni chizing va jihozlang'],
  ['/tools/calc', Calculator, 'Kalkulyatorlar', 'Plitka, bo‘yoq, beton va boshqa'],
  ['/tools/styles', Palette, 'Uslublar', 'Tayyor ko‘rinishlar'],
  ['/tools/guides', Lightbulb, 'Maslahatlar', 'O‘lchash, usta, xarid'],
  ['/stories', Images, 'Mijozlar uylari', 'Rasm, video va fikrlar'],
];

export function ToolsPage() {
  const navigate = useNavigate();
  const { user, config } = useSession();
  return (
    <Page title="Bo‘limlar" about="Hamma asboblar bitta joyda" tabs>
      {/* The same two names as on the first screen. */}
      <Group title="Katalog tuzish">
        <NavRow
          to="/ai"
          icon={<Sparkles size={22} aria-hidden="true" />}
          title={config.aiEnabled ? 'AI tuzib bersin' : 'Dastur tuzib bersin'}
          about="Istagingiz bo‘yicha"
        />
        <NavRow to="/new" icon={<Boxes size={22} aria-hidden="true" />} title="O‘zim tuzaman" about="3D ustaxonada" />
      </Group>
      <h2 className="inset">Asboblar</h2>
      <div className="grid">
        {TOOLS.map(([to, Icon, name, about]) => (
          <button key={to} type="button" className="tile" onClick={() => navigate(to)}>
            <Icon size={26} aria-hidden="true" />
            <b>{name}</b>
            <span className="muted">{about}</span>
          </button>
        ))}
      </div>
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
    </Page>
  );
}

export function StylesPage() {
  const navigate = useNavigate();
  const { config } = useSession();
  return (
    <Page title="Uslublar" about="Birini tanlang va shu ko‘rinishda katalog tuzing. Rasmlarni AI chizgan.">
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
