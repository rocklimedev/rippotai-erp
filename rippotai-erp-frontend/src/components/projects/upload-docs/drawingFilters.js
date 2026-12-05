export const EMPTY_DRAWING_FILTERS = { uploader: '', from: '', to: '', category: '', area: '' };
export const UNASSIGNED_AREA = '__unassigned__';

function uploadDay(value) {
  if (!value) return '';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function drawingFilterData(record, { categoryName, isDocument = false } = {}) {
  const categoryId = record.documentTypeId || record.document_type_id || record.documentType?.id;
  const category = categoryName || record.documentType?.name || record.category || record.discipline;
  const uploads = isDocument
    ? (record.versions?.length ? record.versions : (record.storageFilename || record.url ? [record] : []))
    : (record.revisions ?? []);

  return {
    category: category ? { id: categoryId || category, name: category } : null,
    area: record.area?.name || UNASSIGNED_AREA,
    uploads: uploads.map((upload) => {
      const name = upload.uploadedByName || upload.uploaded_by_name;
      const id = upload.uploadedBy || upload.uploaded_by;
      return {
        uploader: id || (name ? `name:${name.toLowerCase()}` : ''),
        name: name || id,
        day: uploadDay(upload.createdAt || upload.created_at),
      };
    }),
  };
}

export function drawingFilterOptions(rows, categoryOptions = []) {
  const uploaders = new Map();
  const categories = new Map(categoryOptions.map(({ id, name }) => [id, name]));
  const areas = new Set();
  for (const row of rows) {
    if (!row) continue;
    if (row.category && !categories.has(row.category.id)) {
      categories.set(row.category.id, row.category.name);
    }
    if (row.area && row.area !== UNASSIGNED_AREA) areas.add(row.area);
    for (const { uploader, name } of row.uploads) {
      if (uploader && (!uploaders.has(uploader) || name !== uploader)) {
        uploaders.set(uploader, name);
      }
    }
  }
  const byName = (a, b) => a[1].localeCompare(b[1]);
  return {
    uploaders: [...uploaders].sort(byName),
    categories: [...categories].sort(byName),
    areas: [...areas],
  };
}

export function matchesDrawingFilters(row, filters) {
  if (filters.category && row.category?.id !== filters.category) return false;
  if (filters.area && row.area !== filters.area) return false;
  if (!filters.uploader && !filters.from && !filters.to) return true;
  return row.uploads.some(({ uploader, day }) => (
    (!filters.uploader || uploader === filters.uploader) &&
    (!filters.from || (day && day >= filters.from)) &&
    (!filters.to || (day && day <= filters.to))
  ));
}
