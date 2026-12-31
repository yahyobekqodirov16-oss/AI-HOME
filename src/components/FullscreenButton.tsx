import { Maximize, Minimize } from 'lucide-react';
import { useFullscreen } from '../lib/fullscreen.js';

export function FullscreenButton() {
  const { full, possible, toggle } = useFullscreen();
  if (!possible) return null;
  const name = full ? 'Kichik oynaga qaytish' : 'To‘liq ekran';
  const Icon = full ? Minimize : Maximize;
  return (
    <button type="button" className="round-button fullscreen" aria-label={name} title={name} onClick={toggle}>
      <Icon size={20} aria-hidden="true" />
    </button>
  );
}
