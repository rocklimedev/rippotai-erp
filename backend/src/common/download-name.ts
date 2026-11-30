import { extname } from 'node:path';

const UUID = /[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}/i;
const dateFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function projectDownloadName({
  project,
  document,
  date,
  version,
  source = 'document.pdf',
}: {
  project?: string | null;
  document?: string | null;
  date?: unknown;
  version?: unknown;
  source?: string | null;
}): string {
  const extension = /\.[a-z\d]{1,12}$/i.exec(extname(source || ''))?.[0] || '';
  const segment = (value: string, fallback: string, limit: number) =>
    Array.from(
      value
        .replace(/[<>:"/\\|?*\p{Cc}\s_]+/gu, '-')
        .replace(/^[.-]+|[.-]+$/g, ''),
    )
      .slice(0, limit)
      .join('') || fallback;
  const parsed =
    date instanceof Date
      ? date
      : typeof date === 'string' && date
        ? new Date(date)
        : new Date();
  const dateOnly =
    typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null;
  const day =
    dateOnly ||
    dateFormat.format(Number.isNaN(parsed.getTime()) ? new Date() : parsed);
  const label =
    typeof version === 'string' || typeof version === 'number'
      ? String(version).trim()
      : 'V1';
  const revision = /^v?\d+$/i.test(label)
    ? `V${label.replace(/^v/i, '')}`
    : label;
  const name =
    extension && document?.toLowerCase().endsWith(extension.toLowerCase())
      ? document.slice(0, -extension.length)
      : document;
  return (
    [
      segment(project || '', 'INOS', 52),
      segment(name || '', 'Document', 52),
      day,
      segment(revision, 'V1', 20),
    ].join('_') + extension
  );
}

export function downloadName(
  names: (string | null | undefined)[],
  sourceName: string | null | undefined,
  fallback: string,
): string {
  const extension =
    /\.[a-z\d]{1,12}$/i.exec(extname(sourceName || ''))?.[0] || '';
  const parts = names
    .map((name) =>
      name
        ?.replace(/[<>:"/\\|?*\p{Cc}]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    .filter((name): name is string => !!name && !UUID.test(name))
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

export function downloadDisposition(
  name: string,
  disposition = 'attachment',
): string {
  const ascii = name.replace(/[^\x20-\x7e]|["\\]/g, '_');
  const encoded = encodeURIComponent(
    Buffer.from(name).toString('utf8'),
  ).replace(/['()*]/g, (char) => `%${char.charCodeAt(0).toString(16)}`);
  return `${disposition}; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}
