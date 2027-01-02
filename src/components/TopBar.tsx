import { ArrowLeft } from 'lucide-react';
import { Link, NavLink } from 'react-router-dom';
import { useSession } from '../lib/session.js';
import { onWeb } from '../lib/web.js';
import { FullscreenButton } from './FullscreenButton.js';
import { Logo } from './Logo.js';

/** Above the admin's screens: the way back, the chat, full screen. */
export function TopBar({ onBack, onSignIn }: { onBack: (() => void) | null; onSignIn: () => void }) {
  const { user, guest } = useSession();
  return (
    <header className="top-bar">
      <div className="top-bar-in">
        {onBack && (
          <button type="button" className="round-button" aria-label="Orqaga" onClick={onBack}>
            <ArrowLeft size={20} aria-hidden="true" />
          </button>
        )}
        <Link to="/" state={{ tab: true }} aria-label="AI HOME, bosh sahifa">
          <Logo />
        </Link>
        <nav aria-label="Bo‘limlar">
          <NavLink to="/chat" state={{ tab: true }}>
            AI chat
          </NavLink>
          {user.isAdmin && <NavLink to="/admin">Boshqaruv</NavLink>}
        </nav>
        <FullscreenButton />
        {onWeb() &&
          (guest ? (
            <button type="button" className="plain-button" onClick={onSignIn}>
              Kirish
            </button>
          ) : (
            <Link to="/chat" state={{ tab: true }} className="face" aria-label={`Hisobim: ${user.firstName}`} title={user.firstName}>
              {user.firstName.slice(0, 1).toUpperCase()}
            </Link>
          ))}
      </div>
    </header>
  );
}
