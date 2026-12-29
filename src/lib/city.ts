import { useState } from 'react';
import { useSession } from './session.js';

const KEY = 'ai-home:city';
export function rememberCity(city: string): void {
  try {
    if (city) localStorage.setItem(KEY, city);
  } catch {
    // Only this visit then.
  }
}
/** The city chosen last on this phone, else the first one with real shops. */
export function usualCity(cities: { name: string; isDemo: boolean }[]): string {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(KEY);
  } catch {
    // Storage may be off.
  }
  const known = cities.find((c) => c.name === saved);
  return (known ?? cities.find((c) => !c.isDemo) ?? cities[0])?.name ?? '';
}
/** The city whose prices are shown outside of a catalog; remembered on this phone. */
export function useCity(): [string, (city: string) => void] {
  const { config } = useSession();
  const [city, setCity] = useState(() => usualCity(config.cities));
  return [
    city,
    (next) => {
      setCity(next);
      rememberCity(next);
    },
  ];
}
