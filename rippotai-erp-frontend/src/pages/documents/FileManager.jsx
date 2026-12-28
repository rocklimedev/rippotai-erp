import { useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/inos';
import { useAuth } from '@/context/AuthContext';
import { saveBlob } from '@/components/projects/upload-docs/uploadDocs';
import { baseApi } from '@/store/baseApi';
import { requestErrorMessage, uploadSizeWarning } from '@/lib/upload-feedback';
import { canOpenFrontendRoute } from '@/lib/frontend-route-access';
import ProjectFileManagerView from './ProjectFileManagerView';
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

export default function FileManager({ projectFiles = false }) {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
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

  function openEntry(entry) {
    if (projectRoot) open(undefined, undefined, undefined, entry.id);
    else if (!folder) open(entry.id);
    else if (subfolders.includes(entry)) open(folder.id, entry.id);
    else open(folder.id, subfolder?.id, entry.id);
  }

  function addFiles(projectId) {
    const query = new URLSearchParams();
    if (projectId) query.set('projectId', projectId);
    navigate(`/projects/documents/upload${query.size ? `?${query}` : ''}`);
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
    <ProjectFileManagerView
      projectFiles={projectFiles}
      showStaging={showStaging}
      openStaging={openStaging}
      open={open}
      project={project}
      folder={folder}
      subfolder={subfolder}
      type={type}
      projectRoot={projectRoot}
      projects={projects}
      library={library}
      staging={staging}
      syncStaging={() => syncStaging().unwrap()}
      queueFiles={queueFiles}
      canAddFiles={Boolean(user?.permissions?.includes('documents:create') && canOpenFrontendRoute(user, '/projects/documents/upload'))}
      addFiles={addFiles}
      search={search}
      setSearch={setSearch}
      entries={entries}
      matching={matching}
      openEntry={openEntry}
      fileActions={{ selected, setSelected, selectedFiles, downloadable, archivable, downloading, archiving, downloadFiles, archiveFiles }}
      uploadControl={canUpload && type && (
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
    />
  );
}
