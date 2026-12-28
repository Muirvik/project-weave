import { msg, serverText, t } from '../i18n';
import type { CatalogEntry, CatalogField, CatalogSecret, McpServerItem } from '../types/protocol';

export const FEATURED = ['acta', 't3'];

const ORDER = [msg('Work'), msg('Code'), msg('Mail & calendar'), msg('Files'), msg('Money'), msg('Home'), msg('Fun')];

/** The categories in use: the known ones in their order, then what else the server has. */
export function categoriesOf(entries: CatalogEntry[]): string[] {
  const used = new Set(entries.map((e) => e.category || '').filter(Boolean));
  return [...ORDER.filter((c) => used.has(c)), ...[...used].filter((c) => !ORDER.includes(c)).sort()];
}

/** Every word typed is somewhere in the entry. */
export function matches(entry: CatalogEntry, query: string): boolean {
  const text = [entry.name, entry.description, entry.category, entry.maker].join(' ').toLowerCase();
  return query.toLowerCase().split(/\s+/).filter(Boolean).every((word) => text.includes(word));
}

export const serversOf = (entry: CatalogEntry, servers: McpServerItem[]): McpServerItem[] =>
  servers.filter((s) => (s.catalog ? s.catalog === entry.id : entry.servers?.includes(s.name)));

export interface SpoolStatus {
  tone: 'ok' | 'warn' | 'bad' | 'idle';
  text: string;
}

export function serverStatus(server: McpServerItem): SpoolStatus {
  switch (server.status) {
    case 'connected':
      return { tone: 'ok', text: server.signed_in_as ? t('Connected as {name}', { name: server.signed_in_as }) : t('Connected') };
    case 'sign_in':
      return { tone: 'warn', text: t('Needs you to sign in') };
    case 'failing':
      return { tone: 'bad', text: serverText(server.why) || t('Not working') };
    default:
      return { tone: 'idle', text: t('Not tried yet') };
  }
}

/** The worst of an app's connections, or null when it has none. */
export function entryStatus(servers: McpServerItem[]): SpoolStatus | null {
  const all = servers.map(serverStatus);
  for (const tone of ['bad', 'warn', 'idle', 'ok'] as const) {
    const found = all.find((s) => s.tone === tone);
    if (found) return found;
  }
  return null;
}

/** The label of the first thing that still has to be filled in, or "". */
export function formGaps(fields: CatalogField[], secrets: CatalogSecret[], values: Record<string, string>): string {
  const field = fields.find((f) => !f.default && !f.choices?.length && !values[f.name]?.trim());
  if (field) return field.label;
  return secrets.find((s) => !s.optional && !s.have && !values[s.name]?.trim())?.label || '';
}

/** A free name for a second connection of the same app: with its host when it has an address. */
export function serverName(id: string, values: Record<string, string>, servers: McpServerItem[]): string {
  const host = Object.values(values).map((v) => /^https?:\/\/([^/:]+)/i.exec(v.trim())?.[1]).find(Boolean);
  const part = (host || '2').split('.')[0].toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || '2';
  let name = `${id}-${part}`;
  for (let n = 2; servers.some((s) => s.name === name); n += 1) name = `${id}-${host ? `${part}-` : ''}${n}`;
  return name;
}

const ENTRY = 'weave.spools.entry';

/** The app whose sign-in leaves this page, so Spools can go on with it afterwards. */
export const rememberEntry = (id: string) => sessionStorage.setItem(ENTRY, id);

export const waitingEntry = (): string => {
  try {
    return sessionStorage.getItem(ENTRY) || '';
  } catch {
    return '';
  }
};

export function takeEntry(): string {
  const id = waitingEntry();
  if (id) sessionStorage.removeItem(ENTRY);
  return id;
}
