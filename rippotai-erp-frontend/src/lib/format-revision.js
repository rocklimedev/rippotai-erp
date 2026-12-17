// Keep stored identifiers intact for API calls and custom drawing codes.
export function formatRevision(value) {
  return String(value ?? '').replace(/^v?(\d+)$/i, 'Rev $1');
}
