export const MAX_UPLOAD_MB = 500;
export const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024;

export function uploadSizeWarning(file) {
  if (file?.size > MAX_UPLOAD_BYTES) {
    return `“${file.name}” exceeds the ${MAX_UPLOAD_MB} MB limit. Choose a smaller file.`;
  }
}

export function requestErrorMessage(error, fallback, { upload = false } = {}) {
  const status = error?.originalStatus ?? error?.status;
  if (upload && status === 413) {
    return `The server rejected the upload because the request is too large. The file limit is ${MAX_UPLOAD_MB} MB. Try a smaller file.`;
  }
  if (status === 401) return 'Your session has expired. Sign in and try again.';
  if (status === 403) return 'You do not have permission to perform this action.';
  if (error?.status === 'FETCH_ERROR' || error?.message === 'Failed to fetch')
    return 'Could not reach the server. Check your connection and try again.';
  if (error?.status === 'TIMEOUT_ERROR') return 'The request timed out. Try again.';

  for (const value of [error?.data?.message, error?.data?.detail, error?.message]) {
    const messages = Array.isArray(value) ? value : [value];
    const message = messages
      .filter((item) => typeof item === 'string')
      .map((item) => item.trim())
      .filter(
        (item) => item && !/^(internal server error|something went wrong|error)\.?$/i.test(item),
      )
      .join(' ');
    if (message) return message;
  }
  if (status === 429) return 'Too many requests. Wait a minute and try again.';
  if (status === 503) return 'The service is temporarily unavailable. Try again shortly.';
  return fallback;
}
