import { createContext, useContext } from 'react';
import type { AppConfig, SessionUser } from '../../shared/domain.js';

export interface Session {
  user: SessionUser;
  config: AppConfig;
  /** In a browser and not signed in: everything opens, only the customer's own things wait. */
  guest: boolean;
}
export const SessionContext = createContext<Session | null>(null);
export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error('useSession outside of session');
  return session;
}
