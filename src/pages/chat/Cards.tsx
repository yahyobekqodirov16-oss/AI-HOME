import { ArrowRight, FileText, Maximize2, Search } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { PDF_NAMES, type ChatCard, type ChatList, type PdfPart } from '../../../shared/chat.js';
import { frontSheet, sizeText } from '../../../shared/drawing.js';
import { CALCULATORS } from '../../../shared/calculators.js';
import { styleById } from '../../../shared/domain.js';
import { missingNames, totalName } from '../../../shared/estimate.js';
import { formatNumber, formatShort, formatSom } from '../../../shared/format.js';
import { GUIDES } from '../../../shared/guides.js';
import { FOR_ENGINEER, quantities } from '../../../shared/house-lists.js';
import { bedroomCount, plotSotix, type House } from '../../../shared/house-maker.js';
import { BUILDINGS, THINGS } from '../../../shared/yard-things.js';
import { api } from '../../api/client.js';
import { Button, Spinner } from '../../components/Button.js';
import { SheetSvg } from '../../components/SheetSvg.js';
import { StylePhoto } from '../../components/StylePhoto.js';
import { Problem } from '../../components/ui.js';
import { useAsync } from '../../hooks/useAsync.js';
import { show } from '../../lib/chat.js';
import { useCity } from '../../lib/city.js';
import { houseOf, savedHouse, useHouseDraft, type HouseDraft } from '../../lib/house.js';
import { openPdf } from '../../lib/pdf.js';
import { ROOM_NAMES } from '../../lib/projects.js';
import { HOUSE_STEPS } from '../../lib/steps.js';
import { useBeside } from '../../lib/wide.js';
import { offersFor, plain } from '../MaterialPages.js';
import { OfferRow } from '../project/ListPages.js';
import { InTalk } from './Panel.js';
import { Row, Works } from './Works.js';

/** Opens an address over the talk. */
export type Open = (to: string) => void;
/** Goes on in the talk: a card where there is one, otherwise over it. */
export type Go = (name: string, to: string) => void;

/** One piece of work inside the talk. */
export function Card({ card, open, go }: { card: ChatCard; open: Open; go: Go }) {
  const draft = useHouseDraft();
  const house = useMemo(() => (draft.done ? houseOf(draft) : null), [draft]);
  const beside = useBeside();
  return (
    <div className="work-top">{inside()}</div>
  );
  function inside() {
  if (card.card === 'narx') return <PriceCard id={card.id} open={open} />;
  if (card.card === 'royxat') return <ListCard list={card.list} open={open} go={go} />;
  if (card.card === 'hammom') return <BathCard id={card.id} open={open} />;
  if (card.card === 'ishlar')
    return (
      <Framed>
        <h2>Tayyor ishlar</h2>
        <Works go={go} />
      </Framed>
    );
  if (house && card.card === 'pdf') return <PdfCard house={house} name={draft.name} part={card.part} />;
  if (house && card.card === 'miqdor') return <AmountsCard house={house} open={open} />;
  // In a wide window the steps of the house stand beside the talk, on a phone they are in it.
  if (!beside) return <InTalk to={houseAddress(card) ?? '/house/new'} open={open} />;
  if (house) return <HouseSummary house={house} draft={draft} open={open} />;
  return (
    <button type="button" className="chat-act main" onClick={() => open(houseAddress(card) ?? '/house/new')}>
      Uy tuzishni boshlash <ArrowRight size={18} aria-hidden="true" />
    </button>
  );
  }
}
/** The start of a house, or the step of it that the card speaks of. */
export function houseAddress(card: ChatCard): string | null {
  if (card.card === 'boshlash') return savedHouse().done ? STEP_OF[card.goal] : '/start?goal=uy';
  if (card.card === 'uy') return card.tab === 'ichi' ? '/house/design' : card.tab === 'olcham' ? '/house/edit' : STEP_OF[card.tab === 'reja' ? 'uy' : card.tab];
  return card.card === 'buyurtma' ? '/house/catalog' : null;
}
const STEP_OF = { uy: '/house/plan', tashqi: '/house/front', hovli: '/house/plot' } as const;

/** The house in the talk while its steps stand beside it. */
function HouseSummary({ house, draft, open }: { house: House; draft: HouseDraft; open: Open }) {
  const { input } = house;
  return (
    <div className="card stack work">
      <div className="sheet-paper">
        <SheetSvg sheet={frontSheet(house, 'old', true)} />
      </div>
      <span className="row-text">
        <b>{draft.name}</b>
        <span className="muted">
          {sizeText(house.outerW, house.outerD)}, {input.storeys} qavat, {bedroomCount(input)} yotoqxona, yer {formatNumber(plotSotix(input), 1)} sotix
        </span>
      </span>
      <div className="chips">
        {HOUSE_STEPS.map((s, i) => (
          <button key={s.id} type="button" className="chip" aria-pressed={draft.at === s.id} onClick={() => open(s.to)}>
            {i + 1}. {s.name}
          </button>
        ))}
      </div>
    </div>
  );
}

function AmountsCard({ house, open }: { house: House; open: Open }) {
  const groups = useMemo(() => quantities(house), [house]);
  return (
    <div className="card stack work">
      <h2>Uyga ketadigan material</h2>
      {groups.map((g, i) => (
        <details key={g.name} open={i === 0} className="work-list">
          <summary>{g.name}</summary>
          {g.lines.map((l) => (
            <div key={l.name} className="between">
              <span>{l.name}</span>
              <b className="number">
                {formatNumber(l.value, l.digits)} {l.unit}
              </b>
            </div>
          ))}
        </details>
      ))}
      <p className="muted">{FOR_ENGINEER}</p>
      <div className="work-foot">
        <button type="button" className="chip" onClick={() => open('/materials')}>
          Material narxlari
        </button>
      </div>
    </div>
  );
}

const SHOWN = 3;
function PriceCard({ id, open }: { id: string; open: Open }) {
  const [city] = useCity();
  const { data, error, reload } = useAsync(() => api.materials(city), city);
  const material = data?.materials.find((m) => m.id === id);
  if (error)
    return (
      <Framed>
        <Problem text={error} />
        <button type="button" className="chip" onClick={reload}>
          Qayta urinish
        </button>
      </Framed>
    );
  if (!data) return <Framed><Spinner /></Framed>;
  if (!material) return null;
  const offers = offersFor(data, id);
  return (
    <Framed>
      <div className="between">
        <b>{material.name}</b>
        <span className="muted">{material.packName}</span>
      </div>
      {offers.slice(0, SHOWN).map((o) => (
        <OfferRow key={o.shopId} offer={o} />
      ))}
      {offers.length === 0 && <p className="muted">Narxi topilmagan, do‘kondan so‘rash kerak.</p>}
      {offers.some((o) => o.isDemo) && <p className="error">Bu narxlar namuna, haqiqiy emas.</p>}
      <div className="work-foot">
        <button type="button" className="chip" onClick={() => open(`/materials/${id}`)}>
          {offers.length > SHOWN ? `Hamma ${offers.length} ta taklif va maslahat` : 'Yaqin do‘konlar va maslahat'}
        </button>
      </div>
    </Framed>
  );
}
const Framed = ({ children }: { children: ReactNode }) => <div className="card stack work">{children}</div>;


function PdfCard({ house, name, part }: { house: House; name: string; part: PdfPart }) {
  return (
    <Framed>
      <div className="between">
        <span className="row-text">
          <b>Chizmalar: {PDF_NAMES[part]}</b>
          <span className="muted">{name}, hozirgi holati, o‘lchamlari bilan</span>
        </span>
        <FileText size={28} className="brand" aria-hidden="true" />
      </div>
      <Button onClick={() => openPdf({ kind: 'chizma', name: `${name}, ${PDF_NAMES[part]}`, wanted: { house: house.input, part } })}>PDF ni ochish</Button>
      <p className="muted">Bu eskiz. Qurilishdan oldin arxitektor va muhandis tasdiqlashi shart.</p>
    </Framed>
  );
}

/** A bathroom catalog in the talk: what it costs, and its PDF. */
function BathCard({ id, open }: { id: string; open: Open }) {
  const { data, error, reload } = useAsync(() => api.project(id), id);
  if (error)
    return (
      <Framed>
        <Problem text={error} />
        <button type="button" className="chip" onClick={reload}>
          Qayta urinish
        </button>
      </Framed>
    );
  if (!data) return <Framed><Spinner /></Framed>;
  const { input, result } = data;
  const level = result.levels[input.level];
  const missing = missingNames(level);
  const name = `Hammom ${formatNumber(input.length, 2)} × ${formatNumber(input.width, 2)} m`;
  return (
    <Framed>
      <StylePhoto style={input.style} />
      <div>
        <b>
          {name}, {styleById(input.style).name}
        </b>
        <p className="muted">{totalName(level)}</p>
        <p className="total">{formatShort(level.total)}</p>
      </div>
      {missing.length > 0 && <p className="muted">Narxi topilmagani {missing.length} ta: {missing.slice(0, 3).join(', ')}. Haqiqiy jami bundan baland bo‘ladi.</p>}
      {result.isDemo ? <p className="error">Bu narxlar namuna, haqiqiy emas.</p> : result.labourIsDemo && <p className="muted">Ish haqi namuna raqam, ustadan so‘rang.</p>}
      <Button onClick={() => openPdf({ kind: 'hammom', name, id })}>PDF ni ochish</Button>
      <div className="work-foot">
        <button type="button" className="chip with-icon" onClick={() => open(`/projects/${id}`)}>
          <Maximize2 size={16} aria-hidden="true" /> 3D, material va xarid
        </button>
        <button type="button" className="chip" onClick={() => open(`/projects/${id}/edit`)}>
          O‘zgartirish
        </button>
      </div>
    </Framed>
  );
}

/** What can be chosen from, as rows of one card. */
function ListCard({ list, open, go }: { list: ChatList; open: Open; go: Go }) {
  if (list === 'narxlar') return <PricesCard />;
  const [title, rows] = CHOICES[list];
  return (
    <Framed>
      <h2>{title}</h2>
      <div className="rows">
        {rows.map(([name, about, to]) => (
          // A new house may take the place of the old one, so that is asked first.
          <Row key={to} title={name} about={about} onClick={() => (to.startsWith('/start?') ? open(to) : go(name, to))} />
        ))}
      </div>
    </Framed>
  );
}
const ROOM_ABOUT = 'O‘lchami, devor, pol va mebel 3D da';
const CHOICES: Record<Exclude<ChatList, 'narxlar'>, readonly [string, readonly (readonly [string, string, string])[]]> = {
  yangi: [
    'Sizga nima kerak?',
    [
      ['Butun uy', 'Yer, reja, tashqi ko‘rinish va xonalar', '/start?goal=uy'],
      ['Faqat tashqi ko‘rinish', 'Uyning fasadi', '/start?goal=tashqi'],
      ['Faqat hovli', 'Darvoza, garaj, bog‘, hovuz', '/start?goal=hovli'],
      ['Bitta xona', 'Mehmonxona, yotoqxona, oshxona', '/start/interior'],
      ['Hammom', 'Ko‘rinish, material, narx', '/catalogs'],
      ['Bitta bino', 'Garaj, molxona, tandir', '/start/building'],
    ],
  ],
  xona: [
    'Qaysi xona?',
    [...Object.entries(ROOM_NAMES).map(([kind, name]) => [name, ROOM_ABOUT, `/room/${kind}`] as const), ['Hammom', 'Ko‘rinish, material, narx va PDF', '/catalogs']],
  ],
  bino: ['Qaysi bino?', BUILDINGS.map((kind) => [THINGS[kind].name, THINGS[kind].about, `/building/${kind}`] as const)],
  hammom: [
    'Hammom',
    [
      ['AI tuzib bersin', 'O‘lcham va xohishni yozasiz', '/ai'],
      ['O‘zim tuzaman', 'O‘lcham, jihoz, uslub', '/new'],
      ['Uslubdan boshlash', 'Tayyor ko‘rinishlar', '/tools/styles'],
      ['Kataloglarim', 'Oldin tuzilganlari', '/ishlar'],
    ],
  ],
  hisob: ['Nimani hisoblaymiz?', CALCULATORS.map((c) => [c.name, c.about, `/tools/calc/${c.id}`] as const)],
  maslahat: ['Maslahatlar', GUIDES.map((g) => [g.title, g.about, `/tools/guides/${g.id}`] as const)],
};

const FOUND = 6;
function PricesCard() {
  const [city] = useCity();
  const [text, setText] = useState('');
  const { data, error, reload } = useAsync(() => api.materials(city), city);
  const found = useMemo(() => {
    if (!data) return [];
    const priced = new Set(data.offers.map((o) => o.materialId));
    return data.materials.filter((m) => plain(m.name).includes(plain(text.trim()))).sort((a, b) => Number(priced.has(b.id)) - Number(priced.has(a.id)));
  }, [data, text]);
  return (
    <Framed>
      <h2>Material narxlari</h2>
      <label className="search">
        <Search size={20} aria-hidden="true" />
        <input type="search" value={text} placeholder="Masalan: sement" aria-label="Material qidirish" onChange={(e) => setText(e.target.value)} />
      </label>
      {error && (
        <>
          <Problem text={error} />
          <button type="button" className="chip" onClick={reload}>
            Qayta urinish
          </button>
        </>
      )}
      {!data && !error && <Spinner />}
      {data && (
        <div className="rows">
          {found.slice(0, FOUND).map((m) => {
            const cheapest = offersFor(data, m.id)[0];
            return (
              <Row
                key={m.id}
                title={m.name}
                about={cheapest ? `${m.packName}: ${formatSom(cheapest.price)} dan` : `${m.packName}: narxi topilmagan`}
                onClick={() => show(`${m.name} narxi`, 'Topilgan takliflar:', [{ kind: 'och', name: m.name, to: `/materials/${m.id}` }])}
              />
            );
          })}
        </div>
      )}
      {data && found.length === 0 && <p className="muted">Topilmadi. Boshqacha yozib ko‘ring.</p>}
      {found.length > FOUND && <p className="muted">Yana {found.length - FOUND} ta bor, nomini yozib toping.</p>}
    </Framed>
  );
}
