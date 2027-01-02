import { ChevronRight, FolderKanban, House, Info, LayoutGrid, MessageCircle, Tag, TriangleAlert } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { AskAi } from './AskAi.js';
import { Button, Spinner } from './Button.js';
import { FullscreenButton } from './FullscreenButton.js';

/** One screen: a title, content, and at most one main action that stays at the bottom. */
export function Page({
  title,
  about,
  action,
  tabs = false,
  children,
}: {
  title?: string;
  about?: string;
  action?: ReactNode;
  /** The main screens show the way to each other. */
  tabs?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={tabs ? 'page main' : 'page'}>
      <main className="content">
        {title && (
          <header className="title">
            <div className="between">
              <h1>{title}</h1>
              <span className="title-buttons">
                {!tabs && <AskAi />}
                <FullscreenButton />
              </span>
            </div>
            {about && <p className="muted">{about}</p>}
          </header>
        )}
        {children}
      </main>
      {action && <div className="action">{action}</div>}
      {tabs && <Tabs />}
    </div>
  );
}

/** The sections of the app. The AI chat is one of them. */
export const TABS = [
  ['/', 'Bosh sahifa', House],
  ['/house', 'Loyiham', FolderKanban],
  ['/chat', 'AI chat', MessageCircle],
  ['/materials', 'Narxlar', Tag],
  ['/tools', 'Yana', LayoutGrid],
] as const;
export function Tabs() {
  return (
    <nav className="tabs" aria-label="Asosiy bo‘limlar">
      {TABS.map(([to, name, Icon]) => (
        <NavLink key={to} to={to} end replace state={{ tab: true }}>
          <Icon size={24} aria-hidden="true" />
          {name}
        </NavLink>
      ))}
    </nav>
  );
}

export function Notice({
  kind = 'warn',
  title,
  children,
}: {
  kind?: 'warn' | 'error' | 'info';
  title?: string;
  children?: ReactNode;
}) {
  const Icon = kind === 'info' ? Info : TriangleAlert;
  return (
    <div className={`notice ${kind}`}>
      <Icon size={20} aria-hidden="true" />
      <div>
        {title && <b>{title}</b>}
        {children && <p>{children}</p>}
      </div>
    </div>
  );
}

/** A picture-less screen: nothing here yet, or not found. */
export function Empty({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <span className="disc">{icon}</span>
      <h2>{title}</h2>
      {children && <p className="muted">{children}</p>}
    </div>
  );
}

export const Chevron = () => <ChevronRight className="chevron" size={20} aria-hidden="true" />;

export function Loading() {
  return (
    <div className="center" role="status" aria-label="Yuklanmoqda">
      <Spinner />
    </div>
  );
}

export function Failed({ text, onRetry }: { text: string; onRetry: () => void }) {
  return (
    <div className="center">
      <div className="stack narrow">
        <p>{text}</p>
        <Button onClick={onRetry}>Qayta urinish</Button>
      </div>
    </div>
  );
}

/** Rows that belong together, in one card. */
export function Group({ title, note, children }: { title?: string; note?: string; children: ReactNode }) {
  return (
    <section className="group">
      {title && <h2>{title}</h2>}
      <div className="card rows">{children}</div>
      {note && <p className="muted">{note}</p>}
    </section>
  );
}

/** A row that opens another screen. */
export function NavRow({
  to,
  title,
  about,
  value,
  icon,
}: {
  to: string;
  title: string;
  about?: string;
  value?: ReactNode;
  icon?: ReactNode;
}) {
  const navigate = useNavigate();
  return (
    <button type="button" className="row nav" onClick={() => navigate(to)}>
      {icon && <span className="row-icon">{icon}</span>}
      <span className="row-text">
        <span>{title}</span>
        {about && <span className="muted">{about}</span>}
      </span>
      {value && <span className="muted value">{value}</span>}
      <Chevron />
    </button>
  );
}

/** Two or three short options, one of them chosen. */
export function Segments<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly (readonly [T, string, LucideIcon?])[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="segments" role="group" aria-label={label}>
      {options.map(([id, name, Icon]) => (
        <button key={id} type="button" aria-pressed={id === value} onClick={() => onChange(id)}>
          {Icon && <Icon size={18} aria-hidden="true" />}
          {name}
        </button>
      ))}
    </div>
  );
}

export const Problem = ({ text }: { text: string | null }) =>
  text ? (
    <p className="error" role="alert">
      {text}
    </p>
  ) : null;
