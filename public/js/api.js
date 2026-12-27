/**
 * REST API client for HelpDesk Pro backend.
 * Uses HttpOnly cookie sessions + same-origin CSRF header.
 */
async function request(url, options = {}) {
  const headers = new Headers(options.headers || {});
  headers.set('X-Requested-With', 'HelpDeskPro');

  const isFormData = options.body instanceof FormData;
  if (options.body && !isFormData && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const fetchOpts = {
    method: options.method || 'GET',
    credentials: 'same-origin',
    headers,
  };

  if (options.body !== undefined) {
    fetchOpts.body = isFormData ? options.body : JSON.stringify(options.body);
  }

  const res = await fetch(url, fetchOpts);
  let data = null;
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  if (ct.includes('application/json')) {
    data = await res.json();
  }

  if (!res.ok) {
    const err = new Error((data && data.error) || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}

export const api = {
  get: (url) => request(url, { method: 'GET' }),
  post: (url, body) => request(url, { method: 'POST', body }),
  patch: (url, body) => request(url, { method: 'PATCH', body }),
  delete: (url) => request(url, { method: 'DELETE' }),
};
