import { Camera, Images, Star, Video, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  MAX_STORY_PHOTOS,
  PHOTO_STAGES,
  storyInput,
  type PhotoStage,
  type Story,
  type StoryStatus,
} from '../../shared/domain.js';
import { formatDate, formatNumber } from '../../shared/format.js';
import { api, errorText } from '../api/client.js';
import { Button } from '../components/Button.js';
import { Stars, StoryCard } from '../components/StoryCard.js';
import { Empty, Failed, Group, Loading, NavRow, Page, Problem } from '../components/ui.js';
import { useAsync } from '../hooks/useAsync.js';
import { smallPhoto } from '../lib/photo.js';
import { useSession } from '../lib/session.js';
import { openChat } from '../lib/web.js';

const STAGE_NAMES: Record<PhotoStage, string> = { oldin: 'Ta’mirdan oldin', keyin: 'Ta’mirdan keyin' };
/** The status in words for the person who wrote the story. */
const OWN_STATUS: Record<StoryStatus, string> = {
  yangi: 'Tekshirilmoqda',
  chiqdi: 'Hammaga ko‘rinadi',
  yashirin: 'Ko‘rsatilmayapti',
};

export function StoriesPage() {
  const navigate = useNavigate();
  const { data, error, reload } = useAsync(async () => {
    const [home, mine] = await Promise.all([api.home(), api.myStories()]);
    return { ...home, mine };
  }, 'stories');
  if (error) return <Failed text={error} onRetry={reload} />;
  if (!data) return <Loading />;
  return (
    <Page
      title="Mijozlar uylari"
      about={
        data.people > 0 ? `${formatNumber(data.people)} odam foydalandi, ${formatNumber(data.catalogs)} katalog tuzildi` : ''
      }
      action={<Button onClick={() => navigate('/stories/new')}>Uyimni ko‘rsatish</Button>}
    >
      {data.mine.length > 0 && (
        <Group title="Mening fikrlarim">
          {data.mine.map((s) => (
            <NavRow key={s.id} to={`/stories/${s.id}`} title={s.text.slice(0, 60)} about={OWN_STATUS[s.status]} />
          ))}
        </Group>
      )}
      {data.stories.length === 0 ? (
        <Empty icon={<Images size={28} aria-hidden="true" />} title="Hali uylar chiqmagan">
          Bu yerda faqat haqiqiy mijozlarning ruxsati bilan qo‘yilgan rasm, video va fikrlar turadi. Birinchi bo‘ling.
        </Empty>
      ) : (
        <div className="cards">
          {data.stories.map((s) => (
            <StoryCard key={s.id} story={s} />
          ))}
        </div>
      )}
    </Page>
  );
}

/** Text, photos by stage and videos of one story; used by customers and by the admin who approves it. */
export function StoryBody({ story }: { story: Story }) {
  const videos = story.media.filter((m) => m.kind === 'video');
  return (
    <>
      <div className="card stack">
        <div className="between">
          <span>
            <b>{story.name}</b>
            <span className="muted">, {story.city}</span>
          </span>
          <span className="muted">{formatDate(story.createdAt)}</span>
        </div>
        {story.rating !== null && <Stars value={story.rating} />}
        <p className="words">{story.text}</p>
      </div>
      {videos.map((v) => (
        <video key={v.id} className="photo" src={v.url} controls playsInline preload="metadata" />
      ))}
      {story.videoUrl && (
        <a className="button soft" href={story.videoUrl} target="_blank" rel="noreferrer">
          <Video size={20} aria-hidden="true" />
          Videoni ko‘rish
        </a>
      )}
      {[...PHOTO_STAGES].reverse().map((stage) => {
        const photos = story.media.filter((m) => m.kind === 'rasm' && m.stage === stage);
        if (photos.length === 0) return null;
        return (
          <section key={stage} className="group">
            <h2>{STAGE_NAMES[stage]}</h2>
            {photos.map((m) => (
              <img key={m.id} className="photo" src={m.url} alt={`${STAGE_NAMES[stage]}, ${story.name}`} loading="lazy" />
            ))}
          </section>
        );
      })}
    </>
  );
}

function useStory(id: string) {
  return useAsync(async () => {
    const mine = (await api.myStories()).find((s) => s.id === id);
    const story = mine ?? (await api.home()).stories.find((s) => s.id === id) ?? null;
    return { story, mine: mine !== undefined };
  }, id);
}
const NotFound = () => (
  <Page>
    <Empty icon={<Images size={28} aria-hidden="true" />} title="Bu fikr topilmadi">
      Egasi o‘chirgan bo‘lishi mumkin.
    </Empty>
  </Page>
);

export function StoryPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { data, error, reload } = useStory(id);
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  if (error) return <Failed text={error} onRetry={reload} />;
  if (!data) return <Loading />;
  if (!data.story) return <NotFound />;
  async function remove() {
    try {
      await api.deleteStory(id);
      navigate('/stories', { replace: true });
    } catch (e) {
      setProblem(errorText(e));
    }
  }
  return (
    <Page title={data.mine ? OWN_STATUS[data.story.status] : ''}>
      <StoryBody story={data.story} />
      <Problem text={problem} />
      {data.mine && (
        <Group>
          <NavRow to={`/stories/${id}/files`} title="Rasm va video qo‘shish" />
          {asking ? (
            <div className="row ask">
              <span>Fikr va rasmlar o‘chirilsinmi?</span>
              <button type="button" className="plain-button" onClick={() => setAsking(false)}>
                Yo‘q
              </button>
              <button type="button" className="plain-button bad" onClick={remove}>
                Ha
              </button>
            </div>
          ) : (
            <button type="button" className="row bad" onClick={() => setAsking(true)}>
              Fikrni o‘chirish
            </button>
          )}
        </Group>
      )}
    </Page>
  );
}

export function StoryFormPage() {
  const navigate = useNavigate();
  const { user } = useSession();
  const [form, setForm] = useState({ name: user.firstName, city: '', text: '', videoUrl: '' });
  const [rating, setRating] = useState<number | null>(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ key: unknown; text: string } | null>(null);
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => {
    setForm({ ...form, [key]: e.target.value });
    setError(null);
  };
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const parsed = storyInput.safeParse({ ...form, rating, consent });
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return setError({ key: issue?.path[0], text: issue?.message ?? 'Ma’lumotlarni tekshiring' });
    }
    setBusy(true);
    try {
      const { id } = await api.addStory(parsed.data);
      navigate(`/stories/${id}/files`, { replace: true });
    } catch (e) {
      setError({ key: null, text: errorText(e) });
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} noValidate>
      <Page
        title="Uyingizni ko‘rsating"
        about="Rasm va videoni keyingi oynada qo‘shasiz."
        action={
          <>
            <Problem text={error?.text ?? null} />
            <Button type="submit" loading={busy}>
              Davom etish
            </Button>
          </>
        }
      >
        <div className="card stack">
          <div className="fields">
            <label className="field">
              Ismingiz
              <input value={form.name} maxLength={60} aria-invalid={error?.key === 'name'} onChange={set('name')} />
            </label>
            <label className="field">
              Shahar yoki tuman
              <input value={form.city} maxLength={80} aria-invalid={error?.key === 'city'} onChange={set('city')} />
            </label>
          </div>
          <label className="field">
            Fikringiz
            <textarea
              rows={4}
              maxLength={1000}
              value={form.text}
              aria-invalid={error?.key === 'text'}
              placeholder="Nima yoqdi, nima yoqmadi, natija qanday bo‘ldi?"
              onChange={set('text')}
            />
          </label>
          <div role="group" aria-label="Baho, ixtiyoriy">
            <p className="muted">Baho (ixtiyoriy)</p>
            <span className="stars">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-label={`${n} baho`}
                  aria-pressed={rating === n}
                  onClick={() => setRating(rating === n ? null : n)}
                >
                  <Star
                    size={28}
                    className={n > (rating ?? 0) ? 'off' : ''}
                    fill={n > (rating ?? 0) ? 'none' : 'currentColor'}
                    aria-hidden="true"
                  />
                </button>
              ))}
            </span>
          </div>
          <label className="field">
            Video havolasi (ixtiyoriy)
            <input
              type="url"
              value={form.videoUrl}
              aria-invalid={error?.key === 'videoUrl'}
              placeholder="YouTube, Instagram yoki Telegram"
              onChange={set('videoUrl')}
            />
          </label>
        </div>
        <label className="card check between">
          <span>
            Ism, fikr, rasm va videolarim ilovada hammaga ko‘rsatilishiga roziman
            <span className="muted block">Istalgan payt o‘chirishingiz mumkin.</span>
          </span>
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        </label>
      </Page>
    </form>
  );
}

export function StoryFilesPage() {
  const { config } = useSession();
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { data, error, reload } = useStory(id);
  const [stage, setStage] = useState<PhotoStage | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  if (error) return <Failed text={error} onRetry={reload} />;
  if (!data) return <Loading />;
  if (!data.story || !data.mine) return <NotFound />;
  const { media } = data.story;
  const photos = media.filter((m) => m.kind === 'rasm');

  async function add(to: PhotoStage, files: FileList | null) {
    if (!files?.length || stage) return;
    setStage(to);
    setProblem(null);
    try {
      const room = MAX_STORY_PHOTOS - photos.length;
      for (const file of [...files].slice(0, room)) await api.addStoryPhoto(id, to, await smallPhoto(file));
      if (files.length > room) setProblem(`Ko‘pi bilan ${MAX_STORY_PHOTOS} ta rasm qo‘yiladi, ortiqchasi olinmadi.`);
    } catch (e) {
      setProblem(errorText(e));
    } finally {
      setStage(null);
      reload();
    }
  }
  async function remove(file: string) {
    try {
      await api.deleteStoryFile(id, file);
      reload();
    } catch (e) {
      setProblem(errorText(e));
    }
  }
  async function toBot() {
    try {
      // The bot puts the next video into the story chosen here.
      await api.chooseVideoStory(id);
      openChat(config.botUsername);
    } catch (e) {
      setProblem(errorText(e));
    }
  }
  return (
    <Page
      title="Rasm va video"
      about={`Ko‘pi bilan ${MAX_STORY_PHOTOS} ta rasm. Tekshirilgach, bosh sahifada chiqadi.`}
      action={
        <>
          <Problem text={problem} />
          <Button onClick={() => navigate('/stories', { replace: true })}>Tayyor</Button>
        </>
      }
    >
      {[...PHOTO_STAGES].reverse().map((s) => (
        <section key={s} className="card stack">
          <b>{STAGE_NAMES[s]}</b>
          <div className="thumbs">
            {photos
              .filter((m) => m.stage === s)
              .map((m) => (
                <div key={m.id} className="thumb">
                  <img src={m.url} alt={STAGE_NAMES[s]} />
                  <button type="button" aria-label="Rasmni o‘chirish" onClick={() => remove(m.id)}>
                    <X size={24} aria-hidden="true" />
                  </button>
                </div>
              ))}
          </div>
          {photos.length < MAX_STORY_PHOTOS && (
            <label className="button soft pick-file" aria-busy={stage === s}>
              <Camera size={20} aria-hidden="true" />
              {stage === s ? 'Yuklanmoqda…' : 'Rasm qo‘shish'}
              <input
                type="file"
                accept="image/*"
                multiple
                disabled={stage !== null}
                onChange={(e) => {
                  void add(s, e.target.files).finally(() => (e.target.value = ''));
                }}
              />
            </label>
          )}
        </section>
      ))}
      <section className="card stack">
        <b>Video</b>
        {media
          .filter((m) => m.kind === 'video')
          .map((m) => (
            <div key={m.id} className="thumb">
              <video src={m.url} preload="metadata" muted playsInline />
              <button type="button" aria-label="Videoni o‘chirish" onClick={() => remove(m.id)}>
                <X size={24} aria-hidden="true" />
              </button>
            </div>
          ))}
        <p className="muted">Tugmani bosing va botga video yuboring (20 MB gacha). U shu fikrga qo‘shiladi.</p>
        <Button mode="soft" onClick={toBot}>
          <Video size={20} aria-hidden="true" />
          Botga video yuborish
        </Button>
      </section>
    </Page>
  );
}
