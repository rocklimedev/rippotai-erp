import { useState } from 'react';
import { toast } from 'sonner';
import { API_URL } from '@/lib/config';
import { authenticatedFetch } from '@/lib/http-client';
import { responseDownloadName } from '@/lib/download-name';

export function useDocumentDownload() {
  const [downloading, setDownloading] = useState(false);

  const download = async (resource, id, fallbackName, version) => {
    setDownloading(true);
    try {
      const response = await authenticatedFetch(
        `${API_URL}${resource}/${encodeURIComponent(id)}/download${version == null ? '' : '?version=' + encodeURIComponent(version)}`,
      );
      if (!response.ok) {
        const error = await response.json().catch(() => null);
        throw new Error(error?.message || 'Could not download the PDF');
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = responseDownloadName(
        response.headers.get('Content-Disposition'),
        fallbackName,
        'Document',
      );
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setDownloading(false);
    }
  };

  return { download, downloading };
}
