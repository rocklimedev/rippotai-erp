import { useNavigate, useParams } from 'react-router-dom';
import RecordContext from '@/components/record-context/RecordContext';
import VersionHistory from '@/components/record-context/VersionHistory';
import { useRecordInfo } from '@/components/record-context/useRecordInfo';
import DeleteSnagList from './DeleteSnagList';
import { toast } from 'sonner';
import { SnagSheet, SnagSummary } from './SnagSheet';
import { fmtDate } from '@/components/doc-list/doc-utils';
import { ArrowLeft } from 'lucide-react';
import { useHeaderPresence, usePageTitle } from '@/components/shell/page-title';
import { Page, Button } from '@/components/inos';
import { useGetSnagDocumentQuery, useDownloadSnagDocumentMutation } from '@/api/site-ops/snag-lists.api';
import { snagError } from './SnagListsPage';
export default function SnagListDetailPage() {
  const { id } = useParams();
  const recordInfo = useRecordInfo('snag-list', id);
  const navigate = useNavigate();
  const { data, isLoading, error } = useGetSnagDocumentQuery(id);
  useHeaderPresence(true);
  usePageTitle(data?.title || 'Snag list', recordInfo);
  const [download, downloading] = useDownloadSnagDocumentMutation();
  if (isLoading)
    return (
      <Page>
        <p>Loading snag list…</p>
      </Page>
    );
  if (error || !data)
    return (
      <Page>
        <p role="alert">Unable to open snag list.</p>
        <Button onClick={() => navigate('/site-operations/snag-lists')}>Back to List</Button>
      </Page>
    );
  return (
    <Page className="qc-workspace snag-list-workspace">
      <header className="qc-top">
        <button type="button" onClick={() => navigate('/site-operations/snag-lists')}>
          <ArrowLeft size={16} />
          Snag Lists
        </button>
        <span className="qc-divider" aria-hidden>
          /
        </span>
        <span>Site Observations</span>
        <div className="qc-actions ml-auto">
          <DeleteSnagList document={data} onDeleted={() => navigate('/site-operations/snag-lists')} />
          <Button onClick={() => navigate(`/site-operations/snag-lists/${id}/workspace`)}>Edit</Button>
          <Button
            variant="primary"
            disabled={downloading.isLoading}
            loading={downloading.isLoading}
            onClick={async () => {
              try {
                await download(id).unwrap();
              } catch (e) {
                toast.error(snagError(e));
              }
            }}
          >
            Download Excel
          </Button>
        </div>
      </header>
      <SnagSummary items={data.items}>
        <span className="qc-eyebrow">Snag List</span>
        <h1>{data.title}</h1>
        <p>
          {[recordInfo || data.project_name, data.document_date && fmtDate(data.document_date)]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </SnagSummary>
      <RecordContext type="snag-list" id={id} />
      <SnagSheet key={id} items={data.items} />
      <VersionHistory type="snag-list" id={id} />
    </Page>
  );
}
