import { currentReviewState } from './document-review-state';

describe('current document review state', () => {
  const approved = { action: 'approve', version: 2, created_at: '2026-12-09T05:00:00Z' };

  it('keeps a decision on its current revision and clears it when another revision replaces it', () => {
    expect(currentReviewState({ ...approved, current_version: 'V2' })).toBe('approve');
    expect(currentReviewState({ ...approved, current_version: 'V3' })).toBe('revised');
  });

  it('uses the actual file date for lettered revisions and snapshots for form revisions', () => {
    expect(currentReviewState({ ...approved, version: null, current_version: 'B', file_created_at: '2026-12-09T05:01:00Z' })).toBe('revised');
    expect(currentReviewState(approved, '2026-12-09T05:01:00Z')).toBe('revised');
  });
});
