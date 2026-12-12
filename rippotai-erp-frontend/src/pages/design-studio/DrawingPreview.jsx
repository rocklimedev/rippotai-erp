import { lazy, Suspense, useEffect, useState } from 'react';
import { Button, EmptyState } from '@/components/inos';
import { requestResponse } from '@/lib/request-response';
import { API_URL } from '@/lib/config';
import DrawingReview from './DrawingReview';
import RecordComments from '@/components/record-context/RecordComments';

const DrawingModel = lazy(() => import('./DrawingModel'));

// Fetch authorized bytes instead of framing the CDN's protected response.
export default function DrawingPreview({
  drawingId,
  revision,
  kind,
  title,
  downloadPath,
  isLatest,
  onSaved,
  recordType = 'drawing',
}) {
  const [attempt, setAttempt] = useState(0);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState('');
  const identity = `${drawingId}:${revision.id}:${revision.storageFilename || revision.updatedAt || ''}`;

  useEffect(() => {
    const controller = new AbortController();
    let objectUrl;
    (async () => {
      try {
        const path = downloadPath || `/drawings/${drawingId}/revisions/${revision.id}/download`;
        const response = await requestResponse(
          /^https?:\/\//i.test(path) ? path : `${API_URL}${path}`,
          { signal: controller.signal },
        );
        if (!response.ok)
          throw new Error('Could not load the drawing preview. Try again or download the file.');
        const bytes = await response.blob();
        if (controller.signal.aborted) return;
        if (kind !== 'image') {
          setPreview({ identity, bytes });
          return;
        }
        const extension = revision.filename?.split('.').pop()?.toLowerCase();
        const mime =
          {
            png: 'image/png',
            jpg: 'image/jpeg',
            jpeg: 'image/jpeg',
            webp: 'image/webp',
            gif: 'image/gif',
            bmp: 'image/bmp',
            svg: 'image/svg+xml',
            avif: 'image/avif',
          }[extension] ||
          revision.mime ||
          bytes.type;
        const image = new Blob([bytes], { type: mime });
        objectUrl = URL.createObjectURL(image);
        setPreview({ identity, url: objectUrl, bytes: image });
      } catch (failure) {
        if (!controller.signal.aborted) setError(failure.message);
      }
    })();
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [
    drawingId,
    revision.id,
    revision.storageFilename,
    revision.updatedAt,
    revision.filename,
    revision.mime,
    kind,
    identity,
    attempt,
    downloadPath,
  ]);

  if (error) {
    return (
      <EmptyState
        title="Preview unavailable"
        text={error}
        action={
          <div className="flex justify-center gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setError('');
                setPreview(null);
                setAttempt((value) => value + 1);
              }}
            >
              Retry preview
            </Button>
            {kind !== 'model' && <RecordComments type={recordType} id={drawingId} />}
          </div>
        }
      />
    );
  }
  if (preview?.identity !== identity || (kind === 'pdf' && !preview.bytes)) {
    return <p role="status">Loading drawing preview…</p>;
  }
  return kind === 'model' ? (
    <Suspense fallback={<p role="status">Loading 3D viewer…</p>}>
      <DrawingModel bytes={preview.bytes} title={title} />
    </Suspense>
  ) : (
    <DrawingReview
      drawingId={drawingId}
      revisionId={revision.id}
      kind={kind}
      bytes={preview.bytes}
      url={preview.url}
      title={title}
      isLatest={isLatest}
      onSaved={onSaved}
      recordType={recordType}
    />
  );
}
