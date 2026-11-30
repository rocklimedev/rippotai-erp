import { appConfirm } from '@/lib/app-dialog';
import RecordContext from '@/components/record-context/RecordContext';
import VersionHistory from '@/components/record-context/VersionHistory';
import { useRecordInfo } from '@/components/record-context/useRecordInfo';
import PrivateImage from '@/components/PrivateImage';
import { useParams, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Edit3, Trash2, Download, FileText } from 'lucide-react';
import { Page, PageHeader, Button, EmptyState } from '@/components/inos';
import { DocumentPreview } from '@/components/print-document';
import { useDocumentDownload } from '@/hooks/use-document-download';
import SiteRecceLayout from './SiteRecceLayout';
import { useGetSiteRecceQuery, useDeleteSiteRecceMutation } from '../../api/documents/site-recce.api';

export function SiteRekiView() {
  const { id } = useParams();
  const recordInfo = useRecordInfo('site-recce', id);
  const nav = useNavigate();
  const { download, downloading } = useDocumentDownload();
  const { data: recce, isFetching, isError } = useGetSiteRecceQuery(id, { skip: !id });
  const [deleteSiteRecce, { isLoading: deleting }] = useDeleteSiteRecceMutation();

  const crumbs = [
    { label: 'CRM', to: '/crm' },
    { label: 'Site recces', to: '/crm/recce/all' },
    { label: 'Recce' },
  ];

  const removeRecce = async () => {
    if (!(await appConfirm('Delete this site recce? This cannot be undone.'))) return;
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
        <PageHeader crumbs={crumbs} title="Site recce report" subtitle="Loading…" />
      </Page>
    );
  if (isError || !recce)
    return (
      <Page>
        <PageHeader crumbs={crumbs} title="Site recce report" />
        <div className="inos-card">
          <EmptyState
            icon={FileText}
            title="Site recce not found"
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
            <Button variant="ghost" icon={Trash2} onClick={removeRecce} disabled={deleting}>
              Delete
            </Button>
            <Button variant="secondary" icon={Edit3} onClick={() => nav(`/crm/recce/${id}/edit`)}>
              Edit
            </Button>
            <Button
              variant="primary"
              icon={Download}
              loading={downloading}
              onClick={() => download('/site-recces', id, 'Site Recce.pdf')}
            >
              Download PDF
            </Button>
          </>
        }
      />
      <RecordContext type="site-recce" id={id} />
      <DocumentPreview>
        <SiteRecceLayout recce={recce} Image={PrivateImage} />
      </DocumentPreview>
      <VersionHistory type="site-recce" id={id} />
    </Page>
  );
}

export default SiteRekiView;
