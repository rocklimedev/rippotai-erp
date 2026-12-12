import { toast } from 'sonner';
import { API_URL } from './config';
import { awaitExportResponse } from './export-jobs';
import { authenticatedFetch } from './http-client';
import { requestResponse } from './request-response.js';
import { responseDownloadName } from './download-name';

export async function resolveExportResponse(response, { headers, signal } = {}) {
  if (response.status !== 202) return response;
  const descriptor = await response
    .clone()
    .json()
    .catch(() => null);
  if (!descriptor?.jobId) return response;
  const toastId = `export-${descriptor.jobId}`;
  const options = {
    fetchImpl: authenticatedFetch,
    apiBase: API_URL,
    headers,
    signal,
    onStatus: (job) =>
      toast.loading(
        job.state === 'delayed'
          ? `Export retry scheduled (attempt ${job.attemptsMade})`
          : job.state === 'active'
            ? `Generating export (attempt ${job.attemptsStarted || 1})`
            : 'Export queued',
        { id: toastId },
      ),
  };
  try {
    const result = await awaitExportResponse(response, options);
    toast.success('Export ready', { id: toastId });
    return result;
  } catch (error) {
    toast.error(error.message, {
      id: toastId,
      duration: 15000,
      ...(error.retryAvailable
        ? {
            action: {
              label: 'Retry',
              onClick: async () => {
                try {
                  const result = await requestResponse(
                    `${API_URL}/export-jobs/${error.jobId}/retry`,
                    { method: 'POST', headers },
                  );
                  if (!result.ok) throw new Error('Could not retry the export');
                  if (result.headers.get('content-disposition')) {
                    const href = URL.createObjectURL(await result.blob());
                    const link = document.createElement('a');
                    link.href = href;
                    link.download = responseDownloadName(
                      result.headers.get('content-disposition'),
                      null,
                      'Export',
                    );
                    link.click();
                    setTimeout(() => URL.revokeObjectURL(href), 1000);
                  } else toast.success('Document saved. Refresh to view it.');
                } catch (retryError) {
                  toast.error(retryError.message);
                }
              },
            },
          }
        : {}),
    });
    throw error;
  }
}

export async function exportAwareFetch(input, { anonymous = false, ...init } = {}) {
  const request = new Request(input, init);
  if (anonymous) return globalThis.fetch(request);
  return resolveExportResponse(await authenticatedFetch(request), {
    headers: request.headers,
    signal: request.signal,
  });
}
