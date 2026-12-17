UPDATE projects p
LEFT JOIN gate_phase_definitions g ON g.code = p.current_phase
SET p.status = 'active'
WHERE p.status = 'lead' AND p.deleted_at IS NULL
  AND p.archived_at IS NULL
  AND (
    (g.is_parallel = 0 AND g.sort_order > 1)
    OR EXISTS (
      SELECT 1 FROM site_recces r
      WHERE r.project_id = p.id AND r.deleted_at IS NULL
    )
  );
