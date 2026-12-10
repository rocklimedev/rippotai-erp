import { useState } from 'react';
import { toast } from 'sonner';
import { downloadFile } from '@/lib/download-file';
import { responseDownloadName } from '@/lib/download-name';

export function useDocumentDownload() {
  const [downloading, setDownloading] = useState(false);

  const download = async (resource, id, fallbackName, version) => {
    setDownloading(true);
    try {
      await downloadFile(
        `${resource}/${encodeURIComponent(id)}/download${version == null ? '' : '?version=' + encodeURIComponent(version)}`,
        {
          fallbackName,
          errorMessage: 'Could not download the PDF',
          resolveName: (headers) => responseDownloadName(headers.get('Content-Disposition'), fallbackName, 'Document'),
        },
      );
    } catch (error) {
      toast.error(error.message);
    } finally {
      setDownloading(false);
    }
  };

  return { download, downloading };
}
