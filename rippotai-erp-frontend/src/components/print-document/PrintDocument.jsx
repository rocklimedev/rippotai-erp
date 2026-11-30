import { forwardRef } from 'react';
import PrintDocumentLayout from './PrintDocumentLayout';
import { useCompanyProfile } from './commerce';

export default forwardRef(function PrintDocument(props, ref) {
  const company = useCompanyProfile();
  return <PrintDocumentLayout {...props} company={company} ref={ref} />;
});
