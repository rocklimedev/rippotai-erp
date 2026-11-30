import { appConfirm } from '@/lib/app-dialog';
import RecordContext from '@/components/record-context/RecordContext';
import VersionHistory from '@/components/record-context/VersionHistory';
import { useRecordInfo } from '@/components/record-context/useRecordInfo';
import { useParams, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Edit3, Trash2, Download, FileText } from 'lucide-react';
import { Page, PageHeader, Button, EmptyState } from '@/components/inos';
import { DocumentPreview, useProjectPeople } from '@/components/print-document';
import { useDocumentDownload } from '@/hooks/use-document-download';
import ScopeOfWorkLayout from './ScopeOfWorkLayout';
import { useGetLatestProjectBriefQuery } from '../../api/documents/brief.api';
import { useGetScopeOfWorkByIdQuery, useDeleteScopeOfWorkMutation } from '../../api/documents/scope-of-work.api';

export function ScopeOfWorkView() {
  const { id } = useParams();
  const recordInfo = useRecordInfo('scope-of-work', id);
  const nav = useNavigate();
  const { download, downloading } = useDocumentDownload();
  const { data: sow, isFetching, isError } = useGetScopeOfWorkByIdQuery(id, { skip: !id });
  const people = useProjectPeople(sow?.projectId || sow?.project?.id);
  const [deleteScopeOfWork, { isLoading: deleting }] = useDeleteScopeOfWorkMutation();
  const { currentData: briefRes } = useGetLatestProjectBriefQuery(sow?.projectId, {
    skip: !sow?.projectId,
  });
  const brief = briefRes?.data ?? briefRes ?? null;

  const crumbs = [
    { label: 'CRM', to: '/crm' },
    { label: 'Scopes of work', to: '/crm/scope-of-work/all' },
    { label: 'Scope' },
  ];

  const remove = async () => {
    if (!(await appConfirm('Delete this scope of work? This cannot be undone.'))) return;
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
            <Button variant="ghost" icon={Trash2} onClick={remove} disabled={deleting}>
              Delete
            </Button>
            <Button
              variant="secondary"
              icon={Edit3}
              onClick={() => nav(`/crm/forms/scope-of-work/${id}/edit`)}
            >
              Edit
            </Button>
            <Button
              variant="primary"
              icon={Download}
              loading={downloading}
              onClick={() => download('/scope-of-work/by-id', id, 'Scope of Work.pdf')}
            >
              Download PDF
            </Button>
          </>
        }
      />
      <RecordContext type="scope-of-work" id={id} />
      <DocumentPreview>
        <ScopeOfWorkLayout sow={sow} brief={brief} people={people} />
      </DocumentPreview>
      <VersionHistory type="scope-of-work" id={id} />
    </Page>
  );
}

export default ScopeOfWorkView;
