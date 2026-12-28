import type { ThreadColorName } from '../types/protocol';
import { locale, serverText, t } from '../i18n';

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

/** Names the server gives a chat itself, in the reader's language. A name from a person stays as it is. */
export function threadTitle(title?: string): string {
  if (!title) return '';
  if (title === 'New conversation') return t('New conversation');
  if (title === 'Branch') return t('Branch');
  if (title.startsWith('Branch: ')) return t('Branch: {title}', { title: title.slice('Branch: '.length) });
  if (title === 'Write up the task you were shown') return serverText(title) || title;
  return title;
}

/** The steps in the message that has an agent write up a task it was shown, or null for any other message. The server writes that message, not the person. */
export function shownTaskSteps(text?: string): string | null {
  if (!text?.startsWith('Your person taught you a task: ')) return null;
  const mark = '\n\nWhat they did:\n\n';
  const at = text.indexOf(mark);
  return at < 0 ? null : text.slice(at + mark.length).trim();
}

/** What a chat with one agent is called: its main chat has no subject of its own. */
export const threadName = (c: { title?: string; main?: boolean }): string =>
  c.main ? t('Main chat') : threadTitle(c.title) || t('Thread');

export function formatTime(ms?: number): string {
  if (!ms) return '';
  const d = new Date(ms);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();

  if (sameDay) {
    return new Intl.DateTimeFormat(locale(), {
      hour: '2-digit',
      minute: '2-digit',
    }).format(d);
  }
  return new Intl.DateTimeFormat(locale(), {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

/** The time written between two moments in a chat: the day too, once it is not today. */
export function formatMoment(ms: number): string {
  const d = new Date(ms);
  const time = new Intl.DateTimeFormat(locale(), { hour: '2-digit', minute: '2-digit' }).format(d);
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  if (ms >= start.getTime()) return time;
  if (ms >= start.getTime() - 86_400_000) return `${t('Yesterday')} ${time}`;
  return `${new Intl.DateTimeFormat(locale(), { weekday: 'short', day: 'numeric', month: 'short' }).format(d)} ${time}`;
}

export function formatDateShort(ms?: number): string {
  if (!ms) return '';
  return new Intl.DateTimeFormat(locale(), {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(new Date(ms));
}

function oneDecimal(n: number): string {
  return new Intl.NumberFormat(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(n);
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${oneDecimal(bytes / 1024)} KB`;
  return `${oneDecimal(bytes / (1024 * 1024))} MB`;
}

export function formatNumber(n: number): string {
  return new Intl.NumberFormat(locale()).format(n);
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function utf8ByteLength(text: string): number {
  return encoder.encode(text).length;
}

/**
 * Adds one live piece to a reply. `pos` counts UTF-8 bytes, not characters.
 * Returns null when words between what we have and this piece are missing: the
 * caller then asks the server again instead of gluing the wrong parts together.
 */
export function applyDeltaText(current: string, pos: number, chunk: string): string | null {
  const have = utf8ByteLength(current);
  if (pos > have) return null;
  if (pos === have) return current + chunk;
  const raw = encoder.encode(chunk);
  if (pos + raw.length <= have) return current;
  return current + decoder.decode(raw.slice(have - pos));
}

export function browserTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}

export function errorText(err: unknown, fallback = t('Something went wrong. Try again.')): string {
  return err instanceof Error && err.message ? serverText(err.message) : fallback;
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
  const tz = browserTimeZone();
  const ua = navigator.userAgent;
  let browser = 'Web Browser';
  if (ua.includes('Firefox')) browser = 'Firefox Web';
  else if (ua.includes('Edg')) browser = 'Edge Web';
  else if (ua.includes('Chrome')) browser = 'Chrome Web';
  else if (ua.includes('Safari')) browser = 'Safari Web';
  return { name: `Weave (${browser})`, kind: 'web', tz };
}

// Keep bubble contrast theme-specific. Characters wear the same colour in both themes.
const paints: Record<string, string> = {
  apricot: '#e65b16', mint: '#078653', periwinkle: '#4851df', gold: '#ffcf32',
  coral: '#df3644', sky: '#1376d8', lavender: '#8444de', teal: '#008589',
  pink: '#d52d81', moss: '#53832a', plum: '#f9fafb', grey: '#3e4253',
};
export function paint(color = '') {
  return /^#[a-f0-9]{6}$/i.test(color) ? color : Object.hasOwn(paints, color) ? paints[color] : paints.periwinkle;
}
export function darkEyes(color: string) {
  const [r,g,b] = [1,3,5].map(i => parseInt(color.slice(i,i+2),16));
  return .299*r + .587*g + .114*b > 160;
}

/** With a capital first letter, for text that stands on its own. */
export function sentence(text: string): string {
  return text ? text[0].toUpperCase() + text.slice(1) : '';
}
