import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ORDER_STATUS_NAMES, type AdminOrder } from '../../../shared/domain.js';
import { api, errorText } from '../../api/client.js';
import { Button } from '../../components/Button.js';
import { Failed, Loading, Page, Problem, Segments } from '../../components/ui.js';
import { useAsync } from '../../hooks/useAsync.js';
import { useWide } from '../../lib/wide.js';
import { OrderFacts, formatTime, isOpen, orderSize, partName, personName } from './parts.js';

const TABS = [
  ['ochiq', 'Navbatda'],
  ['yuborildi', 'Yuborilgan'],
  ['xato', 'Chiqmagan'],
] as const;
type Tab = (typeof TABS)[number][0];
const NONE: Record<Tab, string> = {
  ochiq: 'Navbat bo‘sh. Yangi buyurtma shu yerda chiqadi.',
  yuborildi: 'Hali birorta katalog yuborilmagan.',
  xato: 'Chiqmay qolgan buyurtma yo‘q.',
};

function Repeat({ order, onChanged }: { order: AdminOrder; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  async function repeat() {
    if (busy) return;
    setBusy(true);
    try {
      await api.repeatOrder(order.id);
      onChanged();
    } catch (e) {
      setProblem(errorText(e));
      setBusy(false);
    }
  }
  return (
    <>
      <Button loading={busy} onClick={repeat}>
        Qayta navbatga qo‘yish
      </Button>
      <Problem text={problem} />
    </>
  );
}

function OrderCard({ order, onChanged }: { order: AdminOrder; onChanged: () => void }) {
  const navigate = useNavigate();
  return (
    <div className="card stack">
      <OrderFacts order={order} />
      {order.status === 'xato' && <Repeat order={order} onChanged={onChanged} />}
      <Button mode="soft" onClick={() => navigate(`/admin/customers/${order.userId}`)}>
        {personName(order)}
      </Button>
    </div>
  );
}

function OrderTable({ orders, tab, onChanged }: { orders: AdminOrder[]; tab: Tab; onChanged: () => void }) {
  return (
    <div className="card rows">
      <table className="list">
        <thead>
          <tr>
            <th>Buyurtma</th>
            <th>Mijoz</th>
            <th>Berilgan</th>
            <th>{tab === 'ochiq' ? 'Rasmlar' : 'Yopilgan'}</th>
            {tab !== 'yuborildi' && <th>{tab === 'xato' ? '' : 'Holati'}</th>}
          </tr>
        </thead>
        <tbody>
          {orders.map((order) => (
            <tr key={order.id}>
              <td>
                <b>{partName(order.part)}</b>
                <p className="muted">{orderSize(order)}</p>
              </td>
              <td>
                <Link to={`/admin/customers/${order.userId}`}>{personName(order)}</Link>
              </td>
              <td className="number">{formatTime(order.createdAt)}</td>
              {isOpen(order) ? (
                <td className="number">
                  {order.drawn} / {order.pictures}
                  <progress className="wide" max={order.pictures} value={order.drawn} aria-label="Tayyor rasmlar" />
                </td>
              ) : (
                <td className="number">{formatTime(order.updatedAt)}</td>
              )}
              {tab !== 'yuborildi' && (
                <td>
                  {order.status === 'xato' ? <Repeat order={order} onChanged={onChanged} /> : ORDER_STATUS_NAMES[order.status]}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function OrdersPage() {
  const [search, setSearch] = useSearchParams();
  const tab = TABS.find(([id]) => id === search.get('holat'))?.[0] ?? 'ochiq';
  return (
    <Page title="Katalog buyurtmalari" about="Rasmlarni kompyuteringiz chizadi. PDF mijoz chatiga o‘zi boradi.">
      <Segments label="Holati" options={TABS} value={tab} onChange={(id) => setSearch({ holat: id }, { replace: true })} />
      <OrderList key={tab} tab={tab} />
    </Page>
  );
}

export function OrderList({ tab }: { tab: Tab }) {
  const wide = useWide();
  const { data, error, reload } = useAsync(() => api.adminOrders(tab), tab);
  if (error) return <Failed text={error} onRetry={reload} />;
  if (!data) return <Loading />;
  if (data.length === 0) return <p className="muted inset">{NONE[tab]}</p>;
  if (wide) return <OrderTable orders={data} tab={tab} onChanged={reload} />;
  return data.map((order) => <OrderCard key={order.id} order={order} onChanged={reload} />);
}
