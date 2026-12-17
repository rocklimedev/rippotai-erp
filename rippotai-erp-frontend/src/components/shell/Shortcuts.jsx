import { useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { shortcutPath } from './shortcut-history';
import { History, FolderOpen, Plus, Search, SlidersHorizontal } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { CURRENT, destinations } from './shortcut-options';
import { navIcon } from './sidebar-icons';
import { useAccountShortcuts, useSaveMyShortcutsMutation } from '@/api/shortcuts.api';

function ShortcutWizard({ options, selected, save, saving }) {
  const [draft, setDraft] = useState(selected);
  const [query, setQuery] = useState('');
  const [onlySelected, setOnlySelected] = useState(false);
  const [error, setError] = useState(false);
  const visible = [...options.values()].filter(
    ({ id, label, section, to }) =>
      (!onlySelected || draft.includes(id)) &&
      [label, section, to].join(' ').toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <DialogContent className="max-h-[88dvh] flex flex-col sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>Choose Shortcuts</DialogTitle>
        <DialogDescription>
          Pick pages for your sidebar. They appear in the order you select them.
        </DialogDescription>
      </DialogHeader>
      <div className="flex items-center gap-2 rounded-md border px-3 py-2">
        <Search size={16} aria-hidden />
        <input
          aria-label="Search Shortcuts"
          placeholder="Search Apps and Pages"
          className="min-w-0 flex-1 bg-transparent text-sm"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <div className="flex gap-2">
        <Button
          size="sm"
          variant={onlySelected ? 'ghost' : 'secondary'}
          aria-pressed={!onlySelected}
          onClick={() => setOnlySelected(false)}
        >
          All Pages
        </Button>
        <Button
          size="sm"
          variant={onlySelected ? 'secondary' : 'ghost'}
          aria-pressed={onlySelected}
          onClick={() => setOnlySelected(true)}
        >
          Selected ({draft.length})
        </Button>
      </div>
      <div className="h-[42dvh] min-h-0 overflow-y-auto">
        {visible.map(({ id, label, section, detail }, i) => (
          <div key={id}>
            {visible[i - 1]?.section !== section && (
              <h3 className="px-2 pt-3 pb-1 text-xs font-semibold text-muted-foreground">
                {section}
              </h3>
            )}
            <label className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 text-sm hover:bg-muted">
              <input
                type="checkbox"
                checked={draft.includes(id)}
                onChange={(e) =>
                  setDraft(e.target.checked ? [...draft, id] : draft.filter((x) => x !== id))
                }
              />
              <span>
                {label}
                {detail && (
                  <small className="block text-muted-foreground">
                    {id === CURRENT && 'Follows your last opened project. '}
                    {detail}
                  </small>
                )}
              </span>
            </label>
          </div>
        ))}
        {!visible.length && (
          <p className="p-5 text-center text-sm text-muted-foreground">
            {onlySelected && !draft.length
              ? 'Choose shortcuts from all pages.'
              : 'No matching pages.'}
          </p>
        )}
      </div>
      {error && <p role="alert">Could not save shortcuts. Try again.</p>}
      <DialogFooter>
        <Button variant="outline" onClick={() => save(null)}>
          Cancel
        </Button>
        <Button disabled={saving} onClick={async () => setError(!(await save(draft)))}>
          {saving ? 'Saving…' : 'Save Shortcuts'}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

export default function Shortcuts({ user, collapsed, onNavigate }) {
  const { project, currentData, isError, refetch } = useAccountShortcuts(user);
  const [update, { isLoading: saving }] = useSaveMyShortcutsMutation();
  const location = useLocation();
  const saved = currentData?.ids ?? [];
  const [open, setOpen] = useState(false);
  const currentPath = shortcutPath(location.pathname, location.search);
  const history = currentData?.history;
  const options = useMemo(
    () => destinations(user, project, history, currentPath),
    [user, project, history, currentPath],
  );
  const selected = saved.filter((id) => options.has(id));
  const action = isError
    ? 'Retry Loading Shortcuts'
    : !currentData
      ? 'Loading shortcuts…'
      : selected.length
        ? 'Manage Shortcuts'
        : 'Add Shortcuts';
  const ActionIcon = selected.length ? SlidersHorizontal : Plus;
  async function save(ids) {
    if (ids) {
      try {
        await update({ userId: user.id, ids }).unwrap();
      } catch {
        return false;
      }
    }
    setOpen(false);
    return true;
  }
  return (
    <div className="inos-side__foot" data-testid="sidebar-shortcuts">
      <button
        type="button"
        className={collapsed ? 'inos-side__shortcut' : 'inos-side__shortcut inos-side__section'}
        title={action}
        aria-label={action}
        disabled={!currentData && !isError}
        onClick={() => (isError ? refetch() : setOpen(true))}
      >
        <ActionIcon size={15} aria-hidden />
        {!collapsed && 'Shortcuts'}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        {open && (
          <ShortcutWizard options={options} selected={selected} save={save} saving={saving} />
        )}
      </Dialog>
      {!!selected.length && (
        <div className="inos-side__pins">
          {selected.map((id) => {
            const { label, to, detail } = options.get(id);
            const Icon = id.startsWith('last-')
              ? History
              : id === CURRENT
                ? FolderOpen
                : navIcon(label);
            const title = detail ? label + ': ' + detail : label;
            if (!to)
              return (
                <span
                  key={id}
                  className="inos-side__shortcut opacity-60"
                  aria-disabled="true"
                  title={title}
                  aria-label={title}
                >
                  <Icon size={15} aria-hidden />
                  {!collapsed && (
                    <span className="inos-side__shortcut-text">
                      <span>{label}</span>
                      <small>{detail}</small>
                    </span>
                  )}
                </span>
              );
            const active =
              to === (to.includes('?') ? location.pathname + location.search : location.pathname);
            return (
              <Link
                key={id}
                to={to}
                onClick={onNavigate}
                title={title}
                aria-label={title}
                data-testid={id === CURRENT ? 'shortcut-current-project' : undefined}
                className={'inos-side__shortcut' + (active ? ' is-active' : '')}
              >
                <Icon size={15} aria-hidden />
                {!collapsed && (
                  <span className="inos-side__shortcut-text">
                    <span>{label}</span>
                    {detail && <small>{detail}</small>}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
