SET @project_access_ddl = IF(
  EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'project_user_restrictions'
      AND COLUMN_NAME = 'allowed'
  ),
  'DO 0',
  'ALTER TABLE project_user_restrictions ADD COLUMN allowed TINYINT(1) NOT NULL DEFAULT 0'
);
PREPARE project_access_stmt FROM @project_access_ddl;
EXECUTE project_access_stmt;
DEALLOCATE PREPARE project_access_stmt;
