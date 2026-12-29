import { Button, List, Placeholder, Section, Spinner } from '@telegram-apps/telegram-ui';
import { useState, type FormEvent } from 'react';
import {
  LEVEL_NAMES,
  shopInput,
  type AdminData,
  type LabourRate,
  type Material,
  type Offer,
  type Shop,
} from '../../shared/domain.js';
import { parsePriceTable, priceTable } from '../../shared/price-import.js';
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
    national: shop?.national ?? false,
    active: shop?.active ?? true,
  });
  const [error, setError] = useState<string | null>(null);
  async function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = shopInput.safeParse(form);
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Ma’lumotlarni tekshiring');
    try {
      await (shop ? api.updateShop(shop.id, parsed.data) : api.addShop(parsed.data));
      if (!shop) setForm({ name: '', city: form.city, phone: '', national: false, active: true });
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
      <label style={{ display: 'flex', gap: 10, alignItems: 'center', minHeight: 44 }}>
        <input type="checkbox" checked={form.national} onChange={(e) => setForm({ ...form, national: e.target.checked })} />
        Butun O‘zbekistonga sotadi, narxi hamma shaharda ko‘rinsin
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

function ImportPrices({ shop, data, onDone }: { shop: Shop; data: AdminData; onDone: () => void }) {
  const [text, setText] = useState('');
  const [status, setStatus] = useState<Status>(null);
  const [busy, setBusy] = useState(false);
  const parsed = text.trim() ? parsePriceTable(text, data.materials) : null;
  async function copy() {
    const priceOf = (id: string) => data.offers.find((o) => o.shopId === shop.id && o.materialId === id)?.price;
    try {
      await navigator.clipboard.writeText(priceTable(data.materials, priceOf));
      setStatus({ text: 'Jadval nusxalandi. Excel yoki Google Sheets’ga qo‘ying.', bad: false });
    } catch {
      // Some Telegram versions block the clipboard; the text can still be copied by hand.
      setText(priceTable(data.materials, priceOf));
      setStatus({ text: 'Nusxalab bo‘lmadi. Matnni quyidagi maydondan qo‘lda nusxalang.', bad: true });
    }
  }
  async function save() {
    if (!parsed?.rows.length || busy) return;
    setBusy(true);
    try {
      const { saved } = await api.importPrices({ shopId: shop.id, rows: parsed.rows });
      setText('');
      setStatus({ text: `${saved} ta narx saqlandi`, bad: false });
      onDone();
    } catch (e) {
      setStatus({ text: errorText(e), bad: true });
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="block stack">
      <div className="muted">
        Jadvalni nusxalang, oxirgi “narx” ustunini to‘ldiring va qaytarib shu yerga qo‘ying. Narxi bo‘sh qatorlar o‘zgarmaydi.
      </div>
      <Button mode="bezeled" stretched onClick={copy}>
        Jadvalni nusxalash
      </Button>
      <label className="field">
        To‘ldirilgan jadval
        <textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      {parsed && (
        <div className="muted">
          {parsed.rows.length} ta narx topildi.
          {parsed.problems.slice(0, 5).map((p) => (
            <p key={p} className="error">
              {p}
            </p>
          ))}
          {parsed.problems.length > 5 && <p className="error">Yana {parsed.problems.length - 5} ta qatorda xato bor.</p>}
        </div>
      )}
      <Button stretched loading={busy} disabled={!parsed?.rows.length} onClick={save}>
        {parsed?.rows.length ? `${parsed.rows.length} ta narxni saqlash` : 'Narxlarni saqlash'}
      </Button>
      {status && (
        <p className={status.bad ? 'error' : 'muted'} role="status">
          {status.text}
        </p>
      )}
    </div>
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
        <Section header="Narxlarni jadvaldan yuklash">
          <ImportPrices key={shop.id} shop={shop} data={data} onDone={reload} />
        </Section>
      )}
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
