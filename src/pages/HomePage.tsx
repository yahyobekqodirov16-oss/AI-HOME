import { Button } from '@telegram-apps/telegram-ui';
import { useNavigate } from 'react-router-dom';
import { LEVEL_NAMES, STYLES, styleById } from '../../shared/domain.js';
import { formatNumber, formatShort } from '../../shared/format.js';
import { api } from '../api/client.js';
import { StylePreview } from '../components/StylePreview.js';
import { Failed, Group, Loading, NavRow, Page } from '../components/ui.js';
import { useAsync } from '../hooks/useAsync.js';
import { useSession } from '../lib/session.js';

export function HomePage() {
  const navigate = useNavigate();
  const { user } = useSession();
  const { data, error, reload } = useAsync(api.projects, 'projects');
  if (error) return <Failed text={error} onRetry={reload} />;
  if (!data) return <Loading />;
  const action = (
    <Button size="l" stretched onClick={() => navigate('/new')}>
      {data.length > 0 ? 'Yangi katalog' : 'Boshlash'}
    </Button>
  );
  const admin = user.isAdmin && (
    <Group>
      <NavRow to="/admin" title="Boshqaruv" about="Arizalar, narxlar, statistika" />
    </Group>
  );
  if (data.length === 0) {
    return (
      <Page action={action}>
        <div className="welcome">
          <StylePreview style={STYLES[5]} />
          <h1>Hammom ta’miri qancha turadi?</h1>
          <p className="muted">Xona o‘lchamini kiriting. Material, narx va ish tartibi bir daqiqada tayyor bo‘ladi.</p>
        </div>
        {admin}
      </Page>
    );
  }
  return (
    <Page title="Kataloglarim" action={action}>
      <Group>
        {data.map(({ id, input, result }) => (
          <NavRow
            key={id}
            to={`/projects/${id}`}
            icon={<StylePreview style={styleById(input.style)} />}
            title={`${formatNumber(input.length, 2)} × ${formatNumber(input.width, 2)} m, ${styleById(input.style).name}`}
            about={`${LEVEL_NAMES[input.level]}, ${formatShort(result.levels[input.level].total)}`}
          />
        ))}
      </Group>
      {admin}
    </Page>
  );
}
