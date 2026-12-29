import { BookOpen } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { LEVEL_NAMES, styleById } from '../../shared/domain.js';
import { totalName } from '../../shared/estimate.js';
import { formatNumber, formatShort } from '../../shared/format.js';
import { api } from '../api/client.js';
import { Button } from '../components/Button.js';
import { StylePhoto } from '../components/StylePhoto.js';
import { Empty, Failed, Group, Loading, NavRow, Page } from '../components/ui.js';
import { useAsync } from '../hooks/useAsync.js';
import { useSession } from '../lib/session.js';

export function CatalogsPage() {
  const navigate = useNavigate();
  const { config } = useSession();
  const { data, error, reload } = useAsync(api.projects, 'projects');
  if (error) return <Failed text={error} onRetry={reload} />;
  if (!data) return <Loading />;
  return (
    <Page title="Hammom kataloglarim">
      {data.length === 0 ? (
        <Empty icon={<BookOpen size={28} aria-hidden="true" />} title="Hali katalog yo‘q">
          Ikki yo‘ldan birini tanlang. Ikkalasida ham o‘lcham, material, narx va ish tartibi bo‘ladi.
        </Empty>
      ) : (
        <Group>
          {data.map(({ id, input, result, aiDesign }) => {
            const level = result.levels[input.level];
            return (
              <NavRow
                key={id}
                to={`/projects/${id}`}
                icon={<StylePhoto style={input.style} />}
                title={`${formatNumber(input.length, 2)} × ${formatNumber(input.width, 2)} m, ${styleById(input.style).name}`}
                about={`${aiDesign?.by === 'gemini' ? 'AI tuzgan, ' : ''}${LEVEL_NAMES[input.level].toLowerCase()}. ${totalName(level)}: ${formatShort(level.total)}`}
              />
            );
          })}
        </Group>
      )}
      <Button onClick={() => navigate('/ai')}>{config.aiEnabled ? 'AI tuzib bersin' : 'Dastur tuzib bersin'}</Button>
      <Button mode="soft" onClick={() => navigate('/new')}>
        O‘zim tuzaman
      </Button>
    </Page>
  );
}
