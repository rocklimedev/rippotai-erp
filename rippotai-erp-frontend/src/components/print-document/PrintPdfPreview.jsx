import DocumentPdfPreview from './DocumentPdfPreview';

export default function PrintPdfPreview({ pdf, title, children }) {
  return (
    <>
      <DocumentPdfPreview pdf={pdf} title={title} />
      <div
        className={pdf.error ? 'pdf-preview__fallback' : 'pdf-preview__source'}
        aria-hidden={pdf.error ? undefined : true}
      >
        {children}
      </div>
    </>
  );
}
