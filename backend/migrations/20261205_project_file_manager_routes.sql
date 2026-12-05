-- One-time route cutover. Run before deploying the renamed Projects pages.
-- The former file-manager path blocked both libraries. Preserve both blocks
-- before moving restrictions from the former project-files path.
START TRANSACTION;

UPDATE roles
SET frontend_route_restrictions = JSON_ARRAY_APPEND(frontend_route_restrictions, '$', '/projects/templates')
WHERE (
  JSON_CONTAINS(frontend_route_restrictions, JSON_QUOTE('/projects/file-manager'))
  OR JSON_CONTAINS(frontend_route_restrictions, JSON_QUOTE('/projects/file-manager/*'))
)
AND NOT JSON_CONTAINS(frontend_route_restrictions, JSON_QUOTE('/projects/templates'));

UPDATE roles
SET frontend_route_restrictions = CASE
  WHEN JSON_CONTAINS(frontend_route_restrictions, JSON_QUOTE('/projects/file-manager'))
    THEN JSON_REMOVE(frontend_route_restrictions, JSON_UNQUOTE(JSON_SEARCH(frontend_route_restrictions, 'one', '/projects/project-files')))
  ELSE JSON_SET(frontend_route_restrictions, JSON_UNQUOTE(JSON_SEARCH(frontend_route_restrictions, 'one', '/projects/project-files')), '/projects/file-manager')
END
WHERE JSON_CONTAINS(frontend_route_restrictions, JSON_QUOTE('/projects/project-files'));

UPDATE roles
SET frontend_route_restrictions = CASE
  WHEN JSON_CONTAINS(frontend_route_restrictions, JSON_QUOTE('/projects/file-manager/*'))
    THEN JSON_REMOVE(frontend_route_restrictions, JSON_UNQUOTE(JSON_SEARCH(frontend_route_restrictions, 'one', '/projects/project-files/*')))
  ELSE JSON_SET(frontend_route_restrictions, JSON_UNQUOTE(JSON_SEARCH(frontend_route_restrictions, 'one', '/projects/project-files/*')), '/projects/file-manager/*')
END
WHERE JSON_CONTAINS(frontend_route_restrictions, JSON_QUOTE('/projects/project-files/*'));

COMMIT;
