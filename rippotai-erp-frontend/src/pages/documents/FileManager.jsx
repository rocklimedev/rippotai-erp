import { formatRevision } from '@/lib/format-revision';
import { useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Clock3,
  CloudAlert,
  CloudCheck,
  CloudUpload,
  Download,
  FileText,
  FolderOpen,
  HardDriveUpload,
  Search,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button, EmptyState } from '@/components/inos';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/context/AuthContext';
import { saveBlob } from '@/components/projects/upload-docs/uploadDocs';
import { baseApi } from '@/store/baseApi';
import { requestErrorMessage, uploadSizeWarning } from '@/lib/upload-feedback';
import FileManagerStaging, { SelectFiles } from './FileManagerStaging';
import { fileKey } from './file-manager-key';

const templatesApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getSharedTemplates: builder.query({
      query: () => '/project-templates',
    }),
    getFileManagerProjects: builder.query({
      query: () => '/project-files',
      providesTags: ['Projects'],
    }),
    getProjectFiles: builder.query({
      query: (projectId) => `/project-files/${projectId}`,
    }),
    getProjectFileStaging: builder.query({
      query: () => '/project-files/staging',
    }),
    syncProjectFileStaging: builder.mutation({
      query: () => ({ url: '/project-files/staging/sync', method: 'POST' }),
    }),
    archiveBuildFile: builder.mutation({
      query: ({ projectId, kind, id }) => ({
        url: `/project-files/${projectId}/${kind}/${id}/archive`,
        method: 'POST',
      }),
    }),
    uploadSharedTemplate: builder.mutation({
      query: ({ typeId, file }) => {
        const body = new FormData();
        body.append('file', file);
        return { url: `/project-templates/types/${typeId}/files`, method: 'POST', body };
      },
    }),
  }),
});

const folders = ['Design', 'Build'].map((name) => ({ id: name, name }));
const designSubfolders = [
  { id: 'pre-design', name: 'Pre Design' },
  { id: 'drawings', name: 'Drawings' },
];

const nasStates = {
  queued: [Clock3, 'Queued for NAS'],
  staging: [HardDriveUpload, 'Staging for NAS'],
  uploading: [CloudUpload, 'Uploading to NAS'],
  uploaded: [CloudCheck, 'Uploaded to NAS'],
  retry: [CloudAlert, 'NAS upload will retry'],
};

function NasStatus({ status }) {
  const state = nasStates[status];
  if (!state) return null;
  const [Icon, label] = state;
  return (
    <span role="img" aria-label={label} title={label}>
      <Icon
        className={`h-4 w-4 ${status === 'uploading' ? 'motion-safe:animate-pulse' : ''}`}
        aria-hidden="true"
      />
    </span>
  );
}

export default function FileManager({ projectFiles = false }) {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [downloading, setDownloading] = useState(null);
  const [archiving, setArchiving] = useState(null);
  const [selected, setSelected] = useState([]);
  const picker = useRef(null);
  const showStaging = projectFiles && params.get('view') === 'staging';
  const { user } = useAuth();
  const roleName =
    user?.roleName ?? (typeof user?.role === 'string' ? user.role : user?.role?.name);
  const canUpload = !projectFiles && roleName?.toUpperCase() === 'SUPERADMIN';
  const collectionName = projectFiles ? 'File Manager' : 'Templates';
  const projects = templatesApi.useGetFileManagerProjectsQuery(undefined, { skip: !projectFiles });
  const project = showStaging
    ? undefined
    : projects.currentData?.find(({ id }) => id === params.get('projectId'));
  const templates = templatesApi.useGetSharedTemplatesQuery(undefined, {
    skip: projectFiles,
    refetchOnMountOrArgChange: true,
  });
  const documents = templatesApi.useGetProjectFilesQuery(project?.id, {
    skip: !project,
    pollingInterval: params.has('type') ? 5000 : 0,
    refetchOnMountOrArgChange: true,
  });
  const library = projectFiles ? (project ? documents : projects) : templates;
  const [uploadTemplate, uploadState] = templatesApi.useUploadSharedTemplateMutation();
  const [archiveBuildFile] = templatesApi.useArchiveBuildFileMutation();
  const [syncStaging] = templatesApi.useSyncProjectFileStagingMutation();
  const staging = templatesApi.useGetProjectFileStagingQuery(undefined, {
    skip: !showStaging,
    pollingInterval: 15000,
    refetchOnMountOrArgChange: true,
  });

  const projectRoot = projectFiles && !project;
  const folder = projectRoot ? undefined : folders.find(({ id }) => id === params.get('folder'));
  const types = (projectRoot ? [] : (library.currentData ?? [])).filter(
    (type) => type.folder === folder?.id,
  );
  const selectedType = types.find(({ id }) => id === params.get('type'));
  const subfolders = folder?.id === 'Design' ? designSubfolders : [];
  const subfolder = subfolders.find(
    ({ id }) => id === (params.get('subfolder') ?? selectedType?.subfolder),
  );
  const type = selectedType?.subfolder === subfolder?.id ? selectedType : undefined;
  let entries = projectRoot ? (projects.currentData ?? []) : folders;
  if (type) {
    entries = type.files;
  } else if (subfolder) {
    entries = types.filter((item) => item.subfolder === subfolder.id);
  } else if (folder) {
    const folderEntries = new Map();
    for (const item of types) {
      const group = subfolders.find(({ id }) => id === item.subfolder);
      folderEntries.set(group?.id ?? item.id, group ?? item);
    }
    for (const group of subfolders) folderEntries.set(group.id, group);
    entries = [...folderEntries.values()];
  }
  const matching = entries.filter(({ name, revision }) =>
    [name, revision].filter(Boolean).join(' ').toLowerCase().includes(search.trim().toLowerCase()),
  );
  const selectedFiles = type ? matching.filter((file) => selected.includes(fileKey(file))) : [];
  const downloadable = selectedFiles.filter((file) => !projectFiles || file.canDownload);
  const archivable = selectedFiles.filter(({ canQueueNas }) => canQueueNas);

  function open(nextFolder, nextSubfolder, nextType, nextProject = project?.id) {
    const next = new URLSearchParams(params);
    for (const key of ['projectid', 'projectId', 'folder', 'source', 'subfolder', 'type', 'view'])
      next.delete(key);
    if (nextProject) next.set('projectId', nextProject);
    if (nextFolder) next.set('folder', nextFolder);
    if (nextSubfolder) next.set('subfolder', nextSubfolder);
    if (nextType) next.set('type', nextType);
    setSearch('');
    setSelected([]);
    setParams(next);
  }

  function openStaging() {
    setSearch('');
    setSelected([]);
    setParams({ view: 'staging' });
  }

  async function upload(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!type || !file) return;
    const warning = uploadSizeWarning(file);
    if (warning) return toast.warning(warning);
    try {
      await uploadTemplate({ typeId: type.id, file }).unwrap();
      toast.success('Template uploaded');
      library.refetch();
    } catch (error) {
      toast.error(
        requestErrorMessage(error, 'Could not upload the template. Try again.', { upload: true }),
      );
    }
  }

  async function downloadFiles(files) {
    setDownloading(files.length === 1 ? fileKey(files[0]) : 'selected');
    let failed = 0;
    let firstError;
    try {
      for (const file of files) {
        const url = projectFiles
          ? `/project-files/${project.id}/${file.kind}/${file.id}/download`
          : `/project-templates/files/${file.id}/download`;
        try {
          await saveBlob(url, file.name);
        } catch (error) {
          failed++;
          firstError ??= `${file.name}. ${requestErrorMessage(error, 'Could not download the file.')}`;
        }
      }
      if (failed) toast.error(`${failed} of ${files.length} downloads failed. ${firstError}`);
    } finally {
      setDownloading(null);
    }
  }

  async function queueFiles(files) {
    const queued = new Set();
    let firstError;
    for (const file of files) {
      try {
        await archiveBuildFile({
          projectId: file.projectId ?? project.id,
          kind: file.kind,
          id: file.id,
        }).unwrap();
        queued.add(fileKey(file));
      } catch (error) {
        firstError ??= `${file.name}. ${requestErrorMessage(error, 'Could not queue this file for NAS.')}`;
      }
    }
    if (queued.size)
      toast.success(`${queued.size} ${queued.size === 1 ? 'file' : 'files'} queued for NAS`);
    if (firstError)
      toast.error(
        `${files.length - queued.size} of ${files.length} files could not be queued. ${firstError}`,
      );
    return queued;
  }

  async function archiveFiles(files) {
    setArchiving(files.length === 1 ? fileKey(files[0]) : 'selected');
    try {
      const queued = await queueFiles(files);
      setSelected((current) => current.filter((key) => !queued.has(key)));
      await documents.refetch();
    } finally {
      setArchiving(null);
    }
  }

  return (
    <section className="flex min-h-[560px] flex-col rounded-[var(--r-lg)] border border-[var(--line)] bg-[var(--surface-2)]">
      <header className="space-y-3 border-b bg-background px-5 py-4">
        {projectFiles && projectRoot && (
          <nav aria-label="File Manager Views" className="flex gap-2">
            <Button
              variant={showStaging ? 'ghost' : 'secondary'}
              aria-current={!showStaging ? 'page' : undefined}
              icon={FolderOpen}
              onClick={() => open(undefined, undefined, undefined, null)}
            >
              Projects
            </Button>
            <Button
              variant={showStaging ? 'secondary' : 'ghost'}
              aria-current={showStaging ? 'page' : undefined}
              icon={HardDriveUpload}
              onClick={openStaging}
            >
              Staging
            </Button>
          </nav>
        )}
        <nav aria-label="Folder Breadcrumb" className="flex flex-wrap items-center gap-2 text-sm">
          <button
            type="button"
            className="font-semibold hover:underline"
            onClick={() => open(undefined, undefined, undefined, null)}
          >
            {collectionName}
          </button>
          {project && (
            <>
              <span aria-hidden="true">/</span>
              <button
                type="button"
                className="font-semibold hover:underline"
                onClick={() => open()}
              >
                {project.name}
              </button>
            </>
          )}
          {folder && (
            <>
              <span aria-hidden="true">/</span>
              <button
                type="button"
                className="font-semibold hover:underline"
                onClick={() => open(folder.id)}
              >
                {folder.name}
              </button>
            </>
          )}
          {subfolder && (
            <>
              <span aria-hidden="true">/</span>
              <button
                type="button"
                className="font-semibold hover:underline"
                onClick={() => open(folder.id, subfolder.id)}
              >
                {subfolder.name}
              </button>
            </>
          )}
          {type && (
            <>
              <span aria-hidden="true">/</span>
              <span aria-current="page">{type.name}</span>
            </>
          )}
        </nav>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-40 flex-1">
            <Search
              className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              aria-label={showStaging ? 'Search Staging' : 'Search This Folder'}
              placeholder={showStaging ? 'Search Files and projects…' : 'Search This folder…'}
              className="pl-9"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          {canUpload && type && (
            <>
              <input ref={picker} type="file" hidden onChange={upload} />
              <Button
                icon={Upload}
                disabled={uploadState.isLoading}
                loading={uploadState.isLoading}
                onClick={() => picker.current?.click()}
              >
                Upload Template
              </Button>
            </>
          )}
        </div>
      </header>

      <div className="p-5">
        <h1 className="mb-4 text-lg font-semibold">
          {showStaging
            ? 'Staging'
            : (type?.name ?? subfolder?.name ?? folder?.name ?? project?.name ?? collectionName)}
        </h1>
        {showStaging ? (
          <FileManagerStaging
            query={staging}
            search={search}
            sync={() => syncStaging().unwrap()}
            queue={queueFiles}
            openProject={(id) => open(undefined, undefined, undefined, id)}
          />
        ) : library.isLoading || (project && !library.currentData && library.isFetching) ? (
          <p role="status">Loading…</p>
        ) : library.isError ? (
          <EmptyState
            icon={FolderOpen}
            title={`Could not load ${collectionName}`}
            text={requestErrorMessage(library.error, 'Try loading this folder again.')}
            action={<Button onClick={library.refetch}>Retry</Button>}
          />
        ) : !matching.length ? (
          <EmptyState
            icon={FolderOpen}
            title={
              search.trim()
                ? 'No Matches'
                : type
                  ? projectFiles
                    ? 'No project files'
                    : 'No templates uploaded'
                  : projectRoot
                    ? 'No projects available'
                    : 'No document types available'
            }
          />
        ) : type ? (
          <>
            <div className="mb-3 flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 text-sm">
                <SelectFiles
                  label="Select All Files in This View"
                  checked={selectedFiles.length === matching.length}
                  mixed={selectedFiles.length > 0 && selectedFiles.length < matching.length}
                  disabled={!!downloading || !!archiving}
                  onChange={(checked) => setSelected(checked ? matching.map(fileKey) : [])}
                />
                {selectedFiles.length ? `${selectedFiles.length} selected` : 'Select All'}
              </label>
              {!!downloadable.length && (
                <Button
                  size="sm"
                  variant="secondary"
                  icon={Download}
                  disabled={!!downloading || !!archiving}
                  loading={downloading === 'selected'}
                  onClick={() => downloadFiles(downloadable)}
                >
                  Download Selected ({downloadable.length})
                </Button>
              )}
              {!!archivable.length && (
                <Button
                  size="sm"
                  variant="secondary"
                  icon={HardDriveUpload}
                  disabled={!!archiving || !!downloading}
                  loading={archiving === 'selected'}
                  onClick={() => archiveFiles(archivable)}
                >
                  Upload Selected to NAS ({archivable.length})
                </Button>
              )}
            </div>
            <ul className="divide-y rounded-[var(--r-lg)] border bg-background">
              {matching.map((file) => (
                <li
                  key={fileKey(file)}
                  className={`flex flex-wrap items-center gap-3 px-4 py-3 ${selected.includes(fileKey(file)) ? 'bg-muted' : ''}`}
                >
                  <SelectFiles
                    label={`Select ${file.name}`}
                    checked={selected.includes(fileKey(file))}
                    disabled={!!downloading || !!archiving}
                    onChange={(checked) =>
                      setSelected((current) =>
                        checked
                          ? [...current, fileKey(file)]
                          : current.filter((key) => key !== fileKey(file)),
                      )
                    }
                  />
                  <FileText className="h-5 w-5 shrink-0 text-[var(--brand)]" aria-hidden="true" />
                  <div className="min-w-0 flex-1 break-words text-sm">
                    <div>{file.name}</div>
                    {file.revision && (
                      <div className="text-xs text-muted-foreground">
                        {formatRevision(file.revision)}
                        {' · '}
                        {file.approved ? 'Approved' : 'Unapproved'}
                      </div>
                    )}
                  </div>
                  <NasStatus status={file.nasStatus} />
                  {file.canQueueNas && (
                    <Button
                      icon={HardDriveUpload}
                      disabled={!!archiving || !!downloading}
                      loading={archiving === fileKey(file)}
                      onClick={() => archiveFiles([file])}
                    >
                      Upload to NAS
                    </Button>
                  )}
                  {(!projectFiles || file.canDownload) && (
                    <Button
                      icon={Download}
                      disabled={!!downloading || !!archiving}
                      loading={downloading === fileKey(file)}
                      onClick={() => downloadFiles([file])}
                    >
                      Download
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </>
        ) : (
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
            {matching.map((entry) => (
              <li key={entry.id}>
                <button
                  type="button"
                  className="flex w-full items-center gap-3 rounded-[var(--r-lg)] border bg-background px-4 py-4 text-left hover:bg-muted"
                  onClick={() => {
                    if (projectRoot) open(undefined, undefined, undefined, entry.id);
                    else if (!folder) open(entry.id);
                    else if (subfolders.includes(entry)) open(folder.id, entry.id);
                    else open(folder.id, subfolder?.id, entry.id);
                  }}
                >
                  <FolderOpen className="h-6 w-6 shrink-0 text-[var(--brand)]" aria-hidden="true" />
                  <span className="min-w-0 break-words text-sm font-semibold">{entry.name}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
