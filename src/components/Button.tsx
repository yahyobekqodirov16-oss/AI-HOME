import { LoaderCircle } from 'lucide-react';
import type { ButtonHTMLAttributes } from 'react';

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  mode?: 'main' | 'soft' | 'text' | 'danger';
  loading?: boolean;
}
export function Button({ mode = 'main', loading = false, disabled, children, type = 'button', ...rest }: Props) {
  return (
    <button {...rest} type={type} className={`button ${mode}`} disabled={disabled || loading} aria-busy={loading}>
      {loading && <LoaderCircle className="spin" size={20} aria-hidden="true" />}
      {children}
    </button>
  );
}
export const Spinner = ({ size = 32 }: { size?: number }) => (
  <LoaderCircle className="spin brand" size={size} aria-hidden="true" />
);
