import { Button, Spinner } from '@telegram-apps/telegram-ui';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

/** One screen: a title, content, and at most one main action that stays at the bottom. */
export function Page({
  title,
  about,
  action,
  children,
}: {
  title?: string;
  about?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="page">
      <main className="content">
        {title && (
          <header className="title">
            <h1>{title}</h1>
            {about && <p className="muted">{about}</p>}
          </header>
        )}
        {children}
      </main>
      {action && <div className="action">{action}</div>}
    </div>
  );
}

export function Loading() {
  return (
    <div className="center" role="status" aria-label="Yuklanmoqda">
      <Spinner size="l" />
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
      <svg className="chevron" viewBox="0 0 8 14" aria-hidden="true">
        <path d="m1 1 6 6-6 6" />
      </svg>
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
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="segments" role="group" aria-label={label}>
      {options.map(([id, name]) => (
        <button key={id} type="button" aria-pressed={id === value} onClick={() => onChange(id)}>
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
