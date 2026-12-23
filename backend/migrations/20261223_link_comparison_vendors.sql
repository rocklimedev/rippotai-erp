-- MySQL / MariaDB. Run once before deploying directory-only comparison saves.
-- Each custom quote gets a new vendor, even when names repeat. Existing directory
-- IDs and schema-v1 BOQ references are left untouched. No quotations are issued.
DROP PROCEDURE IF EXISTS migrate_comparison_directory_vendors;
DELIMITER $$
CREATE PROCEDURE migrate_comparison_directory_vendors()
BEGIN
  DECLARE finished BOOLEAN DEFAULT FALSE;
  DECLARE sheet_id CHAR(36);
  DECLARE doc LONGTEXT CHARACTER SET utf8mb4;
  DECLARE trade_idx, vendor_idx, changed_count, total_created INT DEFAULT 0;
  DECLARE trade_path, quote_path VARCHAR(128);
  DECLARE old_id, vendor_name LONGTEXT CHARACTER SET utf8mb4;
  DECLARE new_id CHAR(36);
  DECLARE sheets CURSOR FOR
    SELECT id, snapshot FROM vendor_rate_comparisons
    WHERE JSON_UNQUOTE(JSON_EXTRACT(snapshot, '$.schema_version')) = '2'
    ORDER BY id FOR UPDATE;
  DECLARE CONTINUE HANDLER FOR NOT FOUND SET finished = TRUE;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  START TRANSACTION;
  OPEN sheets;
  sheet_loop: LOOP
    FETCH sheets INTO sheet_id, doc;
    IF finished THEN LEAVE sheet_loop; END IF;
    SET trade_idx = 0, changed_count = 0;
    WHILE trade_idx < JSON_LENGTH(doc, '$.trades') DO
      SET trade_path = CONCAT('$.trades[', trade_idx, ']');
      SET vendor_idx = 0;
      WHILE vendor_idx < JSON_LENGTH(doc, CONCAT(trade_path, '.vendors')) DO
        SET quote_path = CONCAT(trade_path, '.vendors[', vendor_idx, ']');
        IF JSON_UNQUOTE(JSON_EXTRACT(doc, CONCAT(quote_path, '.custom'))) IN ('true', '1') THEN
          SET old_id = JSON_UNQUOTE(JSON_EXTRACT(doc, CONCAT(quote_path, '.id')));
          SET vendor_name = TRIM(JSON_UNQUOTE(JSON_EXTRACT(doc, CONCAT(quote_path, '.name'))));
          IF old_id IS NULL OR vendor_name IS NULL OR CHAR_LENGTH(vendor_name) NOT BETWEEN 1 AND 255 THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invalid custom comparison vendor. Correct the name or ID before migration.';
          END IF;
          SET new_id = UUID();
          INSERT INTO vendors (id, name, contact_number, status, created_at, updated_at)
          VALUES (new_id, vendor_name, '0000000', 'active', NOW(), NOW());
          SET doc = JSON_REMOVE(JSON_SET(doc, CONCAT(quote_path, '.id'), new_id), CONCAT(quote_path, '.custom'));
          IF BINARY JSON_UNQUOTE(JSON_EXTRACT(doc, CONCAT(trade_path, '.finalised_vendor_id'))) = BINARY old_id THEN
            SET doc = JSON_SET(doc, CONCAT(trade_path, '.finalised_vendor_id'), new_id);
          END IF;
          SET changed_count = changed_count + 1;
        END IF;
        SET vendor_idx = vendor_idx + 1;
      END WHILE;
      SET trade_idx = trade_idx + 1;
    END WHILE;
    IF changed_count > 0 THEN
      UPDATE vendor_rate_comparisons
      SET snapshot = doc, revision = revision + 1, updated_at = NOW()
      WHERE id = sheet_id;
      SET total_created = total_created + changed_count;
    END IF;
  END LOOP;
  CLOSE sheets;
  COMMIT;
  SELECT total_created AS vendors_created_and_linked;
END$$
DELIMITER ;
CALL migrate_comparison_directory_vendors();
DROP PROCEDURE migrate_comparison_directory_vendors;
