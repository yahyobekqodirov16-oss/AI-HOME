import {
  ChartColumn,
  CircleHelp,
  ClipboardList,
  Gauge,
  Hammer,
  History,
  House,
  LayoutDashboard,
  MessageCircle,
  Phone,
  Store,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { NavLink, Outlet, useLocation, useOutletContext } from 'react-router-dom';
import type { AdminStats } from '../../../shared/domain.js';
import { api } from '../../api/client.js';
import { Button } from '../../components/Button.js';
import { useAsync } from '../../hooks/useAsync.js';
import { webApp } from '../../lib/telegram.js';
import { Badge } from './parts.js';

/** The same width as in styles.css: from here on the menu stands at the side and lists become tables. */
const WIDE = window.matchMedia('(min-width: 900px)');
const watch = (changed: () => void) => {
  WIDE.addEventListener('change', changed);
  return () => WIDE.removeEventListener('change', changed);
};
export const useWide = () => useSyncExternalStore(watch, () => WIDE.matches);

type Item = [to: string, name: string, icon: LucideIcon, waiting?: (s: AdminStats) => number];
const MENU: [title: string, items: Item[]][] = [
  [
    'Ishlar',
    [
      ['orders', 'Buyurtmalar', ClipboardList, (s) => s.orders.open],
      ['leads', 'Arizalar', Phone, (s) => s.leads.waiting],
      ['stories', 'Mijozlar fikri', MessageCircle, (s) => s.waitingStories],
    ],
  ],
  [
    'Mijozlar va tizim',
    [
      ['customers', 'Mijozlar', Users],
      ['stats', 'Statistika', ChartColumn],
      ['limits', 'Limitlar', Gauge],
    ],
  ],
  [
    'Narxlar',
    [
      ['shops', 'Do‘konlar', Store],
      ['stale', 'Eskirgan narxlar', History, (s) => s.stalePrices],
      ['unpriced', 'Narxi yo‘qlar', CircleHelp],
      ['labour', 'Ish haqi', Hammer],
    ],
  ],
];

/** Telegram for a computer opens the app in a phone-sized window; only full screen makes room for the wide look. */
function useFullscreen() {
  const app = webApp();
  const [full, setFull] = useState(app?.isFullscreen ?? false);
  useEffect(() => {
    if (!app) return;
    const changed = () => setFull(app.isFullscreen ?? false);
    app.onEvent('fullscreenChanged', changed);
    return () => app.offEvent('fullscreenChanged', changed);
  }, [app]);
  const possible = !!app?.isVersionAtLeast?.('8.0') && ['tdesktop', 'macos'].includes(app.platform);
  return { full, possible, toggle: () => (full ? app?.exitFullscreen?.() : app?.requestFullscreen?.()) };
}

function Menu({ stats, children }: { stats: AdminStats | null; children: React.ReactNode }) {
  return (
    <nav className="side" aria-label="Boshqaruv bo‘limlari">
      <NavLink to="/admin" end>
        <LayoutDashboard size={20} aria-hidden="true" />
        Boshqaruv
      </NavLink>
      {MENU.map(([title, items]) => (
        <div key={title}>
          <p className="muted">{title}</p>
          {items.map(([to, name, Icon, waiting]) => (
            <NavLink key={to} to={`/admin/${to}`}>
              <Icon size={20} aria-hidden="true" />
              {name}
              {waiting && stats && <Badge n={waiting(stats)} />}
            </NavLink>
          ))}
        </div>
      ))}
      <div className="side-end">
        <NavLink to="/">
          <House size={20} aria-hidden="true" />
          Mijoz ilovasi
        </NavLink>
        {children}
      </div>
    </nav>
  );
}

interface FrameState {
  stats: AdminStats | null;
  error: string | null;
  reload: () => void;
}

/** Around every admin screen. A phone shows the screen alone, as before. */
export function AdminFrame() {
  const wide = useWide();
  const { pathname } = useLocation();
  const section = pathname.split('/')[2] ?? '';
  const needed = wide || section === '';
  const { data, error, reload } = useAsync(async () => (needed ? api.adminStats() : null), needed ? section : 'none');
  const { full, possible, toggle } = useFullscreen();
  // Forms and one customer's own catalog are easier to read in a narrow column.
  const slim = /\/(project|new|edit|import)(\/|$)/.test(pathname);
  return (
    <div className={`admin${slim ? ' slim' : ''}`}>
      {wide && (
        <Menu stats={data}>
          {full && possible && (
            <Button mode="soft" onClick={toggle}>
              Kichik oynaga qaytish
            </Button>
          )}
        </Menu>
      )}
      <div className="admin-main">
        {!wide && !full && possible && section === '' && (
          <div className="page-top">
            <Button mode="soft" onClick={toggle}>
              Butun ekranda ochish
            </Button>
          </div>
        )}
        <Outlet context={{ stats: data, error, reload } satisfies FrameState} />
      </div>
    </div>
  );
}
export const useFrame = () => useOutletContext<FrameState>();
