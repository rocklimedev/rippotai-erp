ALTER TABLE client_collections
  ADD COLUMN IF NOT EXISTS payment_schedule_milestone_id CHAR(36) NULL;
