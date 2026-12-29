import { Button, List, Placeholder, Section, Spinner } from '@telegram-apps/telegram-ui';
import { useState } from 'react';
import { LEAD_STATUSES, LEAD_STATUS_NAMES, LEVEL_NAMES, type Lead, type LeadStatus } from '../../shared/domain.js';
import { formatDate, formatNumber, formatRange } from '../../shared/format.js';
import { api, errorText } from '../api/client.js';
import { useAsync } from '../hooks/useAsync.js';

function LeadRow({ lead, onChanged }: { lead: Lead; onChanged: () => void }) {
  const [error, setError] = useState<string | null>(null);
  async function change(status: LeadStatus) {
    try {
      await api.setLeadStatus(lead.id, status);
      setError(null);
      onChanged();
    } catch (e) {
      setError(errorText(e));
    }
  }
  return (
    <div className="line">
      <div className="line-top">
        <span>
          {lead.firstName}
          {lead.username && ` (@${lead.username})`}
        </span>
        <a href={`tel:${lead.phone}`}>{lead.phone}</a>
      </div>
      <div className="muted">
        {formatDate(lead.createdAt)}
        {lead.project
          ? `, ${lead.project.input.city}, ${formatNumber(lead.project.input.length, 2)} × ${formatNumber(lead.project.input.width, 2)} m, ` +
            `${LEVEL_NAMES[lead.project.input.level].toLowerCase()}, ${formatRange(lead.project.total)}`
          : ', katalog o‘chirilgan'}
      </div>
      {lead.note && <div>{lead.note}</div>}
      <label className="field">
        Holati
        <select value={lead.status} onChange={(e) => change(e.target.value as LeadStatus)}>
          {LEAD_STATUSES.map((s) => (
            <option key={s} value={s}>
              {LEAD_STATUS_NAMES[s]}
            </option>
          ))}
        </select>
      </label>
      {error && <span className="error">{error}</span>}
    </div>
  );
}

export function AdminOverview() {
  const { data, error, reload } = useAsync(async () => {
    const [stats, leads] = await Promise.all([api.adminStats(), api.adminLeads()]);
    return { stats, leads };
  }, 'overview');
  if (error) return <Placeholder description={error} action={<Button onClick={reload}>Qayta urinish</Button>} />;
  if (!data)
    return (
      <div className="center">
        <Spinner size="l" />
      </div>
    );
  const { stats, leads } = data;
  const rows = [
    ['Mijozlar', stats.users],
    ['Kataloglar', stats.projects],
    ['Yuborilgan PDF', stats.pdfs],
    ['Arizalar', stats.leads],
  ] as const;
  return (
    <List className="page">
      {stats.stalePrices > 0 && (
        <div className="demo">
          <b>{stats.stalePrices} ta narx eskirgan.</b> Ular 30 kundan beri yangilanmagan.
        </div>
      )}
      <Section header={`Arizalar, ${stats.leads.waiting} ta yangi`}>
        {leads.length === 0 ? (
          <div className="block muted">Hozircha ariza yo‘q.</div>
        ) : (
          <div>
            {leads.map((lead) => (
              <LeadRow key={lead.id} lead={lead} onChanged={reload} />
            ))}
          </div>
        )}
      </Section>
      <Section header="Umumiy sonlar">
        <div className="block">
          <table className="stats">
            <thead>
              <tr>
                <th />
                <th>7 kunda</th>
                <th>Jami</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([name, n]) => (
                <tr key={name}>
                  <th scope="row">{name}</th>
                  <td>{n.week}</td>
                  <td>{n.total}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
      <Section
        header="Qayerdan kelgan"
        footer="Har bir video yoki reklamaga alohida havola bering: t.me/bot_nomi?start=video1. Shunda bu yerda “video1” qatori chiqadi."
      >
        <div className="block">
          <table className="stats">
            <thead>
              <tr>
                <th>Manba</th>
                <th>Mijoz</th>
                <th>Katalog</th>
                <th>Ariza</th>
              </tr>
            </thead>
            <tbody>
              {stats.sources.map((s) => (
                <tr key={s.source ?? ''}>
                  <th scope="row">{s.source ?? 'Havolasiz'}</th>
                  <td>{s.users}</td>
                  <td>{s.projects}</td>
                  <td>{s.leads}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </List>
  );
}
