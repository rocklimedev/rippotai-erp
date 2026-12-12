import { toast } from 'sonner';
import { API_URL } from './config';
import { responseDownloadName } from './download-name';
import { requestResponse } from './request-response';

const toastOptions = { position: 'bottom-center' };

export async function downloadFile(
  path,
  {
    fallbackName,
    resolveName = (headers) =>
      responseDownloadName(headers.get('Content-Disposition'), fallbackName),
    errorMessage = 'Could not download the file.',
    ...requestOptions
  } = {},
) {
  const url = /^https?:\/\//i.test(path) ? path : `${API_URL}${path}`;
  let toastId;
  let progress = '0%';
  const showProgress = () => {
    toastId = toast.loading(`Download processing · ${progress}`, {
      ...toastOptions,
      id: toastId,
      description: fallbackName,
    });
  };
  const timer = setTimeout(showProgress, 650);

  try {
    const response = await requestResponse(url, requestOptions);
    if (!response.ok) {
      const error = await response.json().catch(() => null);
      throw new Error(error?.message || errorMessage);
    }

    const total = Number(
      response.headers.get('X-File-Size') ||
        (!response.headers.get('Content-Encoding') && response.headers.get('Content-Length')),
    );
    let loaded = 0;
    const stream = response.body?.pipeThrough(
      new TransformStream({
        transform(chunk, controller) {
          loaded += chunk.byteLength;
          const next =
            total > 0
              ? `${Math.min(99, Math.floor((loaded / total) * 100))}%`
              : `${(loaded / 1048576).toFixed(1)} MB received`;
          if (progress !== next) {
            progress = next;
            if (toastId != null) showProgress();
          }
          controller.enqueue(chunk);
        },
      }),
    );
    const blob = stream
      ? await new Response(stream, {
          headers: {
            'Content-Type': response.headers.get('Content-Type') || 'application/octet-stream',
          },
        }).blob()
      : await response.blob();

    const filename = resolveName(response.headers);
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    if (toastId != null) {
      toast.success('Download complete · 100%', {
        ...toastOptions,
        id: toastId,
        description: filename,
      });
    }
  } catch (error) {
    if (toastId != null) toast.dismiss(toastId);
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
