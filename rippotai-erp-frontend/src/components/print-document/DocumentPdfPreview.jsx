import { Button } from '@/components/inos';
import PdfPreview from './PdfPreview';

export default function DocumentPdfPreview({ pdf, title }) {
  return (
    <div style={{ padding: '8px 0 32px' }}>
      {pdf.bytes ? (
        <PdfPreview bytes={pdf.bytes} title={title} />
      ) : (
        <div className="inos-card">
          <p role="status">{pdf.error || 'Generating ' + title + ' PDF…'}</p>
          {pdf.error && (
            <Button variant="secondary" onClick={pdf.retry}>
              Retry
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
