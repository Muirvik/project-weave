import type { AuthResponse, LinkWaitResponse, ServerInfo, UploadedFile } from '../types/protocol';
import { deviceMeta, normalizeBaseUrl } from './format';

export class ApiError extends Error {
  code: string;
  status: number;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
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
  const res = await fetch(url, { ...init, headers });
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
    const errObj = (data as { error?: { code?: string; message?: string } } | null)?.error;
    throw new ApiError(
      res.status,
      errObj?.code || `http_${res.status}`,
      errObj?.message || `Server returned status ${res.status}`
    );
  }
  return data as T;
}

export async function fetchServerInfo(baseUrl: string): Promise<ServerInfo> {
  return requestJson<ServerInfo>(baseUrl, '/api/info', { method: 'GET' });
}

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
      username: username.trim(),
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
      username: username.trim(),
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
      username: username.trim(),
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
  if (username?.trim()) body.username = username.trim();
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
  const encodedName = encodeURIComponent(file.name);
  const url = `${normalizeBaseUrl(baseUrl)}/files?name=${encodedName}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': file.type || 'application/octet-stream',
    },
    body: file,
  });
  const data = await res.json();
  if (!res.ok) {
    throw new ApiError(
      res.status,
      data?.error?.code || 'upload_failed',
      data?.error?.message || 'File upload failed.'
    );
  }
  return data as UploadedFile;
}

export async function fetchAuthBlobUrl(
  baseUrl: string,
  token: string,
  sha: string,
  thumb = false
): Promise<string> {
  const suffix = thumb ? '?thumb' : '';
  const url = `${normalizeBaseUrl(baseUrl)}/files/${encodeURIComponent(sha)}${suffix}`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(`Could not load file (${res.status})`);
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}
