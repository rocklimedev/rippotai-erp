SET @layout_sql = IF(
  EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema = DATABASE()
    AND table_name = 'site_recce_photos' AND column_name = 'layout_annotations'),
  'SELECT 1',
  'ALTER TABLE site_recce_photos ADD COLUMN layout_annotations JSON NULL'
);
PREPARE layout_statement FROM @layout_sql;
EXECUTE layout_statement;
DEALLOCATE PREPARE layout_statement;
