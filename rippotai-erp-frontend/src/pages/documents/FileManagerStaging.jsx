import { useState } from 'react';
import { HardDriveUpload, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { Button, EmptyState, SelectInput } from '@/components/inos';
import { requestErrorMessage } from '@/lib/upload-feedback';
import { fileKey } from './file-manager-key';

const labels = {
  staging: 'Staging',
  uploading: 'Uploading',
  queued: 'Queued',
  pending: 'Waiting to queue',
  retry: 'Needs retry',
  manual: 'Manual upload available',
  blocked: 'Blocked',
  uploaded: 'Uploaded',
};
const needsAttention = new Set(['retry', 'manual', 'blocked']);
const statusDetails = {
  retry: 'Transfer failed or stalled. You can queue it again.',
  manual: 'This file can be sent to NAS manually.',
};

export function SelectFiles({ label, checked, mixed, disabled, onChange }) {
  return (
    <input
      type="checkbox"
      aria-label={label}
      checked={checked}
      disabled={disabled}
      ref={(input) => {
        if (input) input.indeterminate = Boolean(mixed);
      }}
      onChange={(event) => onChange(event.target.checked)}
      className="h-4 w-4 shrink-0"
    />
  );
}

export default function FileManagerStaging({ query, search, sync, queue, openProject }) {
  const [filter, setFilter] = useState('all');
  const [selected, setSelected] = useState([]);
  const [operation, setOperation] = useState(null);
  const files = query.currentData?.files ?? [];
  const uploaded = files.filter(({ status }) => status === 'uploaded').length;
  const attention = files.filter(({ status }) => needsAttention.has(status)).length;
  const pending = files.length - uploaded - attention;
  const term = search.trim().toLowerCase();
  const visible = files.filter(
    (file) =>
      (filter === 'all' ||
        (filter === 'uploaded' && file.status === 'uploaded') ||
        (filter === 'attention' && needsAttention.has(file.status)) ||
        (filter === 'pending' && file.status !== 'uploaded' && !needsAttention.has(file.status))) &&
      [file.name, file.projectName, file.revision].some((value) =>
        value?.toLowerCase().includes(term),
      ),
  );
  const selectable = visible.filter(({ canQueue }) => canQueue);
  const chosen = selectable.filter((file) => selected.includes(fileKey(file)));

  async function runSync() {
    setOperation('sync');
    try {
      const { eligible, uploaded, pending, queued } = await sync();
      toast.success(
        `Sync checked ${eligible} eligible files. ${uploaded} uploaded, ${pending} pending, ${queued} newly queued.`,
      );
      await query.refetch();
    } catch (error) {
      toast.error(
        requestErrorMessage(error, 'Could not scan project files for NAS sync. Try again.'),
      );
    } finally {
      setOperation(null);
    }
  }

  async function uploadSelected(filesToQueue) {
    setOperation('queue');
    try {
      const queued = await queue(filesToQueue);
      setSelected((current) => current.filter((key) => !queued.has(key)));
      await query.refetch();
    } finally {
      setOperation(null);
    }
  }

  if (query.isLoading) return <p role="status">Loading staging queue…</p>;
  if (query.isError)
    return (
      <EmptyState
        title="Could not load the staging queue"
        text={requestErrorMessage(query.error, 'Try loading the queue again.')}
        action={<Button onClick={query.refetch}>Retry</Button>}
      />
    );

  return (
    <div className="space-y-4">
      {!query.currentData?.enabled && <p role="status">NAS archiving is disabled.</p>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="staging-status" className="text-sm font-medium">
            Status
          </label>
          <SelectInput
            id="staging-status"
            value={filter}
            onChange={(event) => {
              setFilter(event.target.value);
              setSelected([]);
            }}
          >
            <option value="all">All files ({files.length})</option>
            <option value="pending">Pending ({pending})</option>
            <option value="attention">Needs attention ({attention})</option>
            <option value="uploaded">Uploaded ({uploaded})</option>
          </SelectInput>
        </div>
        {query.currentData?.canManage && (
          <div className="flex flex-wrap gap-2">
            <Button
              icon={HardDriveUpload}
              disabled={!chosen.length || !!operation}
              loading={operation === 'queue'}
              onClick={() => uploadSelected(chosen)}
            >
              Upload selected{chosen.length > 0 ? ` (${chosen.length})` : ''}
            </Button>
            <Button
              icon={RefreshCw}
              variant="secondary"
              disabled={!!operation}
              loading={operation === 'sync'}
              onClick={runSync}
            >
              Sync
            </Button>
          </div>
        )}
      </div>
      {!visible.length ? (
        <EmptyState title="No files match this view" />
      ) : (
        <div className="overflow-x-auto rounded-[var(--r-lg)] border bg-background">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-muted/40">
              <tr>
                {query.currentData?.canManage && (
                  <th scope="col" className="p-3">
                    <SelectFiles
                      label="Select all eligible files in this view"
                      checked={selectable.length > 0 && chosen.length === selectable.length}
                      mixed={chosen.length > 0 && chosen.length < selectable.length}
                      disabled={!selectable.length || !!operation}
                      onChange={(checked) => setSelected(checked ? selectable.map(fileKey) : [])}
                    />
                  </th>
                )}
                <th scope="col" className="p-3">
                  File
                </th>
                <th scope="col" className="p-3">
                  Project
                </th>
                <th scope="col" className="p-3">
                  Status
                </th>
                <th scope="col" className="p-3">
                  Updated
                </th>
                {query.currentData?.canManage && (
                  <th scope="col" className="p-3">
                    Action
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y">
              {visible.map((file) => {
                const key = fileKey(file);
                const checked = selected.includes(key) && file.canQueue;
                const detail = file.blocked || statusDetails[file.status];
                return (
                  <tr key={key} className={checked ? 'bg-muted' : undefined}>
                    {query.currentData?.canManage && (
                      <td className="p-3">
                        <SelectFiles
                          label={`Select ${file.name} in ${file.projectName}`}
                          checked={checked}
                          disabled={!file.canQueue || !!operation}
                          onChange={(select) =>
                            setSelected((current) =>
                              select ? [...current, key] : current.filter((value) => value !== key),
                            )
                          }
                        />
                      </td>
                    )}
                    <td className="p-3 font-medium">
                      {file.name}
                      {file.revision && (
                        <div className="text-xs text-muted-foreground">{file.revision}</div>
                      )}
                    </td>
                    <td className="p-3">
                      <button
                        type="button"
                        className="hover:underline"
                        onClick={() => openProject(file.projectId)}
                      >
                        {file.projectName}
                      </button>
                    </td>
                    <td className="p-3">
                      {labels[file.status]}
                      {detail && <div className="text-xs text-muted-foreground">{detail}</div>}
                    </td>
                    <td className="whitespace-nowrap p-3">
                      {file.updatedAt ? new Date(file.updatedAt).toLocaleString() : '—'}
                    </td>
                    {query.currentData?.canManage && (
                      <td className="p-3">
                        {file.canQueue && (
                          <Button
                            size="sm"
                            variant="secondary"
                            icon={HardDriveUpload}
                            disabled={!!operation}
                            onClick={() => uploadSelected([file])}
                          >
                            {file.status === 'retry' ? 'Retry' : 'Upload'}
                          </Button>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
