ALTER TABLE project_file_nas_transfers
  MODIFY state ENUM('staging', 'uploading', 'uploaded', 'retry', 'queued') NOT NULL,
  ADD COLUMN requested_at DATETIME NULL AFTER state;
