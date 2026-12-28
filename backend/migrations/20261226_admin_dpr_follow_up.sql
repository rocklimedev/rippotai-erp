-- Admin DPR: vendor details and follow-up tracking per work front. Run once before deploying.
ALTER TABLE admin_daily_reports
  ADD COLUMN work_pointer VARCHAR(100) NULL,
  ADD COLUMN vendor_firm VARCHAR(255) NULL,
  ADD COLUMN contractor_lead VARCHAR(255) NULL,
  ADD COLUMN vendor_phone VARCHAR(40) NULL,
  ADD COLUMN follow_up TINYINT(1) NOT NULL DEFAULT 0,
  ADD COLUMN follow_up_details TEXT NULL,
  ADD COLUMN follow_up_pending_with VARCHAR(255) NULL,
  ADD COLUMN follow_up_due_date DATE NULL,
  ADD COLUMN follow_up_remarks TEXT NULL;
