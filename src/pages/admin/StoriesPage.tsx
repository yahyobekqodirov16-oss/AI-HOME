import { Images } from 'lucide-react';
import { useState } from 'react';
import { STORY_STATUSES, STORY_STATUS_NAMES, type Story, type StoryStatus } from '../../../shared/domain.js';
import { api, errorText } from '../../api/client.js';
import { Empty, Failed, Loading, Page, Problem, Segments } from '../../components/ui.js';
import { useAsync } from '../../hooks/useAsync.js';
import { StoryBody } from '../StoryPages.js';

function Item({ story, onChanged }: { story: Story; onChanged: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const run = (work: Promise<void>) =>
    work.then(
      () => {
        setError(null);
        onChanged();
      },
      (e: unknown) => setError(errorText(e)),
    );
  return (
    <section className="stack">
      <StoryBody story={story} />
      <Segments
        label="Holati"
        options={STORY_STATUSES.map((s) => [s, STORY_STATUS_NAMES[s]] as const)}
        value={story.status}
        onChange={(s) => run(api.setStoryStatus(story.id, s))}
      />
      <Problem text={error} />
    </section>
  );
}

/** Only what is set to "Ko‘rinadi" here appears on the first screen. */
export function AdminStoriesPage() {
  const { data, error, reload } = useAsync(api.adminStories, 'admin-stories');
  const [status, setStatus] = useState<StoryStatus>('yangi');
  if (error) return <Failed text={error} onRetry={reload} />;
  if (!data) return <Loading />;
  const shown = data.filter((s) => s.status === status);
  return (
    <Page
      title="Mijozlar fikri"
      about="“Ko‘rinadi” qilinganlari bosh sahifada chiqadi. Rasm haqiqatan shu mijozniki ekanini tekshiring."
    >
      <Segments
        label="Qaysilari"
        options={STORY_STATUSES.map(
          (s) => [s, `${STORY_STATUS_NAMES[s]}, ${data.filter((x) => x.status === s).length}`] as const,
        )}
        value={status}
        onChange={setStatus}
      />
      {shown.length === 0 && <Empty icon={<Images size={28} aria-hidden="true" />} title="Bu yerda hozircha bo‘sh" />}
      <div className="tiles even">
        {shown.map((s) => (
          <Item key={s.id} story={s} onChanged={reload} />
        ))}
      </div>
    </Page>
  );
}
