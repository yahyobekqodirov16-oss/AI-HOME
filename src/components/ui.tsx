import { ChevronRight, Info, TriangleAlert } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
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
  /** One of the lists people come to first. */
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
                <FullscreenButton />
              </span>
            </div>
            {about && <p className="muted">{about}</p>}
          </header>
        )}
        {children}
      </main>
      {action && <div className="action">{action}</div>}
    </div>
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
