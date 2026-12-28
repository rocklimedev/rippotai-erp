-- Shared activity log and approval snapshots for the document workspaces
-- (purchase order, work order, delivery challan, quotation).
-- doc_id is polymorphic across the four document tables, so no foreign key.

CREATE TABLE IF NOT EXISTS document_workspace_activities (
  id CHAR(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  doc_type VARCHAR(40) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  doc_id CHAR(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  user_id CHAR(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NULL,
  action VARCHAR(40) NOT NULL,
  from_status VARCHAR(60) NULL,
  to_status VARCHAR(60) NULL,
  note TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_dwa_doc (doc_type, doc_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS document_workspace_revisions (
  id CHAR(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  doc_type VARCHAR(40) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  doc_id CHAR(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  revision_no INT NOT NULL,
  status VARCHAR(60) NOT NULL,
  snapshot JSON NOT NULL,
  created_by CHAR(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_dwr_doc_revision (doc_type, doc_id, revision_no)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
