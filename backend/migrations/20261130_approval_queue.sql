CREATE TABLE IF NOT EXISTS document_approval_rules (
  entity_type VARCHAR(50) NOT NULL,
  entity_id CHAR(36) NOT NULL DEFAULT '',
  role_id CHAR(36) NOT NULL,
  user_id CHAR(36) NULL,
  PRIMARY KEY (entity_type, entity_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS document_approval_requests (
  entity_type VARCHAR(50) NOT NULL,
  entity_id CHAR(36) NOT NULL,
  requested_by CHAR(36) NOT NULL,
  requested_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  source_status VARCHAR(60) NULL,
  PRIMARY KEY (entity_type, entity_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
