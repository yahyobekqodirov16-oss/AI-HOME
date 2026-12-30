import { Button } from '../../components/Button.js';
import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { LEVEL_NAMES, shopInput, type Material, type Offer } from '../../../shared/domain.js';
import { isStale } from '../../../shared/estimate.js';
import { formatDate } from '../../../shared/format.js';
import { api, errorText } from '../../api/client.js';
import { Group, NavRow, Page, Problem } from '../../components/ui.js';
import { digits, useAdmin, type Status } from './data.js';

function PriceRow({
  material,
  shopId,
  offer,
  onSaved,
}: {
  material: Material;
  shopId: string;
  offer: Offer | undefined;
  onSaved: () => void;
}) {
  const [saved, setSaved] = useState(offer ? String(offer.price) : '');
  const [value, setValue] = useState(saved);
  const [status, setStatus] = useState<Status>(null);
  // A price can also change from outside, by the table import; text being typed is left alone.
  const current = offer ? String(offer.price) : '';
  const [seen, setSeen] = useState(current);
  if (current !== seen) {
    setSeen(current);
    setSaved(current);
    if (value === saved) setValue(current);
  }
  async function save() {
    if (value === saved) return;
    const price = digits(value) || null;
    try {
      await api.setPrice(material.id, shopId, price);
      setSaved(price ? String(price) : '');
      setValue(price ? String(price) : '');
      setStatus({ text: price ? 'Saqlandi' : 'Narx olib tashlandi', bad: false });
      onSaved();
    } catch (e) {
      setStatus({ text: errorText(e), bad: true });
    }
  }
  const hint = !offer
    ? 'narx kiritilmagan'
    : offer.undated
      ? 'sanasi noma’lum'
      : `${formatDate(offer.updatedAt)}${isStale(offer.updatedAt, new Date()) ? ', eskirgan' : ''}`;
  return (
    <label className="row price-row">
      <span className="row-text">
        <span>{material.name}</span>
        <span className={status?.bad ? 'error' : 'muted'}>
          {material.packName}
          {material.level ? `, ${LEVEL_NAMES[material.level].toLowerCase()}` : ''} · {status?.text ?? hint}
        </span>
      </span>
      <span className="field">
        <input inputMode="numeric" value={value} placeholder="so‘m" onChange={(e) => setValue(e.target.value)} onBlur={save} />
      </span>
    </label>
  );
}

const priceCount = (n: number) => (n > 0 ? `${n} ta narx` : 'narx yo‘q');

export function ShopsPage() {
  const navigate = useNavigate();
  const { data } = useAdmin();
  return (
    <Page
      title="Do‘konlar"
      about="Narxini o‘zgartirish uchun do‘konni tanlang."
      action={<Button onClick={() => navigate('/admin/shops/new')}>Do‘kon qo‘shish</Button>}
    >
      <div className="split">
        <Group>
          {/* Sample shops last. */}
          {[...data.shops]
            .sort((a, b) => Number(a.isDemo) - Number(b.isDemo))
            .map((s) => (
              <NavRow
                key={s.id}
                to={s.id}
                title={s.name}
                about={s.city + (s.active ? '' : ', yashirilgan')}
                value={priceCount(data.offers.filter((o) => o.shopId === s.id).length)}
              />
            ))}
        </Group>
      </div>
    </Page>
  );
}

export function ShopPage() {
  const { shopId } = useParams();
  const { data, reload } = useAdmin();
  const shop = data.shops.find((s) => s.id === shopId);
  if (!shop) return <Navigate to="/admin/shops" replace />;
  return (
    <Page title={shop.name} about={[shop.city, shop.phone].filter(Boolean).join(', ')}>
      <Group>
        <NavRow to="edit" title="Do‘kon ma’lumoti" about={shop.active ? 'Mijozlarga ko‘rinadi' : 'Mijozlardan yashirilgan'} />
        <NavRow to="import" title="Narxlarni jadvaldan yuklash" about="Excel yoki Google Sheets" />
      </Group>
      <div className="split">
        <Group title="Material narxlari" note="Narx bitta qadoq uchun, so‘mda. Maydondan chiqsangiz, o‘zi saqlanadi.">
          {data.materials.map((m) => (
            <PriceRow
              key={m.id}
              material={m}
              shopId={shop.id}
              offer={data.offers.find((o) => o.shopId === shop.id && o.materialId === m.id)}
              onSaved={reload}
            />
          ))}
        </Group>
      </div>
    </Page>
  );
}

/** Adds a shop, or edits the one in the address. */
export function ShopFormPage() {
  const { shopId } = useParams();
  const navigate = useNavigate();
  const { data, reload } = useAdmin();
  const shop = data.shops.find((s) => s.id === shopId);
  const [form, setForm] = useState({
    name: shop?.name ?? '',
    city: shop?.city ?? '',
    phone: shop?.phone ?? '',
    national: shop?.national ?? false,
    active: shop?.active ?? true,
  });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (shopId && !shop) return <Navigate to="/admin/shops" replace />;
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const parsed = shopInput.safeParse(form);
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Ma’lumotlarni tekshiring');
    setBusy(true);
    try {
      await (shop ? api.updateShop(shop.id, parsed.data) : api.addShop(parsed.data));
      reload();
      navigate(shop ? `/admin/shops/${shop.id}` : '/admin/shops', { replace: true });
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} noValidate>
      <Page
        title={shop ? 'Do‘kon ma’lumoti' : 'Yangi do‘kon'}
        action={
          <>
            <Problem text={error} />
            <Button type="submit" loading={busy}>
              Saqlash
            </Button>
          </>
        }
      >
        <div className="card stack">
          <label className="field">
            Do‘kon nomi
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </label>
          <label className="field">
            Shahar yoki viloyat
            <input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
          </label>
          <label className="field">
            Telefon
            <input type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </label>
        </div>
        <div className="card rows">
          <label className="row check">
            <span className="row-text">
              <span>Butun O‘zbekistonga sotadi</span>
              <span className="muted">Narxi hamma shaharda ko‘rinadi</span>
            </span>
            <input type="checkbox" checked={form.national} onChange={(e) => setForm({ ...form, national: e.target.checked })} />
          </label>
          {shop && (
            <label className="row check">
              <span className="row-text">Mijozlarga ko‘rinsin</span>
              <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
            </label>
          )}
        </div>
      </Page>
    </form>
  );
}
