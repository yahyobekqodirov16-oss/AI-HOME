import { Armchair, Bath, Warehouse } from 'lucide-react';
import { api } from '../api/client.js';
import { useAsync } from '../hooks/useAsync.js';
import { savedParts } from '../lib/projects.js';
import { Group, NavRow } from './ui.js';

/** Everything that was begun beside the house, so that nothing is lost in another section. */
export function OtherProjects({ title }: { title: string }) {
  // Only a shortcut: the screen is complete without it.
  const baths = useAsync(api.projects, 'baths').data?.length ?? 0;
  const parts = savedParts();
  if (parts.length === 0 && baths === 0) return null;
  return (
    <Group title={title}>
      {parts.map(({ to, name, about }) => {
        const Icon = to.startsWith('/room') ? Armchair : Warehouse;
        return <NavRow key={to} to={to} icon={<Icon size={22} aria-hidden="true" />} title={name} about={about} />;
      })}
      {baths > 0 && <NavRow to="/catalogs" icon={<Bath size={22} aria-hidden="true" />} title="Hammom" about={`${baths} ta katalog`} />}
    </Group>
  );
}
