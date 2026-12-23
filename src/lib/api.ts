export async function apiFetch<T = unknown>(
  url: string,
  options: RequestInit = {}
): Promise<{ ok: boolean; status: number; data: T; error?: string }> {
  const headers = new Headers(options.headers);
  if (!headers.has('X-Requested-With')) {
    headers.set('X-Requested-With', 'RupeesRoute');
  }
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  try {
    const res = await fetch(url, {
      ...options,
      headers,
      credentials: 'include',
    });
    const text = await res.text();
    const data = (text ? JSON.parse(text) : {}) as T & { error?: string };
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        data,
        error: typeof data?.error === 'string' ? data.error : `Request failed (${res.status}).`,
      };
    }
    return { ok: true, status: res.status, data };
  } catch {
    return {
      ok: false,
      status: 0,
      data: {} as T,
      error: 'Unable to reach the server. Please try again.',
    };
  }
}
