import { useState } from 'react';
import { Download, PenLine, Plus } from 'lucide-react';
import { toast } from 'sonner';
import {
  useGetContractTemplatesQuery,
  useSaveContractTemplateMutation,
} from '@/api/documents/contract-templates.api';
import { Button, Field, FormSection, SelectInput, TextArea, TextInput } from '@/components/inos';
import { Modal } from '@/components/projects/_projects-ui';
import { usePermission } from '@/hooks/use-permission';
import { errMessage } from '@/pages/design-studio/drawingUtils';
import { saveBlob, useProjectsList } from './uploadDocs';
import { preDesignSteps, usePreDesign } from './pre-design-data';
import { StageRail } from './StageRail';

/** The project's Pre Design status, so the contract is issued against what the design stage produced. */
function PreDesignContext({ projectId, projectName }) {
  const { latest } = usePreDesign(projectId);
  const steps = preDesignSteps(latest, projectId);
  const done = steps.filter((s) => s.done).length;
  return (
    <div
      className="inos-card inos-card--inset"
      style={{ padding: '14px 16px', marginBottom: 16, display: 'grid', gap: 12 }}
      data-testid="contract-predesign-context"
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'baseline',
          gap: 12,
        }}
      >
        <div>
          <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)' }}>
            {projectName || 'This project'}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-3)' }}>
            Pre Design · {done} of {steps.length} steps uploaded
          </div>
        </div>
      </div>
      <StageRail steps={steps} compact />
    </div>
  );
}

export default function ContractTemplateModal({ cfg, onClose, projectId: fixedProjectId }) {
  const { data: templates = [], isFetching, isError } = useGetContractTemplatesQuery(cfg.key);
  const canSave = usePermission('settings', 'update');
  const [save, { isLoading: saving }] = useSaveContractTemplateMutation();
  const [selectedId, setSelectedId] = useState('');
  const [projectId, setProjectId] = useState(fixedProjectId || '');
  const { projects, byId } = useProjectsList();
  const [notes, setNotes] = useState('');
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [file, setFile] = useState(null);
  const [downloading, setDownloading] = useState(null);
  const [signing, setSigning] = useState(false);
  const [signatureName, setSignatureName] = useState('');
  const [consent, setConsent] = useState(false);
  const selected = templates.find((template) => template.id === selectedId) || templates[0];
  const busy = saving || !!downloading;
  const contextProjectId = fixedProjectId || projectId;
  const contextProject = contextProjectId ? byId[contextProjectId] : null;

  async function saveTemplate(event) {
    event.preventDefault();
    if (busy || !name.trim() || !file) return;
    if (file.size > 10 * 1024 * 1024) {
      toast.error('Choose a PDF no larger than 10 MB.');
      return;
    }
    try {
      const template = await save({ kind: cfg.key, name: name.trim(), file }).unwrap();
      setSelectedId(template.id);
      setConsent(false);
      setAdding(false);
      setName('');
      setFile(null);
      toast.success('Template saved');
    } catch (error) {
      toast.error(errMessage(error, 'Could not save the template.'));
    }
  }

  async function download(sign = false) {
    if (busy || !selected || isFetching || (sign && (!signatureName.trim() || !consent))) return;
    setDownloading(sign ? 'signed' : 'unsigned');
    try {
      await saveBlob(
        `/contract-templates/${cfg.key}/${selected.id}/download`,
        `${selected.name}.pdf`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            notes,
            projectId: projectId || undefined,
            ...(sign ? { signatureName: signatureName.trim(), consentToSign: consent } : {}),
          }),
        },
      );
      if (sign) setConsent(false);
    } catch (error) {
      toast.error(error.message || 'Could not download the template.');
    } finally {
      setDownloading(null);
    }
  }

  return (
    <Modal
      open
      title={
        contextProject
          ? `Contract for ${contextProject.name}`
          : `Download ${cfg.name.toLowerCase()} template`
      }
      width={680}
      onClose={() => !busy && onClose()}
      footer={
        <>
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            Close
          </Button>
          <Button
            variant={signing ? 'secondary' : 'primary'}
            icon={Download}
            onClick={() => download()}
            disabled={busy || isFetching || !selected}
            loading={downloading === 'unsigned'}
          >
            Download PDF
          </Button>
          <Button
            variant={signing ? 'primary' : 'secondary'}
            icon={PenLine}
            disabled={
              busy || isFetching || !selected || (signing && (!signatureName.trim() || !consent))
            }
            loading={downloading === 'signed'}
            onClick={() => (signing ? download(true) : setSigning(true))}
          >
            {signing ? 'E-sign & download' : 'E-sign'}
          </Button>
        </>
      }
    >
      {contextProjectId && (
        <PreDesignContext projectId={contextProjectId} projectName={contextProject?.name} />
      )}

      <FormSection
        step={1}
        title="Template"
        description="Pick the saved contract this project uses."
      >
        {!fixedProjectId && (
          <Field label="Project" htmlFor="contract-template-project" optional>
            <SelectInput
              id="contract-template-project"
              value={projectId}
              disabled={busy}
              onChange={(event) => {
                setProjectId(event.target.value);
                setConsent(false);
              }}
            >
              <option value="">General template</option>
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </SelectInput>
          </Field>
        )}
        <Field label="Saved template" htmlFor="contract-template">
          <SelectInput
            id="contract-template"
            value={selected?.id || ''}
            disabled={busy || isFetching || !templates.length}
            onChange={(event) => {
              setSelectedId(event.target.value);
              setConsent(false);
            }}
          >
            {!templates.length && (
              <option value="">
                {isFetching
                  ? 'Loading templates…'
                  : isError
                    ? 'Could not load templates'
                    : 'No templates saved'}
              </option>
            )}
            {templates.map((template) => (
              <option key={template.id} value={template.id}>
                {template.name}
              </option>
            ))}
          </SelectInput>
        </Field>
        {canSave && !adding && (
          <div style={{ gridColumn: '1 / -1' }}>
            <Button variant="secondary" icon={Plus} disabled={busy} onClick={() => setAdding(true)}>
              Add template
            </Button>
          </div>
        )}
        {canSave && adding && (
          <form className="sdu" onSubmit={saveTemplate} style={{ gridColumn: '1 / -1' }}>
            <Field label="Template name" htmlFor="contract-template-name" required>
              <TextInput
                id="contract-template-name"
                required
                maxLength={160}
                value={name}
                disabled={busy}
                onChange={(event) => setName(event.target.value)}
              />
            </Field>
            <Field
              label="Template PDF"
              htmlFor="contract-template-file"
              required
              hint="Up to 10 MB."
            >
              <input
                id="contract-template-file"
                type="file"
                accept=".pdf,application/pdf"
                required
                disabled={busy}
                onChange={(event) => setFile(event.target.files?.[0] || null)}
              />
            </Field>
            <div className="sdu-actions">
              <Button
                variant="ghost"
                type="button"
                disabled={busy}
                onClick={() => {
                  setAdding(false);
                  setFile(null);
                }}
              >
                Cancel
              </Button>
              <Button
                variant="secondary"
                type="submit"
                loading={saving}
                disabled={downloading || !file || !name.trim()}
              >
                Save template
              </Button>
            </div>
          </form>
        )}
      </FormSection>

      <FormSection
        step={2}
        title="Notes"
        description="Appear before the template pages in the PDF."
      >
        <Field label="Notes" htmlFor="contract-template-notes" optional full>
          <TextArea
            id="contract-template-notes"
            rows={4}
            maxLength={10000}
            value={notes}
            disabled={busy}
            onChange={(event) => {
              setNotes(event.target.value);
              setConsent(false);
            }}
          />
        </Field>
      </FormSection>

      {signing && (
        <FormSection
          step={3}
          title="Sign"
          description="Optional. The PDF uses the signature saved in your ERP settings."
        >
          <Field label="Full name for signature" htmlFor="contract-signature-name" required full>
            <TextInput
              id="contract-signature-name"
              value={signatureName}
              maxLength={100}
              disabled={!!busy}
              onChange={(event) => {
                setSignatureName(event.target.value);
                setConsent(false);
              }}
            />
          </Field>
          <label
            style={{
              gridColumn: '1 / -1',
              display: 'flex',
              gap: 8,
              alignItems: 'flex-start',
              fontSize: 13,
            }}
          >
            <input
              type="checkbox"
              checked={consent}
              disabled={!!busy}
              onChange={(event) => setConsent(event.target.checked)}
            />
            <span>I have reviewed this document and intend to sign it electronically.</span>
          </label>
        </FormSection>
      )}
    </Modal>
  );
}
