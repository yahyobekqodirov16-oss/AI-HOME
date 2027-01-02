import { ArrowRight, House as HouseIcon } from 'lucide-react';
import { useEffect, useMemo } from 'react';
import { Navigate, Outlet, useNavigate, useOutletContext } from 'react-router-dom';
import type { House } from '../../../shared/house-maker.js';
import { Button } from '../../components/Button.js';
import { OtherProjects } from '../../components/OtherProjects.js';
import { StepBar } from '../../components/StepBar.js';
import { Empty, Page } from '../../components/ui.js';
import { changeHouse, houseOf, savedHouse, useHouseDraft, type HouseDraft } from '../../lib/house.js';
import { nextStep, type HouseStep } from '../../lib/steps.js';

interface Context {
  house: House;
  draft: HouseDraft;
  change: (part: Partial<HouseDraft>) => void;
}
export const useHouse = () => useOutletContext<Context>();

/** The customer's house for all its screens; without one, the way to make it. */
export function HouseData() {
  const navigate = useNavigate();
  const draft = useHouseDraft();
  const house = useMemo(() => (draft.done ? houseOf(draft) : null), [draft]);
  // The plot or the house was changed so that they do not fit: that screen says what to do.
  if (!house && draft.done) return <Navigate to="/house/edit?step=2" replace />;
  if (!house)
    return (
      <Page title="Loyiham" tabs>
        <Empty icon={<HouseIcon size={28} aria-hidden="true" />} title="Hali uy yo‘q">
          Yer o‘lchamini yozing. Dastur uy rejasini, 3D ko‘rinishini va katalogini tuzib beradi.
        </Empty>
        <Button onClick={() => navigate('/start')}>Boshlash</Button>
        <OtherProjects title="Boshqa loyihalarim" />
      </Page>
    );
  const change = (part: Partial<HouseDraft>) => changeHouse({ ...savedHouse(), ...part });
  return <Outlet context={{ house, draft, change } satisfies Context} />;
}

/** The steps on top of a screen of the house; the open one is remembered for the next visit. */
export function Steps({ now }: { now: HouseStep }) {
  const { draft, change } = useHouse();
  useEffect(() => {
    if (draft.at !== now) change({ at: now });
  }, [draft.at, now]);
  return <StepBar draft={draft} now={now} />;
}
/** The one button at the bottom of every step. */
export function Next({ now }: { now: HouseStep }) {
  const navigate = useNavigate();
  const next = nextStep(now);
  if (!next) return null;
  return (
    <Button onClick={() => navigate(next.to, { replace: true })}>
      Keyingi: {next.name} <ArrowRight size={20} aria-hidden="true" />
    </Button>
  );
}
