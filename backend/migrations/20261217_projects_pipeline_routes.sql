-- Preserve the Pipeline block for roles that deny the whole CRM section.
START TRANSACTION;

UPDATE roles
SET frontend_route_restrictions = JSON_ARRAY_APPEND(frontend_route_restrictions, '$', '/projects/pipeline')
WHERE JSON_CONTAINS(frontend_route_restrictions, JSON_QUOTE('/crm/*'))
  AND NOT JSON_CONTAINS(frontend_route_restrictions, JSON_QUOTE('/projects/pipeline'));

UPDATE roles
SET frontend_route_restrictions = CASE
  WHEN JSON_CONTAINS(frontend_route_restrictions, JSON_QUOTE('/projects/pipeline'))
    THEN JSON_REMOVE(frontend_route_restrictions, JSON_UNQUOTE(JSON_SEARCH(frontend_route_restrictions, 'one', '/crm/pipeline')))
  ELSE JSON_SET(frontend_route_restrictions, JSON_UNQUOTE(JSON_SEARCH(frontend_route_restrictions, 'one', '/crm/pipeline')), '/projects/pipeline')
END
WHERE JSON_CONTAINS(frontend_route_restrictions, JSON_QUOTE('/crm/pipeline'));

UPDATE roles
SET frontend_route_restrictions = CASE
  WHEN JSON_CONTAINS(frontend_route_restrictions, JSON_QUOTE('/projects/pipeline/*'))
    THEN JSON_REMOVE(frontend_route_restrictions, JSON_UNQUOTE(JSON_SEARCH(frontend_route_restrictions, 'one', '/crm/pipeline/*')))
  ELSE JSON_SET(frontend_route_restrictions, JSON_UNQUOTE(JSON_SEARCH(frontend_route_restrictions, 'one', '/crm/pipeline/*')), '/projects/pipeline/*')
END
WHERE JSON_CONTAINS(frontend_route_restrictions, JSON_QUOTE('/crm/pipeline/*'));

COMMIT;
