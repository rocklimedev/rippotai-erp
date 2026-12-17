import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ArrowLeft } from 'lucide-react';
import { useHeaderPresence, usePageTitle } from '@/components/shell/page-title';
import { Page, Card, Button, Field, TextInput, SelectInput } from '@/components/inos';
import { SnagSheet, SnagSummary } from './SnagSheet';
import { useSiteProjects } from './siteProjects';
import {
  useGetSnagDocumentQuery,
  useSaveSnagDocumentMutation,
  useUploadSnagPhotoMutation,
} from '@/api/site-ops/snag-lists.api';
import { snagError } from './SnagListsPage';
const row = () => ({
  key: crypto.randomUUID(),
  floor: '',
  room: '',
  category: '',
  observation: '',
  photos: [],
  scope: '',
  status: 'Open',
  remarks: '',
});
const initial = () => ({
  title: 'Snag List',
  document_date: new Date().toLocaleDateString('en-CA', {
    timeZone: 'Asia/Kolkata',
  }),
  items: [row()],
});
export default function SnagListWorkspacePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { currentData: existing, error } = useGetSnagDocumentQuery(id, { skip: !id });
  if (id && (error || !existing))
    return (
      <Page className="snag-list-workspace">
        <Card>
          {error ? (
            <div className="snag-feedback" role="alert">
              Unable to load snag list.
              <Button onClick={() => navigate('/site-operations/snag-lists')}>Back to List</Button>
            </div>
          ) : (
            <div className="snag-feedback" role="status">
              Loading Snag list…
            </div>
          )}
        </Card>
      </Page>
    );
  return <SnagListForm key={id || 'new'} id={id} existing={existing} />;
}

function SnagListForm({ id, existing }) {
  const navigate = useNavigate();
  usePageTitle(id ? 'Edit snag list' : 'Create snag list');
  useHeaderPresence(true);
  const [params, setParams] = useSearchParams();
  const [form, setForm] = useState(() =>
    existing
      ? { ...existing, items: existing.items.map((item) => ({ ...item, key: crypto.randomUUID() })) }
      : initial(),
  );
  const projectId = id ? form.project_id : params.get('projectId') || params.get('project_id') || '';
  const { projects } = useSiteProjects();
  const [save, saving] = useSaveSnagDocumentMutation();
  const [upload] = useUploadSnagPhotoMutation();
  const [uploading, setUploading] = useState(false);
  const editRow = (key, field, value) =>
    setForm((f) => ({
      ...f,
      items: f.items.map((i) => (i.key === key ? { ...i, [field]: value } : i)),
    }));
  const uploadPhotos = async (key, files) => {
    const target = form.items.find((i) => i.key === key);
    if (!files.length) return;
    if ((target?.photos?.length || 0) + files.length > 10)
      return toast.error('Attach up to 10 photos per snag row');
    setUploading(key);
    try {
      for (const file of files) {
        const result = await upload(file).unwrap();
        setForm((f) => ({
          ...f,
          items: f.items.map((i) =>
            i.key === key ? { ...i, photos: [...(i.photos || []), result.url] } : i,
          ),
        }));
      }
    } catch (e) {
      toast.error(snagError(e));
    } finally {
      setUploading(false);
    }
  };
  const submit = async (e) => {
    e.preventDefault();
    if (uploading || saving.isLoading) return;
    const missing = form.items.findIndex((item) => !item.observation?.trim());
    if (missing !== -1) return toast.error(`Enter an observation for row ${missing + 1}`);
    const body = {
      title: form.title,
      project_id: projectId,
      document_date: form.document_date,
      items: form.items.map((item) => {
        const payload = { ...item };
        delete payload.key;
        delete payload.s_no;
        return payload;
      }),
      ...(id ? { id, revision: form.revision } : {}),
    };
    try {
      const saved = await save(body).unwrap();
      toast.success('Snag list saved');
      navigate(`/site-operations/snag-lists/${saved.id}`);
    } catch (e) {
      toast.error(snagError(e));
    }
  };
  return (
    <Page className="qc-workspace snag-list-workspace">
      <header className="qc-top">
        <button
          type="button"
          onClick={() => navigate(id ? `/site-operations/snag-lists/${id}` : '/site-operations/snag-lists')}
        >
          <ArrowLeft size={16} />
          {id ? 'Back to Snag List' : 'Snag Lists'}
        </button>
        <span className="qc-divider" aria-hidden>
          /
        </span>
        <span>Snag Workspace</span>
      </header>
      <form className="snag-form" onSubmit={submit}>
        <SnagSummary items={form.items}>
          <span className="qc-eyebrow">{id ? 'Edit Snag List' : 'New Snag List'}</span>
          <h1>
            <input
              className="snag-title"
              aria-label="Title"
              placeholder="Snag List Title"
              required
              maxLength={255}
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            />
          </h1>
          <div className="snag-details-grid">
            <Field label="Project" required>
              <SelectInput
                required
                disabled={!!id}
                value={projectId}
                onChange={(event) => {
                  const value = event.target.value;
                  setParams(
                    (previous) => {
                      const next = new URLSearchParams(previous);
                      next.delete('project_id');
                      if (value) next.set('projectId', value);
                      else next.delete('projectId');
                      return next;
                    },
                    { replace: true },
                  );
                }}
              >
                <option value="">Select project</option>
                {id && !projects.some((p) => p.id === form.project_id) && (
                  <option value={form.project_id}>{form.project_name}</option>
                )}
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </SelectInput>
            </Field>
            <Field label="Document Date" required>
              <TextInput
                required
                type="date"
                value={form.document_date}
                onChange={(e) => setForm((f) => ({ ...f, document_date: e.target.value }))}
              />
            </Field>
          </div>
        </SnagSummary>
        <SnagSheet
          items={form.items}
          editor={{
            saving: saving.isLoading,
            uploading,
            upload: uploadPhotos,
            edit: editRow,
            add: () => {
              const next = row();
              setForm((f) => ({ ...f, items: [...f.items, next] }));
              return next.key;
            },
            remove: (key) => setForm((f) => ({ ...f, items: f.items.filter((item) => item.key !== key) })),
          }}
        />
      </form>
    </Page>
  );
}
