import { useEffect, useState } from 'react';
import { API_URL } from '@/lib/config';
import { authenticatedFetch } from '@/lib/http-client';
import { responseDownloadName } from '@/lib/download-name';

export function useDocumentPdf(resource, id, record, title, version) {
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);

  const endpoint =
    id &&
    API_URL +
      resource +
      '/' +
      encodeURIComponent(id) +
      '/download' +
      (version == null ? '' : '?version=' + encodeURIComponent(version));

  useEffect(() => {
    if (!id || !record || record.id !== id) return;
    const controller = new AbortController();
    let url;

    async function load() {
      try {
        const response = await authenticatedFetch(endpoint, { signal: controller.signal });
        if (!response.ok) {
          const error = await response.json().catch(() => null);
          throw new Error(error?.message || 'Could not generate the ' + title + ' PDF');
        }
        const pdf = await response.blob();
        if (controller.signal.aborted) return;
        url = URL.createObjectURL(pdf);
        const filename = responseDownloadName(
          response.headers.get('Content-Disposition'),
          title + '.pdf',
          title,
        );
        setResult({ endpoint, record, attempt, url, filename });
      } catch (error) {
        if (!controller.signal.aborted) {
          setResult({ endpoint, record, attempt, error: error.message });
        }
      }
    }

    const timer = setTimeout(load, 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [endpoint, id, record, title, attempt]);

  const current =
    result && result.endpoint === endpoint && result.record === record && result.attempt === attempt
      ? result
      : null;

  const download = () => {
    if (!current?.url) return;
    const link = document.createElement('a');
    link.href = current.url;
    link.download = current.filename;
    link.click();
  };
  return { ...current, download, retry: () => setAttempt((previous) => previous + 1) };
}
