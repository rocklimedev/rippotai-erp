-- Match the existing UUID column's charset and collation for the foreign key.
SELECT CHARACTER_SET_NAME, COLLATION_NAME INTO @proc_charset, @proc_collation
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'material_procurements' AND COLUMN_NAME = 'id';

SET @sheet_settings_sql = CONCAT(
  'CREATE TABLE IF NOT EXISTS procurement_sheet_settings (
    procurement_id CHAR(36) CHARACTER SET ', @proc_charset, ' COLLATE ', @proc_collation, ' NOT NULL,
    sheet_name VARCHAR(120) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
    hidden_fields JSON NOT NULL,
    PRIMARY KEY (procurement_id, sheet_name),
    CONSTRAINT fk_sheet_settings_procurement FOREIGN KEY (procurement_id)
      REFERENCES material_procurements(id) ON DELETE CASCADE
  ) ENGINE=InnoDB'
);
PREPARE create_sheet_settings FROM @sheet_settings_sql;
EXECUTE create_sheet_settings;
DEALLOCATE PREPARE create_sheet_settings;
