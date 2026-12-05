ALTER TABLE documents
  ADD COLUMN floor_id CHAR(36) CHARACTER SET utf8 COLLATE utf8_unicode_ci NULL,
  ADD CONSTRAINT fk_document_floor FOREIGN KEY (floor_id) REFERENCES project_locations (id) ON DELETE SET NULL;
