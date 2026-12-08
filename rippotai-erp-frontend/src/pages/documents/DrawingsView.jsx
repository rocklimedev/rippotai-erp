// Design Studio → single drawing: large preview, status and full revision history.
import { useMemo } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { backLabel } from '@/components/projects/upload-docs/uploadDocs';
import DownloadFileButton from '@/components/projects/upload-docs/DownloadFileButton';
import { ArrowUpRight, ImageOff } from 'lucide-react';
import { API_URL } from '@/lib/config';

import { Page, PageHeader, Card, Button, EmptyState } from '@/components/inos';
import { useGetDrawingByIdQuery } from '../../api/documents/drawing.api';
import { useGetProjectsQuery } from '../../api/projects/project.api';
import { useGetUsersQuery } from '../../api/users/user.api';
import { FileThumb } from '../design-studio/DrawingBits';
import DrawingPreview from '../design-studio/DrawingPreview';
import {
  fileKind,
  sortedRevisions,
  statusTone,
} from '../design-studio/drawingUtils';
import '../design-studio/drawings.css';
import RecordContext from '@/components/record-context/RecordContext';
import VersionHistory from '@/components/record-context/VersionHistory';
import { useRecordInfo } from '@/components/record-context/useRecordInfo';
import RecordEditDelete from '@/components/record-context/RecordEditDelete';

export default function DrawingsView() {
  const { id } = useParams();
  const recordInfo = useRecordInfo('drawing', id);
  const nav = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const { currentData: drawing, isFetching } = useGetDrawingByIdQuery(id, {
    skip: !id,
    refetchOnMountOrArgChange: true,
    refetchOnFocus: true,
    refetchOnReconnect: true,
    pollingInterval: 30000,
    skipPollingIfUnfocused: true,
  });
  const { data: projects = [] } = useGetProjectsQuery({});
  const { data: users = [] } = useGetUsersQuery({});

  const revisions = useMemo(() => sortedRevisions(drawing), [drawing]);
  const revisionId = params.get('revision');
  const revision = revisionId ? revisions.find((item) => item.id === revisionId) : revisions[0];
  const historicalDrawing = !!revisionId && revisionId !== revisions[0]?.id;
  const userList = Array.isArray(users) ? users : users?.data || [];
  const project = projects.find((p) => p.id === drawing?.projectId);

  const back = params.get('back');
  const crumbs = [
    back ? { label: backLabel(back), to: back } : { label: 'Drawings', to: '/design/dock' },
    { label: drawing?.title || drawing?.drawingNumber || 'Drawing' },
  ];

  if (isFetching && !drawing) {
    return (
      <Page>
        <PageHeader crumbs={crumbs} title="Drawing" subtitle="Loading…" />
      </Page>
    );
  }
  if (!drawing) {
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

  const legacyUrl = revision?.url && URL.canParse(revision.url, API_URL) ? new URL(revision.url, API_URL) : null;
  const filePath = revision?.storageFilename
    ? `/drawings/${drawing.id}/revisions/${revision.id}/download`
    : legacyUrl && ['http:', 'https:'].includes(legacyUrl.protocol) ? legacyUrl.href : null;
  const hasFile = Boolean(filePath);
  const kind = fileKind({ name: revision?.filename, mime: revision?.mime });
  const canPreview = ['image', 'pdf', 'model'].includes(kind);
  const status = (historicalDrawing ? revision?.status : drawing.status) || 'Draft';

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
            {hasFile && canPreview && (
              <Link
                to={`${location.pathname}${location.search}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inos-btn inos-btn--secondary inos-btn--sm"
                data-testid="drawing-open"
              >
                Open in new tab
                <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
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
        drawingRevision={revision}
        drawingStatus={status}
        drawingTone={statusTone(status)}
        historicalDrawing={historicalDrawing}
      />

      <div className="ds-view">
        <Card flush>
          {revision && (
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
            ) : canPreview ? (
              <DrawingPreview
                key={`${drawing.id}:${revision.id}:${revision.storageFilename || revision.updatedAt || ''}`}
                drawingId={drawing.id}
                revision={revision}
                kind={kind}
                title={revision.filename || drawing.title}
                downloadPath={filePath}
                isLatest={!historicalDrawing}
                onSaved={(id) => setParams((previous) => {
                  const next = new URLSearchParams(previous);
                  next.set('revision', id);
                  return next;
                }, { replace: true })}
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
                  Download this file to open it in a compatible application. Upload a GLB for in-app 3D review.
                </p>
              </div>
            )}
          </div>
        </Card>
      </div>

      <VersionHistory type="drawing" id={drawing.id} />
    </Page>
  );
}
