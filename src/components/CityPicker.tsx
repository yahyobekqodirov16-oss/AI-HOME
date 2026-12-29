import { useSession } from '../lib/session.js';

/** Whose prices are shown. With one city there is nothing to choose. */
export function CityPicker({ city, onChange }: { city: string; onChange: (city: string) => void }) {
  const { cities } = useSession().config;
  if (cities.length < 2) return null;
  return (
    <label className="field">
      Narxlar qaysi shahar uchun
      <select value={city} onChange={(e) => onChange(e.target.value)}>
        {cities.map((c) => (
          <option key={c.name} value={c.name}>
            {c.name}
            {c.isDemo ? ' (namuna)' : ''}
          </option>
        ))}
      </select>
    </label>
  );
}
