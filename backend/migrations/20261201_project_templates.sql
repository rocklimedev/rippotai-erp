CREATE TABLE IF NOT EXISTS project_templates (
  id CHAR(36) NOT NULL,
  document_type_id CHAR(36) NOT NULL,
  name VARCHAR(255) NOT NULL,
  storage_filename VARCHAR(255) NOT NULL,
  PRIMARY KEY (id),
  KEY project_templates_document_type (document_type_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
