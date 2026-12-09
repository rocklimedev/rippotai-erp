import DestructiveActionMenu from '@/components/record-context/DestructiveActionMenu';
import { appConfirm } from '@/lib/app-dialog';
import RecordContext from '@/components/record-context/RecordContext';
import VersionHistory from '@/components/record-context/VersionHistory';
import { useRecordInfo } from '@/components/record-context/useRecordInfo';
import { useParams, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Edit3, Download, FileText } from 'lucide-react';
import { Page, PageHeader, Button, EmptyState } from '@/components/inos';
import { useDocumentPdf } from '@/hooks/use-document-pdf';
import DocumentPdfPreview from '@/components/print-document/DocumentPdfPreview';
import {
  useGetScopeOfWorkByIdQuery,
  useDeleteScopeOfWorkMutation,
} from '../../api/documents/scope-of-work.api';

export function ScopeOfWorkView() {
  const { id } = useParams();
  const recordInfo = useRecordInfo('scope-of-work', id);
  const nav = useNavigate();
  const { data: sow, isFetching, isError } = useGetScopeOfWorkByIdQuery(id, { skip: !id });
  const pdf = useDocumentPdf('/scope-of-work/by-id', id, sow, 'Scope of Work');
  const [deleteScopeOfWork, { isLoading: deleting }] = useDeleteScopeOfWorkMutation();

  const crumbs = [
    { label: 'CRM', to: '/crm' },
    { label: 'Scopes of work', to: '/crm/scope-of-work/all' },
    { label: 'Scope' },
  ];

  const remove = async () => {
    if (!(await appConfirm('This permanently removes the scope of work.', {
      title: 'Delete scope of work?', confirmLabel: 'Delete scope of work', tone: 'danger',
    }))) return;
    try {
      await deleteScopeOfWork(id).unwrap();
      toast.success('Scope of work deleted');
      nav('/crm/scope-of-work/all');
    } catch (e) {
      toast.error(e?.data?.detail || e?.data?.message || 'Failed to delete');
    }
  };

  if (isFetching && !sow)
    return (
      <Page>
        <PageHeader crumbs={crumbs} title="Scope of work" subtitle="Loading…" />
      </Page>
    );
  if (isError || !sow)
    return (
      <Page>
        <PageHeader crumbs={crumbs} title="Scope of work" />
        <div className="inos-card">
          <EmptyState
            icon={FileText}
            title="Scope of work not found"
            text="It may have been deleted, or you don't have access to it."
          />
        </div>
      </Page>
    );

  const projectName = sow.project?.name || 'Project';

  return (
    <Page>
      <PageHeader
        info={recordInfo}
        crumbs={crumbs}
        title={projectName}
        actions={
          <>
            <DestructiveActionMenu label="Delete scope of work" onSelect={remove} disabled={deleting} />
            <Button
              variant="secondary"
              icon={Edit3}
              onClick={() => nav(`/crm/forms/scope-of-work/${id}/edit`)}
            >
              Edit
            </Button>
            <Button variant="primary" icon={Download} disabled={!pdf.url} onClick={pdf.download}>
              Download PDF
            </Button>
          </>
        }
      />
      <RecordContext type="scope-of-work" id={id} />
      <DocumentPdfPreview pdf={pdf} title="Scope of Work" />
      <VersionHistory type="scope-of-work" id={id} />
    </Page>
  );
}

export default ScopeOfWorkView;
