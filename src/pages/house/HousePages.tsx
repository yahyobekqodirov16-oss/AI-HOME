import { Bath, BookOpen, Box, House as HouseIcon, LayoutPanelLeft, ListChecks, MapPinned, Pencil } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { frontSheet, planSheet, plotSheet, sectionSheet, sizeText, type Sheet } from '../../../shared/drawing.js';
import { formatNumber } from '../../../shared/format.js';
import { FOR_ENGINEER, houseAreas, quantities, roomRows } from '../../../shared/house-lists.js';
import { FRONTS, makeHouse, plotSotix, type House, type HouseSpace } from '../../../shared/house-maker.js';
import { Button } from '../../components/Button.js';
import { Inside3D, Outside3D } from '../../components/House3D.js';
import { SheetCard, SheetSvg } from '../../components/SheetSvg.js';
import { Group, NavRow, Notice, Page, Segments } from '../../components/ui.js';
import { levelId, type HouseViewer } from '../../lib/house-pictures.js';
import { useSession } from '../../lib/session.js';
import { emptyDraft, saveDraft, savedDraft, sizeText as typed } from '../../lib/sizes.js';
import { useHouse } from './data.js';

const IN_MM = 'Zanjirdagi raqamlar millimetrda';
const m2 = (value: number) => `${formatNumber(value, 1)} m²`;
const icon = (Icon: typeof Bath) => <Icon size={24} aria-hidden="true" />;

/** The house's bathroom with its real sizes becomes the start of a bathroom catalog. */
function useBathCatalog() {
  const navigate = useNavigate();
  const { config } = useSession();
  return (house: House, room: HouseSpace) => {
    const {
      layout: _layout,
      doorAt: _door,
      ...draft
    } = savedDraft(
      emptyDraft(config.cities),
      config.cities.map((c) => c.name),
    );
    const door = house.floors.flatMap((f) => f.gaps).find((g) => g.id === `${room.id}-eshik`);
    saveDraft({
      ...draft,
      length: typed(Math.max(room.w, room.d) / 1000),
      width: typed(Math.min(room.w, room.d) / 1000),
      height: '2,7',
      ...(door && { doorWidth: typed(door.width / 1000), doorHeight: typed(door.height / 1000) }),
    });
    navigate('/new');
  };
}
const bathsOf = (house: House) => house.floors.flatMap((f) => f.rooms.filter((r) => r.use === 'bathroom'));

export function HousePage() {
  const navigate = useNavigate();
  const { house } = useHouse();
  const { input } = house;
  const areas = houseAreas(house);
  const openBath = useBathCatalog();
  return (
    <Page title="Uyim" tabs>
      <button
        type="button"
        className="sheet-paper block plain"
        aria-label="Tashqi ko‘rinishni ochish"
        onClick={() => navigate('/house/front')}
      >
        <SheetSvg sheet={frontSheet(house, 'old', true)} />
      </button>
      <dl className="facts card">
        <div>
          <dt>Uy o‘lchami</dt>
          <dd>{sizeText(house.outerW, house.outerD)}</dd>
        </div>
        <div>
          <dt>Xonalar maydoni</dt>
          <dd>{m2(areas.living)}</dd>
        </div>
        <div>
          <dt>Qavat va yotoqxona</dt>
          <dd>
            {input.storeys} qavat, {input.bedrooms} ta
          </dd>
        </div>
        <div>
          <dt>Yer</dt>
          <dd>{formatNumber(plotSotix(input), 1)} sotix</dd>
        </div>
      </dl>
      <Button onClick={() => navigate('/house/catalog')}>Uy katalogini olish</Button>
      <Group title="Loyiha">
        <NavRow
          to="/house/plan"
          icon={icon(LayoutPanelLeft)}
          title="Uy rejasi"
          about="Xonalar, eshik va derazalar o‘lchami bilan"
        />
        <NavRow to="/house/inside" icon={icon(Box)} title="Ichi 3D da" about="Mebeli bilan, ichida yurib ko‘ring" />
        <NavRow to="/house/front" icon={icon(HouseIcon)} title="Tashqi ko‘rinish" about="3D, fasadlar va kesim" />
        <NavRow to="/house/plot" icon={icon(MapPinned)} title="Yer va hovli" about="Uy yerning qayerida turadi" />
        <NavRow to="/house/materials" icon={icon(ListChecks)} title="Material miqdori" about="G‘isht, suvoq, bo‘yoq, plitka" />
      </Group>
      <Group title="Xonalar dizayni" note="Yotoqxona, mehmonxona va oshxona dizayni keyingi qadamda qo‘shiladi.">
        {bathsOf(house).map((room) => (
          <button key={room.id} type="button" className="row nav" onClick={() => openBath(house, room)}>
            <span className="row-icon">{icon(Bath)}</span>
            <span className="row-text">
              <span>{room.name}</span>
              <span className="muted">{sizeText(room.w, room.d)}, ko‘rinish, narx va katalog</span>
            </span>
          </button>
        ))}
        <NavRow to="/catalogs" icon={icon(BookOpen)} title="Hammom kataloglarim" />
      </Group>
      <Group>
        <NavRow to="/house/edit" icon={icon(Pencil)} title="Javoblarni o‘zgartirish" about="Yer, qavat, yotoqxona, ko‘rinish" />
      </Group>
    </Page>
  );
}

function Floors({ house, value, onChange }: { house: House; value: number; onChange: (floor: number) => void }) {
  if (house.floors.length < 2) return null;
  return (
    <Segments
      label="Qavat"
      options={house.floors.map((_, i) => [String(i), `${i + 1}-qavat`] as const)}
      value={String(value)}
      onChange={(v) => onChange(Number(v))}
    />
  );
}

export function HouseSchemePage() {
  const { house } = useHouse();
  const [floor, setFloor] = useState(0);
  const sheet = useMemo(() => planSheet(house, floor), [house, floor]);
  const rows = roomRows(house).filter((r) => r.number.startsWith(String(floor + 1)));
  return (
    <Page title="Uy rejasi">
      <Floors house={house} value={floor} onChange={setFloor} />
      <SheetCard key={floor} sheet={sheet} note={IN_MM} />
      <Group title="Xonalar" note="E: eshik, D: deraza. Shift balandligi 2,70 m.">
        {rows.map((r) => (
          <div key={r.id} className="row">
            <span className="row-text">
              <span>{r.name}</span>
              <span className="muted">
                {r.number}, {r.size}
              </span>
            </span>
            <span className="value">{m2(r.floor)}</span>
          </div>
        ))}
      </Group>
      <Notice kind="info">Bu eskiz reja. Qurilishdan oldin uni arxitektor va muhandis tasdiqlashi shart.</Notice>
    </Page>
  );
}

const VIEWS = [
  ['3d', '3D'],
  ['old', 'Old'],
  ['orqa', 'Orqa'],
  ['ong', 'Yon'],
  ['kesim', 'Kesim'],
] as const;
type View = (typeof VIEWS)[number][0];
export function HouseFrontPage() {
  const { house, change } = useHouse();
  const [view, setView] = useState<View>('3d');
  const sheet: Sheet | null = view === '3d' ? null : view === 'kesim' ? sectionSheet(house) : frontSheet(house, view);
  return (
    <Page title="Tashqi ko‘rinish">
      <Segments label="Ko‘rinish" options={VIEWS} value={view} onChange={setView} />
      {sheet ? (
        <SheetCard key={view} sheet={sheet} note={`${IN_MM}, balandlik metrda`} />
      ) : (
        <>
          <Outside3D house={house} />
          <p className="muted inset">Yonga surib aylantiring.</p>
        </>
      )}
      <section className="group">
        <h2>Uslubni almashtirish</h2>
        <div className="chips">
          {FRONTS.map(({ id, name }) => (
            <button
              key={id}
              type="button"
              className="chip"
              aria-pressed={house.input.front === id}
              disabled={!makeHouse({ ...house.input, front: id })}
              onClick={() => change({ front: id })}
            >
              {name}
            </button>
          ))}
        </div>
      </section>
      <Group>
        <NavRow
          to="/house/catalog"
          icon={icon(BookOpen)}
          title="Katalogni olish"
          about="Hamma chizma va jadvallar bitta PDF da"
        />
      </Group>
    </Page>
  );
}

export function HouseInsidePage() {
  const { house } = useHouse();
  const viewer = useRef<HouseViewer | null>(null);
  const [ready, setReady] = useState(false);
  const [floor, setFloor] = useState(0);
  const [way, setWay] = useState<'orbit' | 'top' | 'walk'>('orbit');
  return (
    <Page title="Ichi 3D da">
      <Floors
        house={house}
        value={floor}
        onChange={(next) => {
          setFloor(next);
          viewer.current?.level(levelId(next));
        }}
      />
      <Inside3D
        house={house}
        onReady={(v) => {
          viewer.current = v;
          v.level(levelId(floor));
          setReady(true);
        }}
      />
      {ready && (
        <Segments
          label="Qarash"
          options={[
            ['orbit', 'Yonidan'],
            ['top', 'Tepadan'],
            ['walk', 'Ichida yurish'],
          ]}
          value={way}
          onChange={(next) => {
            setWay(next);
            viewer.current?.view(next);
          }}
        />
      )}
      <p className="muted inset">Raqamlar xonaning devordan devorgacha o‘lchami. Mebel shakli namuna.</p>
    </Page>
  );
}

export function PlotPage() {
  const { house } = useHouse();
  return (
    <Page title="Yer va hovli">
      <SheetCard sheet={plotSheet(house)} note={IN_MM} />
      <Notice>
        Qo‘shni yerga va ko‘chagacha qancha masofa kerakligini tuman qurilish bo‘limidan aniqlang. Chizmada kamida 1 m
        qoldirilgan, bu rasmiy me’yor emas.
      </Notice>
    </Page>
  );
}

export function HouseListsPage() {
  const { house } = useHouse();
  return (
    <Page title="Xonalar va pardoz">
      <Group>
        {roomRows(house).map((r) => (
          <div key={r.number} className="row">
            <span className="row-text">
              <span>
                {r.number}. {r.name}
              </span>
              <span className="muted">
                Pol {m2(r.floor)}, {r.floorFinish.toLowerCase()}. Devor {m2(r.walls)}, {r.wallFinish.toLowerCase()}
              </span>
            </span>
          </div>
        ))}
      </Group>
    </Page>
  );
}

export function HouseMaterialsPage() {
  const { house } = useHouse();
  return (
    <Page title="Material miqdori" about="Shu uy chizmasidagi devor va xonalardan hisoblangan.">
      {quantities(house).map((g) => (
        <Group key={g.name} title={g.name} note={g.about}>
          {g.lines.map((l) => (
            <div key={l.name} className="row">
              <span className="row-text">
                <span>{l.name}</span>
                {l.packs && <span className="muted">{l.packs}</span>}
              </span>
              <span className="value">
                {formatNumber(l.value, l.digits)} {l.unit}
              </span>
            </div>
          ))}
        </Group>
      ))}
      <Group>
        <NavRow to="/house/materials/rooms" title="Xonalar va pardoz" about="Har xonaning pol va devor maydoni" />
        <NavRow to="/materials" title="Material narxlari" />
      </Group>
      <Notice>{FOR_ENGINEER}</Notice>
    </Page>
  );
}
