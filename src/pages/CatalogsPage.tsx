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

export function CatalogsPage() {
  const navigate = useNavigate();
  const { data, error, reload } = useAsync(api.projects, 'projects');
  if (error) return <Failed text={error} onRetry={reload} />;
  if (!data) return <Loading />;
  return (
    <Page title="Kataloglarim" tabs>
      {data.length === 0 ? (
        <Empty icon={<BookOpen size={28} aria-hidden="true" />} title="Hali katalog yo‘q">
          O‘zingiz tuzing yoki AI tuzib bersin. Ikkalasida ham o‘lcham, material, narx va ish tartibi bo‘ladi.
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
      <Button onClick={() => navigate('/ai')}>AI tuzib bersin</Button>
      <Button mode="soft" onClick={() => navigate('/new')}>
        O‘zim tuzaman
      </Button>
    </Page>
  );
}
