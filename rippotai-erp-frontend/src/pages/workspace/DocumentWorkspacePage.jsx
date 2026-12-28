import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ArrowLeft, Check, Download, RotateCcw, Send } from 'lucide-react';

import {
  Page,
  PageHeader,
  Card,
  Button,
  EmptyState,
  Pill,
  StatusPill,
  TextArea,
} from '@/components/inos';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { formatDate, formatDateTime, formatINR } from '@/lib/format';
import {
  WORKSPACE_RESOURCES,
  useGetWorkspaceActivityQuery,
  useGetWorkspaceDocumentQuery,
  useGetWorkspaceRevisionsQuery,
  useLazyDownloadWorkspaceExcelQuery,
  useRunWorkspaceStepMutation,
} from '@/api/workspace/document-workspace.api';

// Mirrors the backend workflow (document-workspace.config.ts). The server is the
// authority: these rules only decide which buttons to show.
const DOC_META = {
  'purchase-order': {
    label: 'Purchase order',
    number: 'po_number',
    total: 'total_amount',
    steps: {
      submit: { from: ['DRAFT'], label: 'Submit for approval', icon: Send },
      approve: { from: ['PENDING_APPROVAL'], label: 'Approve', icon: Check },
      return: { from: ['PENDING_APPROVAL'], label: 'Send back to draft', icon: RotateCcw },
    },
    columns: [
      { header: '#', field: 'line_number', numeric: true },
      { header: 'Description', field: 'description' },
      { header: 'Unit', field: 'unit' },
      { header: 'Quantity', field: 'ordered_quantity', numeric: true },
      { header: 'Rate', field: 'rate', money: true },
      { header: 'Amount', field: 'amount', money: true },
    ],
  },
  'work-order': {
    label: 'Work order',
    number: 'wo_id',
    total: 'total_amount',
    steps: {
      submit: { from: ['DRAFT'], label: 'Submit for approval', icon: Send },
      approve: { from: ['PENDING_APPROVAL'], label: 'Approve', icon: Check },
      return: { from: ['PENDING_APPROVAL'], label: 'Send back to draft', icon: RotateCcw },
    },
    columns: [
      { header: '#', field: 'sort_order', numeric: true },
      { header: 'Description', field: 'description' },
      { header: 'Quantity', field: 'quantity', numeric: true },
      { header: 'Rate', field: 'rate', money: true },
      { header: 'Amount', field: 'amount', money: true },
    ],
  },
  'delivery-challan': {
    label: 'Delivery challan',
    number: 'challan_number',
    total: null,
    hasApprovals: false,
    steps: {
      submit: { from: ['DRAFT'], label: 'Dispatch', icon: Send },
    },
    columns: [
      { header: '#', field: 'line_number', numeric: true },
      { header: 'Description', field: 'description' },
      { header: 'Quantity', field: 'quantity', numeric: true },
      { header: 'Accepted', field: 'accepted_quantity', numeric: true },
      { header: 'Rejected', field: 'rejected_quantity', numeric: true },
    ],
  },
  quotation: {
    label: 'Quotation',
    number: 'quotation_number',
    total: 'total_amount',
    steps: {
      submit: { from: ['DRAFT'], label: 'Submit for approval', icon: Send },
      approve: { from: ['SUBMITTED'], label: 'Approve', icon: Check },
      return: { from: ['SUBMITTED'], label: 'Send back to draft', icon: RotateCcw },
    },
    columns: [
      { header: '#', field: 'sort_order', numeric: true },
      { header: 'Category', field: 'category_name' },
      { header: 'Item', field: 'item_name' },
      { header: 'Unit', field: 'unit' },
      { header: 'Quantity', field: 'quantity', numeric: true },
      { header: 'Rate', field: 'rate', money: true },
      { header: 'Amount', field: 'amount', money: true },
    ],
  },
};

const PAST_TENSE = { submit: 'submitted', approve: 'approved', return: 'sent back' };

const ACTION_TITLE = {
  submit: 'Submit for approval',
  approve: 'Approve document',
  return: 'Send back for revision',
};

const errorMessage = (error) => {
  const message = error?.data?.message ?? error?.message;
  if (Array.isArray(message)) return message.join(', ');
  return message || 'Something went wrong. Please try again.';
};

const cellText = (value, column) => {
  if (value === null || value === undefined || value === '') return '—';
  if (column.money) return formatINR(Number(value));
  return String(value);
};

function Section({ title, children }) {
  return (
    <Card title={title}>
      {children}
    </Card>
  );
}

export default function DocumentWorkspacePage() {
  const { docType, id } = useParams();
  const navigate = useNavigate();
  const meta = DOC_META[docType];

  const { data: doc, isLoading, isError, error } = useGetWorkspaceDocumentQuery(
    { docType, id },
    { skip: !meta },
  );
  const { data: activity = [] } = useGetWorkspaceActivityQuery(
    { docType, id },
    { skip: !meta },
  );
  const { data: revisions = [] } = useGetWorkspaceRevisionsQuery(
    { docType, id },
    { skip: !meta },
  );
  const [runStep, { isLoading: working }] = useRunWorkspaceStepMutation();
  const [fetchExcel, { isFetching: exporting }] = useLazyDownloadWorkspaceExcelQuery();

  const [pending, setPending] = useState(null); // { action }
  const [note, setNote] = useState('');

  if (!meta || !WORKSPACE_RESOURCES[docType]) {
    return (
      <Page>
        <EmptyState title="Unknown document" text="This document type has no workspace." />
      </Page>
    );
  }

  const availableActions = doc
    ? Object.entries(meta.steps).filter(([, step]) => step.from.includes(doc.status))
    : [];

  const confirm = async () => {
    if (!pending) return;
    try {
      await runStep({ docType, id, action: pending.action, note: note.trim() || undefined }).unwrap();
      toast.success(`${meta.label} ${PAST_TENSE[pending.action]}`);
      setPending(null);
      setNote('');
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const downloadExcel = async () => {
    try {
      const blob = await fetchExcel({ docType, id }, true).unwrap();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${docType}-${id}.xlsx`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const title = doc ? doc[meta.number] || meta.label : meta.label;

  return (
    <Page>
      <PageHeader
        eyebrow={meta.label}
        title={title}
        actions={
          <>
            <Button variant="ghost" icon={ArrowLeft} onClick={() => navigate(-1)}>
              Back
            </Button>
            <Button variant="secondary" icon={Download} loading={exporting} onClick={downloadExcel} disabled={!doc}>
              Export Excel
            </Button>
            {availableActions.map(([action, step]) => (
              <Button
                key={action}
                variant={action === 'approve' ? 'primary' : 'secondary'}
                icon={step.icon}
                onClick={() => setPending({ action })}
                disabled={working}
              >
                {step.label}
              </Button>
            ))}
          </>
        }
      />

      {isLoading && <EmptyState title="Loading…" text="Fetching the document." />}
      {isError && (
        <EmptyState title="Could not open this document" text={errorMessage(error)} />
      )}

      {doc && (
        <>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center', marginBottom: 16 }}>
            <StatusPill status={doc.status} size="sm" />
            {meta.total && (
              <Pill tone="mute">Total {formatINR(Number(doc[meta.total] ?? 0))}</Pill>
            )}
            {doc.approved_at && (
              <Pill tone="ok">Approved {formatDate(doc.approved_at)}</Pill>
            )}
          </div>

          <Section title="Line items">
            {doc.items?.length ? (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr>
                      {meta.columns.map((column) => (
                        <th
                          key={column.field}
                          style={{ textAlign: column.numeric || column.money ? 'right' : 'left', padding: '8px 10px', borderBottom: '1px solid var(--border, #e5e7eb)' }}
                        >
                          {column.header}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {doc.items.map((item, index) => (
                      <tr key={item.id ?? index}>
                        {meta.columns.map((column) => (
                          <td
                            key={column.field}
                            style={{ textAlign: column.numeric || column.money ? 'right' : 'left', padding: '8px 10px', borderBottom: '1px solid var(--border, #eef0f3)' }}
                          >
                            {cellText(item[column.field], column)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState title="No line items" text="Add line items before submitting." />
            )}
          </Section>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16, marginTop: 16 }}>
            {meta.hasApprovals !== false && (
            <Section title="Approval history">
              {revisions.length ? (
                <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                  {revisions.map((rev) => (
                    <li key={rev.id} style={{ padding: '8px 0', borderBottom: '1px solid var(--border, #eef0f3)' }}>
                      Revision {rev.revision_no} · {rev.status} · {formatDateTime(rev.created_at)}
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState title="Not approved yet" text="Approved revisions appear here as snapshots." />
              )}
            </Section>
            )}

            <Section title="Activity">
              {activity.length ? (
                <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                  {activity.map((entry) => (
                    <li key={entry.id} style={{ padding: '8px 0', borderBottom: '1px solid var(--border, #eef0f3)' }}>
                      <div>
                        <strong style={{ textTransform: 'capitalize' }}>{entry.action}</strong>
                        {entry.from_status && entry.to_status && (
                          <span> · {entry.from_status} → {entry.to_status}</span>
                        )}
                      </div>
                      {entry.note && <div style={{ opacity: 0.8 }}>{entry.note}</div>}
                      <div style={{ fontSize: 12, opacity: 0.6 }}>{formatDateTime(entry.created_at)}</div>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState title="No activity yet" text="Workflow steps are recorded here." />
              )}
            </Section>
          </div>
        </>
      )}

      <Dialog open={!!pending} onOpenChange={(open) => { if (!open) { setPending(null); setNote(''); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{pending ? ACTION_TITLE[pending.action] : ''}</DialogTitle>
            <DialogDescription>
              {meta.label} {doc?.[meta.number]} · this step is recorded in the activity log.
            </DialogDescription>
          </DialogHeader>
          <TextArea
            rows={3}
            placeholder="Note (optional)"
            value={note}
            maxLength={1000}
            onChange={(event) => setNote(event.target.value)}
          />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setPending(null)}>Cancel</Button>
            <Button variant="primary" loading={working} onClick={confirm}>Confirm</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Page>
  );
}
