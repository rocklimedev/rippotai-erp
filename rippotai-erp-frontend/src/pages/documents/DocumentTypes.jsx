import { appConfirm } from '@/lib/app-dialog';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { BadgeCheck, Plus, Pencil, Trash2, FileText, RefreshCw, SearchX, PenTool } from 'lucide-react';

import {
  Page,
  PageHeader,
  Card,
  Button,
  Toolbar,
  ToolbarSpacer,
  SearchInput,
  Segmented,
  Pill,
  Field,
  TextInput,
  SelectInput,
} from '@/components/inos';

import {
  useGetDocumentTypesQuery,
  useCreateDocumentTypeMutation,
  useUpdateDocumentTypeMutation,
  useDeleteDocumentTypeMutation,
} from '../../api/documents/document.api';
import { useGetProjectPhasesQuery } from '../../api/projects/project.api';
import {
  AdminModal,
  ModalActions,
  SkeletonRows,
  TableEmpty,
  ToggleRow,
  adminCrumbs,
} from '../settings/_admin-ui';

const EMPTY_FORM = {
  name: '',
  code: '',
  description: '',
  phaseCode: '',
  projectPhaseId: '',
  requirementType: 'REQUIRED',
  requiresApproval: false,
  isActive: true,
};

const toCode = (s) =>
  String(s || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

const DocumentTypes = ({ drawingCategories = false }) => {
  const title = drawingCategories ? 'Drawing Categories' : 'Document types';
  const itemLabel = drawingCategories ? 'drawing category' : 'document type';
  const addLabel = `Add ${itemLabel}`;
  const ItemIcon = drawingCategories ? PenTool : FileText;
  const targetType = drawingCategories ? 'DRAWING' : 'DOCUMENT';
  const columns = 5;
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [phaseFilter, setPhaseFilter] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [codeTouched, setCodeTouched] = useState(false);
  const [errors, setErrors] = useState({});

  const {
    currentData: documentTypes = [],
    isLoading,
    isFetching,
    isError,
    refetch,
  } = useGetDocumentTypesQuery({ targetType });

  const { data: phasesData = [] } = useGetProjectPhasesQuery({});
  const phases = useMemo(
    () => (Array.isArray(phasesData) ? phasesData.filter((phase) => !phase.module || phase.module === 'DOCUMENTS') : []),
    [phasesData],
  );
  const phaseById = useMemo(() => Object.fromEntries(phases.map((p) => [p.id, p])), [phases]);

  const [createDocumentType, { isLoading: isCreating }] = useCreateDocumentTypeMutation();

  const [updateDocumentType, { isLoading: isUpdating }] = useUpdateDocumentTypeMutation();

  const [deleteDocumentType, { isLoading: isDeleting }] = useDeleteDocumentTypeMutation();

  const allTypes = Array.isArray(documentTypes) ? documentTypes : [];
  const { phaseOptions, phaseTypes } = useMemo(() => {
    const list = Array.isArray(documentTypes) ? documentTypes : [];
    const options = new Map();
    for (const phase of phases) {
      const code = phase.phase_code || phase.code;
      if (code) options.set(code, phase.title || phase.name || code);
    }
    for (const type of list) {
      if (type.phaseCode && !options.has(type.phaseCode))
        options.set(type.phaseCode, type.phaseName || type.phaseCode);
    }
    return {
      phaseOptions: [...options],
      phaseTypes: phaseFilter
        ? list.filter((type) => {
            const phase = phaseById[type.projectPhaseId];
            return (phase?.phase_code || phase?.code || type.phaseCode) === phaseFilter;
          })
        : list,
    };
  }, [documentTypes, phaseById, phaseFilter, phases]);
  const activeCount = phaseTypes.filter((type) => type.isActive !== false).length;

  const filteredDocumentTypes = useMemo(() => {
    const value = search.trim().toLowerCase();

    return phaseTypes.filter((item) => {
      const active = item.isActive !== false;
      if (statusFilter === 'active' && !active) return false;
      if (statusFilter === 'inactive' && active) return false;
      if (!value) return true;
      return [item.name, item.code, item.description, item.phaseCode, item.phaseName]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(value));
    });
  }, [phaseTypes, search, statusFilter]);

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setCodeTouched(false);
    setErrors({});
    setShowModal(true);
  };

  const openEdit = (item) => {
    setEditingId(item.id);

    setForm({
      name: item.name || '',
      code: item.code || '',
      description: item.description || '',
      phaseCode: item.phaseCode || '',
      projectPhaseId: item.projectPhaseId || phases.find((phase) => phase.phase_code === item.phaseCode)?.id || '',
      requirementType: item.requirementType || 'REQUIRED',
      requiresApproval: Boolean(item.requiresApproval),
      isActive:
        item.isActive === undefined || item.isActive === null ? true : Boolean(item.isActive),
    });
    setCodeTouched(true);
    setErrors({});
    setShowModal(true);
  };

  const closeModal = () => {
    if (isCreating || isUpdating) return;

    setShowModal(false);
    setEditingId(null);
    setForm(EMPTY_FORM);
  };

  const setField = (name, value) => {
    setForm((prev) => {
      const next = { ...prev, [name]: value };
      if (name === 'name' && !codeTouched) next.code = toCode(value);
      if (name === 'projectPhaseId')
        next.phaseCode = phaseById[value]?.phase_code || phaseById[value]?.code || '';
      return next;
    });
    if (name === 'code') setCodeTouched(true);
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: undefined }));
  };

  const handleChange = (event) => setField(event.target.name, event.target.value);

  const handleSubmit = async (event) => {
    event.preventDefault();

    const next = {};
    const code = toCode(form.code);
    if (!form.name.trim()) next.name = 'Enter a name.';
    if (!code || code.length > 100) next.code = 'Enter a code of up to 100 letters, numbers, or underscores.';
    if (!phaseById[form.projectPhaseId]) next.projectPhaseId = 'Choose a project phase.';
    setErrors(next);
    if (Object.keys(next).length) return;

    const phase = phaseById[form.projectPhaseId];

    try {
      const payload = {
        name: form.name.trim(),
        code,
        description: form.description.trim() || undefined,
        phaseCode: form.phaseCode.trim() || phase?.phase_code || undefined,
        phaseName: phase?.title || phase?.name || undefined,
        projectPhaseId: form.projectPhaseId || undefined,
        targetType,
        requirementType: form.requirementType,
        requiresApproval: form.requiresApproval,
        isActive: form.isActive,
      };

      if (editingId) {
        await updateDocumentType({
          id: editingId,
          data: payload,
        }).unwrap();

        toast.success(`${itemLabel} updated`);
      } else {
        await createDocumentType(payload).unwrap();

        toast.success(`${itemLabel} created`);
      }

      setShowModal(false);
      setEditingId(null);
      setForm(EMPTY_FORM);
    } catch (error) {
      const msg = error?.data?.message;
      toast.error(
        (Array.isArray(msg) ? msg.join(' ') : msg) ||
          error?.message ||
          `Unable to save ${itemLabel}`,
      );
    }
  };

  const handleDelete = async (item) => {
    const confirmed = await appConfirm(
      `Delete ${itemLabel} "${item.name}"? This action cannot be undone.`,
    );

    if (!confirmed) return;

    try {
      await deleteDocumentType(item.id).unwrap();
      toast.success(`${itemLabel} deleted`);
    } catch (error) {
      toast.error(error?.data?.message || error?.message || `Unable to delete ${itemLabel}`);
    }
  };

  const saving = isCreating || isUpdating;

  return (
    <Page>
      <PageHeader
        crumbs={adminCrumbs(title)}
        title={title}
        subtitle={drawingCategories ? undefined : 'The kinds of documents and drawings each project phase expects — briefs, recce reports, GFC drawings and more.'}
        actions={
          <Button variant="primary" icon={Plus} onClick={openCreate} data-testid={drawingCategories ? 'add-drawing-category-btn' : 'add-doc-type-btn'}>
            {addLabel}
          </Button>
        }
      />

      <Toolbar>
        <SearchInput value={search} onChange={setSearch} placeholder="Search name, code or phase" />
        <SelectInput
          className="adm-catalogue-phase-filter"
          aria-label="Project phase"
          value={phaseFilter}
          onChange={(event) => setPhaseFilter(event.target.value)}
          placeholder="All phases"
          data-testid={drawingCategories ? 'drawing-category-phase-filter' : 'document-type-phase-filter'}
        >
          {phaseOptions.map(([code, name]) => (
            <option key={code} value={code}>{name}</option>
          ))}
        </SelectInput>
        <Segmented
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: 'all', label: `All · ${phaseTypes.length}` },
            { value: 'active', label: `Active · ${activeCount}` },
            { value: 'inactive', label: `Inactive · ${phaseTypes.length - activeCount}` },
          ]}
        />
        <ToolbarSpacer />
        <Button variant="ghost" icon={RefreshCw} onClick={() => refetch()} disabled={isFetching}>
          {isFetching ? 'Refreshing…' : 'Refresh'}
        </Button>
      </Toolbar>

      <Card flush>
        <div className="inos-table-wrap">
          <table className="inos-table">
            <thead>
              <tr>
                <th>{drawingCategories ? 'Category' : 'Document type'}</th>
                <th className="adm-hide-sm">Phase</th>
                <th>Approval</th>
                <th>Status</th>
                <th className="actions" aria-label="Actions" />
              </tr>
            </thead>

            <tbody>
              {isLoading ? (
                <SkeletonRows cols={columns} rows={3} />
              ) : allTypes.length === 0 ? (
                <TableEmpty
                  cols={columns}
                  icon={ItemIcon}
                  title={isError ? `Couldn't load ${title.toLowerCase()}` : `No ${title.toLowerCase()} yet`}
                  action={
                    !isError && (
                      <Button variant="soft" icon={Plus} onClick={openCreate}>
                        {addLabel}
                      </Button>
                    )
                  }
                />
              ) : filteredDocumentTypes.length === 0 ? (
                <TableEmpty
                  cols={columns}
                  icon={SearchX}
                  title={`No matching ${title.toLowerCase()}`}
                  text="Try a different search or filter."
                />
              ) : (
                filteredDocumentTypes.map((item) => {
                  const phase = phaseById[item.projectPhaseId];
                  const active = item.isActive !== false;
                  return (
                    <tr key={item.id}>
                      <td>
                        <div className="adm-cell-main">
                          <span className="inos-icon-tile inos-icon-tile--sm">
                            <ItemIcon aria-hidden />
                          </span>
                          <div style={{ minWidth: 0 }}>
                            <div className="adm-cell-title">
                              {item.name || 'Untitled'}
                              {item.requirementType === 'REQUIRED' && (
                                <span className="adm-required-icon" role="img" aria-label="Required" title="Required">
                                  <BadgeCheck size={16} aria-hidden />
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="adm-cell-2 adm-hide-sm">
                        {phase?.title || item.phaseName || item.phaseCode || (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td>
                        <Pill tone={item.requiresApproval ? 'info' : 'mute'}>
                          {item.requiresApproval ? 'Required' : 'Not required'}
                        </Pill>
                      </td>
                      <td>
                        <Pill tone={active ? 'ok' : 'mute'}>{active ? 'Active' : 'Inactive'}</Pill>
                      </td>
                      <td className="actions">
                        <div className="adm-icon-btns">
                          <Button
                            variant="ghost"
                            size="sm"
                            icon={Pencil}
                            onClick={() => openEdit(item)}
                            title="Edit"
                            aria-label={`Edit ${item.name}`}
                          />
                          <Button
                            variant="ghost"
                            size="sm"
                            icon={Trash2}
                            onClick={() => handleDelete(item)}
                            disabled={isDeleting}
                            title="Delete"
                            aria-label={`Delete ${item.name}`}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {allTypes.length > 0 && (
          <div className="adm-table-foot">
            {filteredDocumentTypes.length} of {allTypes.length} shown
          </div>
        )}
      </Card>

      <AdminModal
        open={showModal}
        as="form"
        onSubmit={handleSubmit}
        onClose={closeModal}
        busy={saving}
        icon={ItemIcon}
        title={editingId ? `Edit ${itemLabel}` : addLabel}
        subtitle={drawingCategories ? undefined : "Document types sit under a project phase and appear in every project's checklist."}
        width={620}
        testId={drawingCategories ? 'drawing-category-modal' : 'doc-type-modal'}
        footer={
          <ModalActions
            onCancel={closeModal}
            submitting={saving}
            submitLabel={editingId ? 'Save changes' : addLabel}
          />
        }
      >
        <div className="inos-form-grid">
          <Field label="Name" required full error={errors.name} htmlFor="dt-name">
            <TextInput
              id="dt-name"
              name="name"
              autoFocus
              value={form.name}
              invalid={!!errors.name}
              onChange={handleChange}
              placeholder={drawingCategories ? 'e.g. Tender Electrical' : 'e.g. Site recce report'}
              maxLength={255}
            />
          </Field>

          <Field label="Project phase" required error={errors.projectPhaseId} htmlFor="dt-phase">
            <SelectInput
              id="dt-phase"
              name="projectPhaseId"
              value={form.projectPhaseId}
              invalid={!!errors.projectPhaseId}
              onChange={handleChange}
              placeholder={phases.length ? 'Choose a phase' : 'No phases yet'}
            >
              {phases.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title || p.name}
                </option>
              ))}
            </SelectInput>
          </Field>

          <Field
            label="Code"
            required
            error={errors.code}
            htmlFor="dt-code"
            hint="Filled in from the name."
          >
            <TextInput
              id="dt-code"
              name="code"
              value={form.code}
              invalid={!!errors.code}
              onChange={handleChange}
              placeholder={drawingCategories ? 'e.g. TENDER_ELECTRICAL' : 'e.g. SITE_RECCE_REPORT'}
              maxLength={100}
              className="adm-upper"
            />
          </Field>

          <Field
            label="Requirement"
            htmlFor="dt-requirement"
            full
            hint="Required items count toward gate clearance. Optional items can still be uploaded. Conditional items count when enabled for a project."
          >
            <SelectInput
              id="dt-requirement"
              name="requirementType"
              value={form.requirementType}
              onChange={handleChange}
            >
              <option value="REQUIRED">Required</option>
              <option value="OPTIONAL">Optional</option>
              <option value="CONDITIONAL">Conditional</option>
            </SelectInput>
          </Field>

          <div className="span-full">
            <ToggleRow
              label="Requires approval"
              hint="When enabled, this item must be approved to count as gate evidence."
              checked={form.requiresApproval}
              onChange={(value) => setField('requiresApproval', value)}
            />
          </div>

          <div className="span-full">
            <ToggleRow
              label="Active"
              hint={drawingCategories ? 'Deactivate a category to remove it from new uploads while keeping existing drawings in their folder.' : "Inactive types stay on record but aren't offered for new projects."}
              checked={form.isActive}
              onChange={(v) => setField('isActive', v)}
            />
          </div>
        </div>
      </AdminModal>
    </Page>
  );
};

export default DocumentTypes;
