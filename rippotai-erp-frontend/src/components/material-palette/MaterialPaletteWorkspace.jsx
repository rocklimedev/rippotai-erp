import { useEffect, useId, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Plus, Save, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Card, Field, Page, PageHeader, SelectInput, TextInput } from '@/components/inos';
import PrivateImage from '@/components/PrivateImage';
import { useAccess } from '@/hooks/use-permission';
import api from '@/lib/api';
import { useProjectsList } from '@/components/projects/upload-docs/uploadDocs';
import { useGetMaterialsQuery } from '@/api/procuerment/material-master.api';
import MaterialPaletteButton from './MaterialPaletteButton';
import './material-palette-workspace.css';

const fields = [
  ['name', 'Material name', 255],
  ['placement', 'Wall, ceiling or direction', 100],
  ['brand', 'Brand', 150],
  ['code', 'Material code', 80],
  ['area', 'Area (sq ft)', 40],
  ['quantity', 'Quantity', 40],
  ['price', 'Price', 40],
];

function MaterialMasterPicker({ disabled, onSelect }) {
  const id = useId();
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setTerm(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);

  const { currentData, isFetching, isError } = useGetMaterialsQuery(
    { search: term, isActive: true },
    { skip: term.length < 2 },
  );
  const results = currentData?.data ?? currentData ?? [];
  const matches = Array.isArray(results) ? results.slice(0, 20) : [];
  let prompt = 'Select a matching material';
  if (isFetching || search.trim() !== term) prompt = 'Searching…';
  else if (isError) prompt = 'Material Master is unavailable';
  else if (!matches.length) prompt = 'No matching materials';

  return (
    <div className="material-palette-fields">
      <Field label="Search Material Master" htmlFor={`${id}-search`}>
        <TextInput
          id={`${id}-search`}
          type="search"
          value={search}
          disabled={disabled}
          placeholder="Search name, code or brand"
          onChange={(event) => setSearch(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.preventDefault();
          }}
        />
      </Field>
      {search.trim().length >= 2 && (
        <Field label="Copy material details" htmlFor={`${id}-result`}>
          <SelectInput
            id={`${id}-result`}
            value=""
            disabled={
              disabled || search.trim() !== term || isFetching || isError || !matches.length
            }
            onChange={(event) => {
              const item = matches.find(({ id }) => id === event.target.value);
              if (!item) return;
              onSelect({
                name: item.name,
                brand: item.brand ?? '',
                code: item.material_code ?? '',
              });
              setSearch('');
              setTerm('');
            }}
          >
            <option value="">{prompt}</option>
            {matches.map((item) => (
              <option key={item.id} value={item.id}>
                {[item.name, item.material_code, item.brand].filter(Boolean).join(' · ')}
              </option>
            ))}
          </SelectInput>
        </Field>
      )}
    </div>
  );
}

function PaletteEditor({ projectId }) {
  const { can } = useAccess();
  const canEdit = can('documents', 'update');
  const endpoint = `/v1/material-palettes/${projectId}`;
  const [spaces, setSpaces] = useState(null);
  const [images, setImages] = useState({});
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    api
      .get(endpoint, { signal: controller.signal })
      .then(({ data }) => {
        setSpaces(data.spaces.length ? data.spaces : [{ name: 'Common materials', materials: [] }]);
        setImages(data.images);
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setError(err.response?.data?.message || 'Could not load the material palette.');
        }
      });
    return () => controller.abort();
  }, [endpoint]);

  function changeSpace(index, update) {
    setDirty(true);
    setSpaces((current) => current.map((space, i) => (i === index ? update(space) : space)));
  }

  function updateMaterial(spaceIndex, materialIndex, changes) {
    changeSpace(spaceIndex, (space) => ({
      ...space,
      materials: space.materials.map((material, i) =>
        i === materialIndex ? { ...material, ...changes } : material,
      ),
    }));
  }

  function changeMaterial(spaceIndex, materialIndex, field, value) {
    updateMaterial(spaceIndex, materialIndex, { [field]: value });
  }

  async function uploadImage(file, spaceIndex, materialIndex, field) {
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const body = new FormData();
      body.append('file', file);
      const { data } = await api.post(`${endpoint}/images`, body);
      setImages((current) => ({ ...current, [data.key]: data.url }));
      changeMaterial(spaceIndex, materialIndex, field, data.key);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not upload the image.');
    } finally {
      setBusy(false);
    }
  }

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.put(endpoint, { spaces });
      setDirty(false);
      toast.success('Material palette saved');
    } catch (err) {
      setError(err.response?.data?.message || 'Could not save the material palette.');
    } finally {
      setBusy(false);
    }
  }

  if (!spaces) return error ? <p role="alert">{error}</p> : <p role="status">Loading palette…</p>;

  const materialCount = spaces.reduce((total, space) => total + space.materials.length, 0);
  return (
    <form className="material-palette-editor" onSubmit={save}>
      <div className="material-palette-actions">
        {canEdit && (
          <>
            <Button
              type="button"
              icon={Plus}
              disabled={busy || spaces.length >= 50}
              onClick={() => {
                setSpaces((current) => [...current, { name: '', materials: [] }]);
                setDirty(true);
              }}
            >
              Add space
            </Button>
            <Button type="submit" variant="primary" icon={Save} disabled={busy || !dirty}>
              Save palette
            </Button>
          </>
        )}
        <MaterialPaletteButton
          projectId={projectId}
          disabled={busy || dirty || !materialCount}
          loadPalette={async () => (await api.get(endpoint)).data}
        />
        {dirty && <span role="status">Save changes before exporting.</span>}
      </div>
      {error && <p role="alert">{Array.isArray(error) ? error.join(' ') : error}</p>}
      {spaces.map((space, spaceIndex) => (
        <Card key={spaceIndex}>
          <div className="material-palette-actions">
            {spaceIndex === 0 ? (
              <h2>Common materials</h2>
            ) : (
              <Field label="Space name">
                <TextInput
                  aria-label={`Space ${spaceIndex} name`}
                  required
                  maxLength={70}
                  value={space.name}
                  disabled={!canEdit || busy}
                  onChange={(event) =>
                    changeSpace(spaceIndex, (current) => ({ ...current, name: event.target.value }))
                  }
                  placeholder="e.g. Living room"
                />
              </Field>
            )}
            {canEdit && spaceIndex > 0 && (
              <Button
                type="button"
                icon={Trash2}
                disabled={busy}
                onClick={() => {
                  setSpaces((current) => current.filter((_, index) => index !== spaceIndex));
                  setDirty(true);
                }}
              >
                Remove space
              </Button>
            )}
          </div>
          {space.materials.map((material, materialIndex) => (
            <fieldset className="material-palette-material" key={materialIndex}>
              <legend>{material.name || 'New material'}</legend>
              {canEdit && can('materials', 'read') && (
                <MaterialMasterPicker
                  disabled={busy}
                  onSelect={(details) => updateMaterial(spaceIndex, materialIndex, details)}
                />
              )}
              <div className="material-palette-fields">
                {fields.map(([key, label, maxLength]) => (
                  <Field key={key} label={label}>
                    <TextInput
                      aria-label={label}
                      required={key === 'name'}
                      maxLength={maxLength}
                      value={material[key] ?? ''}
                      disabled={!canEdit || busy}
                      onChange={(event) =>
                        changeMaterial(spaceIndex, materialIndex, key, event.target.value)
                      }
                    />
                  </Field>
                ))}
              </div>
              <div className="material-palette-fields">
                {[
                  ['locationImage', 'Location image'],
                  ['materialImage', 'Material image'],
                ].map(([key, label]) => (
                  <div key={key}>
                    {images[material[key]] && (
                      <PrivateImage src={images[material[key]]} alt={label} />
                    )}
                    {canEdit && (
                      <label>
                        {label}
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/gif,image/webp"
                          disabled={busy}
                          onChange={(event) => {
                            const file = event.target.files[0];
                            event.target.value = '';
                            uploadImage(file, spaceIndex, materialIndex, key);
                          }}
                        />
                      </label>
                    )}
                    {canEdit && material[key] && (
                      <Button
                        type="button"
                        disabled={busy}
                        onClick={() => changeMaterial(spaceIndex, materialIndex, key, '')}
                      >
                        Remove {label.toLowerCase()}
                      </Button>
                    )}
                  </div>
                ))}
              </div>
              {canEdit && (
                <Button
                  type="button"
                  icon={Trash2}
                  disabled={busy}
                  onClick={() =>
                    changeSpace(spaceIndex, (current) => ({
                      ...current,
                      materials: current.materials.filter((_, i) => i !== materialIndex),
                    }))
                  }
                >
                  Remove material
                </Button>
              )}
            </fieldset>
          ))}
          {canEdit && (
            <Button
              type="button"
              icon={Plus}
              disabled={busy || space.materials.length >= 50 || materialCount >= 120}
              onClick={() =>
                changeSpace(spaceIndex, (current) => ({
                  ...current,
                  materials: [...current.materials, { name: '' }],
                }))
              }
            >
              Add material
            </Button>
          )}
        </Card>
      ))}
    </form>
  );
}

export default function MaterialPaletteWorkspace() {
  const { projects } = useProjectsList();
  const { projectId = '' } = useParams();
  const navigate = useNavigate();
  const base = '/design/material-palette';
  return (
    <Page>
      <PageHeader
        title="Palette Workspace"
        crumbs={[{ label: 'Material Palette', to: base }, { label: 'Palette Workspace' }]}
      />
      <div className="material-palette-editor">
        <Card>
          <Field label="Project" htmlFor="palette-project">
            <SelectInput
              id="palette-project"
              value={projectId}
              onChange={(event) => {
                const id = event.target.value;
                navigate(id ? `${base}/${id}/workspace` : `${base}/workspace`);
              }}
            >
              <option value="">Select project</option>
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </SelectInput>
          </Field>
        </Card>
        {projectId && <PaletteEditor key={projectId} projectId={projectId} />}
      </div>
    </Page>
  );
}
