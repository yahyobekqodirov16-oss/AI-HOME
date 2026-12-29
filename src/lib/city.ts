import { useState } from 'react';
import { useSession } from './session.js';

const KEY = 'ai-home:city';
/** The city whose prices are shown outside of a catalog; remembered on this phone. */
export function useCity(): [string, (city: string) => void] {
  const { config } = useSession();
  const [city, setCity] = useState(() => {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(KEY);
    } catch {
      // Storage may be off.
    }
    const known = config.cities.find((c) => c.name === saved);
    return (known ?? config.cities.find((c) => !c.isDemo) ?? config.cities[0])?.name ?? '';
  });
  return [
    city,
    (next) => {
      setCity(next);
      try {
        localStorage.setItem(KEY, next);
      } catch {
        // Only this visit then.
      }
    },
  ];
}
