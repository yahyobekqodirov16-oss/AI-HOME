import { CircleCheck } from 'lucide-react';
import { isOfferStale } from '../../../shared/estimate.js';
import { formatDate, formatSom } from '../../../shared/format.js';
import { Empty, Group, NavRow, Page } from '../../components/ui.js';
import { useAdmin } from './data.js';

/** Old prices by shop, so that one call to a shop refreshes all of them. */
export function StalePage() {
  const { data } = useAdmin();
  const now = new Date();
  const shops = data.shops
    .filter((s) => s.active)
    .map((shop) => ({ shop, old: data.offers.filter((o) => o.shopId === shop.id && isOfferStale(o, now)) }))
    .filter((x) => x.old.length > 0)
    .sort((a, b) => b.old.length - a.old.length);
  return (
    <Page title="Eskirgan narxlar" about="30 kundan oshgan yoki sanasi noma’lum. Bosing, do‘kon sahifasi ochiladi.">
      {shops.length === 0 && <Empty icon={<CircleCheck size={28} aria-hidden="true" />} title="Hamma narx yangi" />}
      <div className="tiles">
        {shops.map(({ shop, old }) => (
          <Group key={shop.id} title={`${shop.name}, ${old.length} ta`}>
            {old.map((o) => (
              <NavRow
                key={o.materialId}
                to={`/admin/shops/${shop.id}`}
                title={data.materials.find((m) => m.id === o.materialId)?.name ?? ''}
                about={o.undated ? 'Sanasi noma’lum' : formatDate(o.updatedAt)}
                value={formatSom(o.price)}
              />
            ))}
          </Group>
        ))}
      </div>
    </Page>
  );
}
