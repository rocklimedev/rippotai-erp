CREATE TABLE IF NOT EXISTS project_user_restrictions (
  user_id CHAR(36) NOT NULL,
  project_id CHAR(36) NOT NULL,
  PRIMARY KEY (user_id, project_id),
  KEY idx_project_user_restrictions_project (project_id),
  CONSTRAINT fk_project_access_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_project_access_project FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_unicode_ci;
