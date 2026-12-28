const designGroups = [
  ['Brief and site', /brief|consent|scope of work|site recce|site reki|pre[ -]design|client guide|pitch deck/i],
  ['Contracts, planning and costs', /contract|agreement|payment|planner|plan of action|estimate|budget|quotation|cost|boq/i],
  ['Design and drawings', /design|drawing|render|layout|material palette|presentation|furniture/i],
];

const normalizedName = (name) => String(name ?? '').trim().toLowerCase();

export function groupDesignFolders(entries) {
  const groups = [...designGroups.map(([label]) => ({ label, entries: [] })), { label: 'Other documents', entries: [] }];
  for (const entry of entries) {
    const index = designGroups.findIndex(([, pattern]) => pattern.test(entry.name));
    groups[index === -1 ? groups.length - 1 : index].entries.push(entry);
  }
  return groups.filter((group) => group.entries.length);
}

export function duplicateFolderNames(entries) {
  const counts = new Map();
  for (const entry of entries) {
    const name = normalizedName(entry.name);
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return new Set(entries.filter((entry) => counts.get(normalizedName(entry.name)) > 1).map((entry) => entry.id));
}

const attentionStatuses = new Set(['retry', 'blocked']);

export function filterStagingFiles(files, projectId, status, search) {
  const term = search.trim().toLowerCase();
  return files.filter((file) =>
    (!projectId || String(file.projectId) === String(projectId)) &&
    (status === 'all' ||
      (status === 'uploaded' && file.status === 'uploaded') ||
      (status === 'attention' && attentionStatuses.has(file.status)) ||
      (status === 'pending' && file.status !== 'uploaded' && !attentionStatuses.has(file.status))) &&
    [file.name, file.projectName, file.revision].some((value) => String(value ?? '').toLowerCase().includes(term)),
  );
}

export function stagingCounts(files) {
  const uploaded = files.filter((file) => file.status === 'uploaded').length;
  const attention = files.filter((file) => attentionStatuses.has(file.status)).length;
  return { all: files.length, uploaded, attention, pending: files.length - uploaded - attention };
}
