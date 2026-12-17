import { useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { siteVisitPath } from '@/lib/site-visit-path';
import { toast } from 'sonner';
import {
  useGetAllocatedVisitQuery,
  useUpdateAllocatedVisitMutation,
  useCheckInSiteVisitMutation,
} from '@/api/procuerment/site-ops.api';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { DocumentPreview } from '@/components/print-document';
import SiteVisitDocument from '@/components/site-visit/SiteVisitDocument';
import { downloadDeckPdf } from '@/components/business-proposal/proposal-deck/deckPdf';
export default function SiteVisitDetailPage() {
  const { id } = useParams();
  const { currentData: visit, isFetching, error } = useGetAllocatedVisitQuery(id);
  if (isFetching && !visit) return <p className="p-6">Loading visit…</p>;
  if (error || !visit)
    return (
      <p role="alert" className="p-6">
        Unable to load visit.
      </p>
    );
  return <VisitDetail key={id} id={id} visit={visit} />;
}

function VisitDetail({ id, visit }) {
  const [update, { isLoading: saving }] = useUpdateAllocatedVisitMutation();
  const [checkIn, { isLoading: checkingIn }] = useCheckInSiteVisitMutation();
  const [notes, setNotes] = useState(visit.notes || '');
  const [status, setStatus] = useState(visit.status);
  const docRef = useRef(null);
  const [downloading, setDownloading] = useState(false);
  const allocation = visit.visitAssignment;
  const projectId = visit.projectId || visit.project?.id || allocation?.projectId;
  return (
    <div className="mx-auto max-w-3xl space-y-5 p-6">
      <div className="flex items-center justify-between gap-3">
        <Link className="underline" to={siteVisitPath(projectId)}>
          Back to Visit Assignments
        </Link>
        <Button
          type="button"
          disabled={downloading}
          onClick={async () => {
            setDownloading(true);
            try {
              const name = String(visit.project?.name || 'Site').replace(/[^\w-]+/g, '-');
              await downloadDeckPdf(
                docRef.current,
                `Site-Visit_${name}_${visit.actualVisitAt ? String(visit.actualVisitAt).slice(0, 10) : visit.scheduledDate}.pdf`,
                { title: 'Site Visit' },
              );
            } catch (e) {
              console.error(e);
              toast.error("Couldn't create the PDF. Try again.");
            } finally {
              setDownloading(false);
            }
          }}
        >
          {downloading ? 'Preparing PDF…' : 'Download PDF'}
        </Button>
      </div>
      <h1 className="text-2xl font-semibold">
        {allocation?.stageName || visit.purpose || 'Site Visit'}
      </h1>
      <p>
        {visit.project?.name} · {visit.visitorName} · {visit.scheduledDate}
      </p>
      <div className="rounded border p-4">
        <p>{allocation?.checksPurpose}</p>
        <p className="text-sm text-muted-foreground">{allocation?.visitType}</p>
        <p>
          Actual visit:{' '}
          {visit.actualVisitAt
            ? new Date(visit.actualVisitAt).toLocaleString()
            : 'Awaiting Attendance'}
        </p>
      </div>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await update({ id, notes, status }).unwrap();
            toast.success('Visit updated');
          } catch (e) {
            toast.error(e?.data?.message || 'Unable to update visit');
          }
        }}
      >
        <label className="block">
          Status
          <select
            className="ml-3 rounded border p-2"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            {['SCHEDULED', 'COMPLETED', 'MISSED', 'CANCELLED'].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label className="block">
          Findings / Notes
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>
        <Button type="submit" disabled={saving}>
          Save Findings
        </Button>
      </form>
      {visit.status === 'SCHEDULED' && (
        <Button
          disabled={checkingIn}
          onClick={async () => {
            try {
              await checkIn(id).unwrap();
              toast.success('Visit checked in');
            } catch (e) {
              toast.error(e?.data?.message || 'Unable to check in');
            }
          }}
        >
          Check in
        </Button>
      )}
      {/* The report the visit exports — SITE VISIT TEMPLATE (US Letter, 3 pages) */}
      <div style={{ marginLeft: 'calc(50% - 50vw + 24px)', width: 'calc(100vw - 48px)' }}>
        <DocumentPreview>
          <SiteVisitDocument ref={docRef} visit={visit} />
        </DocumentPreview>
      </div>
    </div>
  );
}
