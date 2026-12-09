import {
  constructionRevision,
  drawingCategory,
  drawingPhaseCode,
  hasDrawingFile,
} from '../../../pages/design-studio/drawingUtils.js';

export function drawingProjectProgress(drawings, types, phase, allTypes) {
  const categories = new Map(
    allTypes.filter((type) => type.targetType === 'DRAWING').map((type) => [type.id, type]),
  );
  const checklist = new Set(types.map((type) => type.id));
  const projects = new Map();
  for (const drawing of drawings) {
    const category = drawingCategory(drawing, categories);
    const resolvedPhase = drawingPhaseCode(drawing) || category?.phaseCode;
    if (resolvedPhase !== phase || drawing.status === 'Superseded') continue;
    const projectId = drawing.projectId || drawing.project_id;
    if (!projectId) continue;
    const project = projects.get(projectId) || {
      uploaded: 0,
      issued: 0,
      covered: new Set(),
      incomplete: new Set(),
      issuedCategories: new Set(),
      canDownload: false,
      canDownloadIssued: false,
    };
    const issued = constructionRevision(drawing, resolvedPhase);
    const inChecklist = checklist.has(category?.id);
    if (drawing.revisions?.some(hasDrawingFile)) {
      project.uploaded++;
      if (inChecklist) project.covered.add(category.id);
    }
    if (issued) {
      project.issued++;
      if (inChecklist) project.issuedCategories.add(category.id);
    } else if (inChecklist) project.incomplete.add(category.id);
    project.canDownload ||= Boolean(
      drawing.revisions?.some((revision) => revision.storageFilename || revision.storage_filename),
    );
    project.canDownloadIssued ||= Boolean(issued?.storageFilename || issued?.storage_filename);
    projects.set(projectId, project);
  }
  for (const project of projects.values()) {
    for (const categoryId of project.incomplete) project.issuedCategories.delete(categoryId);
  }
  return projects;
}
