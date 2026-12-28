import { Fragment, useId, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Archive, FileText, Plus, SlidersHorizontal } from 'lucide-react';
import {
  Button,
  Card,
  EmptyState,
  Page,
  PageHeader,
  SearchInput,
  Toolbar,
  ToolbarSpacer,
  prettyStatus,
  toneFor,
} from '@/components/inos';
import { useGetDocCapabilitiesQuery, useGetDocMetaQuery } from '@/api/doc-flow/doc-flow.api';
import { useGetProjectOptionsQuery } from '@/api/projects/project.api';
import { requestErrorMessage } from '@/lib/upload-feedback';
import DrawingAreaFilter from '@/components/projects/upload-docs/DrawingAreaFilter';
import DrawingAdvancedFilters from '@/components/projects/upload-docs/DrawingAdvancedFilters';
import {
  EMPTY_DRAWING_FILTERS,
  matchesDrawingFilters,
} from '@/components/projects/upload-docs/drawingFilters';
import { HistoryDrawer, ReviewMenu, ReviewStatusPill } from './review';
import { fmtDate } from './doc-utils';
import './doc-list.css';

const RANK = { none: 0, view: 1, edit: 2, create: 3, full: 4 };
const EMPTY_ROWS = [];
const EMPTY_META = {};

const isArchived = (row, meta) =>
  meta?.state === 'archive' || String(row.status ?? '').toLowerCase() === 'archived';

export default function DocumentListPage({
  type,
  title,
  icon: Icon = FileText,
  rows = EMPTY_ROWS,
  loading,
  error,
  onRetry,
  getRow,
  viewTo,
  onView,
  editTo,
  onEdit,
  onDelete,
  createTo,
  onCreate,
  createLabel,
  canCreate: canCreateProp,
  canEdit: canEditProp,
  canDelete: canDeleteProp,
  latestPerProject,
  headerActions,
  projectActions,
  embedded,
  projectId: fixedProjectId,
  emptyText,
  nameColumn,
  renderThumbnail,
  versionTerm,
  onOpenRevisions,
  // Optional second filter on row.group (e.g. drawing name on Tender / Working lists).
  groupFilter,
  areaFilter = false,
  advancedDrawingFilters = false,
  rightAlignedToolbar = false,
}) {
  const nav = useNavigate();
  const location = useLocation();
  const urlProject =
    new URLSearchParams(location.search).get('projectId') ||
    new URLSearchParams(location.search).get('project_id') ||
    '';
  const [q, setQ] = useState('');
  const [project, setProject] = useState(fixedProjectId || urlProject);
  const filterPanelId = useId();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [archived, setArchived] = useState(false);
  const [history, setHistory] = useState(null);
  const [sort, setSort] = useState('new');
  const [group, setGroup] = useState('');
  const [area, setArea] = useState('');
  const [advancedFilters, setAdvancedFilters] = useState(EMPTY_DRAWING_FILTERS);

  const { data: meta = EMPTY_META } = useGetDocMetaQuery(type, { skip: !type });
  const { data: caps } = useGetDocCapabilitiesQuery(type, { skip: !type });
  const records = useMemo(
    () => (Array.isArray(rows) ? rows.map((raw) => ({ ...getRow(raw), raw })) : EMPTY_ROWS),
    [rows, getRow],
  );
  const needsProjectNames = records.some((r) => r.projectId && !r.projectName);
  const { data: projectList } = useGetProjectOptionsQuery(
    { includeArchived: true },
    { skip: !needsProjectNames, refetchOnReconnect: true },
  );
  const projectNames = useMemo(() => {
    const m = new Map();
    for (const p of Array.isArray(projectList) ? projectList : (projectList?.data ?? []))
      m.set(p.id, p.name);
    return m;
  }, [projectList]);
  const level = RANK[caps?.level ?? 'view'] ?? 1;
  const canCreate = canCreateProp ?? level >= RANK.create;
  // Edit / Delete moved to the document page (DocActions); kept as props so callers need no change.
  void [canEditProp, canDeleteProp, editTo, onEdit, onDelete];

  const mapped = useMemo(() => {
    const list = records.map((r) => {
      const projectName = r.projectName || projectNames.get(r.projectId);
      const m = meta[r.id];
      const version = r.version ?? m?.snapshotVersion ?? 1;
      return { ...r, projectName, meta: m, version: Number(version) || 1 };
    });
    if (!latestPerProject) return list.map((r) => ({ ...r, earlier: [] }));
    // Row-based versions (one row per version): show only the latest per project.
    const groups = new Map();
    for (const r of list) {
      const k = r.projectId || r.id;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(r);
    }
    return [...groups.values()].map((g) => {
      g.sort((a, b) => b.version - a.version || new Date(b.updatedAt) - new Date(a.updatedAt));
      return { ...g[0], earlier: g.slice(1) };
    });
  }, [records, meta, latestPerProject, projectNames]);

  const projects = useMemo(() => {
    const m = new Map();
    for (const r of mapped)
      if (r.projectId) m.set(r.projectId, r.projectName || 'Untitled project');
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [mapped]);

  const groups = useMemo(() => {
    if (!groupFilter) return [];
    const scoped = mapped.filter((r) => !project || r.projectId === project);
    return [...new Set(scoped.map((r) => r.group).filter(Boolean))].sort((a, b) =>
      String(a).localeCompare(String(b), undefined, { sensitivity: 'base', numeric: true }),
    );
  }, [mapped, groupFilter, project]);
  const activeGroup = groups.includes(group) ? group : '';
  const areaNames = areaFilter
    ? mapped.filter((r) => !project || r.projectId === project).map((r) => r.areaName)
    : [];
  const activeArea =
    areaFilter && (area === '__unassigned__' || areaNames.includes(area)) ? area : '';
  const filterCount = advancedDrawingFilters ? Object.values(advancedFilters).filter(Boolean).length : 0;
  const hasAdvancedFilters = filterCount > 0;

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    return mapped
      .filter((r) => (archived ? isArchived(r, r.meta) : !isArchived(r, r.meta)))
      .filter((r) => !project || r.projectId === project)
      .filter((r) => !activeGroup || r.group === activeGroup)
      .filter((r) => !activeArea || (r.areaName || '__unassigned__') === activeArea)
      .filter(
        (r) => !advancedDrawingFilters || matchesDrawingFilters(r.drawingFilters, advancedFilters),
      )
      .filter(
        (r) =>
          !term ||
          [r.code, r.name, r.projectName, r.status, r.search, `Rev ${r.version}`]
            .filter(Boolean)
            .join(' ')
            .toLowerCase()
            .includes(term),
      )
      .sort((a, b) => {
        if (sort === 'az')
          return (
            String(a.projectName || '').localeCompare(String(b.projectName || ''), undefined, {
              sensitivity: 'base',
              numeric: true,
            }) ||
            String(a.name || '').localeCompare(String(b.name || ''), undefined, {
              sensitivity: 'base',
              numeric: true,
            })
          );
        const d = new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0);
        return sort === 'old' ? -d : d;
      });
  }, [
    mapped,
    q,
    project,
    archived,
    sort,
    activeGroup,
    activeArea,
    advancedDrawingFilters,
    advancedFilters,
  ]);

  const go = (to, fn, row) => (fn ? fn(row) : to && nav(typeof to === 'function' ? to(row) : to));
  const createAction =
    (createTo || onCreate) && canCreateProp !== false ? (
      <Button
        variant="primary"
        icon={Plus}
        className={canCreate ? undefined : 'dl-action-reserved'}
        aria-hidden={canCreate ? undefined : true}
        disabled={!canCreate}
        onClick={() => (onCreate ? onCreate() : nav(createTo))}
        data-testid={canCreate ? 'doc-list-create' : undefined}
      >
        {createLabel || `New ${title}`}
      </Button>
    ) : null;

  const ToolbarControls = rightAlignedToolbar ? 'div' : Fragment;

  const table = (
    <Card flush className="dl-card">
      <div className={`dl-filters${rightAlignedToolbar ? ' dl-filters--right-aligned' : ''}`}>
        <Toolbar>
          <SearchInput value={q} onChange={setQ} placeholder={`Search ${title}`} />
          <ToolbarControls {...(rightAlignedToolbar ? { className: 'dl-toolbar-controls' } : {})}>
          {!fixedProjectId && (
            <select
              className="inos-select dl-project"
              value={project}
              onChange={(e) => {
                setProject(e.target.value);
                if (advancedDrawingFilters)
                  setAdvancedFilters((filters) => ({ ...filters, area: '', category: '' }));
              }}
              aria-label="Project"
              disabled={loading && !projects.length}
            >
              <option value="">
                {loading && !projects.length ? 'Loading projects…' : 'All Projects'}
              </option>
              {project && !projects.some(([id]) => id === project) && (
                <option value={project}>{projectNames.get(project) || 'Selected Project'}</option>
              )}
              {projects.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          )}
          {project && projectActions?.(project)}
          {areaFilter && (
            <DrawingAreaFilter names={areaNames} value={activeArea} onChange={setArea} />
          )}
          {groupFilter && (
            <select
              className="inos-select dl-group"
              value={activeGroup}
              onChange={(e) => setGroup(e.target.value)}
              aria-label={groupFilter}
              data-testid="doc-list-group"
            >
              <option value="">{groupFilter}</option>
              {groups.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          )}
          <select
            className="inos-select dl-sort"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            aria-label="Sort"
            data-testid="doc-list-sort"
          >
            <option value="new">Newest first</option>
            <option value="old">Oldest first</option>
            <option value="az">A – Z</option>
          </select>
          {advancedDrawingFilters ? (
            <div className="dl-filter-actions">
              <button
                type="button"
                title="Advanced Filters"
                aria-label="Advanced Filters"
                aria-expanded={filtersOpen}
                aria-controls={filterPanelId}
                onClick={() => setFiltersOpen((open) => !open)}
              >
                <SlidersHorizontal size={17} aria-hidden />
                {hasAdvancedFilters && <span>{filterCount}</span>}
              </button>
              <button
                type="button"
                title="Show Archived Only"
                aria-label="Show Archived Only"
                aria-pressed={archived}
                onClick={() => setArchived((value) => !value)}
              >
                <Archive size={17} aria-hidden />
              </button>
            </div>
          ) : (
            <label className="dl-archived">
              <input
                type="checkbox"
                checked={archived}
                onChange={(e) => setArchived(e.target.checked)}
              />
              Show Archived Only
            </label>
          )}
          </ToolbarControls>
          {!rightAlignedToolbar && <ToolbarSpacer />}
          {embedded && createAction}
        </Toolbar>
        {advancedDrawingFilters && (
          <DrawingAdvancedFilters
            panelId={filterPanelId}
            expanded={filtersOpen}
            rows={mapped
              .filter((row) => !project || row.projectId === project)
              .map((row) => row.drawingFilters)}
            filters={advancedFilters}
            onChange={setAdvancedFilters}
          />
        )}
      </div>
      {error ? (
        <EmptyState
          title={`Could not load ${title}`}
          text={requestErrorMessage(error, 'Try again in a moment.')}
          action={onRetry && <Button onClick={onRetry}>Retry</Button>}
        />
      ) : loading ? (
        <div className="dl-loading" role="status">
          Loading…
        </div>
      ) : !shown.length ? (
        <EmptyState
          icon={Icon}
          title={
            hasAdvancedFilters
              ? 'No Records Match These Filters'
              : archived
                ? 'Nothing archived'
                : `No ${title} yet`
          }
          text={emptyText}
          action={!hasAdvancedFilters && !archived && !q ? createAction : null}
        />
      ) : (
        <div className="inos-table-wrap inos-table-wrap--stacked">
          <table className="inos-table dl-table inos-table--stacked" role="table" data-testid="doc-list-table">
            <thead>
              <tr>
                <th className="dl-col-sno">S.no</th>
                <th>Project Name</th>
                {nameColumn && <th>{nameColumn}</th>}
                <th className="dl-col-date">Date</th>
                <th className="dl-col-status">
                  {onOpenRevisions ? 'Revision / Status' : 'Status'}
                </th>
                <th className="dl-col-review">Review</th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {shown.map((r, i) => (
                <tr
                  key={r.id}
                  role="row"
                  data-testid="doc-list-row"
                  className="dl-row"
                  onClick={(e) =>
                    !e.target.closest('button, a, .dl-review') && go(viewTo, onView, r)
                  }
                >
                  <td className="dl-col-sno tabular" data-column-label="S.No">{i + 1}</td>
                  <td className="dl-name inos-table__record">
                    <div className={renderThumbnail ? 'dl-name-with-thumbnail' : undefined}>
                      {renderThumbnail?.(r.raw)}
                      <button
                        type="button"
                        className="dl-link"
                        onClick={() => go(viewTo, onView, r)}
                        title={`Open ${r.name || title}`}
                      >
                        {r.projectName || 'No Project'}
                      </button>
                    </div>
                  </td>
                  {nameColumn && (
                    <td className="dl-project-cell" data-column-label={nameColumn}>
                      <button
                        type="button"
                        className="dl-link dl-link--plain"
                        onClick={() => go(viewTo, onView, r)}
                      >
                        {r.name || title}
                      </button>
                    </td>
                  )}
                  <td className="dl-date dl-col-date" data-column-label="Date">{fmtDate(r.updatedAt)}</td>
                  <td className="dl-col-status inos-table__status" data-column-label={onOpenRevisions ? 'Revision / Status' : 'Status'}>
                    {r.revisionLabel && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => onOpenRevisions?.(r.raw)}
                        aria-label={`Open revision stack, current ${r.revisionLabel}`}
                      >
                        {r.revisionLabel}
                      </Button>
                    )}
                    <ReviewStatusPill
                      state={r.meta?.state}
                      status={r.status}
                      prettyStatus={prettyStatus}
                      toneFor={toneFor}
                    />
                  </td>
                  <td className="dl-col-review inos-table__actions">
                    <div className="dl-review-cell">
                      <ReviewMenu
                        type={type}
                        id={r.id}
                        name={r.name}
                        version={r.version}
                        revisionLabel={r.revisionLabel}
                        canSubmit={!!caps?.canSubmit}
                        count={r.meta?.reviews || 0}
                        onOpenHistory={() => setHistory({ row: r, tab: 'reviews' })}
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );

  const drawer = history && (
    <HistoryDrawer
      type={type}
      id={history.row.id}
      name={history.row.name}
      version={history.row.version}
      revisionLabel={history.row.revisionLabel}
      versionTerm={versionTerm}
      initialTab={history.tab}
      earlier={history.row.earlier?.map((e) => ({
        id: e.id,
        version: e.version,
        updatedAt: e.updatedAt,
        row: e,
      }))}
      onViewEarlier={(e) => go(viewTo, onView, e.row)}
      onClose={() => setHistory(null)}
    />
  );

  if (embedded)
    return (
      <>
        {table}
        {drawer}
      </>
    );
  return (
    <Page>
      <PageHeader
        title={title}
        actions={
          <>
            {headerActions}
            {createAction}
          </>
        }
      />
      {table}
      {drawer}
    </Page>
  );
}
