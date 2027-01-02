import { Armchair, Bath, FileClock, FileText, House as HouseIcon, Warehouse } from 'lucide-react';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { ORDER_STATUS_NAMES, styleById, type CatalogOrder } from '../../../shared/domain.js';
import { totalName } from '../../../shared/estimate.js';
import { sizeText } from '../../../shared/drawing.js';
import { formatDate, formatNumber, formatShort } from '../../../shared/format.js';
import { bedroomCount, makeHouse } from '../../../shared/house-maker.js';
import { THINGS, isBuilding } from '../../../shared/yard-things.js';
import { api } from '../../api/client.js';
import { Spinner } from '../../components/Button.js';
import { Chevron, Page, Problem } from '../../components/ui.js';
import { useAsync } from '../../hooks/useAsync.js';
import { houseOf, useHouseDraft } from '../../lib/house.js';
import { openPdf } from '../../lib/pdf.js';
import { savedParts } from '../../lib/projects.js';
import type { Go } from './Cards.js';

const PART_NAMES = { uy: 'Butun uy', interyer: 'Interyer', eksteryer: 'Tashqi ko‘rinish', hovli: 'Hovli', xona: 'Bitta xona' } as const;
const nameOf = (part: CatalogOrder['part']): string => (isBuilding(part) ? THINGS[part].name : PART_NAMES[part]);

export function Row({ icon, title, about, onClick, end }: { icon?: ReactNode; title: string; about?: string; onClick?: () => void; end?: ReactNode }) {
  const inside = (
    <>
      {icon && <span className="row-icon">{icon}</span>}
      <span className="row-text">
        <span>{title}</span>
        {about && <span className="muted">{about}</span>}
      </span>
      {end ?? (onClick && <Chevron />)}
    </>
  );
  return onClick ? (
    <button type="button" className="row nav" onClick={onClick}>
      {inside}
    </button>
  ) : (
    <div className="row">{inside}</div>
  );
}

/** Everything the customer has made: each thing opens right here. */
export function Works({ go }: { go: Go }) {
  const draft = useHouseDraft();
  const house = draft.done ? houseOf(draft) : null;
  const parts = savedParts();
  const { data, error, reload } = useAsync(async () => {
    const [orders, baths] = await Promise.all([api.orders(), api.projects()]);
    return { orders, baths };
  }, 'works');
  const nothing = !house && parts.length === 0 && data && data.orders.length === 0 && data.baths.length === 0;
  return (
    <>
      {nothing && <p className="muted">Hali tayyor ish yo‘q. Nima kerakligini yozing, tuzilgan hamma narsa shu yerda turadi.</p>}
      {(house || parts.length > 0) && (
        <div className="rows">
          {house && (
            <>
              <Row
                icon={<HouseIcon size={22} aria-hidden="true" />}
                title={draft.name}
                about={`${sizeText(house.outerW, house.outerD)}, ${house.input.storeys} qavat, ${bedroomCount(house.input)} yotoqxona`}
                onClick={() => go(draft.name, '/house/plan')}
              />
              <Row
                icon={<FileText size={22} aria-hidden="true" />}
                title={`${draft.name}: chizmalar`}
                about="PDF, hozirgi holati"
                onClick={() => openPdf({ kind: 'chizma', name: `${draft.name}, chizmalar`, wanted: { house: house.input, part: 'uy' } })}
              />
            </>
          )}
          {parts.map(({ to, name, about }) => {
            const Icon = to.startsWith('/room') ? Armchair : Warehouse;
            return <Row key={to} icon={<Icon size={22} aria-hidden="true" />} title={name} about={about} onClick={() => go(name, to)} />;
          })}
        </div>
      )}
      {!data && !error && <Spinner />}
      {error && (
        <>
          <Problem text={error} />
          <button type="button" className="chip" onClick={reload}>
            Qayta urinish
          </button>
        </>
      )}
      {data && data.orders.length > 0 && (
        <>
          <h3>Rasmli kataloglar</h3>
          <div className="rows">
            {data.orders.map((o) => (
              <Order key={o.id} order={o} go={go} />
            ))}
          </div>
        </>
      )}
      {data && data.baths.length > 0 && (
        <>
          <h3>Hammom kataloglari</h3>
          <div className="rows">
            {data.baths.map(({ id, input, result }) => {
              const level = result.levels[input.level];
              return (
                <Row
                  key={id}
                  icon={<Bath size={22} aria-hidden="true" />}
                  title={`${formatNumber(input.length, 2)} × ${formatNumber(input.width, 2)} m, ${styleById(input.style).name}`}
                  about={`${totalName(level)}: ${formatShort(level.total)}`}
                  onClick={() => go('Hammom katalogi', `/projects/${id}`)}
                />
              );
            })}
          </div>
        </>
      )}
    </>
  );
}

function Order({ order, go }: { order: CatalogOrder; go: Go }) {
  const name = nameOf(order.part);
  const day = formatDate(order.createdAt);
  const house = order.file || order.status !== 'yuborildi' ? null : makeHouse(order.house);
  const waits = order.status === 'navbatda' || order.status === 'chizilmoqda';
  const icon = waits ? <FileClock size={22} aria-hidden="true" /> : <FileText size={22} aria-hidden="true" />;
  if (order.file) return <Row icon={icon} title={name} about={`${day}, PDF tayyor`} onClick={() => openPdf({ kind: 'buyurtma', name: `${name} katalogi`, id: order.id })} />;
  if (waits) return <Row icon={icon} title={name} about={`${ORDER_STATUS_NAMES[order.status]}, ${order.drawn} / ${order.pictures} rasm tayyor`} onClick={() => go('Katalog buyurtmasi', '/house/catalog')} />;
  // Sent before the app could keep the file, or too large for it: the pictures are in the bot, the drawings open here.
  if (house)
    return <Row icon={icon} title={name} about={`${day}. Rasmlisi botda, bu yerda chizmalari ochiladi`} onClick={() => openPdf({ kind: 'chizma', name: `${name}, chizmalar`, wanted: { house: order.house, part: order.part } })} />;
  return <Row icon={icon} title={name} about={`${day}, ${ORDER_STATUS_NAMES[order.status].toLowerCase()}`} />;
}

export function WorksPage() {
  const navigate = useNavigate();
  return (
    <Page title="Tayyor ishlar">
      <div className="card stack work">
        <Works go={(_name, to) => navigate(to)} />
      </div>
    </Page>
  );
}
