// In-memory session token fallback for browsers/iframes that restrict third-party cookies.
// Never persisted in localStorage or sessionStorage.
let memorySessionToken: string | null = null;

export function setSessionToken(token: string | null): void {
  memorySessionToken = token;
}

export interface ApiResult<T = unknown> {
  ok: boolean;
  status: number;
  data: T;
  error?: string;
  apiUnavailable?: boolean;
}

export async function apiFetch<T = unknown>(
  url: string,
  options: RequestInit = {},
  attempt = 0
): Promise<ApiResult<T>> {
  const headers = new Headers(options.headers);
  if (!headers.has('X-Requested-With')) {
    headers.set('X-Requested-With', 'RupeesRoute');
  }
  if (memorySessionToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${memorySessionToken}`);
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

    if ([502, 503, 504].includes(res.status) && attempt < 1) {
      await new Promise((r) => setTimeout(r, 400));
      return apiFetch<T>(url, options, attempt + 1);
    }

    const contentType = res.headers.get('content-type') || '';
    const text = await res.text();
    let data = {} as T & { error?: string };

    if (text && contentType.includes('application/json')) {
      try {
        data = JSON.parse(text) as T & { error?: string };
      } catch {
        return {
          ok: false,
          status: res.status,
          data: {} as T,
          error: `Received invalid JSON from server (${res.status}).`,
          apiUnavailable: true,
        };
      }
    } else if (text && !res.ok) {
      return {
        ok: false,
        status: res.status,
        data: {} as T,
        error: `Backend API unavailable (${res.status}).`,
        apiUnavailable: true,
      };
    } else if (text && res.ok) {
      return {
        ok: false,
        status: res.status,
        data: {} as T,
        error: 'Backend API returned HTML instead of JSON.',
        apiUnavailable: true,
      };
    } else if (!text && !res.ok) {
      return {
        ok: false,
        status: res.status,
        data: {} as T,
        error: `Backend API unavailable (${res.status}).`,
        apiUnavailable: res.status === 404 || res.status === 502 || res.status === 503 || res.status === 504,
      };
    }

    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        data,
        error: typeof data?.error === 'string' ? data.error : `Request failed (${res.status}).`,
      };
    }
    return { ok: true, status: res.status, data };
  } catch (err) {
    if (attempt < 1) {
      await new Promise((r) => setTimeout(r, 400));
      return apiFetch<T>(url, options, attempt + 1);
    }
    const detail = err instanceof Error && err.message ? ` (${err.message})` : '';
    return {
      ok: false,
      status: 0,
      data: {} as T,
      error: `Unable to reach the server${detail}.`,
      apiUnavailable: true,
    };
  }
}
