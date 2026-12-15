export function canReviewPendingCategories(user) {
  return [user?.roleName, user?.role].some((role) =>
    /^(super)?admin$/i.test(String(role || '').replace(/[\s_-]+/g, '')),
  );
}

export function receivesDrawingAlerts(user) {
  const role = String(user?.roleName || user?.role || '').replace(/[_-]+/g, ' ');
  return /\barchitect\b|\binterior\s*designer\b/i.test(role);
}

export function drawingAlerts(folders) {
  const missing = [];
  const pending = [];
  for (const folder of folders) {
    const active = folder.drawings.filter((drawing) => drawing.status !== 'Superseded');
    if (!active.length) missing.push(folder);
    else if (active.some(({ status }) => !['Approved', 'For Construction'].includes(status))) {
      pending.push(folder);
    }
  }
  return [
    { label: 'Not started', items: missing },
    { label: 'Pending approval', items: pending },
  ].filter(({ items }) => items.length);
}
