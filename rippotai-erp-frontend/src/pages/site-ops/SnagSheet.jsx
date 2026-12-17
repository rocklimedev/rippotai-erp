import { useState, useRef, useEffect } from 'react';
import { Camera, Plus, Save, Trash2, X } from 'lucide-react';
import { Button, Card, SelectInput, StatusPill, TextArea, TextInput } from '@/components/inos';
import './quality-workspace.css';
import './snag-list-workspace.css';

const statuses = ['Open', 'In Progress', 'Rectified', 'Closed'];
const fields = {
  floor: ['Floor', 100],
  room: ['Room', 150],
  category: ['Category', 150],
  scope: ['Scope', 150],
  observation: ['Observation', 10000],
  remarks: ['Remarks', 5000],
};

export function SnagSummary({ items, children }) {
  const counts = statuses.map((status) => items.filter((item) => item.status === status).length);
  const percent = items.length ? Math.round((100 * counts[3]) / items.length) : 0;
  return (
    <section className="bc-card qc-summary">
      <div>
        {children}
        <dl className="qc-counts">
          {statuses.map((status, i) => (
            <div key={status}>
              <dt>{status}</dt>
              <dd>{counts[i]}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="qc-progress">
        <span className="qc-eyebrow">Closed</span>
        <strong>{percent}%</strong>
        <progress aria-label="Snags Closed" max="100" value={percent} />
        <p>
          {counts[3]} of {items.length} closed
        </p>
      </div>
    </section>
  );
}

export function SnagSheet({ items, editor }) {
  const [filter, setFilter] = useState('');
  const [query, setQuery] = useState('');
  const [editingKey, setEditingKey] = useState(null);
  const [focusKey, setFocusKey] = useState(null);
  const focusRef = useRef(null);
  const busy = !!(editor?.uploading || editor?.saving);
  const search = query.toLowerCase().trim();
  const visible = items
    .map((item, index) => ({ item, index }))
    .filter(
      ({ item }) =>
        (!filter || item.status === filter) &&
        (!search ||
          item.key === editingKey ||
          Object.keys(fields).some((k) => item[k]?.toLowerCase().includes(search))),
    );
  const reveal = (key) => {
    setFilter('');
    setQuery('');
    setFocusKey(key);
  };
  useEffect(() => {
    if (focusKey && focusRef.current) {
      focusRef.current.focus();
      focusRef.current.scrollIntoView({ block: 'center' });
    }
  }, [focusKey]);
  return (
    <>
      <div className="qc-edit-bar snag-toolbar">
        <div className="qc-tabs" role="group" aria-label="Filter Snags by Status">
          {['', ...statuses].map((status) => (
            <button
              type="button"
              key={status}
              aria-pressed={filter === status}
              onClick={() => setFilter(status)}
            >
              {status || `All (${items.length})`}
            </button>
          ))}
        </div>
        <TextInput
          type="search"
          aria-label="Search Snags"
          placeholder="Search Snags"
          value={query}
          onChange={(e) => {
            setEditingKey(null);
            setQuery(e.target.value);
          }}
        />
        {editor && (
          <>
            <Button icon={Plus} disabled={items.length >= 500 || busy} onClick={() => reveal(editor.add())}>
              Add Row
            </Button>
            <Button
              icon={Save}
              variant="primary"
              type="submit"
              loading={editor.saving}
              disabled={busy}
              onClick={() => {
                const missing = items.find((item) => !item.observation?.trim());
                if (missing) reveal(missing.key);
              }}
            >
              Save Snag List
            </Button>
          </>
        )}
      </div>
      <Card className="bc-card qc-sheet" flush>
        {!visible.length ? (
          <div className="snag-feedback" role="status">
            No matching observations.{' '}
            <Button
              onClick={() => {
                setQuery('');
                setFilter('');
              }}
            >
              Clear Filters
            </Button>
          </div>
        ) : (
          <div className="inos-table-wrap">
            <table className="inos-table snag-table" aria-label="Site Observations">
              <thead>
                <tr>
                  {[
                    'S. No.',
                    'Floor / Room',
                    'Category / Scope',
                    'Observation',
                    'Photos',
                    'Status / remarks',
                    ...(editor ? ['Actions'] : []),
                  ].map((label) => (
                    <th key={label} scope="col">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.map(({ item, index }) => {
                  const number = editor ? index + 1 : (item.s_no ?? index + 1);
                  const photos = item.photos || [];
                  const edit = (field, value) => {
                    if (search && fields[field]) setEditingKey(item.key);
                    editor.edit(item.key, field, value);
                  };
                  const field = (key) => {
                    const [label, limit] = fields[key];
                    if (!editor) return <div className={'snag-value snag-' + key}>{item[key] || '—'}</div>;
                    return (
                      <TextArea
                        aria-label={`${label}, row ${number}`}
                        placeholder={label}
                        ref={key === 'observation' && focusKey === item.key ? focusRef : undefined}
                        required={key === 'observation'}
                        rows={key === 'observation' ? 4 : 1}
                        maxLength={limit}
                        value={item[key] ?? ''}
                        onChange={(e) => edit(key, e.target.value)}
                      />
                    );
                  };
                  return (
                    <tr key={item.key ?? number}>
                      <td>
                        <span className="snag-row-number">{String(number).padStart(2, '0')}</span>
                      </td>
                      <td data-label="Location">
                        <div className="snag-stack">
                          {field('floor')}
                          {field('room')}
                        </div>
                      </td>
                      <td data-label="Category / Scope">
                        <div className="snag-stack">
                          {field('category')}
                          {field('scope')}
                        </div>
                      </td>
                      <td data-label="Observation">{field('observation')}</td>
                      <td data-label="Photos">
                        <div className="snag-photos">
                          {photos.map((url, n) => (
                            <div className="snag-photo" key={url + n}>
                              <a href={url} target="_blank" rel="noreferrer">
                                <img loading="lazy" src={url} alt={`Snag ${number}, photo ${n + 1}`} />
                              </a>
                              {editor && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  aria-label={`Remove photo ${n + 1}, row ${number}`}
                                  onClick={() =>
                                    edit(
                                      'photos',
                                      photos.filter((_, j) => j !== n),
                                    )
                                  }
                                >
                                  <X size={13} />
                                </button>
                              )}
                            </div>
                          ))}
                          {editor ? (
                            <label className="snag-upload">
                              <Camera size={15} />{' '}
                              {editor.uploading === item.key ? 'Uploading…' : `${photos.length}/10`}
                              <input
                                className="sr-only"
                                type="file"
                                multiple
                                accept="image/*"
                                aria-label={`Upload photos, row ${number}`}
                                disabled={busy || photos.length >= 10}
                                onChange={(e) => {
                                  editor.upload(item.key, Array.from(e.target.files || []));
                                  e.target.value = '';
                                }}
                              />
                            </label>
                          ) : (
                            !photos.length && '—'
                          )}
                        </div>
                      </td>
                      <td data-label="Status / Remarks">
                        <div className="snag-stack">
                          {editor ? (
                            <SelectInput
                              aria-label={`Status, row ${number}`}
                              data-status={item.status}
                              value={item.status}
                              onChange={(e) => edit('status', e.target.value)}
                            >
                              {statuses.map((status) => (
                                <option key={status}>{status}</option>
                              ))}
                            </SelectInput>
                          ) : (
                            <StatusPill status={item.status} />
                          )}
                          {field('remarks')}
                        </div>
                      </td>
                      {editor && (
                        <td>
                          <Button
                            variant="ghost"
                            size="sm"
                            icon={Trash2}
                            aria-label={`Remove observation ${number}`}
                            disabled={items.length === 1 || busy}
                            onClick={() => editor.remove(item.key)}
                          />
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="snag-footer">
          <span>
            {visible.length} of {items.length} observations
          </span>
          {editor && <span>Up to 500 observations · Excel includes photo links</span>}
        </div>
      </Card>
    </>
  );
}
