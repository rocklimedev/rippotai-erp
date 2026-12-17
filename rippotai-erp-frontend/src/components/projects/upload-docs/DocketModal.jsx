import { formatRevision } from '@/lib/format-revision';
// Drawing docket: pick a project + trade (e.g. Electrical) and get ONE PDF with
// the latest version of every drawing in that trade.
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Download, Eye } from 'lucide-react';
import { Button, Field, SelectInput } from '@/components/inos';
import { Modal } from '@/components/projects/_projects-ui';
import { openInNewTab } from '@/components/record-context/openFile';
import { saveBlob } from './uploadDocs';

const NONE = '__none__';
const WHOLE_PHASE = '__whole_phase__';

export default function DocketModal({
  cfg,
  rows,
  onClose,
  initialProjectId,
  initialTradeId,
  phaseCode,
  constructionOnly = false,
}) {
  const projects = useMemo(() => {
    const m = new Map();
    rows.filter((r) => r.hasFile).forEach((r) => m.set(r.projectId, r.projectName));
    return [...m]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => String(a.name).localeCompare(String(b.name)));
  }, [rows]);
  const [projectId, setProjectId] = useState(
    projects.some((p) => p.id === initialProjectId) ? initialProjectId : projects[0]?.id || '',
  );

  const trades = useMemo(() => {
    const m = new Map();
    rows
      .filter((r) => r.hasFile && r.projectId === projectId && r.typeId)
      .forEach((r) =>
        m.set(r.typeId, {
          id: r.typeId,
          name: r.typeName,
          count: (m.get(r.typeId)?.count || 0) + 1,
        }),
      );
    const categories = [...m.values()].sort((a, b) => String(a.name).localeCompare(String(b.name)));
    const count = rows.filter((r) => r.hasFile && r.projectId === projectId).length;
    if (phaseCode && count) {
      const wholePhase = {
        id: WHOLE_PHASE,
        name: constructionOnly ? 'For Construction set' : 'All drawings in this phase',
        count,
      };
      return constructionOnly ? [wholePhase] : [wholePhase, ...categories];
    }
    return categories;
  }, [rows, projectId, phaseCode, constructionOnly]);
  const [tradeId, setTradeId] = useState(initialTradeId || '');
  const trade = trades.find((t) => t.id === tradeId) || trades[0];
  const wholePhase = trade?.id === WHOLE_PHASE;

  const drawings = rows
    .filter((r) => trade && r.hasFile && r.projectId === projectId && (wholePhase || r.typeId === trade.id))
    .sort((a, b) => String(a.title).localeCompare(String(b.title), undefined, { numeric: true }));

  const [busy, setBusy] = useState(false);
  const params = new URLSearchParams({ projectId });
  if (wholePhase) params.set('phaseCode', phaseCode);
  else if (trade) params.set('documentTypeId', trade.id);
  if (constructionOnly) params.set('construction', '1');
  const path = trade ? `/drawings/docket?${params}` : null;
  const name = `${trade?.name || 'Drawings'} - ${projects.find((p) => p.id === projectId)?.name || ''}.pdf`;

  const download = async () => {
    setBusy(true);
    try {
      await saveBlob(path, name);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={`${cfg.name} — single PDF`}
      description={constructionOnly
        ? 'Issued revisions merged into one PDF.'
        : 'Latest uploaded revisions for the selected category or phase, merged into one PDF.'}
      width={620}
      testId="docket-modal"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
          <Button
            variant="secondary"
            icon={Eye}
            disabled={!path}
            onClick={() => openInNewTab(`${path}&inline=1`, { title: name })}
            data-testid="docket-view"
          >
            View PDF
          </Button>
          <Button
            variant="primary"
            icon={Download}
            disabled={!path}
            loading={busy}
            onClick={download}
            data-testid="docket-download"
          >
            Download PDF
          </Button>
        </>
      }
    >
      <div className="inos-form-grid">
        <Field label="Project" required>
          <SelectInput
            value={projectId}
            onChange={(e) => {
              setProjectId(e.target.value);
              setTradeId('');
            }}
            data-testid="docket-project"
          >
            {!projects.length && <option value="">No drawings uploaded yet</option>}
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </SelectInput>
        </Field>
        <Field label="Trade / Category" required>
          <SelectInput
            value={trade?.id || NONE}
            onChange={(e) => setTradeId(e.target.value)}
            data-testid="docket-trade"
          >
            {!trades.length && <option value={NONE}>No categories</option>}
            {trades.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.count})
              </option>
            ))}
          </SelectInput>
        </Field>
      </div>
      {!!drawings.length && (
        <table className="docket-list" data-testid="docket-drawings">
          <thead>
            <tr>
              <th>#</th>
              <th>Drawing</th>
              <th>Latest Revision</th>
            </tr>
          </thead>
          <tbody>
            {drawings.map((d, i) => (
              <tr key={d.id}>
                <td>{i + 1}</td>
                <td>{d.title || d.typeName}</td>
                <td>
                  <strong>{formatRevision(d.version)}</strong>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Modal>
  );
}
