import { ArrowLeft } from 'lucide-react';
import { Link, NavLink } from 'react-router-dom';
import { useSession } from '../lib/session.js';
import { onWeb } from '../lib/web.js';
import { FullscreenButton } from './FullscreenButton.js';
import { Logo } from './Logo.js';
import { TABS } from './ui.js';

/** Screens that belong to "Loyiham" though their address says otherwise. */
const OWN = /^\/(house|start|room|building|catalogs|projects|new|ai|ishlar)(\/|$)/;

/** Above every screen in a browser, and in Telegram when the window is wide: the way back, the sections, full screen, sign-in. */
export function TopBar({ pathname, onBack, onSignIn }: { pathname: string; onBack: (() => void) | null; onSignIn: () => void }) {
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
          {TABS.map(([to, name]) => (
            <NavLink key={to} to={to} end={to === '/'} state={{ tab: true }} className={({ isActive }) => (isActive || (to === '/house' && OWN.test(pathname)) ? 'active' : '')}>
              {name}
            </NavLink>
          ))}
          {user.isAdmin && <NavLink to="/admin">Boshqaruv</NavLink>}
        </nav>
        <FullscreenButton />
        {onWeb() &&
          (guest ? (
            <button type="button" className="plain-button" onClick={onSignIn}>
              Kirish
            </button>
          ) : (
            <Link to="/tools" state={{ tab: true }} className="face" aria-label={`Hisobim: ${user.firstName}`} title={user.firstName}>
              {user.firstName.slice(0, 1).toUpperCase()}
            </Link>
          ))}
      </div>
    </header>
  );
}
