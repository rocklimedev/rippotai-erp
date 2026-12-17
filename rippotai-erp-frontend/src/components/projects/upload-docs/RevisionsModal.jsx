import { formatRevision } from '@/lib/format-revision';
// Revision history of an uploaded document: every version with its date and a download.
import { ArrowUpRight } from 'lucide-react';
import { Button, StatusPill } from '@/components/inos';
import { Modal } from '@/components/projects/_projects-ui';
import { useGetDocumentVersionsQuery } from '@/api/documents/document.api';
import { asList, formatDay, openDocumentVersion, openRow } from './uploadDocs';
import { designRevisionLabel } from '@/lib/design-revisions';

function RevisionRows({ row, currentId, design }) {
  const { currentData, isLoading, isError, refetch } = useGetDocumentVersionsQuery(row.id);
  if (isLoading)
    return (
      <tr>
        <td colSpan={5}>Loading revisions…</td>
      </tr>
    );
  if (isError)
    return (
      <tr>
        <td colSpan={5}>
          Could not load revisions. <Button onClick={refetch}>Retry</Button>
        </td>
      </tr>
    );
  const versions = asList(currentData);
  const versionKey = (value) => String(value ?? '').toLowerCase();
  const list = versions.map((v) => ({
    ...v,
    current: row.id === currentId && versionKey(v.version) === versionKey(row.version),
  }));
  if (!versions.some((v) => versionKey(v.version) === versionKey(row.version))) {
    list.unshift({
      id: 'current',
      version: row.version,
      status: row.status,
      created_at: row.updatedAt,
      uploadedByName: row.record?.uploadedByName,
      current: row.id === currentId,
    });
  }
  return list.map((v) => {
    const label = design ? designRevisionLabel(v.version, row.revisionOffset) : formatRevision(v.version);
    return (
      <tr key={v.id}>
        <td style={{ fontWeight: 600 }}>
          {label}
          {v.current && (
            <span className="pj-muted" style={{ fontWeight: 400 }}>
              {' '}
              · {design ? 'Latest Revision' : 'Current'}
            </span>
          )}
        </td>
        <td>
          <StatusPill status={v.current ? row.status : v.status} size="sm" />
        </td>
        <td className="muted">{formatDay(v.created_at || v.createdAt)}</td>
        <td className="muted">{v.uploadedByName || v.uploaded_by_name || '—'}</td>
        <td>
          <Button
            variant="ghost"
            size="sm"
            iconRight={ArrowUpRight}
            aria-label={`Open ${label}`}
            onClick={() => (v.id === 'current' ? openRow(row) : openDocumentVersion(row.id, v))}
          >
            Open
          </Button>
        </td>
      </tr>
    );
  });
}

export default function RevisionsModal({ row, onClose, versionTerm = 'Revision' }) {
  return (
    <Modal
      open
      onClose={onClose}
      title={`${row.typeName} · revisions`}
      description={row.projectName}
      width={620}
      testId="revisions-modal"
    >
      <div className="inos-table-wrap">
        <table className="inos-table">
          <thead>
            <tr>
              <th>{versionTerm}</th>
              <th>Status</th>
              <th>Date</th>
              <th>By</th>
              <th style={{ width: 48 }} />
            </tr>
          </thead>
          <tbody>
            {(row.revisionStack || [row]).map((member) => (
              <RevisionRows
                key={member.id}
                row={member}
                currentId={row.id}
                design={!!row.revisionLabel}
              />
            ))}
          </tbody>
        </table>
      </div>
    </Modal>
  );
}
