import { REVIEW_STATE } from '../components/doc-list/doc-utils.js';

export function isPreDesignSlotReady(record) {
  if (!(record?.hasFile ?? record?.has_file)) return false;
  const review = record.reviewState ?? record.review_state;
  if (review) return !['archive', 'reject', 'revise'].includes(review);
  return !['archived', 'rejected', 'superseded'].includes(String(record.status).toLowerCase());
}

export function projectDocumentStatus(record) {
  return REVIEW_STATE[record?.review_state]?.label || record?.status;
}
