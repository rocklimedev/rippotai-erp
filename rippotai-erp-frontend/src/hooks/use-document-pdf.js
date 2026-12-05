import { useCallback } from 'react';
import { API_URL } from '@/lib/config';
import { authenticatedFetch } from '@/lib/http-client';
import { responseDownloadName } from '@/lib/download-name';
import { usePdfBlob } from './use-pdf-blob';

export function useDocumentPdf(
  resource,
  id,
  record,
  title,
  version,
  fallbackName = `${title}.pdf`,
) {
  const endpoint =
    `${API_URL}${resource}/${encodeURIComponent(id)}/download` +
    (version == null ? '' : `?version=${encodeURIComponent(version)}`);

  const load = useCallback(
    async (signal) => {
      const response = await authenticatedFetch(endpoint, { signal });
      if (!response.ok) {
        const error = await response.json().catch(() => null);
        throw new Error(error?.message || `Could not generate the ${title} PDF`);
      }
      return {
        bytes: await response.blob(),
        filename: responseDownloadName(
          response.headers.get('Content-Disposition'),
          fallbackName,
          title,
        ),
      };
    },
    [endpoint, fallbackName, title],
  );

  return usePdfBlob(id && record?.id === id ? load : null, record);
}
