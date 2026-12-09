import { CheckCircle2 } from 'lucide-react';
import './pre-design.css';

/** Connected sequence of the Pre Design steps. `compact` drops the labels (list rows on narrow screens). */
export function StageRail({ steps, compact = false }) {
  return (
    <ol className={`pd-rail${compact ? ' pd-rail--compact' : ''}`} aria-label="Pre Design progress">
      {steps.map((s, i) => (
        <li
          key={s.key}
          className={`pd-rail__step${s.done ? ' is-done' : ''}${s.current ? ' is-current' : ''}`}
          aria-current={s.current ? 'step' : undefined}
        >
          <span className="pd-rail__dot" aria-hidden>
            {s.done ? <CheckCircle2 size={compact ? 10 : 13} /> : i + 1}
          </span>
          {!compact && <span className="pd-rail__label">{s.label}</span>}
          {compact && <span className="sr-only">{`${s.label}${s.done ? ', done' : ''}`}</span>}
        </li>
      ))}
    </ol>
  );
}
