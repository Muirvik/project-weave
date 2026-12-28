import type { AuthResponse, LinkWaitResponse, ServerInfo, UploadedFile } from '../types/protocol';
import { deviceMeta, formatBytes, normalizeBaseUrl } from './format';
import { t } from '../i18n';

export const MAX_UPLOAD_BYTES = 64 * 1024 * 1024;

export class ApiError extends Error {
  code: string;
  status: number;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** Reads an error body: the server's `{error:{code,message}}`, a proxy's `{error:"text"}`, or no JSON at all. */
function errorFrom(status: number, data: unknown, fallback: string): ApiError {
  const error = (data as { error?: unknown } | null)?.error;
  if (typeof error === 'string' && error) return new ApiError(status, `http_${status}`, error);
  const obj = error as { code?: string; message?: string } | undefined;
  return new ApiError(status, obj?.code || `http_${status}`, obj?.message || fallback);
}

async function requestJson<T>(
  baseUrl: string,
  path: string,
  init: RequestInit = {},
  token?: string
): Promise<T> {
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body && typeof init.body === 'string') {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const url = `${normalizeBaseUrl(baseUrl)}${path}`;
  let res: Response;
  try {
    res = await fetch(url, { ...init, headers });
  } catch {
    throw new ApiError(0, 'network', t('Could not reach the server. Check the address and your connection.'));
  }
  if (res.status === 204) {
    return undefined as T;
  }
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    // non-json response
  }
  if (!res.ok && res.status !== 202) {
    throw errorFrom(res.status, data, t('Server returned status {status}', { status: res.status }));
  }
  return data as T;
}

export async function fetchServerInfo(baseUrl: string): Promise<ServerInfo> {
  return requestJson<ServerInfo>(baseUrl, '/api/info', { method: 'GET' });
}

// Capitals stay as typed: the server shows them, and signs "robin" in as "Robin" too.
export const cleanUsername = (name: string) => name.trim();

export async function setupOwner(
  baseUrl: string,
  code: string,
  username: string,
  password: string
): Promise<AuthResponse> {
  return requestJson<AuthResponse>(baseUrl, '/api/setup', {
    method: 'POST',
    body: JSON.stringify({
      code: code.trim(),
      username: cleanUsername(username),
      password,
      device: deviceMeta(),
    }),
  });
}

export async function loginUser(
  baseUrl: string,
  username: string,
  password: string
): Promise<AuthResponse> {
  return requestJson<AuthResponse>(baseUrl, '/api/login', {
    method: 'POST',
    body: JSON.stringify({
      username: cleanUsername(username),
      password,
      device: deviceMeta(),
    }),
  });
}

export async function joinWithInvite(
  baseUrl: string,
  code: string,
  username: string,
  password: string
): Promise<AuthResponse> {
  const cleanCode = encodeURIComponent(code.trim());
  return requestJson<AuthResponse>(baseUrl, `/api/join/${cleanCode}`, {
    method: 'POST',
    body: JSON.stringify({
      username: cleanUsername(username),
      password,
      device: deviceMeta(),
    }),
  });
}

export async function startDeviceLink(
  baseUrl: string,
  code: string,
  username?: string
): Promise<LinkWaitResponse> {
  const body: Record<string, unknown> = {
    code: code.trim(),
    device: deviceMeta(),
  };
  if (username?.trim()) body.username = cleanUsername(username);
  return requestJson<LinkWaitResponse>(baseUrl, '/api/link', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function pollDeviceLink(
  baseUrl: string,
  waiting: string
): Promise<LinkWaitResponse> {
  return requestJson<LinkWaitResponse>(baseUrl, '/api/link/wait', {
    method: 'POST',
    body: JSON.stringify({ waiting }),
  });
}

export async function logoutDevice(baseUrl: string, token: string): Promise<void> {
  try {
    await requestJson<void>(baseUrl, '/api/logout', { method: 'POST' }, token);
  } catch {
    // Best-effort token revocation
  }
}

export async function uploadFile(
  baseUrl: string,
  token: string,
  file: File
): Promise<UploadedFile> {
  const tooLarge = t('{name} is larger than {limit}, the most this server takes.', {
    name: file.name,
    limit: formatBytes(MAX_UPLOAD_BYTES),
  });
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new ApiError(413, 'too_large', tooLarge);
  }
  const encodedName = encodeURIComponent(file.name);
  const url = `${normalizeBaseUrl(baseUrl)}/files?name=${encodedName}`;
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': file.type || 'application/octet-stream',
      },
      body: file,
    });
  } catch {
    throw new ApiError(0, 'network', t('{name} was not uploaded: the connection dropped.', { name: file.name }));
  }
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    // A proxy in front of the server can answer with an HTML page.
  }
  if (!res.ok) {
    if (res.status === 413) throw new ApiError(413, 'too_large', tooLarge);
    throw errorFrom(res.status, data, t('{name} was not uploaded (status {status}).', { name: file.name, status: res.status }));
  }
  if (typeof (data as UploadedFile | null)?.file !== 'string') {
    throw new ApiError(res.status, 'bad_reply', t('The server gave no usable answer for {name}.', { name: file.name }));
  }
  return data as UploadedFile;
}

/** The bytes of a stored file. */
export async function fetchAuthBlob(baseUrl: string, token: string, sha: string, thumb = false): Promise<Blob> {
  const suffix = thumb ? '?thumb' : '';
  const url = `${normalizeBaseUrl(baseUrl)}/files/${encodeURIComponent(sha)}${suffix}`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(t('Could not load file ({status})', { status: res.status }));
  return res.blob();
}

export async function fetchAuthBlobUrl(
  baseUrl: string,
  token: string,
  sha: string,
  thumb = false
): Promise<string> {
  return URL.createObjectURL(await fetchAuthBlob(baseUrl, token, sha, thumb));
}
