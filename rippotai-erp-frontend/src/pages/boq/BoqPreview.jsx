import { useRef, useState, useSyncExternalStore } from 'react';
import RecordContext from '@/components/record-context/RecordContext';
import VersionHistory from '@/components/record-context/VersionHistory';
import { useRecordInfo } from '@/components/record-context/useRecordInfo';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { Download, Edit3, FileText } from 'lucide-react';

import { useGetBoqByIdQuery } from '@/api/boq/boq.api';
import { Page, PageHeader, Button, EmptyState, Segmented, SelectInput } from '@/components/inos';
import DocumentPdfPreview from '@/components/print-document/DocumentPdfPreview';
import { usePrintPdf } from '@/hooks/use-print-pdf';
import { isBoqDisabled } from '@/hooks/constants';
import { usePermission } from '@/hooks/use-permission';
import BoqDocument, {
  BOQ_VARIANTS,
  boqFileName,
} from '@/components/commerce-documents/BoqDocument';
import BoqReview from '@/components/commerce-documents/BoqReview';

const MODES = [
  { value: 'review', label: 'Review' },
  { value: 'print', label: 'Print layout' },
];
const COPY_OPTIONS = Object.entries(BOQ_VARIANTS).map(([value, label]) => ({ value, label }));
const PHONE_VIEW = '(max-width: 767px)';

function subscribeToPhoneView(notify) {
  const query = window.matchMedia(PHONE_VIEW);
  query.addEventListener('change', notify);
  return () => query.removeEventListener('change', notify);
}

const isPhoneView = () => window.matchMedia(PHONE_VIEW).matches;

// BOQ preview. "Review" reads the BOQ on screen (sections, search, totals) from the same model
// as the PDF. "Print layout" shows the A4 pages that Download PDF produces for the chosen copy.
export default function BoqPreview() {
  const { id } = useParams();
  const nav = useNavigate();
  const { pathname } = useLocation();
  const base = pathname.startsWith('/ledger') ? '/ledger/boq' : '/boq';
  const [variant, setVariant] = useState('client');
  const [mode, setMode] = useState('review');
  const phoneView = useSyncExternalStore(subscribeToPhoneView, isPhoneView);
  const documentRef = useRef(null);
  const { currentData: boq, isLoading, isError } = useGetBoqByIdQuery(id);
  const title = boq?.project?.name || boq?.title;
  const recordInfo = useRecordInfo('boq', id, title);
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

  const showPrint = !phoneView && mode === 'print';
  const printError = showPrint && pdf.error;

  return (
    <Page>
      <PageHeader
        info={recordInfo}
        crumbs={crumbs}
        title={title}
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

      <div style={{ marginBottom: 12, display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        {phoneView ? (
          <SelectInput aria-label="BOQ copy" value={variant} onChange={(event) => setVariant(event.target.value)}>
            {COPY_OPTIONS.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
          </SelectInput>
        ) : (
          <>
            <Segmented value={mode} onChange={setMode} options={MODES} />
            <Segmented value={variant} onChange={setVariant} options={COPY_OPTIONS} />
          </>
        )}
      </div>

      {showPrint ? (
        <DocumentPdfPreview pdf={pdf} title="BOQ" />
      ) : (
        <BoqReview boq={boq} variant={variant} />
      )}
      {/* Kept mounted in both modes: it is the source the PDF is captured from. */}
      <div
        className={printError ? 'pdf-preview__fallback' : 'pdf-preview__source'}
        aria-hidden={printError ? undefined : true}
      >
        <BoqDocument key={variant} ref={documentRef} boq={boq} variant={variant} />
      </div>

      <VersionHistory type="boq" id={id} />
    </Page>
  );
}
