import { useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Download, FileText, FolderOpen, Search, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Button, EmptyState } from '@/components/inos';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/context/AuthContext';
import { saveBlob } from '@/components/projects/upload-docs/uploadDocs';
import { baseApi } from '@/store/baseApi';

const templatesApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getSharedTemplates: builder.query({
      query: () => '/project-templates',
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

export default function ProjectTemplates() {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [downloading, setDownloading] = useState(null);
  const picker = useRef(null);
  const { user } = useAuth();
  const roleName =
    user?.roleName ?? (typeof user?.role === 'string' ? user.role : user?.role?.name);
  const canUpload = roleName?.toUpperCase() === 'SUPERADMIN';
  const library = templatesApi.useGetSharedTemplatesQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });
  const [uploadTemplate, uploadState] = templatesApi.useUploadSharedTemplateMutation();

  const folder = folders.find(({ id }) => id === params.get('folder'));
  const types = (library.currentData ?? []).filter((type) => type.folder === folder?.id);
  const type = types.find(({ id }) => id === params.get('type'));
  const entries = type ? type.files : folder ? types : folders;
  const matching = entries.filter(({ name }) =>
    name.toLowerCase().includes(search.trim().toLowerCase()),
  );

  function open(nextFolder, nextType) {
    const next = new URLSearchParams(params);
    for (const key of ['projectid', 'folder', 'source', 'type']) next.delete(key);
    if (nextFolder) next.set('folder', nextFolder);
    if (nextType) next.set('type', nextType);
    setSearch('');
    setParams(next);
  }

  async function upload(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!type || !file) return;
    try {
      await uploadTemplate({ typeId: type.id, file }).unwrap();
      toast.success('Template uploaded');
      library.refetch();
    } catch (error) {
      toast.error(
        typeof error.data?.message === 'string'
          ? error.data.message
          : 'Could not upload the template',
      );
    }
  }

  async function download(file) {
    setDownloading(file.id);
    try {
      await saveBlob(`/project-templates/files/${file.id}/download`, file.name);
    } catch (error) {
      toast.error(error.message || 'Could not download the template');
    } finally {
      setDownloading(null);
    }
  }

  return (
    <section className="flex min-h-[560px] flex-col rounded-[var(--r-lg)] border border-[var(--line)] bg-[var(--surface-2)]">
      <header className="space-y-3 border-b bg-background px-5 py-4">
        <nav aria-label="Folder breadcrumb" className="flex flex-wrap items-center gap-2 text-sm">
          <button type="button" className="font-semibold hover:underline" onClick={() => open()}>
            Templates
          </button>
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
              aria-label="Search this folder"
              placeholder="Search this folder…"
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
                Upload template
              </Button>
            </>
          )}
        </div>
      </header>

      <div className="p-5">
        <h1 className="mb-4 text-lg font-semibold">{type?.name ?? folder?.name ?? 'Templates'}</h1>
        {library.isLoading ? (
          <p role="status">Loading…</p>
        ) : library.isError ? (
          <EmptyState icon={FolderOpen} title="Template library unavailable" />
        ) : !matching.length ? (
          <EmptyState
            icon={FolderOpen}
            title={
              search.trim()
                ? 'No matches'
                : type
                  ? 'No templates uploaded'
                  : 'No document types available'
            }
          />
        ) : type ? (
          <ul className="divide-y rounded-[var(--r-lg)] border bg-background">
            {matching.map((file) => (
              <li key={file.id} className="flex items-center gap-3 px-4 py-3">
                <FileText className="h-5 w-5 shrink-0 text-[var(--brand)]" aria-hidden="true" />
                <span className="min-w-0 flex-1 break-words text-sm">{file.name}</span>
                <Button
                  icon={Download}
                  disabled={!!downloading}
                  loading={downloading === file.id}
                  onClick={() => download(file)}
                >
                  Download
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
            {matching.map((entry) => (
              <li key={entry.id}>
                <button
                  type="button"
                  className="flex w-full items-center gap-3 rounded-[var(--r-lg)] border bg-background px-4 py-4 text-left hover:bg-muted"
                  onClick={() => (folder ? open(folder.id, entry.id) : open(entry.id))}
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
