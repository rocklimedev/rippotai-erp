export function boqVersionRows(history = [], opened) {
  const rows = new Map();
  for (const entry of history) {
    for (const boq of entry.versionBoqs ?? [entry]) {
      rows.set(boq.id, {
        ...boq,
        version: entry.version ?? boq.version,
        version_name: entry.version_name,
        created_at: boq.created_at ?? entry.created_at,
        final_total: boq.final_total ?? boq.total_value,
      });
    }
  }
  if (opened?.id && !rows.has(opened.id)) rows.set(opened.id, opened);
  return [...rows.values()].sort((a, b) =>
    Number(b.version) - Number(a.version) ||
    String(b.created_at ?? '').localeCompare(String(a.created_at ?? '')) ||
    String(b.id).localeCompare(String(a.id)),
  );
}
