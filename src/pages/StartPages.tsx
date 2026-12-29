import { Armchair, Bath, Calculator, House, LayoutGrid, PencilRuler, Store, Tag } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Chevron, Group, NavRow, Page } from '../components/ui.js';
import { saveHouse, savedHouse, type HouseDraft } from '../lib/house.js';

const icon = (Icon: typeof House) => <Icon size={24} aria-hidden="true" />;

/** The whole house or only the part one needs. Every way works alone. */
export function StartPage() {
  const navigate = useNavigate();
  const go = (goal: HouseDraft['goal']) => {
    const draft = savedHouse();
    saveHouse({ ...draft, goal });
    navigate('/house/new');
  };
  const ways = [
    ['Butun uyni 0 dan', 'Yer, uy rejasi, tashqi ko‘rinish va xonalar birga', House, () => go('uy')],
    ['Faqat interyer', 'Xonani tanlaysiz va ichini bezaysiz', Armchair, () => navigate('/start/interior')],
    ['Faqat eksteryer', 'Uyning tashqi ko‘rinishi va fasadi', Store, () => go('tashqi')],
  ] as const;
  return (
    <Page title="Sizga nima kerak?" about="Keyin boshqasini ham qo‘shsa bo‘ladi.">
      <div className="ways">
        {ways.map(([name, about, Icon, open]) => (
          <button key={name} type="button" className="way" onClick={open}>
            <span className="disc">
              <Icon size={26} aria-hidden="true" />
            </span>
            <span className="row-text">
              <b>{name}</b>
              <span className="muted">{about}</span>
            </span>
            <Chevron />
          </button>
        ))}
      </div>
      <Group title="Yoki bitta bo‘lim">
        <NavRow to="/tools/plan" icon={icon(PencilRuler)} title="Uy rejasini o‘zim chizaman" about="Devor, eshik, mebel va 3D" />
        <NavRow to="/tools/calc" icon={icon(Calculator)} title="Material hisoblash" about="G‘isht, suvoq, plitka, bo‘yoq" />
        <NavRow to="/materials" icon={icon(Tag)} title="Material narxlari" about="Do‘konlar va telefonlari" />
      </Group>
    </Page>
  );
}

export function InteriorPage() {
  return (
    <Page title="Qaysi xona?" about="Bitta xonani alohida bezasa ham bo‘ladi.">
      <Group>
        <NavRow to="/new" icon={icon(Bath)} title="Hammom" about="Ko‘rinish, material, narx va PDF katalog" />
        <NavRow
          to="/tools/plan"
          icon={icon(LayoutGrid)}
          title="Yotoqxona, mehmonxona, oshxona"
          about="Xonani chizib, tayyor mebel, pol va devor rangini tanlaysiz"
        />
      </Group>
    </Page>
  );
}
