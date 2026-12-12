import { requestResponse } from './request-response.js';

function apiUrl(baseUrl, path, params) {
  const url = new URL(path.replace(/^\/+/, ''), baseUrl.replace(/\/+$/, '') + '/');
  for (const [key, value] of Object.entries(params || {})) {
    if (value == null) continue;
    if (Array.isArray(value)) value.forEach((item) => url.searchParams.append(key + '[]', item));
    else url.searchParams.set(key, value);
  }
  return url.href;
}

// Preserve the response shape expected by imperative API callers.
export function createApiClient(baseUrl, { anonymous = false, send = requestResponse } = {}) {
  const request = async (method, path, body, config = {}) => {
    const headers = new Headers(config.headers);
    if (body instanceof FormData) headers.delete('Content-Type');
    else if (body !== undefined && typeof body !== 'string') {
      if (!headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
      body = JSON.stringify(body);
    }
    const response = await send(apiUrl(baseUrl, path, config.params), {
      method,
      headers,
      body,
      signal: config.signal,
      anonymous,
    });
    let data;
    if (config.responseType === 'blob') data = await response.blob();
    else if (config.responseType === 'arraybuffer') data = await response.arrayBuffer();
    else {
      const text = await response.text();
      try { data = JSON.parse(text); } catch { data = text; }
    }
    const result = { data, status: response.status, headers: Object.fromEntries(response.headers) };
    if (!response.ok) {
      if (!anonymous && response.status === 402 && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('inos:upgrade-required', {
          detail: { message: data?.detail || 'Upgrade to unlock this feature.' },
        }));
      }
      throw Object.assign(new Error('Request failed with status code ' + response.status), { response: result });
    }
    if (!anonymous && method !== 'GET' && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('bc:dashboard-refresh', {
        detail: { url: path, method: method.toLowerCase() },
      }));
    }
    return result;
  };

  return {
    get: (path, config) => request('GET', path, undefined, config),
    post: (path, body, config) => request('POST', path, body, config),
    put: (path, body, config) => request('PUT', path, body, config),
    patch: (path, body, config) => request('PATCH', path, body, config),
    delete: (path, config) => request('DELETE', path, config?.data, config),
    getUri: ({ url, params }) => apiUrl(baseUrl, url, params),
  };
}

