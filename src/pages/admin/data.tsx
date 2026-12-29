import { Outlet, useOutletContext } from 'react-router-dom';
import type { AdminData as Data } from '../../../shared/domain.js';
import { api } from '../../api/client.js';
import { Failed, Loading } from '../../components/ui.js';
import { useAsync } from '../../hooks/useAsync.js';

interface AdminState {
  data: Data;
  reload: () => void;
}

/** Shops, prices and labour rates, loaded once for all the screens that edit them. */
export function AdminData() {
  const { data, error, reload } = useAsync(api.adminData, 'admin');
  if (error) return <Failed text={error} onRetry={reload} />;
  if (!data) return <Loading />;
  return <Outlet context={{ data, reload } satisfies AdminState} />;
}
export const useAdmin = () => useOutletContext<AdminState>();

export const digits = (text: string): number => Number(text.replace(/\D/g, ''));
export type Status = { text: string; bad: boolean } | null;
