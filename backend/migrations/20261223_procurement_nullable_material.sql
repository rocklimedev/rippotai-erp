-- Preserve the UUID column type and collation so existing foreign keys stay intact.
SELECT IF(IS_NULLABLE = 'YES', 'SELECT 1',
  CONCAT('ALTER TABLE material_procurement_items MODIFY COLUMN material_id ',
         COLUMN_TYPE, ' CHARACTER SET ', CHARACTER_SET_NAME,
         ' COLLATE ', COLLATION_NAME, ' NULL DEFAULT NULL'))
INTO @nullable_procurement_material
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME = 'material_procurement_items'
  AND COLUMN_NAME = 'material_id';

PREPARE nullable_material FROM @nullable_procurement_material;
EXECUTE nullable_material;
DEALLOCATE PREPARE nullable_material;
