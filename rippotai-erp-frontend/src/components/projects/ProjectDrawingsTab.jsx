// Project › Drawings: every drawing of the project with Upload, View, Download, Approve.
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { ArrowUpRight, CheckCircle2, CloudUpload, Eye, LayoutGrid } from 'lucide-react';
import { Button, Card, EmptyState, Pill, prettyStatus, SearchInput } from '@/components/inos';
import {
  useApproveDrawingMutation,
  useGetDrawingsQuery,
  useUpdateDrawingMutation,
} from '@/api/documents/drawing.api';
import { useAccess } from '@/hooks/use-permission';
import { useCanApproveUpload } from '@/hooks/use-approval-access';
import { latestRevision, phaseLabel, statusTone } from '@/pages/design-studio/drawingUtils';
import { formatDay, openRow } from './upload-docs/uploadDocs';
import PlannerFloorSelect from './PlannerFloorSelect';
import { matchesPlannerFloor } from './plannerModel';
import DrawingAreaFilter from './upload-docs/DrawingAreaFilter';
import './projects-ui.css';

function DrawingApproveButton({ drawing, revision, approving, onApprove }) {
  const canApprove = useCanApproveUpload('drawing', drawing.id);
  if (!canApprove || !revision || /approved|for construction/i.test(drawing.status || '')) {
    return null;
  }
  return (
    <Button
      variant="secondary"
      size="sm"
      icon={CheckCircle2}
      disabled={approving}
      onClick={() => onApprove(drawing)}
    >
      Approve
    </Button>
  );
}

export default function ProjectDrawingsTab({ projectId, floors, floorFilter, onFloorChange }) {
  const nav = useNavigate();
  const access = useAccess();
  const [search, setSearch] = useState('');
  const [area, setArea] = useState('');
  const { data = [], isLoading } = useGetDrawingsQuery({ projectId }, { skip: !projectId });
  const [approve, { isLoading: approving }] = useApproveDrawingMutation();
  const [updateDrawing, { isLoading: assigning }] = useUpdateDrawingMutation();
  const canUpload = access.can('drawings', 'create');

  const rows = useMemo(() => {
    const t = search.trim().toLowerCase();
    return (Array.isArray(data) ? data : [])
      .map((d) => ({ d, rev: latestRevision(d) }))
      .filter(({ d }) => !floors || matchesPlannerFloor(d.floorId, floorFilter, floors))
      .filter(({ d }) => !area || (d.area?.name || '__unassigned__') === area)
      .filter(
        ({ d }) =>
          !t ||
          `${d.drawingNumber} ${d.title} ${d.discipline} ${d.status} ${prettyStatus(d.status)} ${d.area?.name || ''}`
            .toLowerCase()
            .includes(t),
      )
      .sort(
        (a, b) =>
          new Date(b.rev?.created_at || b.d.updated_at || 0) -
          new Date(a.rev?.created_at || a.d.updated_at || 0),
      );
  }, [data, search, floors, floorFilter, area]);

  const assignFloor = async (id, floorId) => {
    try {
      await updateDrawing({ id, data: { floorId: floorId || null } }).unwrap();
      await onFloorChange?.();
    } catch (error) {
      toast.error(error?.data?.message || 'Could not save the drawing area');
    }
  };

  const uploadParams = new URLSearchParams({ project: projectId });
  if (floors?.some(({ id }) => id === floorFilter)) uploadParams.set('floor', floorFilter);

  const doApprove = async (d) => {
    try {
      await approve(d.id).unwrap();
      toast.success(`${d.drawingNumber || d.title} approved`);
    } catch (e) {
      toast.error(e?.data?.message || 'Could not approve');
    }
  };

  return (
    <Card
      flush
      title="Drawings"
      actions={
        <div className="inos-toolbar pj-drawings-toolbar">
          <SearchInput value={search} onChange={setSearch} placeholder="Search drawings…" />
          {!floors && (
            <DrawingAreaFilter
              names={data.map((drawing) => drawing.area?.name)}
              value={area}
              onChange={setArea}
            />
          )}
          {canUpload && (
            <Button
              variant="primary"
              size="sm"
              icon={CloudUpload}
              onClick={() => nav(`/design-studio/upload?${uploadParams}`)}
              data-testid="drawings-upload-btn"
            >
              Upload
            </Button>
          )}
        </div>
      }
    >
      {isLoading ? (
        <p className="pj-muted" style={{ padding: 20 }}>
          Loading…
        </p>
      ) : !rows.length ? (
        <EmptyState icon={LayoutGrid} title="No Drawings Yet" />
      ) : (
        <div className="inos-table-wrap inos-table-wrap--stacked">
          <table className="inos-table inos-table--stacked pj-drawings-table" role="table" data-testid="project-drawings-table">
            <thead>
              <tr>
                <th>Drawing</th>
                <th>Stage</th>
                <th>Area Name</th>
                <th>Rev</th>
                <th>Status</th>
                <th>Date</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {rows.map(({ d, rev }) => {
                return (
                  <tr key={d.id} role="row">
                    <td className="inos-table__record">
                      <div style={{ fontWeight: 600 }}>{d.title}</div>
                      <div className="pj-muted" style={{ fontSize: 12 }}>
                        {d.drawingNumber}
                      </div>
                    </td>
                    <td className="muted" data-column-label="Stage">{phaseLabel(d.phaseCode)}</td>
                    <td data-column-label="Area Name">
                      {floors && access.can('drawings', 'update') ? (
                        <PlannerFloorSelect
                          floors={floors}
                          value={d.floorId}
                          disabled={assigning}
                          label={`Area — ${d.title}`}
                          onChange={(id) => assignFloor(d.id, id)}
                        />
                      ) : (
                        d.area?.name || 'Unassigned'
                      )}
                    </td>
                    <td className="tabular" data-column-label="Rev">{rev?.revision || '—'}</td>
                    <td data-column-label="Status">
                      <Pill tone={statusTone(d.status)} size="sm">
                        {prettyStatus(d.status || 'Draft')}
                      </Pill>
                    </td>
                    <td className="muted" data-column-label="Date">{formatDay(rev?.created_at || d.updated_at)}</td>
                    <td className="inos-table__actions">
                      <div className="pj-hub-actions">
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={Eye}
                          title="View"
                          aria-label="View"
                          onClick={() => nav(`/design-studio/${d.id}`)}
                        />
                        <Button
                          variant="ghost"
                          size="sm"
                          iconRight={ArrowUpRight}
                          title="Open File in a New Tab"
                          disabled={!rev}
                          onClick={() => openRow({ kind: 'drawing', id: d.id, record: d })}
                          data-testid="drawing-open-file"
                        >
                          Open
                        </Button>
                        <DrawingApproveButton
                          drawing={d}
                          revision={rev}
                          approving={approving}
                          onApprove={doApprove}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
