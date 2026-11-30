CREATE TABLE IF NOT EXISTS contract_templates (
  id CHAR(36) NOT NULL,
  kind ENUM('contract', 'agreement') NOT NULL,
  name VARCHAR(160) NOT NULL,
  pdf LONGBLOB NOT NULL,
  PRIMARY KEY (id),
  KEY contract_templates_kind_name (kind, name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
