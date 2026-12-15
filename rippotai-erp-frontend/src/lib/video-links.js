export function cleanLinks(links) {
  return (links || []).map((link) => link.trim()).filter(Boolean);
}

export function validLink(link) {
  if (!/^https?:\/\/[^\s]+$/i.test(link)) return false;
  try {
    return Boolean(new URL(link).hostname);
  } catch {
    return false;
  }
}
