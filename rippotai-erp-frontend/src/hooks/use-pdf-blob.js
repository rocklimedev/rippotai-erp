import { useEffect, useState } from 'react';

export function usePdfBlob(load, source) {
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!load) return;
    const controller = new AbortController();
    let url;

    const timer = setTimeout(async () => {
      try {
        const { bytes, filename } = await load(controller.signal);
        if (controller.signal.aborted) return;
        url = URL.createObjectURL(bytes);
        setResult({ load, source, attempt, bytes, filename, url });
      } catch (error) {
        if (!controller.signal.aborted) {
          setResult({ load, source, attempt, error: error?.message || 'Could not load the PDF.' });
        }
      }
    }, 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [load, source, attempt]);

  const current =
    result && result.load === load && result.source === source && result.attempt === attempt
      ? result
      : null;

  function download() {
    if (!current?.url) return;
    const link = document.createElement('a');
    link.href = current.url;
    link.download = current.filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  return { ...current, download, retry: () => setAttempt((previous) => previous + 1) };
}
