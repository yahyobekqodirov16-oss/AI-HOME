import { Button } from '@telegram-apps/telegram-ui';
import { useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import type { AdminData, Shop } from '../../../shared/domain.js';
import { parsePriceTable, priceTable } from '../../../shared/price-import.js';
import { api, errorText } from '../../api/client.js';
import { Page } from '../../components/ui.js';
import { useAdmin, type Status } from './data.js';

function ImportPrices({ shop, data, reload }: { shop: Shop; data: AdminData; reload: () => void }) {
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
      reload();
    } catch (e) {
      setStatus({ text: errorText(e), bad: true });
    } finally {
      setBusy(false);
    }
  }
  return (
    <Page
      title="Jadvaldan yuklash"
      about={shop.name}
      action={
        <Button size="l" stretched loading={busy} disabled={!parsed?.rows.length} onClick={save}>
          {parsed?.rows.length ? `${parsed.rows.length} ta narxni saqlash` : 'Narxlarni saqlash'}
        </Button>
      }
    >
      <div className="card stack">
        <p>1. Jadvalni nusxalab, Excel yoki Google Sheets’ga qo‘ying.</p>
        <Button mode="bezeled" stretched onClick={copy}>
          Jadvalni nusxalash
        </Button>
        <p>2. “Narx” ustunini to‘ldirib, jadvalni shu yerga qaytaring. Narxi bo‘sh qatorlar o‘zgarmaydi.</p>
        <label className="field">
          To‘ldirilgan jadval
          <textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        {parsed && (
          <div className="stack">
            <p className="muted">{parsed.rows.length} ta narx topildi.</p>
            {parsed.problems.slice(0, 5).map((p) => (
              <p key={p} className="error">
                {p}
              </p>
            ))}
            {parsed.problems.length > 5 && <p className="error">Yana {parsed.problems.length - 5} ta qatorda xato bor.</p>}
          </div>
        )}
        {status && (
          <p className={status.bad ? 'error' : 'muted'} role="status">
            {status.text}
          </p>
        )}
      </div>
    </Page>
  );
}

export function ImportPage() {
  const { shopId } = useParams();
  const { data, reload } = useAdmin();
  const shop = data.shops.find((s) => s.id === shopId);
  return shop ? <ImportPrices shop={shop} data={data} reload={reload} /> : <Navigate to="/admin/shops" replace />;
}
