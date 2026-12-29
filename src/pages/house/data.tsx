import { House as HouseIcon } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Outlet, useNavigate, useOutletContext } from 'react-router-dom';
import type { House } from '../../../shared/house-maker.js';
import { Button } from '../../components/Button.js';
import { Empty, Group, NavRow, Page } from '../../components/ui.js';
import { houseOf, saveHouse, savedHouse, type HouseDraft } from '../../lib/house.js';

interface Context {
  house: House;
  draft: HouseDraft;
  change: (part: Partial<HouseDraft>) => void;
}
export const useHouse = () => useOutletContext<Context>();

/** The customer's house for all its screens; without one, the way to make it. */
export function HouseData() {
  const navigate = useNavigate();
  const [draft, setDraft] = useState(savedHouse);
  const house = useMemo(() => (draft.done ? houseOf(draft) : null), [draft]);
  if (!house)
    return (
      <Page title="Uyim" tabs>
        <Empty icon={<HouseIcon size={28} aria-hidden="true" />} title="Hali uy yo‘q">
          Yer o‘lchamini yozing. Dastur uy rejasini, 3D ko‘rinishini va katalogini tuzib beradi.
        </Empty>
        <Button onClick={() => navigate('/start')}>Boshlash</Button>
        <Group>
          <NavRow to="/catalogs" title="Hammom kataloglarim" />
        </Group>
      </Page>
    );
  const change = (part: Partial<HouseDraft>) => {
    const next = { ...draft, ...part };
    setDraft(next);
    saveHouse(next);
  };
  return <Outlet context={{ house, draft, change } satisfies Context} />;
}
