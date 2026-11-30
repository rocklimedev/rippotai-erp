import { Button, Card } from '@/components/inos';
import { DocumentPreview } from '@/components/print-document';
import { useGetProcurementQuotationPreviewQuery } from '@/api/procuerment/procurement-quotation.api';

export default function QuotationPreview({ id, version }) {
  const { currentData, isError, error, refetch } = useGetProcurementQuotationPreviewQuery(
    { id, version },
    { skip: !id, refetchOnMountOrArgChange: true },
  );

  if (isError) {
    return (
      <Card>
        <p role="status">{error?.data?.message || 'Could not load the quotation preview.'}</p>
        <Button variant="secondary" onClick={refetch}>
          Retry
        </Button>
      </Card>
    );
  }
  if (!currentData) return <Card>Loading quotation…</Card>;

  return (
    <DocumentPreview>
      <iframe
        title="Quotation"
        sandbox=""
        srcDoc={currentData.html}
        scrolling="no"
        style={{
          display: 'block',
          width: '100%',
          border: 0,
          height: `calc(${currentData.pageCount * 297}mm + ${(currentData.pageCount - 1) * 24 + 18}px)`,
        }}
      />
    </DocumentPreview>
  );
}
