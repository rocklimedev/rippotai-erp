import { useEffect, useRef, useState } from 'react';
import { API_URL } from '@/lib/config';
import { FileThumb } from './DrawingBits';
import { fileKind, latestRevision } from './drawingUtils';
import { loadFileThumbnail } from './file-thumbnail';

export function recordThumbnail(kind, record, revision) {
  if (!record) return null;
  const file = kind === 'drawing' ? revision ?? latestRevision(record) : record;
  if (!file) return null;
  const id = encodeURIComponent(record.id);
  const legacyUrl = file.url && URL.canParse(file.url, API_URL) ? new URL(file.url, API_URL) : null;
  const path = file.storageFilename
    ? kind === 'drawing'
      ? `/drawings/${id}/revisions/${encodeURIComponent(file.id)}/download`
      : `/documents/${id}/download`
    : legacyUrl && ['http:', 'https:'].includes(legacyUrl.protocol) ? legacyUrl.href : undefined;
  return { path, name: file.filename, mime: file.mime, size: file.size, version: file.storageFilename };
}

export default function FileThumbnail({ file, size = 'sm' }) {
  const { path, mime, size: bytes, version } = file ?? {};
  const name = file?.name ?? '';
  const kind = fileKind({ name, mime });
  const eligible = Boolean(path && (kind === 'image' || kind === 'pdf'));
  const anchor = useRef(null);
  const [preview, setPreview] = useState(null);
  const identity = JSON.stringify([path, name, mime, bytes, version]);

  useEffect(() => {
    if (!eligible) return;
    const controller = new AbortController();
    let url;
    const load = async () => {
      try {
        const blob = await loadFileThumbnail({ path, kind, bytes }, controller.signal);
        if (controller.signal.aborted || !blob) return;
        url = URL.createObjectURL(blob);
        setPreview({ identity, url });
      } catch {
        // Keep the format tile if the file is missing, too large, or cannot be rendered.
      }
    };
    const observer = typeof IntersectionObserver === 'undefined' ? null :
      new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        void load();
      }, { rootMargin: '120px 0px' });
    if (observer) observer.observe(anchor.current);
    else void load();
    return () => {
      observer?.disconnect();
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [eligible, identity, path, kind, bytes]);

  const src = preview?.identity === identity ? preview.url : undefined;
  return (
    <span ref={anchor} className="ds-file-preview" aria-hidden="true">
      <FileThumb key={src || identity} name={name} mime={mime} size={size} src={src} />
    </span>
  );
}

export function approvalThumbnail(row) {
  const file = row.preview_file;
  if (!file) return null;
  const id = encodeURIComponent(row.id);
  if (row.type === 'document') return { ...file, version: row.version, path: `/documents/${id}/download` };
  if (row.type === 'drawing' && file.revision_id) {
    return { ...file, path: `/drawings/${id}/revisions/${encodeURIComponent(file.revision_id)}/download` };
  }
  return null;
}
