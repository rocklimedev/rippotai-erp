import { VideoLinks } from '@/components/VideoLinks';
import DestructiveActionMenu from '@/components/record-context/DestructiveActionMenu';
import { appConfirm } from '@/lib/app-dialog';
import RecordContext from '@/components/record-context/RecordContext';
import VersionHistory from '@/components/record-context/VersionHistory';
import { useRecordInfo } from '@/components/record-context/useRecordInfo';
import { useGetDocReviewsQuery } from '@/api/doc-flow/doc-flow.api';
import { useParams, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Edit3, Download, FileText } from 'lucide-react';
import { Page, PageHeader, Button, EmptyState } from '@/components/inos';
import { useDocumentPdf } from '@/hooks/use-document-pdf';
import DocumentPdfPreview from '@/components/print-document/DocumentPdfPreview';
import {
  useGetSiteRecceQuery,
  useDeleteSiteRecceMutation,
} from '../../api/documents/site-recce.api';

export function SiteRekiView() {
  const { id } = useParams();
  const recordInfo = useRecordInfo('site-recce', id);
  const nav = useNavigate();
  const { data: recce, isFetching, isError } = useGetSiteRecceQuery(id, { skip: !id });
  const { currentData: review, isFetching: checkingApproval, isError: approvalError } =
    useGetDocReviewsQuery({ type: 'site-recce', id }, { skip: !id, refetchOnMountOrArgChange: true });
  const canChange = !checkingApproval && !approvalError &&
    review?.reviews?.every(({ action }) => action !== 'approve');
  const pdf = useDocumentPdf('/site-recces', id, recce, 'Site Recce');
  const [deleteSiteRecce, { isLoading: deleting }] = useDeleteSiteRecceMutation();

  const crumbs = [
    { label: 'CRM', to: '/crm' },
    { label: 'Site Recces', to: '/crm/recce/all' },
    { label: 'Recce' },
  ];

  const removeRecce = async () => {
    if (!(await appConfirm('This permanently removes the site recce.', {
      title: 'Delete site recce?', confirmLabel: 'Delete Site Recce', tone: 'danger',
    }))) return;
    try {
      await deleteSiteRecce(id).unwrap();
      toast.success('Site recce deleted');
      nav('/crm/recce/all');
    } catch (e) {
      toast.error(e?.data?.detail || e?.data?.message || 'Failed to delete');
    }
  };

  if (isFetching && !recce)
    return (
      <Page>
        <PageHeader crumbs={crumbs} title="Site Recce Report" subtitle="Loading…" />
      </Page>
    );
  if (isError || !recce)
    return (
      <Page>
        <PageHeader crumbs={crumbs} title="Site Recce Report" />
        <div className="inos-card">
          <EmptyState
            icon={FileText}
            title="Site Recce Not Found"
            text="It may have been deleted, or you don't have access to it."
          />
        </div>
      </Page>
    );

  const project = recce.project || {};
  const projectName = project.name || recce.project_name || 'Project';

  return (
    <Page>
      <PageHeader
        info={recordInfo}
        crumbs={crumbs}
        title={projectName}
        actions={
          <>
            {canChange && (
              <>
                <DestructiveActionMenu label="Delete Site Recce" onSelect={removeRecce} disabled={deleting} />
                <Button variant="secondary" icon={Edit3} onClick={() => nav(`/crm/recce/${id}/edit`)}>
                  Edit
                </Button>
              </>
            )}
            <Button variant="primary" icon={Download} disabled={!pdf.url} onClick={pdf.download}>
              Download PDF
            </Button>
          </>
        }
      />
      <RecordContext type="site-recce" id={id} />
      <VideoLinks links={recce.video_links} />
      <DocumentPdfPreview pdf={pdf} title="Site Recce" />
      <VersionHistory type="site-recce" id={id} />
    </Page>
  );
}

export default SiteRekiView;
