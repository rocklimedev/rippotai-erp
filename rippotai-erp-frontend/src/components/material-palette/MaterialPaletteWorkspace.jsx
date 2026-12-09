import { useEffect, useId, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { Image, Layers, Pencil, Plus, Save, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  Button,
  Card,
  Field,
  Page,
  PageHeader,
  SelectInput,
  TextInput,
  prettyStatus,
  toneFor,
} from '@/components/inos';
import { ReviewStatusPill } from '@/components/doc-list/review';
import { documentHubApi, useGetSequenceRecordQuery } from '@/api/projects/document-hub.api';
import PrivateImage from '@/components/PrivateImage';
import { useAccess } from '@/hooks/use-permission';
import api from '@/lib/api';
import { useProjectsList } from '@/components/projects/upload-docs/uploadDocs';
import { useGetMaterialsQuery } from '@/api/procuerment/material-master.api';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { appConfirm, appPrompt } from '@/lib/app-dialog';
import DestructiveActionMenu from '@/components/record-context/DestructiveActionMenu';
import MaterialPaletteButton from './MaterialPaletteButton';
import '@/components/procurement-sheet/procurement-sheet.css';
import './material-palette-workspace.css';

const fields = [
  ['name', 'Material name', 255],
  ['placement', 'Location', 100],
  ['brand', 'Brand', 150],
  ['code', 'Material code', 80],
  ['area', 'Area (sq ft)', 40],
  ['quantity', 'Quantity', 40],
  ['price', 'Price', 40],
];

const imageFields = [
  ['locationImage', 'Location image'],
  ['materialImage', 'Material image'],
];
const money = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
});

function lineAmount({ quantity, price }) {
  const number = (value) => {
    const clean = String(value ?? '')
      .trim()
      .replace(/^₹\s*/, '');
    if (!/^(?:\d+|\d{1,3}(?:,\d{2,3})+)(?:\.\d+)?$|^\.\d+$/.test(clean)) return null;
    return Number(clean.replaceAll(',', ''));
  };
  const qty = number(quantity);
  const rate = number(price);
  return qty !== null && rate !== null && Number.isFinite(qty * rate) ? qty * rate : null;
}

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
  const dispatch = useDispatch();
  const { currentData } = useGetSequenceRecordQuery({ projectId, key: 'material-palette' });
  const palette = currentData?.['material-palette']?.latest;
  const { can } = useAccess();
  const canEdit = can('documents', 'update');
  const endpoint = `/v1/material-palettes/${projectId}`;
  const [spaces, setSpaces] = useState(null);
  const [images, setImages] = useState({});
  const [activeIndex, setActiveIndex] = useState(0);
  const [rowIndex, setRowIndex] = useState(null);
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
    if (busy || !canEdit || !dirty) return;
    const incomplete = spaces.findIndex(
      (space) => !space.name.trim() || space.materials.some((material) => !material.name?.trim()),
    );
    if (incomplete !== -1) {
      setActiveIndex(incomplete);
      setError('Enter a name for every space and material before saving.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await api.put(endpoint, { spaces });
      dispatch(documentHubApi.util.invalidateTags([{ type: 'DocumentHub', id: projectId }]));
      setDirty(false);
      toast.success('Material palette saved');
    } catch (err) {
      setError(err.response?.data?.message || 'Could not save the material palette.');
    } finally {
      setBusy(false);
    }
  }

  async function nameSpace(rename) {
    const input = await appPrompt(
      rename ? 'Rename space' : 'Name the new space',
      rename ? spaces[activeIndex].name : '',
    );
    if (input === null) return;
    const name = input.trim();
    if (
      !name ||
      name.length > 70 ||
      spaces.some(
        (space, index) =>
          (!rename || index !== activeIndex) &&
          space.name.trim().toLowerCase() === name.toLowerCase(),
      )
    ) {
      toast.error('Enter a unique space name of up to 70 characters.');
      return;
    }
    if (rename) {
      changeSpace(activeIndex, (space) => ({ ...space, name }));
    } else {
      setActiveIndex(spaces.length);
      setSpaces((current) => [...current, { name, materials: [] }]);
      setDirty(true);
    }
  }

  if (!spaces) return error ? <p role="alert">{error}</p> : <p role="status">Loading palette…</p>;

  const materialCount = spaces.reduce((total, space) => total + space.materials.length, 0);
  const space = spaces[activeIndex] ?? spaces[0];
  const selectedMaterial = space.materials[rowIndex];
  const amounts = space.materials.map(lineAmount);
  const total = amounts.reduce((sum, amount) => sum + (amount ?? 0), 0);
  const addMaterial = () =>
    changeSpace(activeIndex, (current) => ({
      ...current,
      materials: [...current.materials, { name: '' }],
    }));
  return (
    <form className="material-palette-editor" onSubmit={save}>
      <div className="material-palette-actions">
        {palette && (
          <ReviewStatusPill
            state={palette.review_state}
            status={palette.status}
            prettyStatus={prettyStatus}
            toneFor={toneFor}
          />
        )}
        <div className="material-palette-actions material-palette-document-actions">
          <MaterialPaletteButton
            projectId={projectId}
            disabled={busy || dirty || !materialCount}
            loadPalette={async () => (await api.get(endpoint)).data}
          />
          {canEdit && (
            <Button type="submit" variant="primary" icon={Save} disabled={busy || !dirty}>
              Save palette
            </Button>
          )}
        </div>
      </div>
      {dirty && (
        <p className="mps-muted" role="status">
          Save changes before exporting.
        </p>
      )}
      {error && <p role="alert">{Array.isArray(error) ? error.join(' ') : error}</p>}
      <Card
        className="mps-sheet"
        title="Material Palette Items"
        actions={
          canEdit && (
            <Button
              size="sm"
              icon={Layers}
              disabled={busy || spaces.length >= 50}
              onClick={() => nameSpace(false)}
            >
              Add space
            </Button>
          )
        }
      >
        <div className="mps-tabs material-palette-tabs" role="group" aria-label="Palette spaces">
          {spaces.map((entry, index) => (
            <button
              key={index}
              type="button"
              className={`mps-tab ${index === activeIndex ? 'is-active' : ''}`}
              aria-pressed={index === activeIndex}
              disabled={busy}
              onClick={() => setActiveIndex(index)}
            >
              <span>{entry.name}</span>
              <span className="mps-tab__count">{entry.materials.length}</span>
            </button>
          ))}
        </div>
        <div className="mps-sheetbar">
          <div>
            <strong>{space.name}</strong>
            <span className="mps-muted">
              {' · '}
              {space.materials.length} {space.materials.length === 1 ? 'item' : 'items'}
              {amounts.some((amount) => amount !== null) && ` · ${money.format(total)}`}
            </span>
          </div>
          {canEdit && activeIndex > 0 && (
            <div className="material-palette-actions">
              <Button size="sm" icon={Pencil} disabled={busy} onClick={() => nameSpace(true)}>
                Rename
              </Button>
              <DestructiveActionMenu
                label="Remove space"
                disabled={busy}
                onSelect={async () => {
                  const approved = await appConfirm(
                    `Remove ${space.name} and its materials from the palette?`,
                    { title: 'Remove space?', confirmLabel: 'Remove space', tone: 'danger' },
                  );
                  if (!approved) return;
                  setSpaces((current) => current.filter((_, index) => index !== activeIndex));
                  setActiveIndex(activeIndex - 1);
                  setDirty(true);
                }}
              />
            </div>
          )}
        </div>
        <div
          className="material-palette-grid inos-table-wrap--stacked"
          role="region"
          aria-label={`Materials in ${space.name}`}
          tabIndex={0}
        >
          <table className="mps-table material-palette-table inos-table--stacked" role="table">
            <thead>
              <tr className="mps-table__head">
                <th scope="col" className="mps-c">
                  #
                </th>
                {fields.map(([key, label]) => (
                  <th key={key} scope="col" className="mps-c">
                    {label}
                  </th>
                ))}
                <th scope="col" className="mps-c is-num">
                  Amount
                </th>
                <th scope="col" className="mps-c">
                  Details
                </th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {!space.materials.length && (
                <tr role="row">
                  <td colSpan={fields.length + 3} className="mps-c mps-empty inos-table__record">
                    No materials in this space yet.
                  </td>
                </tr>
              )}
              {space.materials.map((material, index) => (
                <tr key={index} className="mps-row" role="row">
                  <td className="mps-c mps-sno inos-table__record">Material {index + 1}</td>
                  {fields.map(([key, label, maxLength]) => (
                    <td
                      key={key}
                      data-column-label={label}
                      className={`mps-c material-palette-cell material-palette-cell--${key}`}
                    >
                      {canEdit ? (
                        <TextInput
                          aria-label={`${label} for material ${index + 1}`}
                          maxLength={maxLength}
                          value={material[key] ?? ''}
                          disabled={busy}
                          onChange={(event) =>
                            changeMaterial(activeIndex, index, key, event.target.value)
                          }
                        />
                      ) : (
                        material[key] || '—'
                      )}
                    </td>
                  ))}
                  <td className="mps-c material-palette-amount" data-column-label="Amount">
                    {amounts[index] === null ? '—' : money.format(amounts[index])}
                  </td>
                  <td className="mps-c inos-table__actions">
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={Image}
                      aria-label={`Open details for material ${index + 1}`}
                      disabled={
                        busy || (!canEdit && !imageFields.some(([key]) => images[material[key]]))
                      }
                      onClick={() => setRowIndex(index)}
                    >
                      Details
                    </Button>
                  </td>
                </tr>
              ))}
              {canEdit && (
                <tr role="row">
                  <td colSpan={fields.length + 3} className="mps-c inos-table__record">
                    <Button
                      size="sm"
                      icon={Plus}
                      disabled={busy || space.materials.length >= 50 || materialCount >= 120}
                      onClick={addMaterial}
                    >
                      Add material
                    </Button>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
      {selectedMaterial && (
        <Dialog open onOpenChange={(open) => !open && !busy && setRowIndex(null)}>
          <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>{selectedMaterial.name || 'Material details'}</DialogTitle>
            </DialogHeader>
            {canEdit && can('materials', 'read') && (
              <MaterialMasterPicker
                disabled={busy}
                onSelect={(details) => updateMaterial(activeIndex, rowIndex, details)}
              />
            )}
            {error && <p role="alert">{Array.isArray(error) ? error.join(' ') : error}</p>}
            <div className="material-palette-fields">
              {imageFields.map(([key, label]) => (
                <div className="material-palette-image" key={key}>
                  <strong>{label}</strong>
                  {images[selectedMaterial[key]] && (
                    <PrivateImage src={images[selectedMaterial[key]]} alt={label} />
                  )}
                  {!canEdit && !images[selectedMaterial[key]] && (
                    <p className="mps-muted">No image</p>
                  )}
                  {canEdit && (
                    <label>
                      <span className="sr-only">{label}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/gif,image/webp"
                        disabled={busy}
                        onChange={(event) => {
                          const file = event.target.files[0];
                          event.target.value = '';
                          uploadImage(file, activeIndex, rowIndex, key);
                        }}
                      />
                    </label>
                  )}
                  {canEdit && selectedMaterial[key] && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => changeMaterial(activeIndex, rowIndex, key, '')}
                      disabled={busy}
                    >
                      Remove {label.toLowerCase()}
                    </Button>
                  )}
                </div>
              ))}
            </div>
            {canEdit && (
              <Button
                size="sm"
                variant="danger"
                icon={Trash2}
                disabled={busy}
                onClick={() => {
                  changeSpace(activeIndex, (current) => ({
                    ...current,
                    materials: current.materials.filter((_, index) => index !== rowIndex),
                  }));
                  setRowIndex(null);
                }}
              >
                Remove material
              </Button>
            )}
          </DialogContent>
        </Dialog>
      )}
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
