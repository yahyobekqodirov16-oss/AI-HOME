import { Lightbulb } from 'lucide-react';
import { useMemo } from 'react';
import { adviceFor } from '../../shared/house-advice.js';
import type { HouseEdit } from '../../shared/house-edit.js';
import type { House } from '../../shared/house-maker.js';

/** The program's own advice; a tap does it. */
export function AdviceList({ house, change }: { house: House; change: (edit: HouseEdit) => void }) {
  const list = useMemo(() => adviceFor(house), [house]);
  return (
    <section className="group">
      <h2>Tizim maslahati</h2>
      <div className="card rows">
        {list.length === 0 && (
          <div className="row">
            <span className="row-icon ok">
              <Lightbulb size={22} aria-hidden="true" />
            </span>
            <span className="row-text">
              <span>Xonalar joylashuvi yaxshi</span>
              <span className="muted">Yorug‘lik, xona o‘lchami va hammom soni tekshirildi.</span>
            </span>
          </div>
        )}
        {list.map((a) => (
          <div key={a.id} className="row advice">
            <span className="row-text">
              <span>{a.text}</span>
              <span className="muted">{a.why}</span>
            </span>
            {a.fix && (
              <button type="button" className="chip" onClick={() => a.fix && change(a.fix.edit)}>
                {a.fix.name}
              </button>
            )}
          </div>
        ))}
      </div>
      <p className="muted">Siz tanlamagan hamma narsani dastur o‘zi to‘ldiradi: eshik, zina, mebel, isitish va suv quvurlari.</p>
    </section>
  );
}
