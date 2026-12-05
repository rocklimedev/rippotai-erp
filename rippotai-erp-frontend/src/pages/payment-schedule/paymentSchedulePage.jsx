import RecordContext from '@/components/record-context/RecordContext';
import VersionHistory from '@/components/record-context/VersionHistory';
import { useRecordInfo } from '@/components/record-context/useRecordInfo';
import { useParams, useNavigate } from 'react-router-dom';
import { Edit3, Download, FileText } from 'lucide-react';
import { Page, PageHeader, Button, EmptyState } from '@/components/inos';
import { useDocumentPdf } from '@/hooks/use-document-pdf';
import DocumentPdfPreview from '@/components/print-document/DocumentPdfPreview';
import { useGetPaymentScheduleQuery } from '../../api/documents/payment-schedules.api';

// Payment schedule viewer: shows exactly what the client receives (A4 pages) and downloads it as a PDF.
function PaymentSchedulePage() {
  const { scheduleId } = useParams();
  const recordInfo = useRecordInfo('payment-schedule', scheduleId);
  const nav = useNavigate();
  const {
    data: schedule,
    isLoading,
    isError,
  } = useGetPaymentScheduleQuery(scheduleId, { skip: !scheduleId });
  const pdf = useDocumentPdf('/payment-schedules', scheduleId, schedule, 'Payment Schedule');

  const crumbs = [
    { label: 'Ledger', to: '/ledger' },
    { label: 'Payment schedules', to: '/ledger/payment-schedule/all' },
    { label: 'Schedule' },
  ];

  if (isLoading)
    return (
      <Page>
        <PageHeader crumbs={crumbs} title="Payment schedule" subtitle="Loading…" />
      </Page>
    );
  if (!scheduleId || isError || !schedule)
    return (
      <Page>
        <PageHeader crumbs={crumbs} title="Payment schedule" />
        <div className="inos-card">
          <EmptyState
            icon={FileText}
            title="Payment schedule not found"
            text="It may have been deleted, or you don't have access to it."
          />
        </div>
      </Page>
    );

  const projectName = schedule.project?.name || 'Project';
  return (
    <Page>
      <PageHeader
        info={recordInfo}
        crumbs={crumbs}
        title={projectName}
        actions={
          <>
            <Button
              variant="secondary"
              icon={Edit3}
              onClick={() => nav(`/ledger/forms/payment-schedule/${scheduleId}/edit`)}
            >
              Edit
            </Button>
            <Button variant="primary" icon={Download} disabled={!pdf.url} onClick={pdf.download}>
              Download PDF
            </Button>
          </>
        }
      />
      <RecordContext type="payment-schedule" id={scheduleId} />
      <DocumentPdfPreview pdf={pdf} title="Payment Schedule" />
      <VersionHistory type="payment-schedule" id={scheduleId} />
    </Page>
  );
}

export default PaymentSchedulePage;
