CREATE TABLE IF NOT EXISTS project_file_nas_transfers (
  file_key CHAR(64) NOT NULL,
  state ENUM('staging', 'uploading', 'uploaded', 'retry') NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (file_key)
) ENGINE=InnoDB;
