import { useState, useEffect, useId, useRef, useMemo } from 'react';
import {
  Search,
  CornerDownLeft,
  X,
  Home,
  Settings as SettingsIcon,
  Plus,
  FileText,
  FolderKanban,
  Users,
  Building2,
  ClipboardList,
  FileStack,
  Truck,
  PenTool,
  Calendar,
  CheckSquare,
  Briefcase,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import * as Dialog from '@radix-ui/react-dialog';

import { APP_META, APP_MENUS, navigationPath } from '@/config/appNav';
import { useAuth } from '@/context/AuthContext';
import { canOpenFrontendRoute } from '@/lib/frontend-route-access';
import { filterMenus } from '@/lib/permissions';
import { useGlobalSearchQuery } from '@/api/meta/search.api';
import { pathForEntity } from './search-routes';
import './command-palette.css';

// ============================================================
// Pick an icon based on menu label.
// ============================================================

function iconFor(label = '', slug = '') {
  const text = `${label} ${slug}`.toLowerCase();
  if (/(create|new|add|upload)/.test(text)) return Plus;
  if (/(setting|role|permission)/.test(text)) return SettingsIcon;
  return FileText;
}

// ============================================================
// Entity type → icon + navigation path
// ============================================================

const ENTITY_ICON = {
  project: FolderKanban,
  client: Building2,
  user: Users,
  lead: Briefcase,
  vendor: Truck,
  boq: ClipboardList,
  project_brief: FileStack,
  site_recce: PenTool,
  task: CheckSquare,
  calendar_event: Calendar,
  document: FileText,
  drawing: PenTool,
  work_order: ClipboardList,
  delivery_challan: Truck,
  scope_of_work: FileText,
};

const ENTITY_LABEL = {
  project: 'Project',
  client: 'Client',
  user: 'User',
  lead: 'Lead',
  vendor: 'Vendor',
  boq: 'BOQ',
  project_brief: 'Brief',
  site_recce: 'Site Recce',
  task: 'Task',
  calendar_event: 'Calendar',
  document: 'Document',
  drawing: 'Drawing',
  work_order: 'Work Order',
  delivery_challan: 'Delivery Challan',
  scope_of_work: 'Scope of Work',
};

// ============================================================
// Command Shell Search
// ============================================================

export default function CommandShellSearch({ currentApp }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState(null);

  const inputRef = useRef(null);
  const listId = useId();
  const nav = useNavigate();
  const { user } = useAuth();
  const meta = APP_META[currentApp] || {};

  const trimmedQuery = query.trim();

  // ============================================================
  // GLOBAL SEARCH (v2 – object arg + unified results)
  // ============================================================

  const { currentData: searchData, isFetching } = useGlobalSearchQuery(
    {
      q: trimmedQuery,
      page: 1,
      pageSize: 20,
    },
    {
      skip: trimmedQuery.length < 2,
    },
  );

  /** Unified hits from Search v2 */
  const searchResults = useMemo(() => {
    const hits = searchData?.results ?? [];
    return hits
      .map((hit) => ({ hit, path: pathForEntity(hit) }))
      .filter(({ path }) => path && canOpenFrontendRoute(user, path))
      .map(({ hit, path }) => ({
        id: `search-${hit.entity_type}-${hit.id}`,
        entityId: hit.id,
        entity_type: hit.entity_type,
        label: hit.title || hit.meta?.name || 'Untitled',
        subtitle:
          (hit.entity_type === 'project'
            ? hit.subtitle?.replace(/^PRJ-\d+(?: · |$)/i, '')
            : hit.subtitle) ||
          ENTITY_LABEL[hit.entity_type] ||
          hit.entity_type,
        type: ENTITY_LABEL[hit.entity_type] || hit.entity_type,
        score: hit.score,
        meta: hit.meta,
        path,
        icon: ENTITY_ICON[hit.entity_type] || Search,
        isSearchHit: true,
      }));
  }, [searchData, user]);

  // ============================================================
  // OPEN WITH CMD / CTRL + K
  // ============================================================

  useEffect(() => {
    const handleGlobalKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(true);
        setQuery('');
        setSelectedId(null);
      }
    };

    window.addEventListener('keydown', handleGlobalKey);
    return () => window.removeEventListener('keydown', handleGlobalKey);
  }, []);

  // ============================================================
  // COMMANDS (nav menu)
  // ============================================================

  const groupedCommands = useMemo(() => {
    const common = [
      {
        id: 'quick-dashboard',
        label: 'Go to Dashboard',
        icon: Home,
        path: '/dashboard',
      },
      {
        id: 'quick-settings',
        label: 'Open Settings',
        icon: SettingsIcon,
        path: '/settings',
      },
    ];

    const groups = {
      'Quick Actions': common.filter(({ path }) => canOpenFrontendRoute(user, path)),
    };

    const menuGroups = filterMenus(APP_MENUS[currentApp] || [], currentApp, user, navigationPath);

    menuGroups.forEach((group) => {
      const items = [];

      if (group.slug) {
        items.push({
          id: `${currentApp}-${group.label}-${group.slug}`,
          label: group.label,
          icon: iconFor(group.label, group.slug),
          path: navigationPath(currentApp, group.slug),
        });
      }

      if (Array.isArray(group.items)) {
        group.items.forEach((item) => {
          items.push({
            id: `${currentApp}-${group.label}-${item.slug}`,
            label: item.label,
            icon: iconFor(item.label, item.slug),
            path: navigationPath(currentApp, item.slug),
          });
        });
      }

      if (items.length) {
        groups[group.label] = items;
      }
    });

    return groups;
  }, [currentApp, user]);

  // ============================================================
  // FILTER COMMANDS
  // ============================================================

  const allResults = useMemo(() => {
    const out = [];

    Object.entries(groupedCommands).forEach(([group, items]) => {
      items.forEach((item) => {
        if (!trimmedQuery || item.label.toLowerCase().includes(trimmedQuery.toLowerCase())) {
          out.push({ ...item, group });
        }
      });
    });

    return out;
  }, [groupedCommands, trimmedQuery]);

  // ============================================================
  // COMBINE COMMAND + LIVE RESULTS (stable order for keyboard)
  // ============================================================

  const allItems = useMemo(() => {
    return [...allResults, ...searchResults];
  }, [allResults, searchResults]);

  const selectedIndex = Math.max(0, allItems.findIndex((item) => item.id === selectedId));
  const activeOption = allItems.length ? `${listId}-${selectedIndex}` : undefined;

  useEffect(() => {
    if (open && activeOption) {
      document.getElementById(activeOption)?.scrollIntoView({ block: 'nearest' });
    }
  }, [open, activeOption]);

  // ============================================================
  // EXECUTE
  // ============================================================

  function changeOpen(value) {
    setOpen(value);
    if (!value) {
      setQuery('');
      setSelectedId(null);
    }
  }

  const executeCommand = (item) => {
    if (item.path) nav(item.path);
    changeOpen(false);
  };

  // ============================================================
  // KEYBOARD NAVIGATION
  // ============================================================

  const handleKeyDown = (e) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      changeOpen(false);
      return;
    }
    if (!allItems.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      const nextIndex = (selectedIndex + step + allItems.length) % allItems.length;
      setSelectedId(allItems[nextIndex].id);
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      if (allItems[selectedIndex]) {
        executeCommand(allItems[selectedIndex]);
      }
    }

  };

  // ============================================================
  // RENDER
  // ============================================================

  function renderOption(item, index) {
    const Icon = item.icon || Search;
    const selected = index === selectedIndex;

    return (
      <div
        key={item.id}
        id={listId + '-' + index}
        role="option"
        aria-selected={selected}
        className="command-palette__option"
        onPointerMove={(event) => {
          if (event.pointerType === 'mouse') setSelectedId(item.id);
        }}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => executeCommand(item)}
      >
        <Icon size={17} aria-hidden="true" className="command-palette__item-icon" />
        <div className="command-palette__item-text">
          <div className="command-palette__item-title">{item.label}</div>
          {item.subtitle && item.subtitle !== item.type && (
            <div className="command-palette__item-detail">{item.subtitle}</div>
          )}
        </div>
        {item.type && <span className="command-palette__type">{item.type}</span>}
        <CornerDownLeft size={15} className="command-palette__enter" aria-hidden="true" />
      </div>
    );
  }

  const commandsByGroup = new Map();
  allResults.forEach((item, index) => {
    if (!commandsByGroup.has(item.group)) commandsByGroup.set(item.group, []);
    commandsByGroup.get(item.group).push({ item, index });
  });

  return (
    <Dialog.Root open={open} onOpenChange={changeOpen}>
      <Dialog.Trigger asChild>
        <button
          type="button"
          data-testid="topbar-search"
          aria-label="Search"
          aria-keyshortcuts="Control+K Meta+K"
          title={meta.name ? 'Search ' + meta.name : 'Search'}
          className="command-palette-trigger"
        >
          <Search size={20} strokeWidth={2} aria-hidden="true" />
        </button>
      </Dialog.Trigger>

      <Dialog.Portal>
        <Dialog.Overlay className="command-palette-overlay" />
        <Dialog.Content
          className="command-palette"
          aria-describedby={undefined}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            inputRef.current?.focus();
          }}
        >
          <Dialog.Title className="sr-only">Command palette</Dialog.Title>
          <div className="command-palette__search">
            <Search size={21} aria-hidden="true" />
            <input
              ref={inputRef}
              role="combobox"
              aria-label="Search or run a command"
              aria-autocomplete="list"
              aria-expanded="true"
              aria-controls={listId}
              aria-activedescendant={activeOption}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setSelectedId(null);
              }}
              onKeyDown={handleKeyDown}
              placeholder="Search or run a command…"
            />
            <Dialog.Close asChild>
              <button type="button" className="command-palette__close" aria-label="Close search">
                <X size={17} aria-hidden="true" />
              </button>
            </Dialog.Close>
          </div>

          <div className="command-palette__body">
            <div id={listId} role="listbox" aria-label="Commands and search results" aria-busy={isFetching}>
              {[...commandsByGroup].map(([group, commands]) => (
                <div key={group} className="command-palette__group" role="group" aria-label={group}>
                  <div className="command-palette__heading" aria-hidden="true">{group}</div>
                  {commands.map(({ item, index }) => renderOption(item, index))}
                </div>
              ))}
              {searchResults.length > 0 && (
                <div className="command-palette__group" role="group" aria-label="Matching records">
                  <div className="command-palette__heading" aria-hidden="true">Matching records</div>
                  {searchResults.map((item, index) => renderOption(item, allResults.length + index))}
                </div>
              )}
            </div>
            {isFetching && <p className="command-palette__status" role="status">Searching…</p>}
            {!isFetching && !allItems.length && (
              <p className="command-palette__status" role="status">
                {trimmedQuery ? <>No matches for “{trimmedQuery}”.</> : 'Type to search for a record.'}
              </p>
            )}
          </div>

          <footer className="command-palette__footer">
            <span><kbd>↑</kbd> <kbd>↓</kbd> Navigate</span>
            <span><kbd>↵</kbd> Open</span>
            <span><kbd>Esc</kbd> Close</span>
          </footer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
