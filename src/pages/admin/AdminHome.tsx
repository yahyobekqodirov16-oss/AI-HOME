import { api } from '../../api/client.js';
import { Failed, Group, Loading, NavRow, Page } from '../../components/ui.js';
import { useAsync } from '../../hooks/useAsync.js';

export function AdminHome() {
  const { data, error, reload } = useAsync(api.adminStats, 'stats');
  if (error) return <Failed text={error} onRetry={reload} />;
  if (!data) return <Loading />;
  const { waiting } = data.leads;
  return (
    <Page title="Boshqaruv">
      <Group>
        <NavRow
          to="leads"
          title="Arizalar"
          about="Qo‘ng‘iroq kutayotgan mijozlar"
          value={waiting > 0 ? <b className="badge">{waiting}</b> : 'yangisi yo‘q'}
        />
      </Group>
      <Group>
        <NavRow
          to="stories"
          title="Mijozlar fikri"
          about="Bosh sahifada chiqadigan uylar va fikrlar"
          value={data.waitingStories > 0 ? <b className="badge">{data.waitingStories}</b> : undefined}
        />
      </Group>
      <Group>
        <NavRow
          to="shops"
          title="Do‘konlar va narxlar"
          about={data.stalePrices > 0 ? `${data.stalePrices} ta narx eskirgan` : 'Material narxlari'}
        />
        <NavRow to="unpriced" title="Narxi yo‘q materiallar" about="Mijozga narxsiz ko‘rinayotganlar" />
        <NavRow to="labour" title="Ish haqi" about="Usta ishlarining narxi" />
      </Group>
      <Group>
        <NavRow to="stats" title="Statistika" about="Mijozlar va ular qayerdan kelgani" />
      </Group>
    </Page>
  );
}
