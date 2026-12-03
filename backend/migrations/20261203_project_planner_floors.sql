ALTER TABLE project_planner_items
  ADD COLUMN floor_id CHAR(36) CHARACTER SET utf8 COLLATE utf8_unicode_ci NULL,
  ADD CONSTRAINT fk_planner_item_floor FOREIGN KEY (floor_id) REFERENCES project_locations (id) ON DELETE SET NULL;

ALTER TABLE project_procurement_items
  ADD COLUMN floor_id CHAR(36) CHARACTER SET utf8 COLLATE utf8_unicode_ci NULL,
  ADD CONSTRAINT fk_procurement_item_floor FOREIGN KEY (floor_id) REFERENCES project_locations (id) ON DELETE SET NULL;

ALTER TABLE drawings
  ADD COLUMN floor_id CHAR(36) CHARACTER SET utf8 COLLATE utf8_unicode_ci NULL,
  ADD CONSTRAINT fk_drawing_floor FOREIGN KEY (floor_id) REFERENCES project_locations (id) ON DELETE SET NULL;
