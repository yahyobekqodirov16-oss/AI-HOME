import { useNavigate } from 'react-router-dom';
import type { HouseDraft } from '../lib/house.js';
import { stepsOf, type HouseStep } from '../lib/steps.js';

/** Where the customer is in the project; any step opens at a tap once there is a house. */
export function StepBar({ draft, now }: { draft: HouseDraft; now: HouseStep }) {
  const navigate = useNavigate();
  return (
    <nav className="step-bar" aria-label="Loyiha qadamlari">
      {stepsOf(draft.goal).map(({ id, to, name }, i) => (
        <button key={id} type="button" aria-current={id === now ? 'step' : undefined} disabled={!draft.done && id !== now} onClick={() => id !== now && navigate(to, { replace: true })}>
          <i>{i + 1}</i>
          {name}
        </button>
      ))}
    </nav>
  );
}
