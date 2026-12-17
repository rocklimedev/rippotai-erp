// Project planner sheet — Design / Build / Procurement.
// Columns: S.no · (Phase | Labour contractor) · (Drawings & design | Work | Material vendor)
// · (Details | Vendor name & phase) · Date · Status · Remarks.
// Date red = Late (past date, not completed) · green = Completed.
import { useState } from 'react';
import { toast } from 'sonner';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/inos';
import { appConfirm } from '@/lib/app-dialog';
import {
  useDeletePlannerItemMutation,
  useDeleteProcurementItemMutation,
  useUpdatePlannerItemMutation,
  useUpdateProcurementItemMutation,
} from '../../api/documents/project-planner.api';
import {
  ALL_FLOORS,
  STATUS_OPTIONS,
  VIEW_COLUMNS,
  mainPlanner,
  matchesPlannerFloor,
  rowState,
  viewRows,
} from './plannerModel';
import PlannerFloorSelect from './PlannerFloorSelect';
import { PlannerNewRow } from './PlannerNewRow';
import './PlannerWorkbook.css';

const fmt = (d) =>
  d
    ? new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : '';

function EditCell({ value, type = 'text', title, save, className }) {
  const [draft, setDraft] = useState(value || '');
  const [busy, setBusy] = useState(false);
  const Control = type === 'date' ? 'input' : 'textarea';
  return (
    <Control
      rows={1}
      aria-label={title}
      type={type}
      value={draft}
      disabled={busy}
      className={className}
      ref={(node) => {
        if (node?.tagName === 'TEXTAREA') {
          node.style.height = 'auto';
          node.style.height = `${node.scrollHeight}px`;
        }
      }}
      onChange={(e) => {
        setDraft(e.target.value);
        if (type !== 'date') {
          e.target.style.height = 'auto';
          e.target.style.height = `${e.target.scrollHeight}px`;
        }
      }}
      onBlur={async () => {
        if (draft === (value || '')) return;
        setBusy(true);
        try {
          await save(draft || null);
        } catch (error) {
          setDraft(value || '');
          toast.error(error?.data?.message || 'Could not save this cell');
        } finally {
          setBusy(false);
        }
      }}
    />
  );
}

export function PlannerWorkbook({
  overview,
  view,
  refresh,
  editable = true,
  floors = [],
  floorFilter = ALL_FLOORS,
}) {
  const [updateItem] = useUpdatePlannerItemMutation();
  const [updateProcurement] = useUpdateProcurementItemMutation();
  const [deleteItem, { isLoading: deletingItem }] = useDeletePlannerItemMutation();
  const [deleteProcurement, { isLoading: deletingProcurement }] =
    useDeleteProcurementItemMutation();
  const [saving, setSaving] = useState('');
  const isProc = view === 'Procurement';
  const cols = VIEW_COLUMNS[view] || VIEW_COLUMNS.Design;
  const rows = viewRows(overview, view).filter((item) =>
    matchesPlannerFloor(item.floor_id, floorFilter, floors),
  );
  const showRowActions = editable && Boolean(mainPlanner(overview));

  const remove = async (item) => {
    const name = item.work_name || item.category_name || 'this row';
    if (!(await appConfirm(`Remove “${name}” from the planner?`))) return;
    try {
      await (isProc ? deleteProcurement : deleteItem)(item.id).unwrap();
      await refresh();
      toast.success('Row removed');
    } catch (error) {
      toast.error(error?.data?.message || 'Could not remove row');
    }
  };

  const rowActions = (item, index) =>
    showRowActions && (
      <td className="planner-row-action">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          icon={Trash2}
          disabled={deletingItem || deletingProcurement}
          aria-label={`Remove row ${index + 1}`}
          title="Remove Row"
          onClick={() => void remove(item)}
        />
      </td>
    );

  const save = async (item, data) => {
    await (isProc ? updateProcurement : updateItem)({ id: item.id, data }).unwrap();
    await refresh();
  };

  const field = (item, key, type = 'text', className) =>
    editable ? (
      <EditCell
        key={`${item.id}:${key}:${item[key] || ''}`}
        value={
          type === 'date'
            ? String(item[key] || '').slice(0, 10)
            : String(item[key] ?? '')
                  .trim()
                  .toUpperCase() === 'NULL'
              ? ''
              : item[key]
        }
        type={type}
        className={className}
        title={`${key.replaceAll('_', ' ')} — ${item.work_name || item.category_name || item.details || ''}`}
        save={(value) => save(item, { [key]: value })}
      />
    ) : type === 'date' ? (
      fmt(String(item[key] || '').slice(0, 10))
    ) : String(item[key] ?? '')
        .trim()
        .toUpperCase() === 'NULL' ? (
      ''
    ) : (
      item[key] || ''
    );

  const setStatus = async (item, status) => {
    setSaving(item.id);
    try {
      const data = { status };
      if (!isProc) {
        data.progress_pct = status === 'COMPLETED' ? 100 : 0;
        data.actual_end_date =
          status === 'COMPLETED' ? new Date().toISOString().slice(0, 10) : null;
      }
      await save(item, data);
    } catch (error) {
      toast.error(error?.data?.message || 'Could not save status');
    } finally {
      setSaving('');
    }
  };

  const startCell = (item) => (
    <div className="planner-date">{field(item, 'planned_start_date', 'date')}</div>
  );

  const floorCell = (item) => (
    <td>
      {editable ? (
        <PlannerFloorSelect
          floors={floors}
          value={item.floor_id}
          label={`Area — ${item.work_name || item.category_name || 'planner item'}`}
          disabled={saving === item.id}
          onChange={async (id) => {
            setSaving(item.id);
            try {
              await save(item, { floor_id: id || null });
            } catch (error) {
              toast.error(error?.data?.message || 'Could not save the area');
            } finally {
              setSaving('');
            }
          }}
        />
      ) : (
        floors.find(({ id }) => id === item.floor_id)?.name || 'Unassigned'
      )}
    </td>
  );

  const dateCell = (item, st) => {
    const tone = st.key === 'late' ? 'is-late' : st.key === 'completed' ? 'is-done' : '';
    if (st.auto)
      return (
        <div
          className={`planner-date ${tone}`}
          title={`Uploaded: ${st.evidence.title}${st.planned ? ` · planned ${fmt(st.planned)}` : ''}`}
        >
          <span className="planner-date__text">{fmt(st.evidence.date)}</span>
          <small>Uploaded</small>
        </div>
      );
    return <div className={`planner-date ${tone}`}>{field(item, 'planned_end_date', 'date')}</div>;
  };

  const statusCell = (item, st) => {
    if (st.auto)
      return (
        <span
          className="planner-state is-completed"
          title={`Completed automatically — ${st.evidence.title} uploaded`}
        >
          Completed
        </span>
      );
    if (!editable) return <span className={`planner-state is-${st.key}`}>{st.label}</span>;
    const value =
      st.key === 'late'
        ? item.status || 'NOT_STARTED'
        : item.status === 'COMPLETED'
          ? 'COMPLETED'
          : item.status === 'IN_PROGRESS'
            ? 'IN_PROGRESS'
            : 'NOT_STARTED';
    return (
      <div className="planner-state-wrap">
        <select
          className={`planner-state is-${st.key}`}
          value={st.key === 'late' ? 'LATE' : value}
          disabled={saving === item.id}
          aria-label={`Status — ${item.work_name || item.category_name || item.details || ''}`}
          onChange={(e) => e.target.value !== 'LATE' && setStatus(item, e.target.value)}
        >
          {st.key === 'late' && (
            <option value="LATE" disabled>
              Late
            </option>
          )}
          {STATUS_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
    );
  };

  return (
    <div className="planner-sheet-scroll" role="region" aria-label={`${view} planner worksheet`} tabIndex={0}>
      <section
        className="planner-sheet"
        style={{ minWidth: showRowActions ? 1380 : 1280 }}
        data-sheet={view}
      >
        <header>
          <strong>RIPPŌTAI</strong>
          <h2>{`${view.charAt(0).toUpperCase() + view.slice(1).toLowerCase()} — project planner`}</h2>
          <p>{overview?.project?.name}</p>
        </header>

        <table>
          <colgroup>
            {[48, 116, 186, 146, 150, 142, 142, 122, 158].map((width, index) => (
              <col key={index} style={{ width }} />
            ))}
            {showRowActions && <col className="planner-row-action" style={{ width: 100 }} />}
          </colgroup>
          <thead>
            <tr>
              <th>S.no</th>
              <th>{cols.a}</th>
              <th>{cols.b}</th>
              <th>{cols.c}</th>
              <th>Areas</th>
              <th>Start</th>
              <th>END</th>
              <th>Status</th>
              <th>Remarks</th>
              {showRowActions && (
                <th className="planner-row-action" scope="col">
                  ROW
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((item, index) => {
              const st = rowState(item);
              const rowCls = st.key === 'late' ? 'is-late-row' : '';
              if (isProc)
                return (
                  <tr key={item.id} className={rowCls}>
                    <td>{index + 1}.0</td>
                    <td>{item.item_type === 'LABOUR' ? field(item, 'category_name') : ''}</td>
                    <td>{item.item_type === 'MATERIAL' ? field(item, 'category_name') : ''}</td>
                    <td>{field(item, 'vendor_name')}</td>
                    {floorCell(item)}
                    <td>{startCell(item)}</td>
                    <td>{dateCell(item, st)}</td>
                    <td>{statusCell(item, st)}</td>
                    <td>{field(item, 'remarks')}</td>
                    {rowActions(item, index)}
                  </tr>
                );
              const start = index === 0 || rows[index - 1].phase_id !== item.phase_id;
              let span = 1;
              while (rows[index + span]?.phase_id === item.phase_id) span++;
              return (
                <tr key={item.id} className={rowCls}>
                  <td>{index + 1}.0</td>
                  {start && (
                    <td rowSpan={span} className="planner-phase">
                      {item.phase?.title}
                    </td>
                  )}
                  <td>{field(item, 'work_name')}</td>
                  <td>{field(item, 'details')}</td>
                  {floorCell(item)}
                  <td>{startCell(item)}</td>
                  <td>{dateCell(item, st)}</td>
                  <td>{statusCell(item, st)}</td>
                  <td>{field(item, 'remarks')}</td>
                  {rowActions(item, index)}
                </tr>
              );
            })}
            {showRowActions && (
              <PlannerNewRow
                key={`${view}:${floorFilter}`}
                overview={overview}
                view={view}
                refresh={refresh}
                floors={floors}
                initialFloor={floors.some(({ id }) => id === floorFilter) ? floorFilter : ''}
              />
            )}
          </tbody>
        </table>

        {!rows.length && !showRowActions && (
          <p className="planner-empty">{isProc ? 'No procurement rows yet.' : 'No rows yet.'}</p>
        )}
      </section>
    </div>
  );
}

export default PlannerWorkbook;
