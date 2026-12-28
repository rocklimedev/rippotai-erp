import { Download, FileText, FolderOpen, HardDriveUpload } from 'lucide-react';
import { Button, EmptyState, Page, PageHeader } from '@/components/inos';
import { formatRevision } from '@/lib/format-revision';
import { requestErrorMessage } from '@/lib/upload-feedback';
import FileManagerStaging, { FileManagerSearch, SelectFiles } from './FileManagerStaging';
import { fileKey } from './file-manager-key';
import { duplicateFolderNames, groupDesignFolders } from './project-file-manager-model';
import './project-file-manager.css';

function FolderGrid({ allEntries, matching, group, onOpen }) {
  const duplicates = duplicateFolderNames(allEntries);
  const groups = group ? groupDesignFolders(matching) : [{ label: null, entries: matching }];
  return groups.map(({ label, entries }) => (
    <section key={label ?? 'folders'} className="project-fm-folder-group">
      {label && <h2>{label}</h2>}
      <ul className="project-fm-grid">
        {entries.map((entry) => (
          <li key={entry.id}>
            <button type="button" className="project-fm-folder" onClick={() => onOpen(entry)}>
              <span className="project-fm-folder-icon" aria-hidden="true" />
              <span className="project-fm-folder-name">{entry.name}</span>
              {duplicates.has(entry.id) && <span className="project-fm-duplicate">Same name</span>}
            </button>
          </li>
        ))}
      </ul>
    </section>
  ));
}

const nasLabels = {
  queued: 'Queued for NAS', staging: 'Staging', uploading: 'Uploading',
  uploaded: 'Uploaded', retry: 'Needs retry',
};

function ProjectFilesTable({ projectFiles, matching, selected, setSelected, selectedFiles, downloadable, archivable,
  downloading, archiving, downloadFiles, archiveFiles }) {
  const busy = !!downloading || !!archiving;
  return (
    <>
      {selectedFiles.length > 0 && (
        <div className="project-fm-selection">
          <span>{selectedFiles.length} selected</span>
          {!!downloadable.length && <Button size="sm" icon={Download} disabled={busy} loading={downloading === 'selected'} onClick={() => downloadFiles(downloadable)}>Download selected ({downloadable.length})</Button>}
          {projectFiles && !!archivable.length && <Button size="sm" icon={HardDriveUpload} disabled={busy} loading={archiving === 'selected'} onClick={() => archiveFiles(archivable)}>Upload selected to NAS ({archivable.length})</Button>}
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => setSelected([])}>Clear selection</Button>
        </div>
      )}
      <div className="project-fm-table-wrap">
        <table className={`project-fm-table${projectFiles ? '' : ' project-fm-table--templates'}`}>
          <thead><tr>
            <th scope="col" className="project-fm-check-cell"><SelectFiles label="Select all files in this view" checked={selectedFiles.length === matching.length} mixed={selectedFiles.length > 0 && selectedFiles.length < matching.length} disabled={busy} onChange={(checked) => setSelected(checked ? matching.map(fileKey) : [])} /></th>
            <th scope="col">{projectFiles ? 'File' : 'Template'}</th>
            {projectFiles && <><th scope="col">Revision / approval</th><th scope="col">NAS status</th></>}
            <th scope="col" className="project-fm-actions-cell">Actions</th>
          </tr></thead>
          <tbody>
            {matching.map((file) => {
              const key = fileKey(file);
              const checked = selected.includes(key);
              return (
                <tr key={key} className={checked ? 'is-selected' : ''}>
                  <td className="project-fm-check-cell"><SelectFiles label={`Select ${file.name}`} checked={checked} disabled={busy} onChange={(value) => setSelected((current) => value ? [...current, key] : current.filter((item) => item !== key))} /></td>
                  <td><div className="project-fm-file-name"><FileText size={17} aria-hidden="true" /><span>{file.name}</span></div></td>
                  {projectFiles && <>
                    <td>{file.revision != null && file.revision !== '' ? formatRevision(file.revision) : '-'}<small>{file.approved ? 'Approved' : 'Unapproved'}</small></td>
                    <td><span className={file.nasStatus === 'retry' ? 'project-fm-status-amber' : undefined}>{nasLabels[file.nasStatus] ?? '-'}</span></td>
                  </>}
                  <td className="project-fm-actions-cell"><div className="project-fm-row-actions">
                    {projectFiles && file.canQueueNas && <Button size="sm" icon={HardDriveUpload} disabled={busy} loading={archiving === key} onClick={() => archiveFiles([file])}>Upload to NAS</Button>}
                    {(!projectFiles || file.canDownload) && <Button size="sm" icon={Download} disabled={busy} loading={downloading === key} onClick={() => downloadFiles([file])}>Download</Button>}
                  </div></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

export default function ProjectFileManagerView({ projectFiles = true, showStaging, openStaging, open, project, folder, subfolder, type, projectRoot,
  projects, library, staging, syncStaging, queueFiles, canAddFiles, addFiles, search, setSearch, entries, matching, openEntry, fileActions, uploadControl }) {
  const title = projectFiles ? 'File Manager' : 'Templates';
  const crumbs = [
    { label: projectFiles ? 'All projects' : 'Templates', action: () => open(undefined, undefined, undefined, null) },
    ...(project ? [{ label: project.name, action: () => open() }] : []),
    ...(folder ? [{ label: folder.name, action: () => open(folder.id) }] : []),
    ...(subfolder ? [{ label: subfolder.name, action: () => open(folder.id, subfolder.id) }] : []),
    ...(type ? [{ label: type.name }] : []),
  ];

  return (
    <Page className={`project-fm${projectFiles ? '' : ' project-fm--templates'}`}>
      <PageHeader title={title} />
      {projectFiles && <nav className="project-fm-tabs" aria-label="File Manager views">
        <button type="button" aria-current={!showStaging ? 'page' : undefined} onClick={() => showStaging && open(undefined, undefined, undefined, null)}>Project files</button>
        <button type="button" aria-current={showStaging ? 'page' : undefined} onClick={() => !showStaging && openStaging()}>Staging</button>
      </nav>}
      {showStaging ? (
        <FileManagerStaging query={staging} search={search} setSearch={setSearch} projects={projects.currentData ?? []} sync={syncStaging} queue={queueFiles} openProject={(id) => open(undefined, undefined, undefined, id)} addFiles={canAddFiles ? addFiles : undefined} />
      ) : (
        <>
          <div className="project-fm-toolbar">
            <FileManagerSearch value={search} onChange={setSearch} />
            {uploadControl}
          </div>
          <nav className="project-fm-crumbs" aria-label="Folder breadcrumb">
            {crumbs.map((crumb, index) => (
              <span key={index}>
                {index > 0 && <span className="project-fm-crumb-separator" aria-hidden="true">/</span>}
                {index === crumbs.length - 1 ? <span aria-current="page">{crumb.label}</span> : <button type="button" onClick={crumb.action}>{crumb.label}</button>}
              </span>
            ))}
          </nav>
          {library.isLoading || (project && !library.currentData && library.isFetching) ? (
            <div role="status" className="project-fm-empty">Loading…</div>
          ) : library.isError ? (
            <EmptyState icon={FolderOpen} title={`Could not load ${title}`} text={requestErrorMessage(library.error, 'Try loading this folder again.')} action={<Button onClick={library.refetch}>Retry</Button>} />
          ) : !matching.length ? (
            <div className="project-fm-empty">{search.trim() ? 'No matches in this folder. Try a different search.' : type ? (projectFiles ? 'No project files' : 'No templates uploaded') : projectRoot ? 'No projects available' : 'No document types available'}</div>
          ) : type ? (
            <ProjectFilesTable projectFiles={projectFiles} matching={matching} {...fileActions} />
          ) : (
            <FolderGrid allEntries={entries} matching={matching} group={folder?.id === 'Design' && !subfolder} onOpen={openEntry} />
          )}
        </>
      )}
    </Page>
  );
}
