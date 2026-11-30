import { useState } from 'react';
import { Download, PenLine, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { useGetContractTemplatesQuery, useSaveContractTemplateMutation } from '@/api/documents/contract-templates.api';
import { Button, Field, SelectInput, TextArea, TextInput } from '@/components/inos';
import { Modal } from '@/components/projects/_projects-ui';
import { usePermission } from '@/hooks/use-permission';
import { errMessage } from '@/pages/design-studio/drawingUtils';
import { saveBlob, useProjectsList } from './uploadDocs';

export default function ContractTemplateModal({ cfg, onClose, projectId: fixedProjectId }) {
  const { data: templates = [], isFetching, isError } = useGetContractTemplatesQuery(cfg.key);
  const canSave = usePermission('settings', 'update');
  const [save, { isLoading: saving }] = useSaveContractTemplateMutation();
  const [selectedId, setSelectedId] = useState('');
  const [projectId, setProjectId] = useState(fixedProjectId || '');
  const { projects } = useProjectsList();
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
      await saveBlob(`/contract-templates/${cfg.key}/${selected.id}/download`, `${selected.name}.pdf`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notes, projectId: projectId || undefined, ...(sign ? { signatureName: signatureName.trim(), consentToSign: consent } : {}) }),
      });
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
      title={`Download ${cfg.name.toLowerCase()} template`}
      width={620}
      onClose={() => !busy && onClose()}
      footer={
        <>
          <Button variant="ghost" disabled={busy} onClick={onClose}>Close</Button>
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
            disabled={busy || isFetching || !selected || (signing && (!signatureName.trim() || !consent))}
            loading={downloading === 'signed'}
            onClick={() => signing ? download(true) : setSigning(true)}
          >
            {signing ? 'E-sign & download' : 'E-sign'}
          </Button>
        </>
      }
    >
      {!fixedProjectId && (
        <Field label="Project" htmlFor="contract-template-project" optional>
          <SelectInput id="contract-template-project" value={projectId} disabled={busy} onChange={(event) => { setProjectId(event.target.value); setConsent(false); }}>
            <option value="">General template</option>
            {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
          </SelectInput>
        </Field>
      )}
      <Field label="Saved template" htmlFor="contract-template">
        <SelectInput
          id="contract-template"
          value={selected?.id || ''}
          disabled={busy || isFetching || !templates.length}
          onChange={(event) => { setSelectedId(event.target.value); setConsent(false); }}
        >
          {!templates.length && <option value="">{isFetching ? 'Loading templates…' : isError ? 'Could not load templates' : 'No templates saved'}</option>}
          {templates.map((template) => <option key={template.id} value={template.id}>{template.name}</option>)}
        </SelectInput>
      </Field>
      <Field label="Add notes" htmlFor="contract-template-notes" optional hint="Notes appear before the template pages in the downloaded PDF.">
        <TextArea
          id="contract-template-notes"
          rows={5}
          maxLength={10000}
          value={notes}
          disabled={busy}
          onChange={(event) => { setNotes(event.target.value); setConsent(false); }}
        />
      </Field>
      {signing && (
        <>
          <Field label="Full name for signature" htmlFor="contract-signature-name" required hint="The PDF uses the signature image saved in your ERP settings.">
            <TextInput
              id="contract-signature-name"
              value={signatureName}
              maxLength={100}
              disabled={!!busy}
              onChange={(event) => { setSignatureName(event.target.value); setConsent(false); }}
            />
          </Field>
          <label>
            <input type="checkbox" checked={consent} disabled={!!busy} onChange={(event) => setConsent(event.target.checked)} />
            {' '}I have reviewed this document and intend to sign it electronically.
          </label>
        </>
      )}
      {canSave && (adding ? (
        <form className="sdu" onSubmit={saveTemplate}>
          <Field label="Template name" htmlFor="contract-template-name" required>
            <TextInput id="contract-template-name" required maxLength={160} value={name} disabled={busy} onChange={(event) => setName(event.target.value)} />
          </Field>
          <Field label="Template PDF" htmlFor="contract-template-file" required hint="Up to 10 MB.">
            <input id="contract-template-file" type="file" accept=".pdf,application/pdf" required disabled={busy} onChange={(event) => setFile(event.target.files?.[0] || null)} />
          </Field>
          <div className="sdu-actions">
            <Button variant="ghost" type="button" disabled={busy} onClick={() => { setAdding(false); setFile(null); }}>Cancel</Button>
            <Button variant="secondary" type="submit" loading={saving} disabled={downloading || !file || !name.trim()}>Save template</Button>
          </div>
        </form>
      ) : (
        <Button variant="secondary" icon={Plus} disabled={busy} onClick={() => setAdding(true)}>Add template</Button>
      ))}
    </Modal>
  );
}
