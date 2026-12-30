import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/Button.js';
import { LEAD_STATUSES, LEAD_STATUS_NAMES, LEVEL_NAMES, type Lead, type LeadStatus } from '../../../shared/domain.js';
import { formatDate, formatNumber, formatShort } from '../../../shared/format.js';
import { api, errorText } from '../../api/client.js';
import { Failed, Loading, Page, Problem, Segments } from '../../components/ui.js';
import { useAsync } from '../../hooks/useAsync.js';

function LeadCard({ lead, onChanged }: { lead: Lead; onChanged: () => void }) {
  const navigate = useNavigate();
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
  const { project } = lead;
  return (
    <div className="card stack">
      <div>
        <div className="between">
          <b>
            {lead.firstName}
            {lead.username && ` (@${lead.username})`}
          </b>
          <span className="muted">{formatDate(lead.createdAt)}</span>
        </div>
        <a className="phone" href={`tel:${lead.phone}`}>
          {lead.phone}
        </a>
        <p className="muted">
          {project
            ? `${project.input.city}, ${formatNumber(project.input.length, 2)} × ${formatNumber(project.input.width, 2)} m, ` +
              `${LEVEL_NAMES[project.input.level].toLowerCase()}, ${formatShort(project.total)}`
            : 'Katalogsiz'}
        </p>
        {lead.note && <p>{lead.note}</p>}
      </div>
      {project && (
        <Button mode="soft" onClick={() => navigate(`/admin/leads/${lead.id}/project`)}>
          Katalogini ko‘rish
        </Button>
      )}
      <Segments
        label="Ariza holati"
        options={LEAD_STATUSES.map((s) => [s, LEAD_STATUS_NAMES[s]] as const)}
        value={lead.status}
        onChange={change}
      />
      <Problem text={error} />
    </div>
  );
}

export function LeadsPage() {
  const { data, error, reload } = useAsync(api.adminLeads, 'leads');
  if (error) return <Failed text={error} onRetry={reload} />;
  if (!data) return <Loading />;
  return (
    <Page title="Arizalar" about={data.length === 0 ? 'Hozircha ariza yo‘q.' : ''}>
      <div className="tiles even">
        {data.map((lead) => (
          <LeadCard key={lead.id} lead={lead} onChanged={reload} />
        ))}
      </div>
    </Page>
  );
}
