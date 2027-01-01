import { Armchair, Bath, BedDouble, Calculator, CookingPot, House, Lamp, Sofa, Store, Tag, Trees, Warehouse } from 'lucide-react';
import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { frontSheet, sizeText } from '../../shared/drawing.js';
import { BUILDINGS, THINGS } from '../../shared/yard-things.js';
import { Button } from '../components/Button.js';
import { SheetSvg } from '../components/SheetSvg.js';
import { Chevron, Group, Loading, NavRow, Notice, Page } from '../components/ui.js';
import { EMPTY_HOUSE, houseOf, saveHouse, savedHouse, type HouseDraft } from '../lib/house.js';

const icon = (Icon: typeof House) => <Icon size={24} aria-hidden="true" />;

/** The whole house or only the part one needs. Every way works alone. */
export function StartPage() {
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const wanted = (['uy', 'tashqi', 'hovli'] as const).find((g) => g === search.get('goal'));
  if (wanted) return savedHouse().done ? <HaveHouse goal={wanted} /> : <Begin goal={wanted} />;
  const go = (goal: HouseDraft['goal']) => {
    const draft = savedHouse();
    if (draft.done) return navigate(`/start?goal=${goal}`);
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

/** The chat knows already what is wanted: straight to the first question. */
function Begin({ goal }: { goal: 'uy' | 'tashqi' | 'hovli' }) {
  const navigate = useNavigate();
  useEffect(() => {
    saveHouse({ ...savedHouse(), goal });
    void navigate('/house/new', { replace: true });
  }, [goal, navigate]);
  return <Loading />;
}

/** There is a house already: go on with it, or put a new one in its place. */
function HaveHouse({ goal }: { goal: 'uy' | 'tashqi' | 'hovli' }) {
  const navigate = useNavigate();
  const draft = savedHouse();
  const house = houseOf(draft);
  const part = { uy: '', tashqi: 'tashqi ko‘rinishi', hovli: 'hovlisi' }[goal];
  return (
    <Page title={part ? `Qaysi uyning ${part}?` : 'Sizda uy loyihasi bor'} about="Shu loyihani davom ettirasizmi yoki yangisini boshlaysizmi?">
      {house && (
        <div className="card stack">
          <div className="sheet-paper">
            <SheetSvg sheet={frontSheet(house, 'old', true)} />
          </div>
          <p>
            <b>{draft.name}</b>, {sizeText(house.outerW, house.outerD)}
          </p>
          <Button
            onClick={() => {
              if (draft.goal !== goal) saveHouse({ ...draft, goal: 'uy' });
              navigate(goal === 'uy' ? '/house' : goal === 'tashqi' ? '/house/front' : '/house/plot', { replace: true });
            }}
          >
            Shu uy bilan davom etish
          </Button>
        </div>
      )}
      <Button
        mode="soft"
        onClick={() => {
          saveHouse({ ...EMPTY_HOUSE, goal });
          navigate('/house/new');
        }}
      >
        Yangi uy boshlash
      </Button>
      <Notice kind="info">Telefonda bitta uy loyihasi saqlanadi: yangisini boshlasangiz, “{draft.name}” o‘chadi. Chatga kelgan kataloglar qoladi.</Notice>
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
        <NavRow to="/catalogs" icon={icon(Bath)} title="Hammom" about="Ko‘rinish, material, narx va PDF katalog" />
      </Group>
    </Page>
  );
}
