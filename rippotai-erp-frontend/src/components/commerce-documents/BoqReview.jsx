// Screen-first BOQ review. Reads the same budget model as the A4 print layout
// (buildBudgetModel), so every total here matches the PDF and the approved copy.
import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, FileSearch } from 'lucide-react';
import { Button, Card, EmptyState, SearchInput, Toolbar } from '@/components/inos';
import { buildBudgetModel } from './boqBudgetLayout';
import './boq-review.css';

const MIX_COLORS = [
  'var(--brand)',
  'var(--sage)',
  'var(--gold)',
  'var(--info-dot)',
  'var(--lilac-dot)',
  'var(--peach-dot)',
];

/** "₹7,75,560" or "-₹5,000" → number. Only for proportions; display always uses the model's strings. */
const moneyValue = (s) => {
  const n = Number(String(s ?? '').replace(/[^0-9.-]/g, ''));
  return Number.isFinite(n) ? n : 0;
};

const matches = (row, term) =>
  [row.description, row.remarks, row.location, row.unit].join(' ').toLowerCase().includes(term);

export default function BoqReview({ boq, variant = 'client' }) {
  const model = useMemo(
    () =>
      boq ? buildBudgetModel(boq, { variant, template: false, terms: '', monogramSrc: '' }) : null,
    [boq, variant],
  );
  const [query, setQuery] = useState('');
  const [closed, setClosed] = useState({});

  if (!model) return null;

  const showPrice = model.priceCols === 'all';
  // Stable section keys: position in the model (names can repeat).
  const sections = model.groups.map((g, index) => ({ ...g, index }));
  const term = query.trim().toLowerCase();
  const groups = sections
    .map((g) => ({ ...g, rows: term ? g.rows.filter((r) => matches(r, term)) : g.rows }))
    .filter((g) => g.rows.length);
  const itemCount = sections.reduce((sum, g) => sum + g.rows.length, 0);
  const sectionValues = sections.map((g) => ({ name: g.name, value: moneyValue(g.subtotal) }));
  const sectionTotal = sectionValues.reduce((s, x) => s + x.value, 0);
  const allOpen = sections.every((g) => !closed[g.index]);

  const toggle = (index) => setClosed((c) => ({ ...c, [index]: !c[index] }));
  const setAll = (open) =>
    setClosed(open ? {} : Object.fromEntries(sections.map((g) => [g.index, true])));

  if (!sections.length) {
    return (
      <Card>
        <EmptyState
          icon={FileSearch}
          title="No items in this BOQ yet"
          text="Add categories and items in the workspace, then review them here."
        />
      </Card>
    );
  }

  return (
    <div className="bq-review" data-testid="boq-review">
      <section className="inos-card bq-hero">
        <div>
          <div className="bq-hero__label">{showPrice ? 'Final total' : 'Scope'}</div>
          <div className="bq-hero__total">
            {showPrice ? model.finalTotal : `${itemCount} items`}
          </div>
          <div className="bq-hero__sub">{model.subtitle}</div>
        </div>
        <dl className="bq-facts">
          <div>
            <dt>Sections</dt>
            <dd>{sections.length}</dd>
          </div>
          <div>
            <dt>Line items</dt>
            <dd>{itemCount}</dd>
          </div>
          <div>
            <dt>{showPrice ? 'Project total' : 'Location'}</dt>
            <dd>
              {showPrice
                ? (model.summary.find(([l]) => l === 'Project Total')?.[1] ?? '—')
                : model.address || '—'}
            </dd>
          </div>
        </dl>
      </section>

      {showPrice && sections.length > 1 && sectionTotal > 0 && (
        <section className="inos-card bq-mix" aria-label="Cost by section">
          <div className="bq-mix__bar" role="img" aria-label="Share of cost by section">
            {sectionValues.map((s, i) => (
              <span
                key={i}
                style={{
                  width: `${(s.value / sectionTotal) * 100}%`,
                  background: MIX_COLORS[i % MIX_COLORS.length],
                }}
              />
            ))}
          </div>
          <ul className="bq-mix__legend">
            {sectionValues.map((s, i) => (
              <li key={i}>
                <span
                  className="bq-mix__swatch"
                  style={{ background: MIX_COLORS[i % MIX_COLORS.length] }}
                />
                <span className="bq-mix__name" title={s.name}>
                  {s.name}
                </span>
                <span className="bq-mix__pct">{Math.round((s.value / sectionTotal) * 100)}%</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Toolbar>
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder="Find an item, location or spec…"
        />
        <div className="inos-toolbar__spacer" />
        <Button variant="ghost" size="sm" onClick={() => setAll(!allOpen)}>
          {allOpen ? 'Collapse all' : 'Expand all'}
        </Button>
      </Toolbar>

      {!groups.length && (
        <Card>
          <EmptyState
            icon={FileSearch}
            title="Nothing matches"
            text={`No items match “${query.trim()}”.`}
          />
        </Card>
      )}

      {groups.map((g) => {
        const open = !closed[g.index];
        return (
          <section
            key={g.index}
            className="inos-card"
            style={{ padding: 0, overflow: 'hidden' }}
            aria-label={g.name}
          >
            <button
              type="button"
              className="bq-section__toggle"
              aria-expanded={open}
              onClick={() => toggle(g.index)}
            >
              {open ? (
                <ChevronDown size={16} aria-hidden />
              ) : (
                <ChevronRight size={16} aria-hidden />
              )}
              <span className="bq-section__name">
                {g.name}
                <span className="bq-section__count">
                  {g.rows.length} {g.rows.length === 1 ? 'item' : 'items'}
                </span>
              </span>
              {showPrice && <span className="bq-section__sum">{g.subtotal}</span>}
            </button>
            {open && (
              <div className="inos-table-wrap inos-table-wrap--stacked">
                <table className="bq-table inos-table--stacked" role="table" aria-label={`${g.name} line items`}>
                  <colgroup>
                    <col style={{ width: 48 }} />
                    <col />
                    <col style={{ width: 90 }} />
                    <col style={{ width: 90 }} />
                    {showPrice && <col style={{ width: 110 }} />}
                    {showPrice && <col style={{ width: 130 }} />}
                  </colgroup>
                  <thead>
                    <tr>
                      <th className="sno">#</th>
                      <th>Item</th>
                      <th className="num">Qty</th>
                      <th>Unit</th>
                      {showPrice && <th className="num">Rate</th>}
                      {showPrice && <th className="num">Amount</th>}
                    </tr>
                  </thead>
                  <tbody role="rowgroup">
                    {g.rows.map((r) => (
                      <tr key={r.sno} role="row">
                        <td className="sno">{r.sno}</td>
                        <td className="bq-table__item inos-table__record">
                          {r.description}
                          {(r.remarks || r.location) && (
                            <span className="muted">
                              {[r.location, r.remarks].filter(Boolean).join(' · ')}
                            </span>
                          )}
                        </td>
                        <td className="num" data-column-label="Quantity">{r.qty}</td>
                        <td data-column-label="Unit">{r.unit || '—'}</td>
                        {showPrice && <td className="num" data-column-label="Rate">{r.rate || '—'}</td>}
                        {showPrice && <td className="num bq-table__amount" data-column-label="Amount">{r.amount}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        );
      })}

      {showPrice && model.summary.length > 0 && (
        <section className="inos-card bq-summary" aria-label="Cost summary">
          {model.summary.map(([label, value]) => (
            <div key={label} className="bq-summary__line">
              <span>{label}</span>
              <span>{value}</span>
            </div>
          ))}
          <div className="bq-summary__final">
            <span>Final total</span>
            <span>{model.finalTotal}</span>
          </div>
        </section>
      )}
    </div>
  );
}
