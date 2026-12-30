import { Armchair, Bath, BedDouble, Calculator, CookingPot, House, Lamp, Sofa, Store, Tag, Trees, Warehouse } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { BUILDINGS, THINGS } from '../../shared/yard-things.js';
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
    ['Faqat hovli', 'Darvoza, garaj, bog‘, hovuz va boshqalar', Trees, () => go('hovli')],
    ['Bitta bino', 'Garaj, yozgi oshxona, molxona, tandir, hovuz', Warehouse, () => navigate('/start/building')],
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
        <NavRow to="/tools/calc" icon={icon(Calculator)} title="Material hisoblash" about="G‘isht, suvoq, plitka, bo‘yoq" />
        <NavRow to="/materials" icon={icon(Tag)} title="Material narxlari" about="Do‘konlar va telefonlari" />
      </Group>
    </Page>
  );
}

export function BuildingsPage() {
  return (
    <Page title="Qaysi bino?" about="Uysiz, alohida loyiha va katalog chiqadi.">
      <Group>
        {BUILDINGS.map((kind) => (
          <NavRow key={kind} to={`/building/${kind}`} title={THINGS[kind].name} about={THINGS[kind].about} />
        ))}
      </Group>
    </Page>
  );
}

export function InteriorPage() {
  const about = 'O‘lchami, devor, pol, gilam va mebel 3D da';
  return (
    <Page title="Qaysi xona?" about="Bitta xonani alohida bezasa ham bo‘ladi.">
      <Group>
        <NavRow to="/room/mehmonxona" icon={icon(Sofa)} title="Mehmonxona" about={about} />
        <NavRow to="/room/yotoqxona" icon={icon(BedDouble)} title="Yotoqxona" about={about} />
        <NavRow to="/room/oshxona" icon={icon(CookingPot)} title="Oshxona" about={about} />
        <NavRow to="/room/ish-xonasi" icon={icon(Lamp)} title="Ish xonasi" about={about} />
        <NavRow to="/new" icon={icon(Bath)} title="Hammom" about="Ko‘rinish, material, narx va PDF katalog" />
      </Group>
    </Page>
  );
}
