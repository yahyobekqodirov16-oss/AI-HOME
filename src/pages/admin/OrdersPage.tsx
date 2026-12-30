import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type { AdminOrder } from '../../../shared/domain.js';
import { api, errorText } from '../../api/client.js';
import { Button } from '../../components/Button.js';
import { Failed, Loading, Page, Problem, Segments } from '../../components/ui.js';
import { useAsync } from '../../hooks/useAsync.js';
import { OrderFacts, personName } from './parts.js';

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

function OrderCard({ order, onChanged }: { order: AdminOrder; onChanged: () => void }) {
  const navigate = useNavigate();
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
    <div className="card stack">
      <OrderFacts order={order} />
      {order.status === 'xato' && (
        <Button loading={busy} onClick={repeat}>
          Qayta navbatga qo‘yish
        </Button>
      )}
      <Button mode="soft" onClick={() => navigate(`/admin/customers/${order.userId}`)}>
        {personName(order)}
      </Button>
      <Problem text={problem} />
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
function OrderList({ tab }: { tab: Tab }) {
  const { data, error, reload } = useAsync(() => api.adminOrders(tab), tab);
  if (error) return <Failed text={error} onRetry={reload} />;
  if (!data) return <Loading />;
  if (data.length === 0) return <p className="muted inset">{NONE[tab]}</p>;
  return data.map((order) => <OrderCard key={order.id} order={order} onChanged={reload} />);
}
