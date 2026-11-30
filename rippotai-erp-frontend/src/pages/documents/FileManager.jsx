import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Download, FileText, FolderOpen, RefreshCw, Search } from 'lucide-react';
import { toast } from 'sonner';
import { Button, EmptyState } from '@/components/inos';
import { Input } from '@/components/ui/input';
import { saveBlob } from '@/components/projects/upload-docs/uploadDocs';
import { baseApi } from '@/store/baseApi';

const templatesApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getTemplateProjects: builder.query({
      query: () => '/project-templates',
    }),
    getTemplateProjectFiles: builder.query({
      query: (projectId) => `/project-templates/${encodeURIComponent(projectId)}/files`,
    }),
  }),
});

export default function ProjectTemplates() {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [downloading, setDownloading] = useState(null);
  const projectId = params.get('projectid');
  const folder = params.get('folder');
  const projects = templatesApi.useGetTemplateProjectsQuery(undefined, { refetchOnMountOrArgChange: true });
  const files = templatesApi.useGetTemplateProjectFilesQuery(projectId, {
    skip: !projectId,
    refetchOnMountOrArgChange: true,
  });
  const project = projects.currentData?.find(({ id }) => id === projectId);
  const result = projectId ? files : projects;
  const areas = ['Design', 'Build'];
  const inFolder = areas.includes(folder);
  const entries = !projectId
    ? (projects.currentData ?? [])
    : inFolder
      ? (files.currentData ?? []).filter((file) => file.folder === folder)
      : areas.map((name) => ({ id: name, name }));
  const matching = entries.filter(({ name }) => name.toLowerCase().includes(search.trim().toLowerCase()));

  const open = (id, name) => {
    const next = new URLSearchParams(params);
    next.delete('projectid');
    next.delete('folder');
    next.delete('source');
    if (id) next.set('projectid', id);
    if (name) next.set('folder', name);
    setSearch('');
    setParams(next);
  };

  const download = async (file) => {
    setDownloading(file.id);
    try {
      await saveBlob(
        `/project-templates/${encodeURIComponent(projectId)}/files/${encodeURIComponent(file.id)}/download`,
        file.name,
      );
    } catch (error) {
      toast.error(error.message || 'Could not download the file');
    } finally {
      setDownloading(null);
    }
  };

  return (
    <section className="flex min-h-[560px] flex-col rounded-[var(--r-lg)] border border-[var(--line)] bg-[var(--surface-2)]">
      <header className="space-y-3 border-b bg-background px-5 py-4">
        <nav aria-label="Folder breadcrumb" className="flex flex-wrap items-center gap-2 text-sm">
          <button type="button" className="font-semibold hover:underline" onClick={() => open()}>Templates</button>
          {projectId && <>
            <span aria-hidden="true">/</span>
            <button type="button" className="font-semibold hover:underline" onClick={() => open(projectId)}>
              {project?.name || 'Project'}
            </button>
          </>}
          {projectId && inFolder && <><span aria-hidden="true">/</span><span aria-current="page">{folder}</span></>}
        </nav>
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input aria-label="Search this folder" placeholder="Search this folder…" className="pl-9" value={search} onChange={(event) => setSearch(event.target.value)} />
          </div>
          <Button icon={RefreshCw} onClick={() => result.refetch()} disabled={result.isFetching}>Refresh</Button>
        </div>
      </header>

      <div className="p-5">
        <h1 className="mb-4 text-lg font-semibold">{projectId ? (inFolder ? folder : project?.name || 'Project') : 'Templates'}</h1>
        {result.isLoading || (result.isFetching && !result.currentData) ? (
          <p role="status">Loading…</p>
        ) : result.isError ? (
          <EmptyState icon={FolderOpen} title="Folder unavailable" text="The folder could not be loaded. Your access may have changed." />
        ) : !matching.length ? (
          <EmptyState icon={FolderOpen} title={search.trim() ? 'No matches' : 'No files available'} />
        ) : projectId && inFolder ? (
          <ul className="divide-y rounded-[var(--r-lg)] border bg-background">
            {matching.map((file) => (
              <li key={file.id} className="flex items-center gap-3 px-4 py-3">
                <FileText className="h-5 w-5 shrink-0 text-[var(--brand)]" aria-hidden="true" />
                <span className="min-w-0 flex-1 break-words text-sm">{file.name}</span>
                <Button icon={Download} disabled={!!downloading} loading={downloading === file.id} onClick={() => download(file)}>Download</Button>
              </li>
            ))}
          </ul>
        ) : (
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
            {matching.map((entry) => (
              <li key={entry.id}>
                <button type="button" className="flex w-full items-center gap-3 rounded-[var(--r-lg)] border bg-background px-4 py-4 text-left hover:bg-muted" onClick={() => projectId ? open(projectId, entry.name) : open(entry.id)}>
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
