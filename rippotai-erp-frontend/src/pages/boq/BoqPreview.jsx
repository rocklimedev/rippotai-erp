import { useRef, useState } from 'react';
import RecordContext from '@/components/record-context/RecordContext';
import VersionHistory from '@/components/record-context/VersionHistory';
import { useRecordInfo } from '@/components/record-context/useRecordInfo';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { Download, Edit3, FileText } from 'lucide-react';

import { useGetBoqByIdQuery } from '@/api/boq/boq.api';
import { Page, PageHeader, Button, EmptyState, Segmented } from '@/components/inos';
import PrintPdfPreview from '@/components/print-document/PrintPdfPreview';
import { usePrintPdf } from '@/hooks/use-print-pdf';
import { isBoqDisabled } from '@/hooks/constants';
import { usePermission } from '@/hooks/use-permission';
import BoqDocument, {
  BOQ_VARIANTS,
  boqFileName,
} from '@/components/commerce-documents/BoqDocument';

// BOQ preview: exactly the A4 pages that are downloaded, for each copy type.
export default function BoqPreview() {
  const { id } = useParams();
  const recordInfo = useRecordInfo('boq', id);
  const nav = useNavigate();
  const { pathname } = useLocation();
  const base = pathname.startsWith('/ledger') ? '/ledger/boq' : '/boq';
  const [variant, setVariant] = useState('client');
  const documentRef = useRef(null);
  const { currentData: boq, isLoading, isError } = useGetBoqByIdQuery(id);
  const canEdit = usePermission('boq', 'update');
  const pdf = usePrintPdf(
    documentRef,
    boq,
    boq ? boqFileName(boq, variant) : '',
    `BOQ — ${boq?.project?.name || boq?.title || ''} (${BOQ_VARIANTS[variant]})`,
  );

  const crumbs = [
    { label: 'BOQ', to: base === '/boq' ? '/boq' : '/ledger/boq' },
    { label: boq?.boq_number || boq?.title || 'BOQ', to: `${base}/${id}` },
    { label: 'Preview' },
  ];

  if (isLoading) {
    return (
      <Page>
        <PageHeader crumbs={crumbs} title="BOQ preview" subtitle="Loading…" />
      </Page>
    );
  }

  if (isError || !boq) {
    return (
      <Page>
        <PageHeader crumbs={crumbs} title="BOQ preview" />
        <div className="inos-card">
          <EmptyState
            icon={FileText}
            title="BOQ not found"
            text="It may have been archived, or you don't have access to it."
          />
        </div>
      </Page>
    );
  }

  return (
    <Page>
      <PageHeader
        info={recordInfo}
        crumbs={crumbs}
        title={boq.project?.name || boq.title}
        actions={
          <>
            <Button variant="secondary" icon={Edit3} onClick={() => nav(`${base}/${id}`)}>
              {canEdit && !isBoqDisabled(boq) ? 'Edit' : 'Open workspace'}
            </Button>
            <Button
              variant="primary"
              icon={Download}
              disabled={!pdf.url}
              onClick={pdf.download}
            >
              Download PDF
            </Button>
          </>
        }
      />
      <RecordContext type="boq" id={id} locked={isBoqDisabled(boq)} />

      <div style={{ marginBottom: 12 }}>
        <Segmented
          value={variant}
          onChange={setVariant}
          options={Object.entries(BOQ_VARIANTS).map(([value, label]) => ({ value, label }))}
        />
      </div>

      <PrintPdfPreview pdf={pdf} title="BOQ">
        <BoqDocument key={variant} ref={documentRef} boq={boq} variant={variant} />
      </PrintPdfPreview>
      <VersionHistory type="boq" id={id} />
    </Page>
  );
}
