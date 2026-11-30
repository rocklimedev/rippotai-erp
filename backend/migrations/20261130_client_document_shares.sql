ALTER TABLE client_links MODIFY COLUMN purpose
  ENUM('project_view','boq_approval','quotation_selection','handover_acceptance','document_share')
  COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'project_view';
