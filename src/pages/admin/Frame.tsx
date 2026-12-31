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
import { NavLink, Outlet, useLocation, useOutletContext } from 'react-router-dom';
import type { AdminStats } from '../../../shared/domain.js';
import { api } from '../../api/client.js';
import { useAsync } from '../../hooks/useAsync.js';
import { useWide } from '../../lib/wide.js';
import { Badge } from './parts.js';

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

function Menu({ stats }: { stats: AdminStats | null }) {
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
  // Forms and one customer's own catalog are easier to read in a narrow column.
  const slim = /\/(project|new|edit|import)(\/|$)/.test(pathname);
  return (
    <div className={`admin${slim ? ' slim' : ''}`}>
      {wide && (
        <Menu stats={data} />
      )}
      <div className="admin-main">
        <Outlet context={{ stats: data, error, reload } satisfies FrameState} />
      </div>
    </div>
  );
}
export const useFrame = () => useOutletContext<FrameState>();
