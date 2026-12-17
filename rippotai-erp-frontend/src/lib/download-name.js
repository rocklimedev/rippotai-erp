const UUID = /[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}/i;
const dateFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function projectDownloadName({ project, document, date, version, source = 'document.pdf' }) {
  const extension = /\.[a-z\d]{1,12}$/i.exec(source || '')?.[0] || '';
  const segment = (value, fallback, limit) =>
    Array.from(value.replace(/[<>:"/\\|?*\p{Cc}\s_]+/gu, '-').replace(/^[.-]+|[.-]+$/g, ''))
      .slice(0, limit)
      .join('') || fallback;
  const parsed =
    date instanceof Date ? date : typeof date === 'string' && date ? new Date(date) : new Date();
  const dateOnly = typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null;
  const day = dateOnly || dateFormat.format(Number.isNaN(parsed.getTime()) ? new Date() : parsed);
  const label =
    typeof version === 'string' || typeof version === 'number' ? String(version).trim() : 'Rev 1';
  const revision = /^v?\d+$/i.test(label) ? `Rev ${label.replace(/^v/i, '')}` : label;
  const name =
    extension && document?.toLowerCase().endsWith(extension.toLowerCase())
      ? document.slice(0, -extension.length)
      : document;
  return (
    [
      segment(project || '', 'INOS', 52),
      segment(name || '', 'Document', 52),
      day,
      segment(revision, 'Rev 1', 20),
    ].join('_') + extension
  );
}

export function filenameFromDisposition(disposition) {
  const encoded = /(?:^|;)\s*filename\*=UTF-8''([^;]+)/i.exec(disposition || '')?.[1];
  if (encoded) {
    try {
      return decodeURIComponent(encoded.trim());
    } catch {
      // Older servers may supply only a usable basic filename.
    }
  }
  return /(?:^|;)\s*filename=(?:"([^"]+)"|([^;]+))/i
    .exec(disposition || '')
    ?.slice(1)
    .find(Boolean);
}

export function downloadName(names, sourceName, fallback) {
  const extension = /\.[a-z\d]{1,12}$/i.exec(sourceName || '')?.[0] || '';
  const parts = names
    .map((name) =>
      name
        ?.replace(/[<>:"/\\|?*\p{Cc}]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    .filter((name) => name && !UUID.test(name))
    .map((name) =>
      extension && name.toLowerCase().endsWith(extension.toLowerCase())
        ? name.slice(0, -extension.length)
        : name,
    )
    .filter(Boolean);
  const stem = [...new Set(parts)].join(' - ') || fallback;
  return `${
    Array.from(stem)
      .slice(0, 140)
      .join('')
      .replace(/[. ]+$/, '') || fallback
  }${extension}`;
}

export function responseDownloadName(disposition, fallbackName, fallback = 'Download') {
  const name = filenameFromDisposition(disposition);
  const preferred = name && !UUID.test(name) ? name : fallbackName;
  const source = /\.[a-z\d]{1,12}$/i.test(name || '') ? name : fallbackName;
  return downloadName([preferred], source, fallback);
}
