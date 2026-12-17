import { TermsFullDisplay } from '@/components/settings/TermsDisplay';
import { useRefill } from '@/components/doc-list/useRefill';
import { PrefillNotice } from '@/components/PrefillNotice';
import { termsToText, textToTermsHtml } from '@/lib/terms';
import React, { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';

import { PlanOfActionSectionForm } from '../../components/plan-of-action/PlanOfActionSectionForm';
import { useAutoSave } from '../../hooks/use-autosave';
import { useSharedProjectData } from '../../hooks/use-shared-project-data';

import {
  useCreateProjectPhaseMutation,
  useGetProjectOptionsQuery,
  useGetProjectPhasesQuery,
} from '../../api/projects/project.api';
import { useAuth } from '@/context/AuthContext';
import { hasPermission } from '@/lib/permissions';
import { AdminModal, ModalActions } from '../settings/_admin-ui';

import {
  useCreatePlanOfActionMutation,
  useGetPlanOfActionQuery,
  useUpdatePlanOfActionMutation,
} from '../../api/documents/plan-of-actions.api';

import { POA_SECTIONS } from '../../hooks/plan-of-action-sections';

import {
  Search,
  Plus,
  CheckCircle2,
  Pencil,
  Eye,
  Code,
  Loader2,
  X,
  ChevronUp,
  ChevronDown,
  ListOrdered,
  FileText,
  AlertCircle,
} from 'lucide-react';
import {
  Page,
  EmptyState,
  Button,
  Field,
  TextInput,
  TextArea,
  SelectInput,
  prettyStatus,
} from '@/components/inos';
import { RowCard, IconButton, EmptyRows } from '@/components/forms/crm-form-ui';

import {
  useGetTermsTemplatesQuery,
  useCreateTermsTemplateMutation,
  useUpdateTermsTemplateContentMutation,
} from '../../api/meta/terms.api';
/* ============================================================
   HELPERS
============================================================ */

const toNumberOrUndefined = (value) => {
  if (value === '' || value === null || value === undefined) {
    return undefined;
  }

  const number = Number(value);

  return Number.isNaN(number) ? undefined : number;
};

const calculateDurationLabel = (minDays, maxDays) => {
  const min = minDays !== '' && minDays !== null && minDays !== undefined ? Number(minDays) : null;

  const max = maxDays !== '' && maxDays !== null && maxDays !== undefined ? Number(maxDays) : null;

  if (min === null && max === null) {
    return '';
  }

  if (min !== null && max !== null) {
    if (min === max) {
      return `${min} days`;
    }

    return `${min}-${max} days`;
  }

  if (min !== null) {
    return `${min}+ days`;
  }

  return `Up to ${max} days`;
};

/**
 * Convert API Plan of Action response
 * into the exact structure expected by the form.
 */
const mapPlanOfActionToForm = (plan) => {
  if (!plan) {
    return {
      projectId: '',
      values: {
        Overview: {
          title: 'Plan of Action',
          execution_description: '',
          total_duration_min_days: '',
          total_duration_max_days: '',
          total_duration_label: '',
        },

        phases: [],

        terms_template_id: '',
      },
    };
  }

  return {
    projectId: plan.project_id || '',

    values: {
      Overview: {
        title: plan.title || 'Plan of Action',

        execution_description: plan.execution_description || '',

        total_duration_min_days: plan.total_duration_min_days ?? '',

        total_duration_max_days: plan.total_duration_max_days ?? '',

        total_duration_label: plan.total_duration_label || '',
      },

      phases: (plan.phases || []).map((phase, index) => {
        const poaPhase = phase.PlanOfActionPhase || {};

        return {
          id: crypto.randomUUID(),

          project_phase_id: phase.id,

          phase_number: phase.phase_number ?? index + 1,

          phase_code: phase.phase_code || '',

          title: phase.title || '',

          description: phase.description || '',

          duration_min_days: poaPhase.duration_min_days ?? '',

          duration_max_days: poaPhase.duration_max_days ?? '',

          parallel_work_note: poaPhase.parallel_work_note || '',

          inclusion_note: poaPhase.inclusion_note || '',
          details: poaPhase.details || '', // ← add
          gantt_start_offset_days: poaPhase.gantt_start_offset_days ?? 0,

          gantt_duration_days: poaPhase.gantt_duration_days ?? 0,

          sort_order: poaPhase.sort_order ?? index + 1,
        };
      }),


      terms_template_id: plan.terms_template_id || '',
    },
  };
};

/* ============================================================
   COMPONENT
============================================================ */

function CreatePhaseModal({ onClose, onCreated }) {
  const [createPhase, { isLoading }] = useCreateProjectPhaseMutation();
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    event.stopPropagation();
    if (isLoading) return;

    const fields = new FormData(event.currentTarget);
    const title = fields.get('title').trim();
    if (!title) {
      setError('Enter a phase name.');
      return;
    }

    setError('');
    try {
      const phase = await createPhase({ title }).unwrap();
      onCreated(phase);
      toast.success('Phase created and added to the plan.');
    } catch (err) {
      setError(err?.data?.message || 'Could not create the phase.');
    }
  }

  return (
    <AdminModal
      as="form"
      title="Create New Phase"
      subtitle="Save a reusable phase to the library and add it to this plan."
      icon={Plus}
      onClose={onClose}
      onSubmit={submit}
      busy={isLoading}
      footer={<ModalActions onCancel={onClose} submitting={isLoading} submitLabel="Create Phase" />}
    >
      <div className="inos-form-grid">
        <Field label="Phase Name" htmlFor="poa-new-phase-title" required full>
          <TextInput id="poa-new-phase-title" name="title" maxLength={255} required />
        </Field>
      </div>
      {error && <p role="alert" className="inos-error">{error}</p>}
    </AdminModal>
  );
}

export function PlanOfActionForm() {
  const { user } = useAuth();
  const [creatingPhase, setCreatingPhase] = useState(false);
  const navigate = useNavigate();

  /*
   * If id exists:
   *
   * /plan-of-actions/:id/edit
   *
   * otherwise:
   *
   * /plan-of-actions/new
   */
  const { id } = useParams();

  const isEditMode = Boolean(id);

  /* ============================================================
     AUTOSAVE KEY
  ============================================================ */

  const SAVE_KEY = isEditMode ? `bc.plan-of-action.edit.${id}` : 'bc.plan-of-action';

  /* ============================================================
     API QUERIES
  ============================================================ */

  const projectOptions = useGetProjectOptionsQuery(
    { includeArchived: isEditMode },
    { refetchOnReconnect: true },
  );

  const {
    data: existingPlanOfAction,
    isLoading: isLoadingPlan,
    isFetching: isFetchingPlan,
    error: planError,
  } = useGetPlanOfActionQuery(id, {
    skip: !isEditMode,
  });

  const [phaseSearch, setPhaseSearch] = useState('');

  const { data: projectPhases = [], isLoading: isLoadingPhases } = useGetProjectPhasesQuery({
    search: phaseSearch,
  });

  const { data: termsTemplates = [], refetch: refetchTermsTemplates } = useGetTermsTemplatesQuery();

  const [createTermsTemplate, { isLoading: isCreatingTerms }] = useCreateTermsTemplateMutation();
  const [updateTermsContent, { isLoading: isSavingTermsContent }] =
    useUpdateTermsTemplateContentMutation();

  /* ============================================================
     MUTATIONS
  ============================================================ */

  const [createPlanOfAction, { isLoading: isCreating }] = useCreatePlanOfActionMutation();

  const [updatePlanOfAction, { isLoading: isUpdating }] = useUpdatePlanOfActionMutation();

  const isSubmitting = isCreating || isUpdating;

  /* ============================================================
     PROJECT
  ============================================================ */

  // Preselect the project when opened from a project (?project_id=…)
  const [searchParams] = useSearchParams();
  const entryProjectId = searchParams.get('project_id') || searchParams.get('projectId') || '';

  /* ============================================================
     FORM STATE
  ============================================================ */

  // Selecting a project edits the current draft. The entry URL identifies its storage slot.
  const draftKey = `${SAVE_KEY}.${isEditMode ? id : entryProjectId || 'new'}`;
  const [values, setValues, draftStorage] = useAutoSave(draftKey, {
    Overview: {
      title: 'Plan of Action',
      execution_description: '',
      total_duration_min_days: '',
      total_duration_max_days: '',
      total_duration_label: '',
    },

    phases: [],
    terms_template_id: '',
  });
  const projectId = values.projectId ?? entryProjectId;
  const changeProject = (nextProjectId) =>
    setValues((current) => ({ ...current, projectId: nextProjectId }));
  useRefill({
    type: 'plan-of-action',
    label: 'Plan of Action',
    projectId,
    enabled: !isEditMode,
    editPath: (id) => `/crm/forms/plan-of-action/${id}/edit`,
  });
  const prefill = useSharedProjectData(projectId, 'plan', values, setValues, !isEditMode);

  /* ============================================================
     TERMS CREATE / EDIT STATE
  ============================================================ */

  const [termsCreateOpen, setTermsCreateOpen] = useState(false);
  const [termsCreateForm, setTermsCreateForm] = useState({
    name: '',
    scope: 'PROJECT',
    content_html: '',
  });
  const [termsCreatePreview, setTermsCreatePreview] = useState(false);

  const [editingTermsTemplate, setEditingTermsTemplate] = useState(null);
  const [termsEditContent, setTermsEditContent] = useState('');
  const [termsChangeNote, setTermsChangeNote] = useState('');
  const [termsEditPreview, setTermsEditPreview] = useState(false);

  /* ============================================================
     LOAD EXISTING POA FOR EDIT
  ============================================================ */

  useEffect(() => {
    if (!isEditMode) {
      return;
    }

    if (!existingPlanOfAction) {
      return;
    }

    const mapped = mapPlanOfActionToForm(existingPlanOfAction);
    setValues({ ...mapped.values, projectId: mapped.projectId });
  }, [isEditMode, existingPlanOfAction, setValues]);

  /* ============================================================
     ERROR LOADING POA
  ============================================================ */

  useEffect(() => {
    if (isEditMode && planError) {
      console.error('Failed to load Plan of Action:', planError);

      toast.error('Failed to load plan of action.');
    }
  }, [isEditMode, planError]);

  /* ============================================================
     FIELD CHANGE
  ============================================================ */

  const handleFieldChange = (section, key, value) => {
    setValues((prev) => {
      const nextSection = {
        ...(prev[section] || {}),
        [key]: value,
      };

      /*
       * Automatically calculate total duration label
       * whenever minimum or maximum duration changes.
       */
      if (
        section === 'Overview' &&
        (key === 'total_duration_min_days' || key === 'total_duration_max_days')
      ) {
        nextSection.total_duration_label = calculateDurationLabel(
          nextSection.total_duration_min_days,
          nextSection.total_duration_max_days,
        );
      }

      return {
        ...prev,
        [section]: nextSection,
      };
    });
  };

  /* ============================================================
     PHASES SECTION
  ============================================================ */

  const renderPhasesSection = () => {
    const selectedPhases = values.phases || [];

    /* ========================================================
       CHECK SELECTED
    ======================================================== */

    const isSelected = (phaseId) => {
      return selectedPhases.some((phase) => phase.project_phase_id === phaseId);
    };

    /* ========================================================
       ADD PHASE
    ======================================================== */

    const addPhase = (phase) => {
      if (!phase?.id) return;

      const localId = crypto.randomUUID();
      setValues((prev) => {
        const phases = prev.phases || [];
        if (phases.some((entry) => entry.project_phase_id === phase.id)) return prev;
        const nextOrder = phases.length + 1;
        return {
          ...prev,
          phases: [
            ...phases,
            {
              id: localId,
              project_phase_id: phase.id,
              phase_number: nextOrder,
              phase_code: phase.phase_code || '',
              title: phase.title || '',
              description: phase.description ?? '',
              duration_min_days: '',
              duration_max_days: '',
              parallel_work_note: '',
              inclusion_note: '',
              details: '',
              gantt_start_offset_days: 0,
              gantt_duration_days: 0,
              sort_order: nextOrder,
            },
          ],
        };
      });
    };

    /* ========================================================
       REMOVE PHASE
    ======================================================== */

    const removePhase = (phaseId) => {
      setValues((prev) => {
        const remaining = (prev.phases || []).filter((phase) => phase.project_phase_id !== phaseId);

        return {
          ...prev,

          phases: remaining.map((phase, index) => ({
            ...phase,

            phase_number: index + 1,

            sort_order: index + 1,
          })),
        };
      });
    };

    /* ========================================================
       MOVE PHASE
    ======================================================== */

    const movePhase = (index, direction) => {
      setValues((prev) => {
        const phases = [...(prev.phases || [])];

        const newIndex = direction === 'up' ? index - 1 : index + 1;

        if (newIndex < 0 || newIndex >= phases.length) {
          return prev;
        }

        [phases[index], phases[newIndex]] = [phases[newIndex], phases[index]];

        return {
          ...prev,

          phases: phases.map((phase, i) => ({
            ...phase,

            phase_number: i + 1,

            sort_order: i + 1,
          })),
        };
      });
    };

    /* ========================================================
       UPDATE PHASE
    ======================================================== */

    const updatePhase = (index, field, value) => {
      setValues((prev) => ({
        ...prev,

        phases: (prev.phases || []).map((phase, i) =>
          i === index
            ? {
                ...phase,
                [field]: value,
              }
            : phase,
        ),
      }));
    };

    /* ========================================================
       AVAILABLE PHASES
    ======================================================== */

    const availablePhases = projectPhases.filter((phase) => !isSelected(phase.id));

    /* ========================================================
       RENDER
    ======================================================== */

    return (
      <>
        <div className="inos-form-grid">
          <Field
            label="Find a Phase"
            hint="Search the phase library by code, title or description."
          >
            <label className="inos-search" style={{ maxWidth: 'none' }}>
              <Search aria-hidden />
              <input
                type="search"
                className="inos-input"
                value={phaseSearch}
                onChange={(e) => setPhaseSearch(e.target.value)}
                placeholder="e.g. P3 or civil"
                aria-label="Search Phases"
              />
            </label>
          </Field>

          <Field
            label="Add Phase"
            hint={`${selectedPhases.length} selected · ${availablePhases.length} available`}
          >
            <SelectInput
              value=""
              onChange={(e) => {
                const phaseId = e.target.value;

                if (!phaseId) {
                  return;
                }

                const phase = projectPhases.find((p) => p.id === phaseId);

                if (phase) {
                  addPhase(phase);
                }
              }}
              disabled={isLoadingPhases || availablePhases.length === 0}
              placeholder={
                isLoadingPhases
                  ? 'Loading phases…'
                  : availablePhases.length === 0
                    ? phaseSearch
                      ? 'No matching phases left to add'
                      : 'No phases available'
                    : '+ Select a phase to add…'
              }
            >
              {availablePhases.map((phase) => (
                <option key={phase.id} value={phase.id}>
                  {phase.title}
                </option>
              ))}
            </SelectInput>
          </Field>
        </div>

        {hasPermission(user, 'projects-phases', 'create') && (
          <div className="mt-3">
            <Button type="button" variant="secondary" icon={Plus} disabled={isSubmitting} onClick={() => setCreatingPhase(true)}>
              Create New Phase
            </Button>
          </div>
        )}
        {creatingPhase && (
          <CreatePhaseModal
            onClose={() => setCreatingPhase(false)}
            onCreated={(phase) => {
              addPhase(phase);
              setCreatingPhase(false);
            }}
          />
        )}

        {selectedPhases.length === 0 ? (
          <EmptyRows
            icon={ListOrdered}
            title="No Phases Selected Yet"
            text="Pick phases from the library above. You can reorder them and set durations after adding."
          />
        ) : (
          <div className="crmf-rows">
            {selectedPhases.map((phase, index) => (
              <RowCard
                key={phase.project_phase_id}
                index={index + 1}
                title={
                  <>
                    {phase.phase_code ? `${phase.phase_code} · ` : ''}
                    {phase.title}
                  </>
                }
                meta={
                  calculateDurationLabel(phase.duration_min_days, phase.duration_max_days) ||
                  undefined
                }
                onRemove={() => removePhase(phase.project_phase_id)}
                removeLabel="Remove Phase"
                actions={
                  <>
                    <IconButton
                      label="Move Up"
                      disabled={index === 0}
                      onClick={() => movePhase(index, 'up')}
                    >
                      <ChevronUp />
                    </IconButton>
                    <IconButton
                      label="Move Down"
                      disabled={index === selectedPhases.length - 1}
                      onClick={() => movePhase(index, 'down')}
                    >
                      <ChevronDown />
                    </IconButton>
                  </>
                }
              >
                {phase.description && (
                  <p className="inos-hint" style={{ margin: 0 }}>
                    {phase.description}
                  </p>
                )}

                <div className="inos-form-grid">
                  <Field label="Minimum Duration" hint="Days">
                    <TextInput
                      type="number"
                      min="0"
                      inputMode="numeric"
                      value={phase.duration_min_days}
                      onChange={(e) =>
                        updatePhase(
                          index,
                          'duration_min_days',
                          e.target.value === '' ? '' : Number(e.target.value),
                        )
                      }
                      placeholder="e.g. 30"
                    />
                  </Field>

                  <Field label="Maximum Duration" hint="Days">
                    <TextInput
                      type="number"
                      min="0"
                      inputMode="numeric"
                      value={phase.duration_max_days}
                      onChange={(e) =>
                        updatePhase(
                          index,
                          'duration_max_days',
                          e.target.value === '' ? '' : Number(e.target.value),
                        )
                      }
                      placeholder="e.g. 45"
                    />
                  </Field>

                  <Field label="Parallel Work Note" optional>
                    <TextInput
                      value={phase.parallel_work_note}
                      onChange={(e) => updatePhase(index, 'parallel_work_note', e.target.value)}
                      placeholder="e.g. Overall material selection in parallel"
                    />
                  </Field>

                  <Field label="Inclusion Note" optional>
                    <TextInput
                      value={phase.inclusion_note}
                      onChange={(e) => updatePhase(index, 'inclusion_note', e.target.value)}
                      placeholder="e.g. Includes paint 1st coat"
                    />
                  </Field>
                  <Field
                    label="Details"
                    optional
                    full
                    hint="Scope, deliverables or anything the client should know about this phase."
                  >
                    <TextArea
                      style={{ minHeight: 90 }}
                      value={phase.details}
                      onChange={(e) => updatePhase(index, 'details', e.target.value)}
                      placeholder="e.g. Includes site survey, material sampling and vendor finalisation."
                    />
                  </Field>
                </div>
              </RowCard>
            ))}
          </div>
        )}
      </>
    );
  };

  /* ============================================================
     TERMS SECTION — select + add + edit
  ============================================================ */

  const resetTermsCreateForm = () => {
    setTermsCreateForm({
      name: '',
      scope: 'PROJECT',
      content_html: '',
    });
    setTermsCreatePreview(false);
  };

  const handleCreateTermsTemplate = async () => {
    if (!termsCreateForm.name.trim() || !termsCreateForm.content_html.trim()) {
      toast.error('Name and content are required');
      return;
    }

    try {
      const created = await createTermsTemplate({
        ...termsCreateForm,
        name: termsCreateForm.name.trim(),
        content_html: textToTermsHtml(termsCreateForm.content_html),
      }).unwrap();
      toast.success('Terms template created');
      setTermsCreateOpen(false);
      resetTermsCreateForm();
      await refetchTermsTemplates();

      if (created?.id) {
        setValues((prev) => ({
          ...prev,
          terms_template_id: created.id,
        }));
      }
    } catch {
      toast.error('Failed to create terms template');
    }
  };

  const openEditTermsContent = (template) => {
    setEditingTermsTemplate(template);
    setTermsEditContent(termsToText(template.content_html));
    setTermsChangeNote('');
    setTermsEditPreview(false);
  };

  const handleSaveTermsContent = async () => {
    if (!editingTermsTemplate) return;

    if (!termsEditContent.trim()) {
      toast.error("Content can't be empty");
      return;
    }

    try {
      await updateTermsContent({
        id: editingTermsTemplate.id,
        content_html: textToTermsHtml(termsEditContent),
        change_note: termsChangeNote || undefined,
      }).unwrap();

      toast.success(`Saved as Rev ${(editingTermsTemplate.current_version || 1) + 1}`);
      setEditingTermsTemplate(null);
      await refetchTermsTemplates();
    } catch {
      toast.error('Failed to save terms changes');
    }
  };

  const renderTermsSection = () => {
    const selectedId = values.terms_template_id;

    const termsEditor = (value, setValue, preview, setPreview, placeholder) => (
      <>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <Button
            variant="ghost"
            size="sm"
            icon={preview ? Code : Eye}
            onClick={() => setPreview((v) => !v)}
          >
            {preview ? 'Edit' : 'Preview'}
          </Button>
        </div>
        {preview ? (
          <div className="crmf-preview prose prose-sm max-w-none">
            {value.trim() ? (
              <TermsFullDisplay htmlContent={textToTermsHtml(value)} />
            ) : (
              <p className="inos-hint">Enter content to see a preview…</p>
            )}
          </div>
        ) : (
          <TextArea
            style={{ minHeight: 160 }}
            placeholder={placeholder}
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        )}
      </>
    );

    return (
      <>
        {/* Create panel */}
        {termsCreateOpen && (
          <RowCard
            title="New Terms Template"
            actions={
              <IconButton
                label="Close"
                onClick={() => {
                  setTermsCreateOpen(false);
                  resetTermsCreateForm();
                }}
              >
                <X />
              </IconButton>
            }
          >
            <div className="inos-form-grid">
              <Field label="Template Name" required>
                <TextInput
                  placeholder="e.g. Standard residential terms"
                  value={termsCreateForm.name}
                  onChange={(e) => setTermsCreateForm((f) => ({ ...f, name: e.target.value }))}
                />
              </Field>

              <Field label="Used for">
                <SelectInput
                  value={termsCreateForm.scope}
                  onChange={(e) => setTermsCreateForm((f) => ({ ...f, scope: e.target.value }))}
                >
                  <option value="GLOBAL">Global</option>
                  <option value="PROJECT">Projects</option>
                  <option value="CLIENT">Clients</option>
                  <option value="BOQ">Bill of quantities</option>
                  <option value="ESTIMATE">Estimates</option>
                </SelectInput>
              </Field>

              <Field label="Terms Content" required full hint="Write one term per line.">
                {termsEditor(
                  termsCreateForm.content_html,
                  (v) =>
                    setTermsCreateForm((f) => ({
                      ...f,
                      content_html: typeof v === 'function' ? v(f.content_html) : v,
                    })),
                  termsCreatePreview,
                  setTermsCreatePreview,
                  `All quantities are approximate and subject to site verification.
Rates include labour, material, tools, and equipment unless otherwise specified.
Any variation in scope shall be treated as extra work.`,
                )}
              </Field>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <Button
                variant="ghost"
                onClick={() => {
                  setTermsCreateOpen(false);
                  resetTermsCreateForm();
                }}
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                onClick={handleCreateTermsTemplate}
                disabled={isCreatingTerms}
              >
                {isCreatingTerms ? 'Creating…' : 'Create Template'}
              </Button>
            </div>
          </RowCard>
        )}

        {/* Edit panel */}
        {editingTermsTemplate && (
          <RowCard
            title={`Edit “${editingTermsTemplate.name}”`}
            meta={`Saving creates Rev ${(editingTermsTemplate.current_version || 1) + 1}`}
            actions={
              <IconButton label="Close" onClick={() => setEditingTermsTemplate(null)}>
                <X />
              </IconButton>
            }
          >
            <p className="inos-hint" style={{ margin: 0 }}>
              Documents that already used an earlier revision keep their original text.
            </p>

            <Field label="Content" required>
              {termsEditor(
                termsEditContent,
                setTermsEditContent,
                termsEditPreview,
                setTermsEditPreview,
                '',
              )}
            </Field>

            <Field label="Change Note" optional hint="Describe what changed, for revision history.">
              <TextInput
                placeholder="e.g. Updated payment terms clause"
                value={termsChangeNote}
                onChange={(e) => setTermsChangeNote(e.target.value)}
              />
            </Field>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <Button variant="ghost" onClick={() => setEditingTermsTemplate(null)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                onClick={handleSaveTermsContent}
                disabled={isSavingTermsContent}
              >
                {isSavingTermsContent ? 'Saving…' : 'Save as New Revision'}
              </Button>
            </div>
          </RowCard>
        )}

        {/* Template list */}
        {termsTemplates.length === 0 && !termsCreateOpen ? (
          <EmptyRows
            icon={FileText}
            title="No Terms Templates Yet"
            text="Create a template once and reuse it across plans."
            action={
              <Button
                variant="soft"
                icon={Plus}
                onClick={() => {
                  resetTermsCreateForm();
                  setTermsCreateOpen(true);
                }}
              >
                Create first template
              </Button>
            }
          />
        ) : (
          <div
            className="inos-choices"
            role="radiogroup"
            aria-label="Terms Template"
            style={{ gridTemplateColumns: '1fr' }}
          >
            {termsTemplates.map((template) => {
              const isSelected = selectedId === template.id;

              return (
                <div
                  key={template.id}
                  className="inos-choice"
                  aria-checked={isSelected}
                  style={{ padding: '8px 8px 8px 12px' }}
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() =>
                      setValues((prev) => ({
                        ...prev,
                        terms_template_id: template.id,
                      }))
                    }
                    style={{
                      flex: 1,
                      minWidth: 0,
                      textAlign: 'left',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                    }}
                  >
                    {isSelected ? (
                      <CheckCircle2 size={18} aria-hidden />
                    ) : (
                      <span
                        className="crmf-nav__dot"
                        style={{ width: 18, height: 18 }}
                        aria-hidden
                      />
                    )}
                    <span style={{ minWidth: 0 }}>
                      <span style={{ display: 'block', color: 'var(--text)' }}>
                        {template.name}
                      </span>
                      <span className="inos-hint" style={{ fontWeight: 500 }}>
                        {prettyStatus(template.scope)} · Rev {template.current_version}
                      </span>
                    </span>
                  </button>

                  <IconButton
                    label="Edit Content"
                    onClick={() => {
                      setTermsCreateOpen(false);
                      openEditTermsContent(template);
                    }}
                  >
                    <Pencil />
                  </IconButton>
                </div>
              );
            })}
          </div>
        )}
      </>
    );
  };

  /* ============================================================
     SECTION ROUTER
  ============================================================ */

  const renderSection = (section) => {
    if (section.type === 'phases') {
      return renderPhasesSection();
    }

    if (section.type === 'terms') {
      return renderTermsSection();
    }

    return null;
  };

  /* ============================================================
     SUBMIT
  ============================================================ */

  const handleSubmit = async () => {
    /* ======================================================
       PROJECT VALIDATION
    ====================================================== */

    if (!projectId) {
      return toast.error('Please select a project.');
    }

    /* ======================================================
       UUID VALIDATION
    ====================================================== */

    const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

    if (!UUID_REGEX.test(projectId)) {
      console.error('Invalid projectId:', projectId);

      return toast.error('Selected project has an invalid ID.');
    }

    /* ======================================================
       PHASE VALIDATION
    ====================================================== */

    if (!values.phases?.length) {
      return toast.error('Add at least one phase.');
    }

    /*
     * Every phase must reference an existing
     * reusable ProjectPhase.
     */
    const invalidPhase = values.phases.find(
      (phase) => !phase.project_phase_id || !UUID_REGEX.test(phase.project_phase_id),
    );

    if (invalidPhase) {
      console.error('Invalid phase:', invalidPhase);

      return toast.error('One or more selected phases have an invalid project phase ID.');
    }

    const overview = values.Overview || {};

    /* ======================================================
       PAYLOAD
    ====================================================== */

    const payload = {
      /*
       * Backend DTO expects project_id.
       */
      project_id: projectId,

      /*
       * OVERVIEW
       */
      title: overview.title || 'Plan of Action',

      execution_description: overview.execution_description || undefined,

      total_duration_min_days: toNumberOrUndefined(overview.total_duration_min_days),

      total_duration_max_days: toNumberOrUndefined(overview.total_duration_max_days),

      total_duration_label: overview.total_duration_label || undefined,

      /*
       * TERMS
       */
      ...(values.terms_template_id
        ? {
            terms_template_id: values.terms_template_id,
          }
        : {}),

      /* ====================================================
         PHASES
      ==================================================== */

      phases: values.phases.map(({ id: localId, project_phase_id, ...phase }) => ({
        /*
         * IMPORTANT:
         * Send the reusable ProjectPhase UUID.
         */
        project_phase_id,

        /*
         * Existing master phase information.
         */
        phase_number: Number(phase.phase_number),

        phase_code: phase.phase_code,

        title: phase.title,

        description: phase.description || undefined,

        /*
         * POA configuration.
         */
        duration_min_days: toNumberOrUndefined(phase.duration_min_days),

        duration_max_days: toNumberOrUndefined(phase.duration_max_days),

        parallel_work_note: phase.parallel_work_note || undefined,

        inclusion_note: phase.inclusion_note || undefined,
        details: phase.details || undefined, // ← add
        gantt_start_offset_days: toNumberOrUndefined(phase.gantt_start_offset_days) ?? 0,

        gantt_duration_days: toNumberOrUndefined(phase.gantt_duration_days) ?? 0,
      })),
    };

    /* ======================================================
       DEBUG
    ====================================================== */

    console.log('Plan of Action payload:', payload);

    /* ======================================================
       SAVE
    ====================================================== */

    try {
      let plan;

      /* ====================================================
         EDIT
      ==================================================== */

      if (isEditMode) {
        plan = await updatePlanOfAction({
          id,
          ...payload,
        }).unwrap();

        toast.success('Plan of action updated successfully.');
      } else {
        /* ==================================================
           CREATE
        ================================================== */

        plan = await createPlanOfAction(payload).unwrap();

        toast.success('Plan of action created successfully.');
      }

      /* ======================================================
         CLEAR AUTOSAVE
      ====================================================== */

      draftStorage.removeItem(draftKey);

      /* ======================================================
         REDIRECT
      ====================================================== */

      navigate(`/plan-of-actions/${plan?.id || id}`);
    } catch (error) {
      console.error('Plan of Action save failed:', error);

      /*
       * Show backend validation message
       * when available.
       */
      const backendMessage = error?.data?.message || error?.error || null;

      if (Array.isArray(backendMessage)) {
        toast.error(backendMessage.join(', '));
      } else {
        toast.error(
          backendMessage ||
            (isEditMode ? 'Failed to update Plan of Action.' : 'Failed to create Plan of Action.'),
        );
      }
    }
  };

  /* ============================================================
     LOADING EXISTING POA
  ============================================================ */

  if (isEditMode && (isLoadingPlan || isFetchingPlan)) {
    return (
      <Page width="form">
        <EmptyState icon={Loader2} title="Loading Plan of action…" />
      </Page>
    );
  }

  /* ============================================================
     ERROR STATE
  ============================================================ */

  if (isEditMode && planError && !existingPlanOfAction) {
    return (
      <Page width="form">
        <EmptyState
          icon={AlertCircle}
          title="Failed to Load Plan of Action"
          text="It may have been deleted, or the connection dropped."
          action={
            <Button onClick={() => navigate('/crm/plan-of-action/all')}>
              Back to plans of action
            </Button>
          }
        />
      </Page>
    );
  }

  /* ============================================================
     RENDER
  ============================================================ */

  const overviewValues = values.Overview || {};

  const sectionMeta = {
    Overview: {
      description:
        'Name the plan and give the overall duration range. The duration label is worked out for you.',
      done: Boolean(
        overviewValues.execution_description?.trim() ||
        overviewValues.total_duration_min_days !== '' ||
        overviewValues.total_duration_max_days !== '',
      ),
    },
    Phases: {
      description: 'Pick phases from the library, order them and set how long each takes.',
      done: (values.phases || []).length > 0,
      count: (values.phases || []).length,
    },
    'Terms & Conditions': {
      description:
        'Attach a terms template. Templates are versioned, so saved documents keep their wording.',
      done: Boolean(values.terms_template_id),
      actions: (
        <Button
          variant="soft"
          size="sm"
          icon={Plus}
          onClick={() => {
            resetTermsCreateForm();
            setTermsCreateOpen(true);
            setEditingTermsTemplate(null);
          }}
        >
          New Template
        </Button>
      ),
    },
  };

  const handleSaveDraft = () => {
    try {
      draftStorage.setItem(draftKey, JSON.stringify(values));
      toast.success('Draft saved on this device.');
    } catch {
      toast.error('Could not save the draft.');
    }
  };

  return (
    <PlanOfActionSectionForm
      title={isEditMode ? 'Edit Plan of Action' : 'Plan of Action'}
      subtitle={
        <>
          {isEditMode
            ? 'Update the phases and terms. Saving updates the plan of action document.'
            : 'Set out how the project will run — phases, durations and terms. Produces the plan of action document.'}
          <PrefillNotice prefill={prefill} />
        </>
      }
      crumbs={[
        { label: 'CRM', to: '/crm' },
        { label: 'Forms' },
        { label: isEditMode ? 'Edit plan of action' : 'Plan of action' },
      ]}
      sectionMeta={sectionMeta}
      onSaveDraft={handleSaveDraft}
      submitLabel={isEditMode ? 'Update Plan of Action' : 'Save Plan of Action'}
      sections={POA_SECTIONS}
      values={values}
      onFieldChange={handleFieldChange}
      projectOptions={projectOptions}
      projectId={projectId}
      onProjectChange={changeProject}
      onSubmit={handleSubmit}
      isSubmitting={isSubmitting}
      renderSection={renderSection}
    />
  );
}
