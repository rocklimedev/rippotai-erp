-- Restore the two quotation codes removed by 20261110_remove_quotations_shortlists.
-- Inherit the phase and section from the corresponding estimate. Leave existing
-- types, project overrides, gate conditions and historical uploads untouched.
INSERT INTO document_types
  (id, code, name, phase_code, project_phase_id, phase_name, section_code,
   section_name, sequence, target_type, requirement_type, allows_multiple,
   requires_revision, requires_approval, description, is_active, created_at, updated_at)
SELECT UUID(), q.code, q.name, d.phase_code, d.project_phase_id, d.phase_name,
       d.section_code, d.section_name, d.sequence + 1, 'DOCUMENT', 'OPTIONAL',
       1, 0, 1, CONCAT(q.name, ' from procurement quotations'), 1, NOW(), NOW()
  FROM document_types d
  JOIN (
    SELECT 'VENDOR_ESTIMATE' AS anchor_code, 'VENDOR_QUOTATION' AS code,
           'Vendor Quotation' AS name
    UNION ALL
    SELECT 'MAT_MATERIAL_ESTIMATE', 'MAT_MATERIAL_QUOTATION', 'Material Quotation'
  ) q ON q.anchor_code = d.code
 WHERE NOT EXISTS (SELECT 1 FROM document_types existing WHERE existing.code = q.code);
