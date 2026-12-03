CREATE TABLE IF NOT EXISTS project_material_palettes (
  project_id CHAR(36) NOT NULL PRIMARY KEY,
  spaces JSON NOT NULL,
  CONSTRAINT fk_material_palette_project FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_unicode_ci;

CREATE TABLE IF NOT EXISTS project_material_palette_images (
  storage_key VARCHAR(80) NOT NULL PRIMARY KEY,
  project_id CHAR(36) NOT NULL,
  KEY idx_material_palette_image_project (project_id),
  CONSTRAINT fk_material_palette_image_project FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_unicode_ci;
