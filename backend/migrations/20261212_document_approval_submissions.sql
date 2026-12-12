CREATE TABLE IF NOT EXISTS document_approval_submissions (
  submitted_by CHAR(36) NOT NULL,
  entity_type VARCHAR(50) NOT NULL,
  entity_id CHAR(36) NOT NULL,
  submitted_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (submitted_by, entity_type, entity_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Preserve existing requests and historical BOQ submissions with a known submitter.
INSERT INTO document_approval_submissions (submitted_by, entity_type, entity_id, submitted_at)
SELECT requested_by, entity_type, entity_id, requested_at FROM document_approval_requests
ON DUPLICATE KEY UPDATE submitted_at = GREATEST(document_approval_submissions.submitted_at, VALUES(submitted_at));

INSERT INTO document_approval_submissions (submitted_by, entity_type, entity_id, submitted_at)
SELECT user_id, 'boq', boq_id, MAX(created_at) FROM boq_activities
WHERE action = 'submitted' AND user_id IS NOT NULL AND boq_id IS NOT NULL
GROUP BY user_id, boq_id
ON DUPLICATE KEY UPDATE submitted_at = GREATEST(document_approval_submissions.submitted_at, VALUES(submitted_at));
