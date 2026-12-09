export const CONCEPT_DESIGN_02 = 'DES_CONCEPT_DESIGN_02';

function versionNumber(version) {
  return Math.max(1, Number(/^v?(\d+)$/i.exec(String(version ?? ''))?.[1]) || 1);
}

export function designRevisionLabel(version, offset = 0) {
  return `R${offset + versionNumber(version) - 1}`;
}

export function stackDesignRevisions(rows) {
  const families = new Map();
  for (const row of rows) {
    if (row.typeCode !== CONCEPT_DESIGN_02 || !row.projectId) continue;
    const family = families.get(row.projectId) || [];
    family.push(row);
    families.set(row.projectId, family);
  }
  const stacks = new Map();
  const hidden = new Set();
  for (const family of families.values()) {
    family.sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0) || a.id.localeCompare(b.id));
    let offset = 0;
    const members = family.map((row) => {
      const member = { ...row, revisionOffset: offset };
      offset += versionNumber(row.version);
      return member;
    });
    const current = members.at(-1);
    for (const member of members.slice(0, -1)) hidden.add(member.id);
    stacks.set(current.id, { ...current, revisionStack: members.reverse() });
  }
  return rows.filter(({ id }) => !hidden.has(id)).map((row) => {
    const current = stacks.get(row.id) || row;
    return { ...current, revisionLabel: designRevisionLabel(current.version, current.revisionOffset) };
  });
}
