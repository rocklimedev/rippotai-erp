import { requestResponse } from '@/lib/request-response';
import { useCallback, useEffect, useRef, useState } from 'react';
import { downloadName } from '@/lib/download-name';
// Adjust this path to match your project layout (same as original cliq.api import)
import { useDownloadCliqFileMutation } from '../../../api/connectors/cliq.api';
import { T } from '../theme';
import { formatBytes, getMediaType } from '../helpers';
import { PdfIcon, FileIcon, DownloadIcon } from '../icons';
import { MediaModal } from './MediaModal';

/**
 * Renders an attachment:
 * - Images show an inline thumbnail (like Cliq)
 * - Videos show an inline <video> player
 * - PDFs / other files show an icon + name
 * - Click opens MediaModal (image or PDF) inside the app
 */
export function AttachmentPreview({
  fileId,
  filename = 'File',
  mimeType,
  size,
  comment,
  isOwn = false,
  compact = false, // tighter style for chat bubbles
}) {
  const [downloadFile] = useDownloadCliqFileMutation();
  const [thumbUrl, setThumbUrl] = useState(null);
  const [modalUrl, setModalUrl] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const objectUrlsRef = useRef([]);

  const mediaType = getMediaType(mimeType, filename);
  const isImage = mediaType === 'image';
  const isVideo = mediaType === 'video';
  const isPdf = mediaType === 'pdf';

  // Cleanup object URLs on unmount
  useEffect(() => {
    return () => {
      objectUrlsRef.current.forEach((url) => {
        try {
          URL.revokeObjectURL(url);
        } catch {
          /* ignore */
        }
      });
      objectUrlsRef.current = [];
    };
  }, []);

  const fetchObjectUrl = useCallback(async () => {
    if (!fileId) return null;
    setLoading(true);
    setError('');
    try {
      const result = await downloadFile({ fileId, filename }).unwrap();
      const rawUrl = result.objectUrl;
      if (!rawUrl) return null;

      // The API often returns a generic octet-stream blob with no real
      // Content-Type/Content-Disposition. That breaks inline PDF/video
      // preview and makes the browser's own viewer download button save
      // the file under its blob UUID instead of the real name. Re-wrap it.
      const rawBlob = await (await requestResponse(rawUrl, { anonymous: true })).blob();
      const properType =
        mimeType || (isPdf ? 'application/pdf' : isVideo ? 'video/mp4' : rawBlob.type);
      const typedBlob =
        rawBlob.type === properType ? rawBlob : new Blob([rawBlob], { type: properType });

      const url = URL.createObjectURL(typedBlob);
      objectUrlsRef.current.push(url);
      try {
        URL.revokeObjectURL(rawUrl);
      } catch {
        /* ignore */
      }

      return url;
    } catch (err) {
      const msg = err?.data?.message || err?.error || err?.message || 'Failed to load';
      setError(typeof msg === 'string' ? msg : 'Failed to load file');
      return null;
    } finally {
      setLoading(false);
    }
  }, [downloadFile, fileId, filename, isPdf, isVideo, mimeType]);

  // Preload object URL for images and videos so they render inline
  // without requiring a click first.
  useEffect(() => {
    if (!(isImage || isVideo) || !fileId || thumbUrl) return;
    let cancelled = false;
    (async () => {
      const url = await fetchObjectUrl();
      if (!cancelled && url) setThumbUrl(url);
    })();
    return () => {
      cancelled = true;
    };
  }, [isImage, isVideo, fileId, thumbUrl, fetchObjectUrl]);

  const openModal = async () => {
    if (modalUrl) {
      // already have it
      return;
    }
    // Prefer existing thumb for images
    if (thumbUrl) {
      setModalUrl(thumbUrl);
      return;
    }
    const url = await fetchObjectUrl();
    if (url) setModalUrl(url);
  };

  const closeModal = () => {
    setModalUrl(null);
  };

  const handleDownload = async () => {
    let url = modalUrl || thumbUrl;
    if (!url) {
      url = await fetchObjectUrl();
    }
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = downloadName([filename], filename, 'Attachment');
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const accentBg = isOwn ? 'rgba(255,255,255,0.15)' : T.accentSoft;
  const accentColor = isOwn ? '#fff' : T.accent;
  const textColor = isOwn ? '#fff' : T.ink;
  const mutedColor = isOwn ? 'rgba(255,255,255,0.75)' : T.muted;

  // ---- Image inline preview (Cliq-style) ----
  if (isImage) {
    return (
      <>
        <button
          type="button"
          onClick={openModal}
          aria-label={`View image ${filename}`}
          style={{
            display: 'block',
            padding: 0,
            border: 'none',
            background: 'transparent',
            cursor: 'pointer',
            borderRadius: 10,
            overflow: 'hidden',
            maxWidth: compact ? 220 : 260,
            textAlign: 'left',
          }}
        >
          {thumbUrl ? (
            <img
              src={thumbUrl}
              alt={filename}
              style={{
                display: 'block',
                width: '100%',
                maxHeight: 200,
                objectFit: 'cover',
                borderRadius: 10,
              }}
            />
          ) : (
            <div
              style={{
                width: compact ? 160 : 200,
                height: 120,
                borderRadius: 10,
                background: accentBg,
                color: accentColor,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 12,
              }}
            >
              {loading ? 'Loading…' : error || 'Image'}
            </div>
          )}
          {!compact && (
            <div
              style={{
                marginTop: 4,
                fontSize: 11,
                color: mutedColor,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {filename}
            </div>
          )}
        </button>

        <MediaModal
          open={Boolean(modalUrl)}
          onClose={closeModal}
          objectUrl={modalUrl}
          mediaType="image"
          filename={filename}
          mimeType={mimeType}
          size={size}
          onDownload={handleDownload}
        />
      </>
    );
  }

  // ---- Video inline preview ----
  if (isVideo) {
    return (
      <div
        style={{
          maxWidth: compact ? 220 : 260,
        }}
      >
        {thumbUrl ? (
          <video
            src={thumbUrl}
            controls
            preload="metadata"
            style={{
              display: 'block',
              width: '100%',
              maxHeight: 220,
              borderRadius: 10,
              background: '#000',
            }}
          >
            Sorry, your browser doesn't support embedded videos.
          </video>
        ) : (
          <div
            style={{
              width: compact ? 160 : 200,
              height: 120,
              borderRadius: 10,
              background: accentBg,
              color: accentColor,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 12,
            }}
          >
            {loading ? 'Loading…' : error || 'Video'}
          </div>
        )}

        {!compact && (
          <div
            style={{
              marginTop: 4,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
            }}
          >
            <div
              style={{
                fontSize: 11,
                color: mutedColor,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                flex: 1,
                minWidth: 0,
              }}
            >
              {filename}
            </div>

            <span
              role="button"
              tabIndex={0}
              aria-label="Download video"
              onClick={handleDownload}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  handleDownload();
                }
              }}
              style={{
                display: 'flex',
                height: 22,
                width: 22,
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 6,
                color: mutedColor,
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              <DownloadIcon />
            </span>
          </div>
        )}
      </div>
    );
  }

  // ---- PDF / generic file card ----
  const Icon = isPdf ? PdfIcon : FileIcon;

  return (
    <>
      <button
        type="button"
        onClick={isPdf ? openModal : undefined}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          width: '100%',
          maxWidth: 280,
          padding: '8px 10px',
          borderRadius: 10,
          border: isOwn ? '1px solid rgba(255,255,255,0.25)' : `1px solid ${T.border}`,
          background: isOwn ? 'rgba(255,255,255,0.08)' : T.surface,
          color: textColor,
          cursor: isPdf ? 'pointer' : 'default',
          textAlign: 'left',
        }}
      >
        <div
          style={{
            width: 36,
            height: 36,
            borderRadius: 8,
            background: accentBg,
            color: accentColor,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <Icon />
        </div>

        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              fontSize: 12.5,
              fontWeight: 600,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {filename}
          </div>
          <div style={{ fontSize: 10.5, color: mutedColor, marginTop: 2 }}>
            {[isPdf ? 'PDF' : mimeType, formatBytes(size)].filter(Boolean).join(' · ')}
            {isPdf && ' · Click to view'}
          </div>
          {comment ? (
            <div
              style={{
                fontSize: 11,
                color: mutedColor,
                marginTop: 2,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {comment}
            </div>
          ) : null}
        </div>

        {!isPdf && (
          <span
            role="button"
            tabIndex={0}
            aria-label="Download"
            onClick={(e) => {
              e.stopPropagation();
              handleDownload();
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.stopPropagation();
                handleDownload();
              }
            }}
            style={{
              display: 'flex',
              height: 28,
              width: 28,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: 7,
              color: mutedColor,
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <DownloadIcon />
          </span>
        )}
      </button>

      {isPdf && (
        <MediaModal
          open={Boolean(modalUrl)}
          onClose={closeModal}
          objectUrl={modalUrl}
          mediaType="pdf"
          filename={filename}
          mimeType={mimeType}
          size={size}
          onDownload={handleDownload}
        />
      )}
    </>
  );
}
