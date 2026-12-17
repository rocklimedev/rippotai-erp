export const siteVisitPath = (projectId) =>
  projectId
    ? `/site-operations/site-visit/${encodeURIComponent(projectId)}`
    : '/site-operations/visit-assignments';
