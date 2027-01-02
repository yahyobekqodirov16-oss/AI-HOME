import { useNavigate } from 'react-router-dom';
import { Failed, Group, Loading, NavRow, Page } from '../../components/ui.js';
import { useWide } from '../../lib/wide.js';
import { useFrame } from './Frame.js';
import { OrderList } from './OrdersPage.js';
import { Badge } from './parts.js';

export function AdminHome() {
  const navigate = useNavigate();
  const { stats: data, error, reload } = useFrame();
  const wide = useWide();
  if (error) return <Failed text={error} onRetry={reload} />;
  if (!data) return <Loading />;
  const { orders } = data;
  const numbers = [
    ['Mijozlar', data.users, 'customers'],
    ['Katalog buyurtmasi', orders, 'orders'],
    ['Hammom hisobi', data.projects, 'stats'],
    ['Arizalar', data.leads, 'leads'],
  ] as const;
  return (
    <Page title="Boshqaruv">
      <div className="kpis">
        {numbers.map(([name, n, to]) => (
          <button key={name} type="button" className="tile" onClick={() => navigate(to)}>
            <span className="muted">{name}</span>
            <b className="big">{n.total}</b>
            <span className="muted">7 kunda +{n.week}</span>
          </button>
        ))}
      </div>
      <Group title="Kutayotgan ishlar">
        <NavRow
          to="orders"
          title="Katalog buyurtmalari"
          about={orders.failed > 0 ? `${orders.failed} tasi chiqmagan` : orders.open > 0 ? 'Navbatda turganlar' : 'Navbat bo‘sh'}
          value={<Badge n={orders.open} />}
        />
        <NavRow to="leads" title="Arizalar" about="Qo‘ng‘iroq kutayotgan mijozlar" value={<Badge n={data.leads.waiting} />} />
        <NavRow
          to="stories"
          title="Mijozlar fikri"
          about="Bosh sahifaga chiqishini siz tasdiqlaysiz"
          value={<Badge n={data.waitingStories} />}
        />
        <NavRow
          to="stale"
          title="Eskirgan narxlar"
          about="Do‘kondan qayta so‘rash kerak"
          value={<Badge n={data.stalePrices} />}
        />
      </Group>
      {wide ? (
        <section className="group">
          <h2>Navbatdagi buyurtmalar</h2>
          <OrderList tab="ochiq" />
        </section>
      ) : (
        <Sections />
      )}
    </Page>
  );
}

/** A computer has these in the menu at the side. */
const Sections = () => (
  <>
    <Group title="Mijozlar va tizim">
      <NavRow to="customers" title="Mijozlar" about="Qidirish, buyurtma va arizalari" />
      <NavRow to="limits" title="Limitlar" about="Neon baza, rasmlar ombori, Gemini AI, Vercel, kompyuter" />
      <NavRow to="stats" title="Statistika" about="Mijozlar qayerdan kelgani" />
    </Group>
    <Group title="Narxlar">
      <NavRow to="shops" title="Do‘konlar va narxlar" about="Material narxlari" />
      <NavRow to="unpriced" title="Narxi yo‘q materiallar" about="Mijozga narxsiz ko‘rinayotganlar" />
      <NavRow to="labour" title="Ish haqi" about="Usta ishlarining narxi" />
    </Group>
  </>
);
