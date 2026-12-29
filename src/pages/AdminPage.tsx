import { Button, List, Placeholder, Section, Spinner } from '@telegram-apps/telegram-ui';
import { useState, type FormEvent } from 'react';
import { LEVEL_NAMES, shopInput, type LabourRate, type Material, type Offer, type Shop } from '../../shared/domain.js';
import { isStale } from '../../shared/estimate.js';
import { formatDate } from '../../shared/format.js';
import { api, errorText } from '../api/client.js';
import { useAsync } from '../hooks/useAsync.js';

const digits = (text: string): number => Number(text.replace(/\D/g, ''));
type Status = { text: string; bad: boolean } | null;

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
    : `${formatDate(offer.updatedAt)}${isStale(offer.updatedAt, new Date()) ? ', eskirgan' : ''}`;
  return (
    <label className="line price-row">
      <span>
        {material.name}
        <br />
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

function LabourRow({ rate }: { rate: LabourRate }) {
  const [min, setMin] = useState(String(rate.min));
  const [max, setMax] = useState(String(rate.max));
  const [status, setStatus] = useState<Status>(null);
  async function save() {
    try {
      await api.setLabour(rate.id, digits(min), digits(max));
      setStatus({ text: 'Saqlandi', bad: false });
    } catch (e) {
      setStatus({ text: errorText(e), bad: true });
    }
  }
  return (
    <div className="line">
      <span>
        {rate.name}, 1 {rate.unit} uchun{rate.isDemo && !status ? ' (namuna)' : ''}
      </span>
      <div className="fields">
        <label className="field">
          Eng kam
          <input inputMode="numeric" value={min} onChange={(e) => setMin(e.target.value)} />
        </label>
        <label className="field">
          Eng ko‘p
          <input inputMode="numeric" value={max} onChange={(e) => setMax(e.target.value)} />
        </label>
      </div>
      <Button mode="bezeled" size="s" onClick={save}>
        Saqlash
      </Button>
      {status && <span className={status.bad ? 'error' : 'muted'}>{status.text}</span>}
    </div>
  );
}

function ShopForm({ shop, onDone }: { shop: Shop | null; onDone: () => void }) {
  const [form, setForm] = useState({
    name: shop?.name ?? '',
    city: shop?.city ?? '',
    phone: shop?.phone ?? '',
    active: shop?.active ?? true,
  });
  const [error, setError] = useState<string | null>(null);
  async function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = shopInput.safeParse(form);
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Ma’lumotlarni tekshiring');
    try {
      await (shop ? api.updateShop(shop.id, parsed.data) : api.addShop(parsed.data));
      if (!shop) setForm({ name: '', city: form.city, phone: '', active: true });
      setError(null);
      onDone();
    } catch (e) {
      setError(errorText(e));
    }
  }
  return (
    <form className="block stack" onSubmit={submit} noValidate>
      <label className="field">
        Do‘kon nomi
        <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
      </label>
      <label className="field">
        Shahar
        <input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
      </label>
      <label className="field">
        Telefon
        <input type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
      </label>
      {shop && (
        <label style={{ display: 'flex', gap: 10, alignItems: 'center', minHeight: 44 }}>
          <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
          Mijozlarga ko‘rinsin
        </label>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <Button type="submit" mode="bezeled" stretched>
        {shop ? 'Do‘konni saqlash' : 'Do‘kon qo‘shish'}
      </Button>
    </form>
  );
}

export function AdminPage() {
  const { data, error, reload } = useAsync(api.adminData, 'admin');
  const [picked, setPicked] = useState<string | null>(null);
  if (error) return <Placeholder description={error} action={<Button onClick={reload}>Qayta urinish</Button>} />;
  if (!data)
    return (
      <div className="center">
        <Spinner size="l" />
      </div>
    );
  const shop = data.shops.find((s) => s.id === picked) ?? data.shops[0] ?? null;
  return (
    <List className="page">
      <Section header="Do‘kon">
        <div className="block">
          <label className="field">
            Qaysi do‘kon narxini tahrirlaysiz
            <select value={shop?.id ?? ''} onChange={(e) => setPicked(e.target.value)}>
              {data.shops.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}, {s.city}
                  {s.active ? '' : ' (yashirilgan)'}
                </option>
              ))}
            </select>
          </label>
        </div>
        {shop && <ShopForm key={shop.id} shop={shop} onDone={reload} />}
      </Section>
      {shop && (
        <Section header="Material narxlari" footer="Narx bitta qadoq uchun, so‘mda. Maydondan chiqsangiz, o‘zi saqlanadi.">
          <div key={shop.id}>
            {data.materials.map((m) => (
              <PriceRow
                key={m.id}
                material={m}
                shopId={shop.id}
                offer={data.offers.find((o) => o.shopId === shop.id && o.materialId === m.id)}
                onSaved={reload}
              />
            ))}
          </div>
        </Section>
      )}
      <Section header="Ish haqi, so‘m">
        <div>
          {data.labour.map((r) => (
            <LabourRow key={r.id} rate={r} />
          ))}
        </div>
      </Section>
      <Section header="Yangi do‘kon">
        <ShopForm shop={null} onDone={reload} />
      </Section>
    </List>
  );
}
