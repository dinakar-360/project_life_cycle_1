// Talks to the Cycle 360 server. Same origin, session cookie, and the app header the server requires.
import type { ApiError } from '@cycle360/shared';

export class ApiFailure extends Error {
  status: number;
  code: string;
  details?: unknown;
  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/v1${path}`, {
      method,
      credentials: 'same-origin',
      headers: { 'x-requested-with': 'cycle360', ...(body !== undefined ? { 'content-type': 'application/json' } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiFailure(0, 'offline', 'Can’t reach the Cycle 360 server. Check the office network or VPN and try again.');
  }
  const data = res.headers.get('content-type')?.includes('json') ? await res.json() : null;
  if (!res.ok) {
    const e = (data ?? {}) as Partial<ApiError>;
    if (res.status === 401 && e.error === 'signed_out') window.dispatchEvent(new Event('cycle360:signed-out'));
    if (res.status === 403 && e.error === 'password_change_required') window.dispatchEvent(new Event('cycle360:password-required'));
    throw new ApiFailure(res.status, e.error ?? 'error', e.message ?? 'Something went wrong. Try again.', e.details);
  }
  return data as T;
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body: unknown = {}) => request<T>('POST', path, body),
  patch: <T>(path: string, body: unknown) => request<T>('PATCH', path, body),
};
