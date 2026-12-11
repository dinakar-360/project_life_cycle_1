// Talks to the Cycle 360 server. Same origin, session cookie, and the app header the server requires.
import type { ApiError, FileDTO } from '@cycle360/shared';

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
  del: <T>(path: string) => request<T>('DELETE', path),
};

export const fileUrl = (id: string, inline = false) => `/api/v1/files/${id}${inline ? '?inline=1' : ''}`;
export const previewUrl = (id: string) => `/api/v1/files/${id}/preview`;

/** Uploads one file to a job, streamed as-is. XHR because fetch can't report upload progress. */
export function uploadFile(jobId: string, file: File, onProgress: (pct: number, bytesPerSec: number) => void, signal?: AbortSignal): Promise<FileDTO> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const started = performance.now();
    xhr.open('POST', `/api/v1/jobs/${jobId}/uploads?name=${encodeURIComponent(file.name)}`);
    xhr.setRequestHeader('x-requested-with', 'cycle360');
    xhr.setRequestHeader('content-type', 'application/octet-stream');
    xhr.upload.onprogress = (e) => {
      if (!e.lengthComputable) return;
      const secs = (performance.now() - started) / 1000;
      onProgress(Math.round((e.loaded / e.total) * 100), secs > 0 ? e.loaded / secs : 0);
    };
    xhr.onload = () => {
      let data: { file?: FileDTO; error?: string; message?: string } = {};
      try { data = JSON.parse(xhr.responseText); } catch { /* not JSON */ }
      if (xhr.status === 201 && data.file) resolve(data.file);
      else reject(new ApiFailure(xhr.status, data.error ?? 'error', data.message ?? 'The upload didn’t finish. Try again.'));
    };
    xhr.onerror = () => reject(new ApiFailure(0, 'offline', 'The connection dropped during the upload. Check the network or VPN and try again.'));
    xhr.onabort = () => reject(new ApiFailure(0, 'aborted', 'Upload cancelled.'));
    signal?.addEventListener('abort', () => xhr.abort());
    xhr.send(file);
  });
}

/** Sends a file as the raw request body (logos). */
export async function uploadRaw<T>(path: string, file: Blob): Promise<T> {
  const res = await fetch(`/api/v1${path}`, { method: 'POST', credentials: 'same-origin', headers: { 'x-requested-with': 'cycle360', 'content-type': 'application/octet-stream' }, body: file })
    .catch(() => { throw new ApiFailure(0, 'offline', 'Can’t reach the Cycle 360 server. Check the office network or VPN and try again.'); });
  const data = res.headers.get('content-type')?.includes('json') ? await res.json() : null;
  if (!res.ok) throw new ApiFailure(res.status, data?.error ?? 'error', data?.message ?? 'Upload failed. Try again.');
  return data as T;
}
