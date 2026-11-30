// Work order PDF — captured from the shared Rippotai print kit document (see WorkOrderPrintDocument).
import { downloadDocumentPdf } from '@/components/print-document';
import { workOrderFileName } from '@/components/commerce-documents/WorkOrderPrintDocument';

export async function downloadWorkOrderPdf(element, workOrder, orderNumber) {
  const root = element?.classList?.contains('pd-doc') ? element : element?.querySelector('.pd-doc');
  if (!root) throw new Error('The work order document is not ready.');
  await downloadDocumentPdf(root, workOrderFileName(workOrder), {
    title: `Work Order ${orderNumber || ''}`.trim(),
  });
}
