import type { ThreadColorName } from '../types/protocol';

export const THREAD_COLORS: ThreadColorName[] = [
  'apricot',
  'mint',
  'periwinkle',
  'gold',
  'coral',
  'sky',
  'lavender',
  'teal',
  'pink',
  'moss',
  'plum',
  'grey',
];

export function threadColorCss(color?: string): string {
  if (!color) return 'var(--accent)';
  if (color.startsWith('#') && /^#[0-9a-fA-F]{6}$/.test(color)) return color;
  if ((THREAD_COLORS as string[]).includes(color)) {
    return `var(--thread-${color})`;
  }
  return 'var(--accent)';
}

export function formatTime(ms?: number): string {
  if (!ms) return '';
  const d = new Date(ms);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();

  if (sameDay) {
    return new Intl.DateTimeFormat(undefined, {
      hour: '2-digit',
      minute: '2-digit',
    }).format(d);
  }
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function formatDateShort(ms?: number): string {
  if (!ms) return '';
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(new Date(ms));
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatNumber(n: number): string {
  return new Intl.NumberFormat().format(n);
}

const encoder = new TextEncoder();

export function utf8ByteLength(text: string): number {
  return encoder.encode(text).length;
}

export function applyDeltaText(current: string, pos: number, chunk: string): string {
  const curBytes = utf8ByteLength(current);
  const chunkBytes = utf8ByteLength(chunk);
  if (pos === 0 && curBytes === 0) return chunk;
  if (pos === curBytes) return current + chunk;
  if (pos + chunkBytes <= curBytes) return current;
  if (pos < curBytes) {
    const overlap = curBytes - pos;
    const raw = encoder.encode(chunk);
    return current + new TextDecoder().decode(raw.slice(overlap));
  }
  return current + chunk;
}

export function randomId(prefix: string): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}_${hex}`;
}

export function normalizeBaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `http://${trimmed}`;
}

export function deviceMeta(): { name: string; kind: string; tz: string } {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const ua = navigator.userAgent;
  let browser = 'Web Browser';
  if (ua.includes('Firefox')) browser = 'Firefox Web';
  else if (ua.includes('Edg')) browser = 'Edge Web';
  else if (ua.includes('Chrome')) browser = 'Chrome Web';
  else if (ua.includes('Safari')) browser = 'Safari Web';
  return { name: `Weave (${browser})`, kind: 'web', tz };
}
