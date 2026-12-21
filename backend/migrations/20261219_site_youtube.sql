ALTER TABLE daily_site_reports ADD COLUMN video_links JSON NULL;
CREATE TABLE youtube_uploads (
 channel_id VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 digest CHAR(64) NOT NULL,
 record_id CHAR(36) NOT NULL,
 record_type VARCHAR(20) NOT NULL,
 actor VARCHAR(100) NOT NULL,
 video_id VARCHAR(32),
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(channel_id,digest)
);
