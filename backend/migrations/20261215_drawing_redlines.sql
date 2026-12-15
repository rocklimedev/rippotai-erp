CREATE TABLE IF NOT EXISTS drawing_redlines (
  id CHAR(36) PRIMARY KEY,
  revision_id CHAR(36) NOT NULL,
  reviewer_id CHAR(36) NOT NULL,
  strokes JSON NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX drawing_redlines_revision (revision_id, created_at)
);
