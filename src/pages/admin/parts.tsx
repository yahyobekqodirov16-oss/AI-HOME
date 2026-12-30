import { bedroomCount } from '../../../shared/house-maker.js';
import { sizeText } from '../../../shared/drawing.js';
import { ORDER_STATUS_NAMES, type AdminOrder, type CatalogPart } from '../../../shared/domain.js';
import { formatDate, formatNumber } from '../../../shared/format.js';
import { THINGS, isBuilding } from '../../../shared/yard-things.js';

const PARTS = { uy: 'Butun uy', interyer: 'Interyer', eksteryer: 'Tashqi ko‘rinish', hovli: 'Hovli', xona: 'Bitta xona' } as const;
const ROOM_NAMES_BY_USE = { living: 'Mehmonxona', bedroom: 'Yotoqxona', kitchen: 'Oshxona', office: 'Ish xonasi' } as const;
export const partName = (part: CatalogPart) => (isBuilding(part) ? THINGS[part].name : PARTS[part]);

const clock = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Tashkent', hour: '2-digit', minute: '2-digit' });
export const formatTime = (iso: string) => `${formatDate(iso)}, ${clock.format(new Date(iso))}`;

export const personName = (p: { firstName: string; username: string | null }) => p.firstName + (p.username ? ` (@${p.username})` : '');

export const Badge = ({ n }: { n: number }) => (n > 0 ? <b className="badge">{n}</b> : null);

export const orderSize = ({ part, house }: AdminOrder) =>
  isBuilding(part) ? '' : house.room ? `${ROOM_NAMES_BY_USE[house.room.use]}, ${sizeText(house.room.w, house.room.d)}` : `Yer ${formatNumber(house.plotWidth, 1)} × ${formatNumber(house.plotLength, 1)} m, ${house.storeys} qavat, ${bedroomCount(house)} yotoqxona`;
export const isOpen = (order: AdminOrder) => order.status === 'navbatda' || order.status === 'chizilmoqda';

/** What was ordered and how far it is; who ordered it is written by the screen around it. */
export function OrderFacts({ order }: { order: AdminOrder }) {
  const open = isOpen(order);
  const size = orderSize(order);
  return (
    <>
      <div className="between">
        <b>{partName(order.part)}</b>
        <span className={order.status === 'xato' ? 'error' : 'muted'}>{ORDER_STATUS_NAMES[order.status]}</span>
      </div>
      <p className="muted">
        {size && `${size}. `}
        Berilgan: {formatTime(order.createdAt)}.{!open && ` Yopilgan: ${formatTime(order.updatedAt)}.`}
      </p>
      {open && (
        <div>
          <p className="muted">
            {order.drawn} / {order.pictures} rasm tayyor
          </p>
          <progress className="wide" max={order.pictures} value={order.drawn} aria-label="Tayyor rasmlar" />
        </div>
      )}
    </>
  );
}
