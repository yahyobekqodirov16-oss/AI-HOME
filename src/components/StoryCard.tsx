import { ChevronRight, Star, Video } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { Story } from '../../shared/domain.js';

export const Stars = ({ value }: { value: number }) => (
  <span className="stars" role="img" aria-label={`5 dan ${value} baho`}>
    {[1, 2, 3, 4, 5].map((n) => (
      <Star key={n} size={16} className={n > value ? 'off' : ''} fill={n > value ? 'none' : 'currentColor'} aria-hidden="true" />
    ))}
  </span>
);

/** A customer's home: how it looks now comes first. */
export function StoryCard({ story }: { story: Story }) {
  const navigate = useNavigate();
  const photos = story.media.filter((m) => m.kind === 'rasm');
  const cover = photos.find((m) => m.stage === 'keyin') ?? photos[0];
  const video = story.videoUrl !== '' || story.media.some((m) => m.kind === 'video');
  return (
    <button type="button" className="home-card" onClick={() => navigate(`/stories/${story.id}`)}>
      {(cover || video) && (
        <span className="tagged">
          {cover ? (
            <img
              className="photo cover"
              src={cover.url}
              alt={`${story.name}, ${story.city}: ta’mirdan ${cover.stage ?? ''}`}
              loading="lazy"
            />
          ) : (
            <span className="photo cover none">
              <Video size={40} aria-hidden="true" />
            </span>
          )}
          {video && <span className="tag">Video bor</span>}
        </span>
      )}
      <span className="who">
        <span className="face" aria-hidden="true">
          {story.name.slice(0, 1).toUpperCase()}
        </span>
        <span className="row-text">
          <b>
            {story.name}, {story.city}
          </b>
          {story.rating !== null && <Stars value={story.rating} />}
        </span>
        <span className="round-button">
          <ChevronRight size={20} aria-hidden="true" />
        </span>
      </span>
      <span className="quote">{story.text}</span>
    </button>
  );
}
