import { Button } from '@/components/inos';

export default function ServerPdfPreview({ pdf, title }) {
  return (
    <div style={{ padding: '8px 0 32px' }}>
      {pdf.url && navigator.pdfViewerEnabled === false ? (
        <p className="inos-card">Download the PDF to view it on this device.</p>
      ) : pdf.url ? (
        <iframe
          title={title + ' PDF'}
          src={pdf.url}
          style={{ width: '100%', minHeight: '75vh', border: 0 }}
        />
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
