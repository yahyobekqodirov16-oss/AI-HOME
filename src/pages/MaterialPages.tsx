import { Package, Search } from 'lucide-react';
import { useParams, useSearchParams } from 'react-router-dom';
import type { MaterialsData, Offer } from '../../shared/domain.js';
import { CALCULATORS } from '../../shared/calculators.js';
import { formatNumber, formatSom } from '../../shared/format.js';
import { MATERIAL_GROUPS, materialInfo } from '../../shared/raw-materials.js';
import { api } from '../api/client.js';
import { CityPicker } from '../components/CityPicker.js';
import { Empty, Failed, Group, Loading, NavRow, Notice, Page } from '../components/ui.js';
import { useAsync } from '../hooks/useAsync.js';
import { useCity } from '../lib/city.js';
import { OfferRow, telLink } from './project/ListPages.js';

export const offersFor = (data: MaterialsData, id: string): Offer[] =>
  data.offers.filter((o) => o.materialId === id).sort((a, b) => a.price - b.price);
/** So that "gisht", "g'isht" and "g‘isht" find the same thing. */
export const plain = (text: string) => text.toLowerCase().replace(/[‘’'`ʻʼ]/g, '');

export function RawMaterialsPage() {
  const [city, setCity] = useCity();
  const [search, setSearch] = useSearchParams();
  const text = search.get('q') ?? '';
  const group = search.get('g') ?? '';
  const { data, error, reload } = useAsync(() => api.materials(city), city);
  if (error) return <Failed text={error} onRetry={reload} />;
  if (!data) return <Loading />;
  const set = (key: string, value: string) => {
    const next = new URLSearchParams(search);
    if (value) next.set(key, value);
    else next.delete(key);
    setSearch(next, { replace: true });
  };
  const found = data.materials.filter(
    (m) => (!group || materialInfo(m).group === group) && plain(m.name).includes(plain(text.trim())),
  );
  return (
    <Page title="Narxlar" about="Material, narx va qayerdan olish" tabs>
      <label className="search">
        <Search size={20} aria-hidden="true" />
        <input
          type="search"
          value={text}
          placeholder="Masalan: sement"
          aria-label="Material qidirish"
          onChange={(e) => set('q', e.target.value)}
        />
      </label>
      <CityPicker city={city} onChange={setCity} />
      <div className="chips line" role="group" aria-label="Turi">
        <button type="button" className="chip" aria-pressed={!group} onClick={() => set('g', '')}>
          Hammasi
        </button>
        {MATERIAL_GROUPS.map((g) => (
          <button key={g.id} type="button" className="chip" aria-pressed={group === g.id} onClick={() => set('g', g.id)}>
            {g.name}
          </button>
        ))}
      </div>
      {found.length === 0 && (
        <Empty icon={<Package size={28} aria-hidden="true" />} title="Topilmadi">
          Boshqacha yozib ko‘ring yoki “Hammasi”ni tanlang.
        </Empty>
      )}
      {MATERIAL_GROUPS.map((g) => {
        // Those with a price first: a list that opens with "no price" looks empty.
        const priced = (id: string) => data.offers.some((o) => o.materialId === id);
        const list = found
          .filter((m) => materialInfo(m).group === g.id)
          .sort((a, b) => Number(priced(b.id)) - Number(priced(a.id)));
        if (list.length === 0) return null;
        return (
          <Group key={g.id} title={g.name}>
            {list.map((m) => {
              const cheapest = offersFor(data, m.id)[0];
              return (
                <NavRow
                  key={m.id}
                  to={`/materials/${m.id}`}
                  title={m.name}
                  about={cheapest ? `${m.packName}: ${formatSom(cheapest.price)} dan` : `${m.packName}: narxi topilmagan`}
                />
              );
            })}
          </Group>
        );
      })}
    </Page>
  );
}

export function MaterialPage() {
  const { id = '' } = useParams();
  const [city] = useCity();
  const { data, error, reload } = useAsync(() => api.materials(city), city);
  if (error) return <Failed text={error} onRetry={reload} />;
  if (!data) return <Loading />;
  const material = data.materials.find((m) => m.id === id);
  if (!material) {
    return (
      <Page>
        <Empty icon={<Package size={28} aria-hidden="true" />} title="Bunday material yo‘q" />
      </Page>
    );
  }
  const info = materialInfo(material);
  const offers = offersFor(data, id);
  // The usual values are enough to see which materials a calculator gives.
  const calculators = CALCULATORS.filter((c) =>
    c.run(Object.fromEntries(c.fields.map((f) => [f.key, f.value]))).some((l) => l.materialId === id),
  );
  return (
    <Page title={material.name} about={info.use}>
      <div className="card stack">
        <div className="between">
          <b>Do‘konlar</b>
          <span className="muted">
            {material.packName}
            {material.packSize !== 1 &&
              !material.packName.includes('(') &&
              `, ${formatNumber(material.packSize, 2)} ${material.unit}`}
          </span>
        </div>
        {offers.length > 0 ? (
          offers.map((o) => <OfferRow key={o.shopId} offer={o} />)
        ) : (
          <Notice title="Narxi topilmagan">Hech bir do‘kon narxini e’lon qilmagan. Quyidagi do‘konlardan so‘rang.</Notice>
        )}
        {offers.some((o) => o.isDemo) && <Notice>Bu narxlar namuna, haqiqiy emas.</Notice>}
        {offers.some((o) => o.national) && <p className="muted">Toshkentdagi narxga yetkazib berish kirmagan.</p>}
      </div>
      {info.tips.length > 0 && (
        <section className="group">
          <h2>Olishda nimaga qarash kerak</h2>
          <div className="card">
            <ul className="steps">
              {info.tips.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </div>
        </section>
      )}
      {calculators.length > 0 && (
        <Group title="Qancha kerak?">
          {calculators.map((c) => (
            <NavRow key={c.id} to={`/tools/calc/${c.id}`} title={`${c.name} kalkulyatori`} about={c.about} />
          ))}
        </Group>
      )}
      {data.localShops.length > 0 && (
        <Group title={`Yaqin do‘konlar, ${city}`} note="Narxini internetda e’lon qilmagan, telefon qilib so‘rang.">
          {data.localShops.map((x) => (
            <div key={x.name} className="row">
              <span className="row-text">
                <span>{x.name}</span>
                <span className="muted">{[x.sells, x.address].filter(Boolean).join(', ')}</span>
                {x.phone && <a href={telLink(x.phone)}>{x.phone}</a>}
              </span>
            </div>
          ))}
        </Group>
      )}
    </Page>
  );
}
