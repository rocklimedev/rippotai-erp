ALTER TABLE tasks ADD COLUMN is_architect_site_visit BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE calendar_events ADD COLUMN is_architect_site_visit BOOLEAN NOT NULL DEFAULT FALSE;
