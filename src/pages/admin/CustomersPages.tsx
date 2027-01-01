import { Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { LEAD_STATUS_NAMES, LEVEL_NAMES, type Customer } from '../../../shared/domain.js';
import { formatDate, formatNumber, formatShort } from '../../../shared/format.js';
import { api, errorText } from '../../api/client.js';
import { Button } from '../../components/Button.js';
import { Failed, Group, Loading, NavRow, Page, Problem } from '../../components/ui.js';
import { useAsync } from '../../hooks/useAsync.js';
import { useWide } from '../../lib/wide.js';
import { OrderFacts, personName } from './parts.js';

const work = (c: Customer) =>
  [
    c.orders && `${c.orders} ta katalog buyurtmasi`,
    c.projects && `${c.projects} ta hammom hisobi`,
    c.leads && `${c.leads} ta ariza`,
  ]
    .filter(Boolean)
    .join(', ') || 'Hali hech narsa qilmagan';

export function CustomersPage() {
  const [search, setSearch] = useSearchParams();
  const [text, setText] = useState(search.get('q') ?? '');
  const q = search.get('q') ?? '';
  // Asked after the typing stops, not at every letter.
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim() ? { q: text.trim() } : {}, { replace: true }), 350);
    return () => clearTimeout(timer);
  }, [text, setSearch]);
  return (
    <Page title="Mijozlar" about="Yangi kelganlar birinchi">
      <label className="search">
        <Search size={20} aria-hidden="true" />
        <input
          type="search"
          value={text}
          maxLength={60}
          placeholder="Ism, @nom yoki telefon"
          aria-label="Mijoz qidirish"
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <CustomerList key={q} q={q} />
    </Page>
  );
}

function CustomerTable({ list }: { list: Customer[] }) {
  return (
    <div className="card rows">
      <table className="list">
        <thead>
          <tr>
            <th>Mijoz</th>
            <th>Telefon</th>
            <th>Qayerdan kelgan</th>
            <th className="value">Katalog</th>
            <th className="value">Hammom</th>
            <th className="value">Ariza</th>
            <th>Kelgan kuni</th>
          </tr>
        </thead>
        <tbody>
          {list.map((c) => (
            <tr key={c.id}>
              <td>
                <Link to={`/admin/customers/${c.id}`}>{personName(c)}</Link>
              </td>
              <td className="number">{c.phone ? <a href={`tel:${c.phone}`}>{c.phone}</a> : ''}</td>
              <td>{c.source ?? 'Havolasiz'}</td>
              <td className="value">{c.orders}</td>
              <td className="value">{c.projects}</td>
              <td className="value">{c.leads}</td>
              <td className="number">{formatDate(c.createdAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CustomerList({ q }: { q: string }) {
  const wide = useWide();
  const first = useAsync(() => api.adminCustomers(q), q);
  const [rest, setRest] = useState<{ list: Customer[]; more: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  if (first.error) return <Failed text={first.error} onRetry={first.reload} />;
  if (!first.data) return <Loading />;
  const list = [...first.data.list, ...(rest?.list ?? [])];
  if (list.length === 0) return <p className="muted inset">{q ? 'Bunday mijoz topilmadi.' : 'Hali mijoz yo‘q.'}</p>;
  async function more() {
    if (busy) return;
    setBusy(true);
    try {
      const next = await api.adminCustomers(q, list.length);
      setRest({ list: [...(rest?.list ?? []), ...next.list], more: next.more });
      setProblem(null);
    } catch (e) {
      setProblem(errorText(e));
    }
    setBusy(false);
  }
  return (
    <>
      {wide ? (
        <CustomerTable list={list} />
      ) : (
        <Group>
          {list.map((c) => (
            <NavRow
              key={c.id}
              to={`/admin/customers/${c.id}`}
              title={personName(c)}
              about={work(c)}
              value={formatDate(c.createdAt)}
            />
          ))}
        </Group>
      )}
      {(rest ?? first.data).more && (
        <Button mode="soft" loading={busy} onClick={more}>
          Yana ko‘rsatish
        </Button>
      )}
      <Problem text={problem} />
    </>
  );
}

const Fact = ({ name, value }: { name: string; value: string }) => (
  <div className="row">
    <span className="row-text">{name}</span>
    <span className="value">{value}</span>
  </div>
);

export function CustomerPage() {
  const { id = '' } = useParams();
  const { data, error, reload } = useAsync(() => api.adminCustomer(id), id);
  if (error) return <Failed text={error} onRetry={reload} />;
  if (!data) return <Loading />;
  return (
    <Page title={data.firstName} about={`${formatDate(data.createdAt)} dan beri mijoz`}>
      <div className="tiles">
        {(data.phone || data.username) && (
          <div className="card stack">
            {data.phone && (
              <a className="phone" href={`tel:${data.phone}`}>
                {data.phone}
              </a>
            )}
            {data.username && (
              <a className="phone" href={`https://t.me/${data.username}`} target="_blank" rel="noreferrer">
                @{data.username}
              </a>
            )}
          </div>
        )}
        <Group>
          <Fact name="Qayerdan kelgan" value={data.source ?? 'Havolasiz'} />
          <Fact name="Bugun AI so‘rovi" value={`${data.today.ai} ta`} />
          <Fact name="Bugun AI chat savoli" value={`${data.today.chat} ta`} />
          <Fact name="Bugun katalog hisobi" value={`${data.today.catalog} ta`} />
          <Fact name="Bugun PDF" value={`${data.today.pdf} ta`} />
        </Group>
        {data.lastOrders.length > 0 && (
          <section className="group">
            <h2>Katalog buyurtmalari</h2>
            {data.lastOrders.map((order) => (
              <div key={order.id} className="card stack">
                <OrderFacts order={order} />
              </div>
            ))}
          </section>
        )}
        {data.lastProjects.length > 0 && (
          <Group title="Hammom hisoblari">
            {data.lastProjects.map((p) => (
              <Fact
                key={p.id}
                name={`${p.input.city}, ${formatNumber(p.input.length, 2)} × ${formatNumber(p.input.width, 2)} m, ${LEVEL_NAMES[p.input.level].toLowerCase()}`}
                value={formatShort(p.total)}
              />
            ))}
          </Group>
        )}
        {data.lastLeads.length > 0 && (
          <Group title="Arizalar">
            {data.lastLeads.map((l) => (
              <div key={l.id} className="row">
                <span className="row-text">
                  <span>{l.phone}</span>
                  <span className="muted">{[formatDate(l.createdAt), l.note].filter(Boolean).join(', ')}</span>
                </span>
                <span className="muted value">{LEAD_STATUS_NAMES[l.status]}</span>
              </div>
            ))}
          </Group>
        )}
      </div>
    </Page>
  );
}
