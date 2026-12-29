import { Button, Cell, List, Placeholder, Section, Spinner } from '@telegram-apps/telegram-ui';
import { useNavigate } from 'react-router-dom';
import { LEVEL_NAMES, styleById } from '../../shared/domain.js';
import { formatDate, formatNumber } from '../../shared/format.js';
import { api } from '../api/client.js';
import { useAsync } from '../hooks/useAsync.js';
import { useSession } from '../lib/session.js';

export function HomePage() {
  const navigate = useNavigate();
  const { user } = useSession();
  const { data, error, reload } = useAsync(api.projects, 'projects');
  return (
    <List className="page">
      <Section>
        <div className="block stack">
          <h1 style={{ margin: 0, fontSize: 24 }}>Hammom ta’miri katalogi</h1>
          <div className="muted">
            Xona o‘lchamini kiriting. Materiallar soni, taxminiy narx va ish tartibi bir daqiqada tayyor bo‘ladi.
          </div>
          <Button size="l" stretched onClick={() => navigate('/new')}>
            Yangi katalog
          </Button>
        </div>
      </Section>
      {error && <Placeholder description={error} action={<Button onClick={reload}>Qayta urinish</Button>} />}
      {!data && !error && (
        <div className="block" style={{ display: 'grid', placeItems: 'center' }}>
          <Spinner size="m" />
        </div>
      )}
      {data && data.length > 0 && (
        <Section header="Kataloglarim">
          {data.map((p) => (
            <Cell
              key={p.id}
              onClick={() => navigate(`/projects/${p.id}`)}
              subtitle={`${LEVEL_NAMES[p.input.level]}, ${p.input.city}`}
              after={<span className="muted">{formatDate(p.createdAt)}</span>}
            >
              {styleById(p.input.style).name}, {formatNumber(p.input.length, 2)} × {formatNumber(p.input.width, 2)} m
            </Cell>
          ))}
        </Section>
      )}
      {user.isAdmin && (
        <Section header="Boshqaruv">
          <Cell onClick={() => navigate('/admin/overview')} subtitle="Mijozlar, kataloglar, qayerdan kelgani">
            Arizalar va statistika
          </Cell>
          <Cell onClick={() => navigate('/admin')} subtitle="Do‘konlar, materiallar, ish haqi">
            Narxlarni tahrirlash
          </Cell>
        </Section>
      )}
    </List>
  );
}
