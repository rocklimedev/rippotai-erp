import { formatRevision } from '@/lib/format-revision';
import { useState } from 'react';
import { FileText, HardDriveUpload, Plus, RefreshCw, Search } from 'lucide-react';
import { toast } from 'sonner';
import { Button, EmptyState, SelectInput } from '@/components/inos';
import { Input } from '@/components/ui/input';
import { requestErrorMessage } from '@/lib/upload-feedback';
import { fileKey } from './file-manager-key';
import { filterStagingFiles, stagingCounts } from './project-file-manager-model';

const labels = {
  staging: 'Staging',
  uploading: 'Uploading',
  queued: 'Queued',
  pending: 'Waiting to queue',
  retry: 'Needs retry',
  blocked: 'Blocked',
  uploaded: 'Uploaded',
};
const statusDetails = {
  retry: 'Transfer failed or stalled. You can queue it again.',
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

export function FileManagerSearch({ value, onChange, staging = false }) {
  return (
    <div className="project-fm-search">
      <Search size={17} aria-hidden="true" />
      <Input type="search" aria-label={staging ? 'Search staged files and projects' : 'Search this folder'} placeholder={staging ? 'Search staged files and projects' : 'Search this folder'} value={value} onChange={(event) => onChange(event.target.value)} />
    </div>
  );
}

export default function FileManagerStaging({ query, search, setSearch, projects = [], sync, queue, openProject, addFiles }) {
  const [filter, setFilter] = useState('all');
  const [projectFilter, setProjectFilter] = useState('');
  const [selected, setSelected] = useState([]);
  const [operation, setOperation] = useState(null);
  const files = query.currentData?.files ?? [];
  const choices = new Map(projects.map(({ id, name }) => [String(id), name]));
  for (const file of files) if (file.projectId && !choices.has(String(file.projectId))) choices.set(String(file.projectId), file.projectName);
  const counts = stagingCounts(filterStagingFiles(files, projectFilter, 'all', ''));
  const visible = filterStagingFiles(files, projectFilter, filter, search);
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
        title="Could Not Load the Staging Queue"
        text={requestErrorMessage(query.error, 'Try loading the queue again.')}
        action={<Button onClick={query.refetch}>Retry</Button>}
      />
    );

  return (
    <div className="project-fm-staging">
      <div className="project-fm-toolbar">
        <FileManagerSearch value={search} onChange={(value) => { setSearch(value); setSelected([]); }} staging />
        <SelectInput aria-label="Project" value={projectFilter} onChange={(event) => { setProjectFilter(event.target.value); setSelected([]); }}>
          <option value="">All projects</option>
          {[...choices.entries()].sort((a, b) => String(a[1]).localeCompare(String(b[1]))).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </SelectInput>
        <SelectInput aria-label="Status" id="staging-status" value={filter} onChange={(event) => { setFilter(event.target.value); setSelected([]); }}>
          <option value="all">All files ({counts.all})</option>
          <option value="pending">Pending ({counts.pending})</option>
          <option value="attention">Needs attention ({counts.attention})</option>
          <option value="uploaded">Uploaded ({counts.uploaded})</option>
        </SelectInput>
        {addFiles && <Button icon={Plus} disabled={!!operation} onClick={() => addFiles(projectFilter)}>Add files</Button>}
        {query.currentData?.canManage && (
          <>
            <Button
              icon={HardDriveUpload}
              variant="primary"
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
          </>
        )}
      </div>
      {!query.currentData?.enabled && <p role="status" className="project-fm-notice">NAS archiving is disabled.</p>}
      {!visible.length ? (
        <div className="project-fm-empty">No files match. Clear the search or choose All projects.</div>
      ) : (
        <div className="project-fm-table-wrap">
          <table className="project-fm-table">
            <thead>
              <tr>
                {query.currentData?.canManage && (
                  <th scope="col" className="project-fm-check-cell">
                    <SelectFiles
                      label="Select All Eligible Files in This View"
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
            <tbody>
              {visible.map((file) => {
                const key = fileKey(file);
                const checked = selected.includes(key) && file.canQueue;
                const detail = file.blocked || statusDetails[file.status];
                return (
                  <tr key={key} className={checked ? 'is-selected' : undefined}>
                    {query.currentData?.canManage && (
                      <td className="project-fm-check-cell">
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
                    <td>
                      <div className="project-fm-file-name"><FileText size={17} aria-hidden="true" /><div>{file.name}{file.revision != null && file.revision !== '' && <small>{formatRevision(file.revision)}</small>}</div></div>
                    </td>
                    <td className="p-3">
                      <button
                        type="button"
                        className="project-fm-project-link"
                        onClick={() => openProject(file.projectId)}
                      >
                        {file.projectName}
                      </button>
                    </td>
                    <td className="p-3">
                      <span className={file.status === 'uploaded' ? 'project-fm-status-uploaded' : 'project-fm-status-amber'}>{labels[file.status] ?? file.status}</span>
                      {detail && <small>{detail}</small>}
                    </td>
                    <td className="whitespace-nowrap p-3">
                      {file.updatedAt ? new Date(file.updatedAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—'}
                    </td>
                    {query.currentData?.canManage && (
                      <td className="project-fm-actions-cell">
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
      {visible.length > 0 && <p className="project-fm-count">Showing {visible.length} of {files.length} files{chosen.length ? ` · ${chosen.length} selected` : ''}</p>}
    </div>
  );
}
