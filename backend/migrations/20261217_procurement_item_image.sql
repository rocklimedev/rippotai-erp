SET @procurement_image_ddl = IF(
  EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'material_procurement_items'
      AND COLUMN_NAME = 'image_url'
  ),
  'DO 0',
  'ALTER TABLE material_procurement_items ADD COLUMN image_url TEXT NULL'
);
PREPARE procurement_image_stmt FROM @procurement_image_ddl;
EXECUTE procurement_image_stmt;
DEALLOCATE PREPARE procurement_image_stmt;
