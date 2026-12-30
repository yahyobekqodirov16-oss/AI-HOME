import { CircleCheck } from 'lucide-react';
import { unpricedMaterials } from '../../../shared/estimate.js';
import { CityPicker } from '../../components/CityPicker.js';
import { Empty, Group, Page } from '../../components/ui.js';
import { useCity } from '../../lib/city.js';
import { useAdmin } from './data.js';

/** What to ask the shops about next. */
export function UnpricedPage() {
  const { data } = useAdmin();
  const [city, setCity] = useCity();
  const list = unpricedMaterials(data, city);
  // The bathroom catalog comes first: its total is wrong without them.
  const parts = [
    ['Hammom katalogida', list.filter((m) => m.role !== 'raw')],
    ['Xom ashyo bo‘limida', list.filter((m) => m.role === 'raw')],
  ] as const;
  return (
    <Page title="Narxi yo‘q materiallar" about={`${city}: ${list.length} ta. Narxni do‘kon sahifasida kiriting.`}>
      <CityPicker city={city} onChange={setCity} />
      {list.length === 0 && <Empty icon={<CircleCheck size={28} aria-hidden="true" />} title="Hammasining narxi bor" />}
      <div className="tiles">
        {parts.map(
          ([title, materials]) =>
            materials.length > 0 && (
              <Group key={title} title={title}>
                {materials.map((m) => (
                  <div key={m.id} className="row">
                    <span className="row-text">
                      <span>{m.name}</span>
                      <span className="muted">{m.packName}</span>
                    </span>
                  </div>
                ))}
              </Group>
            ),
        )}
      </div>
    </Page>
  );
}
