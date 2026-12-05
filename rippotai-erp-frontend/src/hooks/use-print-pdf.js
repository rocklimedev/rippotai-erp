import { useCallback, useMemo, useRef } from 'react';
import { useGetSettingsQuery } from '@/api/meta/settings.api';
import { downloadDocumentPdf } from '@/components/print-document/download';
import { downloadName } from '@/lib/download-name';
import { usePdfBlob } from './use-pdf-blob';

export function usePrintPdf(documentRef, source, filename, title) {
  const pending = useRef(null);
  const { currentData: settings, isLoading: loadingSettings } = useGetSettingsQuery(undefined, {
    skip: !source,
  });
  const captureSource = useMemo(() => ({ source, settings }), [source, settings]);

  const load = useCallback(
    async (signal) => {
      // A version or variant change can arrive while html2canvas is rendering.
      // Wait for that page to finish before capturing the same document again.
      await pending.current?.catch(() => {});
      if (signal.aborted) throw new DOMException('PDF generation cancelled', 'AbortError');
      const capture = downloadDocumentPdf(documentRef.current, filename, {
        title,
        output: 'blob',
        signal,
      });
      pending.current = capture;
      try {
        const bytes = await capture;
        return { bytes, filename: downloadName([filename], 'export.pdf', title) };
      } finally {
        if (pending.current === capture) pending.current = null;
      }
    },
    [documentRef, filename, title],
  );

  return usePdfBlob(source && !loadingSettings ? load : null, captureSource);
}
