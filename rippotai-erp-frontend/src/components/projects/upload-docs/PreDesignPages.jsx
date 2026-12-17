import { formatRevision } from '@/lib/format-revision';
// Pre Design stage: Existing Layout, Proposed Layout, Pitch Presentation,
// Business Proposal and Concept Design 01 – 3D, one sequence per project.
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ArrowUpRight, CheckCircle2, CloudUpload, Eye, FolderOpen, History } from 'lucide-react';
import { Button, Card, EmptyState, Page, PageHeader, Pill, SearchInput, Toolbar, prettyStatus, toneFor } from '@/components/inos';
import { useDocumentAccess } from '@/hooks/use-permission';
import { useCanApproveUpload } from '@/hooks/use-approval-access';
import { useApproveDocumentMutation } from '@/api/documents/document.api';
import { useApproveDrawingMutation } from '@/api/documents/drawing.api';
import { latestRevision } from '@/pages/design-studio/drawingUtils';
import { PRE_DESIGN_SLOTS } from '@/config/projectDocuments';
import { metaFor, preDesignSteps, usePreDesign } from './pre-design-data';
import { StageRail } from './StageRail';
import { ReviewStatusPill } from '@/components/doc-list/review';
import { isPreDesignSlotReady } from '@/lib/project-document-status';
import { formatDay, openRow, useProjectsList, viewPathFor } from './uploadDocs';
import UploadDocModal from './UploadDocModal';
import RevisionsModal from './RevisionsModal';
import '@/components/projects/projects-ui.css';
import './pre-design.css';

const PRE_DESIGN_TRAIL = [
  { label: 'Home', to: '/dashboard' },
  { label: 'Design', to: '/design' },
  { label: 'Pre Design', to: '/design/pre-design' },
];


export function PreDesignList() {
  const nav = useNavigate();
  const [search, setSearch] = useState('');
  const { projects } = useProjectsList();
  const { latest, isLoading } = usePreDesign(undefined);
  const list = projects.filter(
    (p) =>
      !search.trim() ||
      `${p.name} ${p.client?.name || ''}`.toLowerCase().includes(search.trim().toLowerCase()),
  );

  return (
    <Page>
      <PageHeader title="Pre Design" breadcrumbTrail={PRE_DESIGN_TRAIL} />
      <Toolbar>
        <SearchInput value={search} onChange={setSearch} placeholder="Search projects…" />
      </Toolbar>
      <Card flush>
        {!list.length ? (
          <EmptyState icon={FolderOpen} title={isLoading ? 'Loading…' : 'No Projects'} />
        ) : (
          <div data-testid="pre-design-table">
            {list.map((p) => {
              const steps = preDesignSteps(latest, p.id);
              const next = steps.find((s) => s.current);
              return (
                <div
                  key={p.id}
                  className="pd-list-row"
                  role="link"
                  tabIndex={0}
                  onClick={() => nav(`/design/pre-design/${p.id}`)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') nav(`/design/pre-design/${p.id}`);
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div className="pd-list-row__name">
                      <Link to={`/design/pre-design/${p.id}`} onClick={(e) => e.stopPropagation()}>
                        {p.name}
                      </Link>
                    </div>
                    {p.client?.name && <div className="pd-list-row__client">{p.client.name}</div>}
                  </div>
                  <StageRail steps={steps} />
                  <div className="pd-list-row__next">
                    {next ? (
                      <>Next: <strong style={{ color: 'var(--text)', fontWeight: 600 }}>{next.label}</strong></>
                    ) : (
                      <Pill tone="ok" size="sm">Pre Design Complete</Pill>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </Page>
  );
}

function StepRow({ slot, index, row, types, rows, current, onUpload, onRevisions }) {
  const nav = useNavigate();
  const access = useDocumentAccess(slot.target === 'DRAWING' ? 'drawings' : 'documents');
  const [approveDocument, documentApproval] = useApproveDocumentMutation();
  const [approveDrawing, drawingApproval] = useApproveDrawingMutation();
  const isDrawing = row?.kind === 'drawing';
  const file = isDrawing ? latestRevision(row.record) : row?.record;
  const hasApprovalAccess = useCanApproveUpload(isDrawing ? 'drawing' : 'document', row?.id);
  const canApprove =
    hasApprovalAccess &&
    (file?.storageFilename || file?.url) &&
    !row.record.isLocked &&
    !['approved', 'archived', 'superseded'].includes(row.status.toLowerCase());
  const approving = documentApproval.isLoading || drawingApproval.isLoading;
  const meta = metaFor(slot);
  const done = isPreDesignSlotReady(row);

  const approve = async () => {
    try {
      const approveUpload = isDrawing ? approveDrawing : approveDocument;
      await approveUpload(row.id).unwrap();
      toast.success(`${slot.name} approved`);
    } catch (error) {
      toast.error(error?.data?.message || `Could not approve ${slot.name}`);
    }
  };

  return (
    <li
      className={`pd-step${done ? ' is-done' : ''}${current ? ' is-current' : ''}`}
      data-testid={`slot-${slot.key}`}
    >
      <span className="pd-step__marker" aria-hidden>
        {done ? <CheckCircle2 size={15} /> : index + 1}
      </span>
      <div style={{ minWidth: 0 }}>
        <div className="pd-step__head">
          <div style={{ minWidth: 0 }}>
            <div className="pd-step__title">{slot.name}</div>
            <div className="pd-step__hint">{meta.hint}</div>
          </div>
          {row ? (
            <ReviewStatusPill state={row.reviewState} status={row.status} prettyStatus={prettyStatus} toneFor={toneFor} />
          ) : (
            <Pill size="sm" tone={current ? 'brand' : 'mute'}>
              {current ? 'Next' : 'Not Started'}
            </Pill>
          )}
        </div>
        <div className="pd-step__meta">
          {row?.hasFile ? `${formatRevision(row.version)} · updated ${formatDay(row.updatedAt)}` : 'No File Yet'}
        </div>
        <div className="pd-step__actions">
          {(access.canCreate || access.canEdit) && (!row || row.kind === 'document') && (
            <Button
              size="sm"
              variant={row || !current ? 'secondary' : 'primary'}
              icon={CloudUpload}
              onClick={() => onUpload({ slot, types, rows, typeId: row?.typeId })}
            >
              {row ? 'New Revision' : 'Upload'}
            </Button>
          )}
          {row && (
            <>
              {canApprove && (
                <Button size="sm" variant="soft" icon={CheckCircle2} loading={approving} onClick={approve}>
                  Approve
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                icon={Eye}
                onClick={() => nav(viewPathFor(row, `/design/pre-design/${row.projectId}`))}
              >
                View
              </Button>
              <Button
                size="sm"
                variant="ghost"
                icon={History}
                onClick={() =>
                  row.kind === 'drawing'
                    ? nav(viewPathFor(row, `/design/pre-design/${row.projectId}`))
                    : onRevisions(row)
                }
              >
                Revisions
              </Button>
              <Button
                size="sm"
                variant="ghost"
                iconRight={ArrowUpRight}
                disabled={!row.hasFile}
                onClick={() => openRow(row)}
                data-testid="slot-open-file"
              >
                Open
              </Button>
            </>
          )}
        </div>
      </div>
    </li>
  );
}

export function PreDesignProject() {
  const { projectId } = useParams();
  const nav = useNavigate();
  const { byId } = useProjectsList();
  const { bySlot, latest } = usePreDesign(projectId);
  const [upload, setUpload] = useState(null);
  const [revisions, setRevisions] = useState(null);
  const project = byId[projectId];
  const steps = preDesignSteps(latest, projectId);
  const doneCount = steps.filter((s) => s.done).length;
  const next = steps.find((s) => s.current);

  return (
    <Page>
      <PageHeader
        breadcrumbTrail={[...PRE_DESIGN_TRAIL, { label: project?.name?.trim() || 'Project' }]}
        title="Pre Design"
        actions={
          <Button variant="secondary" onClick={() => nav(`/projects/${projectId}?tab=documents`)}>
            Project documents
          </Button>
        }
      />

      <Card flat className="pd-summary-card">
        <div className="pd-summary">
          <div>
            <div className="pd-summary__lead">
              {doneCount} of {steps.length} steps complete
            </div>
            <div className="pd-summary__next">
              {next
                ? `Next: ${metaFor(PRE_DESIGN_SLOTS.find((s) => s.key === next.key)).short}. Work through the steps in order.`
                : 'All five steps are uploaded.'}
            </div>
          </div>
          <StageRail steps={steps} />
        </div>
      </Card>

      <div style={{ height: 16 }} />

      <Card flush title="Steps">
        <ol className="pd-steps">
          {PRE_DESIGN_SLOTS.map((slot, index) => (
            <StepRow
              key={slot.key}
              index={index}
              slot={slot}
              row={latest(slot.key, projectId)}
              types={bySlot[slot.key]?.types || []}
              rows={bySlot[slot.key]?.rows || []}
              current={next?.key === slot.key}
              onUpload={setUpload}
              onRevisions={setRevisions}
            />
          ))}
        </ol>
      </Card>

      {upload && (
        <UploadDocModal
          cfg={upload.slot}
          types={upload.types}
          rows={upload.rows}
          projectId={projectId}
          typeId={upload.typeId || upload.types[0]?.id}
          onClose={() => setUpload(null)}
        />
      )}
      {revisions && (
        <RevisionsModal row={revisions} versionTerm="Revision" onClose={() => setRevisions(null)} />
      )}
    </Page>
  );
}
