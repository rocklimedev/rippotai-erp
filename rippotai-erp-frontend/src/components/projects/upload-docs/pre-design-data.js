// Pre Design data: step order, copy, and project-level progress derived from upload rows.
import { useMemo } from 'react';
import { PRE_DESIGN_SLOTS } from '@/config/projectDocuments';
import { useUploadRows } from './uploadDocs';
import { useGetDocMetaQuery } from '@/api/doc-flow/doc-flow.api';
import { usePermission } from '@/hooks/use-permission';
import { isPreDesignSlotReady } from '@/lib/project-document-status';

export const UPLOAD_SLOTS = PRE_DESIGN_SLOTS.filter((s) => s.kind === 'upload');

// Short rail label and a one-line purpose per step, so each step explains itself.
export const STEP_META = {
  'pre-design:existing-layout': {
    short: 'Existing',
    hint: 'Measured plan of the site as it stands today. Every proposal starts from it.',
  },
  'pre-design:proposed-layout': {
    short: 'Proposed',
    hint: 'Layout options for the new plan, checked against the client brief.',
  },
  'pre-design:pitch-presentation': {
    short: 'Pitch',
    hint: 'The concept story shared with the client to set direction.',
  },
  'pre-design:business-proposal': {
    short: 'Proposal',
    hint: 'Commercial scope and fee proposal that goes with the concept.',
  },
  'pre-design:concept-design': {
    short: '3D concept',
    hint: '3D views of the concept direction.',
  },
};
export const metaFor = (slot) => STEP_META[slot.key] || { short: slot.name, hint: '' };

/** Latest record per slot for one project, or for every project when projectId is empty. */
export function usePreDesign(projectId) {
  const a = useUploadRows(UPLOAD_SLOTS[0], projectId);
  const b = useUploadRows(UPLOAD_SLOTS[1], projectId);
  const c = useUploadRows(UPLOAD_SLOTS[2], projectId);
  const d = useUploadRows(UPLOAD_SLOTS[3], projectId);
  const e = useUploadRows(UPLOAD_SLOTS[4], projectId);
  const canReadDocuments = usePermission('documents', 'read');
  const canReadDrawings = usePermission('drawings', 'read');
  const documents = useGetDocMetaQuery('document', { skip: !canReadDocuments });
  const drawings = useGetDocMetaQuery('drawing', { skip: !canReadDrawings });
  const bySlot = useMemo(
    () => Object.fromEntries(UPLOAD_SLOTS.map((slot, i) => [slot.key, [a, b, c, d, e][i]])),
    [a, b, c, d, e],
  );
  const rowsByProject = useMemo(
    () =>
      Object.fromEntries(
        UPLOAD_SLOTS.map(({ key }) => {
          const latest = new Map();
          const ordered = [...bySlot[key].rows].sort(
            (a, b) =>
              new Date(b.createdAt || 0) - new Date(a.createdAt || 0) ||
              String(b.id).localeCompare(String(a.id)),
          );
          for (const row of ordered) if (!latest.has(row.projectId)) latest.set(row.projectId, row);
          return [key, latest];
        }),
      ),
    [bySlot],
  );
  const latest = (slotKey, pid) => {
    const row = rowsByProject[slotKey]?.get(pid);
    if (!row) return null;
    const meta = row.kind === 'drawing' ? drawings.currentData : documents.currentData;
    return { ...row, reviewState: meta?.[row.id]?.state };
  };
  const isLoading = [a, b, c, d, e, documents, drawings].some((x) => x.isLoading);
  return { bySlot, latest, isLoading };
}

/** The five steps for one project, in order, with the first unfinished one marked current. */
export function preDesignSteps(latest, projectId) {
  const ready = PRE_DESIGN_SLOTS.map((slot) => isPreDesignSlotReady(latest(slot.key, projectId)));
  const firstOpen = ready.indexOf(false);
  return PRE_DESIGN_SLOTS.map((slot, index) => ({
    key: slot.key,
    label: metaFor(slot).short,
    done: ready[index],
    current: index === firstOpen,
  }));
}
