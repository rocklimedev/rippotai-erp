// Design Studio → single drawing: large preview, status and full revision history.
import { useMemo } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { backLabel } from '@/components/projects/upload-docs/uploadDocs';
import DownloadFileButton from '@/components/projects/upload-docs/DownloadFileButton';
import { toast } from 'sonner';
import { ImageOff } from 'lucide-react';
import { API_URL } from '@/lib/config';

import { Page, PageHeader, Card, Button, EmptyState, Pill, SelectInput } from '@/components/inos';
import { useGetDocCapabilitiesQuery } from '@/api/doc-flow/doc-flow.api';
import { usePermission } from '@/hooks/use-permission';
import { useGetDrawingByIdQuery, useUpdateDrawingMutation } from '../../api/documents/drawing.api';
import { useGetProjectsQuery } from '../../api/projects/project.api';
import { useGetUsersQuery } from '../../api/users/user.api';
import { FileThumb } from '../design-studio/DrawingBits';
import DrawingPreview from '../design-studio/DrawingPreview';
import {
  STATUSES,
  errMessage,
  fileKind,
  sortedRevisions,
  statusTone,
} from '../design-studio/drawingUtils';
import '../design-studio/drawings.css';
import RecordContext from '@/components/record-context/RecordContext';
import VersionHistory from '@/components/record-context/VersionHistory';
import { useRecordInfo } from '@/components/record-context/useRecordInfo';
import OpenFileLink from '@/components/record-context/OpenFileLink';
import RecordEditDelete from '@/components/record-context/RecordEditDelete';

const DECISION_STATUSES = new Set(['Approved', 'Rejected']);

export default function DrawingsView() {
  const { id } = useParams();
  const recordInfo = useRecordInfo('drawing', id);
  const nav = useNavigate();
  const [params] = useSearchParams();
  const { data: drawing, isLoading, isError } = useGetDrawingByIdQuery(id, { skip: !id });
  const { data: projects = [] } = useGetProjectsQuery({});
  const { data: users = [] } = useGetUsersQuery({});
  const [updateDrawing, { isLoading: saving }] = useUpdateDrawingMutation();
  const canUpdate = usePermission('drawings', 'update');
  const { currentData: capabilities, isError: capabilitiesError, isFetching: checkingApproval } = useGetDocCapabilitiesQuery(
    { type: 'drawing', id },
    { skip: !id || !canUpdate, refetchOnMountOrArgChange: true },
  );
  const mayDecide = !capabilitiesError && !checkingApproval && capabilities?.canReview === true;

  const revisions = useMemo(() => sortedRevisions(drawing), [drawing]);
  const revisionId = params.get('revision');
  const revision = revisionId ? revisions.find((item) => item.id === revisionId) : revisions[0];
  const userList = Array.isArray(users) ? users : users?.data || [];
  const project = projects.find((p) => p.id === drawing?.projectId);

  const back = params.get('back');
  const crumbs = [
    back ? { label: backLabel(back), to: back } : { label: 'Drawings', to: '/design/dock' },
    { label: drawing?.title || drawing?.drawingNumber || 'Drawing' },
  ];

  if (isLoading) {
    return (
      <Page>
        <PageHeader crumbs={crumbs} title="Drawing" subtitle="Loading…" />
      </Page>
    );
  }
  if (isError || !drawing) {
    return (
      <Page>
        <PageHeader crumbs={crumbs} title="Drawing" />
        <Card>
          <EmptyState
            icon={ImageOff}
            title="Drawing not found"
            text="It may have been deleted, or you don't have access to it."
            action={
              <Button variant="soft" onClick={() => nav('/design/dock')}>
                Back to register
              </Button>
            }
          />
        </Card>
      </Page>
    );
  }

  const hasFile = !!(revision?.storageFilename || revision?.url);
  const filePath = revision?.storageFilename
    ? `/drawings/${drawing.id}/revisions/${revision.id}/download`
    : revision?.url ? new URL(revision.url, API_URL).href : null;
  const kind = fileKind({ name: revision?.filename, mime: revision?.mime });
  const status = drawing.status || 'Draft';
  const statusOptions = STATUSES.filter((option) => mayDecide || !DECISION_STATUSES.has(option));

  const setStatus = async (nextStatus) => {
    if (!canUpdate || !statusOptions.includes(nextStatus) || nextStatus === status) return;
    try {
      await updateDrawing({ id: drawing.id, data: { status: nextStatus } }).unwrap();
      toast.success(`Marked ${nextStatus.toLowerCase()}`);
    } catch (e) {
      toast.error(errMessage(e, "Couldn't update status"));
    }
  };

  const drawnBy = userList.find((user) => user.id === drawing.drawnBy)?.name || '—';
  const headingInfo = recordInfo || [project?.name, drawing.drawingNumber].filter(Boolean).join(' · ');

  return (
    <Page>
      <PageHeader
        crumbs={crumbs}
        title={drawing.title || 'Untitled drawing'}
        info={
          <>
            {headingInfo && (
              <>
                {headingInfo}
                <br />
              </>
            )}
            Drawn by {drawnBy}
          </>
        }
        actions={
          <>
            {hasFile && (
              <OpenFileLink
                button
                source={filePath}
                title={revision.filename}
                testId="drawing-open"
              >
                Open in new tab
              </OpenFileLink>
            )}
            {hasFile && <DownloadFileButton kind="drawing" record={drawing} revision={revision} />}
            <RecordEditDelete kind="drawing" record={drawing} backTo={back} />
          </>
        }
      />
      <RecordContext
        type="drawing"
        id={drawing.id}
        listTo={back || `/projects/${drawing.projectId}?tab=drawings`}
        listLabel="Project drawings"
        actions={canUpdate ? (
          <SelectInput
            className="ds-status-select"
            aria-label="Drawing status"
            aria-busy={saving}
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            disabled={saving}
          >
            {!statusOptions.includes(status) && <option value={status} disabled>{status}</option>}
            {statusOptions.map((option) => (
              <option key={option} value={option}>{option}</option>
            ))}
          </SelectInput>
        ) : <Pill tone={statusTone(status)}>{status}</Pill>}
      />

      <div className="ds-view">
        <Card flush>
          {revisionId && revision && (
            <div className="ds-register-revision-label">
              {[revision.revision && `Rev ${revision.revision}`, revision.filename].filter(Boolean).join(' · ')}
            </div>
          )}
          <div className="ds-preview">
            {!hasFile ? (
              <EmptyState
                icon={ImageOff}
                title={revisionId ? 'Revision file unavailable' : 'No file yet'}
                text={revisionId ? undefined : 'Upload a revision to see the drawing here.'}
              />
            ) : kind === 'image' || kind === 'pdf' ? (
              <DrawingPreview
                key={`${drawing.id}:${revision.id}:${revision.storageFilename || revision.updatedAt || ''}`}
                drawingId={drawing.id}
                revision={revision}
                kind={kind}
                title={drawing.title}
                downloadPath={filePath}
              />
            ) : (
              <div
                style={{
                  display: 'grid',
                  justifyItems: 'center',
                  gap: 12,
                  padding: 32,
                  width: 260,
                }}
              >
                <FileThumb name={revision.filename} mime={revision.mime} size="lg" />
                <p style={{ margin: 0, color: 'var(--text-2)', fontSize: 13, textAlign: 'center' }}>
                  CAD files can't be previewed in the browser. Download to open in AutoCAD.
                </p>
                <OpenFileLink
                  button
                  source={filePath}
                  title={revision.filename}
                >
                  Open file
                </OpenFileLink>
              </div>
            )}
          </div>
        </Card>
      </div>

      <VersionHistory type="drawing" id={drawing.id} />
    </Page>
  );
}
