// List page of one upload-type document (Contract, Agreement, Design, Material
// Palette, Tender / Working Drawings) in the shared DocumentListPage format.
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Download, FileStack, FileText, FolderOpen } from 'lucide-react';
import { Button } from '@/components/inos';
import DocumentListPage from '@/components/doc-list/DocumentListPage';
import { useDeleteDocumentMutation } from '@/api/documents/document.api';
import { useDeleteDrawingMutation } from '@/api/documents/drawing.api';
import { UPLOAD_DOCUMENTS } from '@/config/projectDocuments';
import { uploadVersionTerm, useUploadRows, viewPathFor } from './uploadDocs';
import UploadDocModal from './UploadDocModal';
import RevisionsModal from './RevisionsModal';
import DocketModal from './DocketModal';
import ContractTemplateModal from './ContractTemplateModal';
import { drawingFilterData } from './drawingFilters';
import FileThumbnail, { recordThumbnail } from '@/pages/design-studio/FileThumbnail';
import { usePermission } from '@/hooks/use-permission';
import './simple-drawing-upload.css';

const versionNumber = (row) => {
  if (row.kind === 'drawing') return row.revisions || 1;
  const m = /(\d+)/.exec(String(row.version || ''));
  return m ? Number(m[1]) : 1;
};

export default function UploadDocListPage({ docKey, actions }) {
  const cfg = UPLOAD_DOCUMENTS[docKey];
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const [upload, setUpload] = useState(null);
  const [docket, setDocket] = useState(false);
  const [templates, setTemplates] = useState(false);
  const [revisions, setRevisions] = useState(null);
  const { rows, types, isLoading, error, retry } = useUploadRows(cfg);
  const [deleteDocument] = useDeleteDocumentMutation();
  const [deleteDrawing] = useDeleteDrawingMutation();
  const isDrawing = cfg.target === 'DRAWING';
  const canUpload = usePermission(isDrawing ? 'drawings' : 'documents', 'create');
  const projectUpload = params.get('upload') === '1' && params.get('projectId');
  const activeUpload =
    upload || (projectUpload && canUpload && !isLoading && { projectId: projectUpload });
  const closeUpload = () => {
    setUpload(null);
    if (projectUpload)
      setParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          next.delete('upload');
          return next;
        },
        { replace: true },
      );
  };
  const showRegister = ['design', 'working-drawings', 'tender-drawings'].includes(docKey);

  return (
    <>
      <DocumentListPage
        type={isDrawing ? 'drawing' : 'document'}
        title={cfg.name}
        icon={FileText}
        rows={rows}
        loading={isLoading}
        error={error}
        onRetry={retry}
        getRow={(r) => ({
          id: r.id,
          name: isDrawing
            ? [r.typeName, r.record?.title, r.record?.roomName]
                .filter(Boolean)
                .filter((v, i, a) => a.indexOf(v) === i)
                .join(' — ') || r.title
            : types.length > 1
              ? r.typeName
              : cfg.name,
          code:
            (isDrawing
              ? (r.record?.drawingNumber ?? r.record?.drawing_number)
              : (r.record?.docNo ?? r.record?.doc_no)) || null,
          projectId: r.projectId,
          projectName: r.projectName,
          version: versionNumber(r),
          revisionLabel: r.revisionLabel,
          status: r.status,
          updatedAt: r.updatedAt,
          search: [r.typeName, r.title, r.record?.roomName, r.record?.area?.name]
            .filter(Boolean)
            .join(' '),
          areaName: isDrawing ? r.record?.area?.name : undefined,
          group: isDrawing ? r.typeName || r.record?.title || null : null,
          drawingFilters: showRegister
            ? drawingFilterData(r.record, { categoryName: r.typeName, isDocument: !isDrawing })
            : undefined,
        })}
        onView={(row) => nav(viewPathFor(row.raw, cfg.listPath))}
        // Edit opens the record page (same form for edit + new version).
        onEdit={(row) => nav(viewPathFor(row.raw, cfg.listPath))}
        onDelete={(row) =>
          row.raw.kind === 'drawing'
            ? deleteDrawing(row.id).unwrap()
            : deleteDocument(row.id).unwrap()
        }
        onCreate={() => setUpload({})}
        createLabel="Upload"
        // Design and drawing lists hold several documents per project: show which one.
        nameColumn={isDrawing ? 'Drawing' : cfg.phaseCode ? 'Document' : undefined}
        versionTerm={uploadVersionTerm(cfg)}
        onOpenRevisions={docKey === 'design' ? setRevisions : undefined}
        renderThumbnail={
          ['design', 'material-palette'].includes(docKey)
            ? (row) => <FileThumbnail file={recordThumbnail(row.kind, row.record)} />
            : undefined
        }
        groupFilter={isDrawing ? 'All drawings' : undefined}
        areaFilter={isDrawing && !showRegister}
        advancedDrawingFilters={showRegister}
        rightAlignedToolbar={['design', 'material-palette'].includes(docKey)}
        projectActions={
          showRegister
            ? (projectId) => (
                <Button
                  variant="secondary"
                  size="sm"
                  icon={FolderOpen}
                  onClick={() => nav(`/design/dock?project=${encodeURIComponent(projectId)}`)}
                >
                  Open Register
                </Button>
              )
            : undefined
        }
        headerActions={
          <>
            {cfg.hasTemplates && (
              <Button variant="secondary" icon={Download} onClick={() => setTemplates(true)}>
                Download Template
              </Button>
            )}
            {isDrawing && cfg.phaseCode && (
              <Button
                variant="secondary"
                icon={FileStack}
                onClick={() => setDocket(true)}
                data-testid="docket-open"
              >
                Single PDF
              </Button>
            )}
            {actions}
          </>
        }
      />
      {docket && <DocketModal cfg={cfg} rows={rows} onClose={() => setDocket(false)} />}
      {templates && <ContractTemplateModal cfg={cfg} onClose={() => setTemplates(false)} />}
      {revisions && (
        <RevisionsModal row={revisions} versionTerm="Revision" onClose={() => setRevisions(null)} />
      )}
      {activeUpload && (
        <UploadDocModal
          cfg={cfg}
          types={types}
          rows={rows}
          projectId={activeUpload.projectId}
          typeId={activeUpload.typeId}
          onClose={closeUpload}
        />
      )}
    </>
  );
}
