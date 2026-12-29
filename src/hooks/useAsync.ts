import { useCallback, useEffect, useState } from 'react';
import { errorText } from '../api/client.js';

interface AsyncState<T> {
  data: T | null;
  error: string | null;
}

/** Runs a loader on mount and when `key` changes; `reload` runs it again. */
export function useAsync<T>(loader: () => Promise<T>, key: string): AsyncState<T> & { reload: () => void } {
  const [state, setState] = useState<AsyncState<T>>({ data: null, error: null });
  const [round, setRound] = useState(0);
  useEffect(() => {
    let cancelled = false;
    loader()
      .then((data) => !cancelled && setState({ data, error: null }))
      .catch((error: unknown) => !cancelled && setState({ data: null, error: errorText(error) }));
    return () => {
      cancelled = true;
    };
    // `key` stands for everything the loader depends on.
  }, [key, round]);
  return { ...state, reload: useCallback(() => setRound((n) => n + 1), []) };
}
