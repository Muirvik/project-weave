import type { MovedNotice, ServerInfo } from '../types/protocol';
import { fetchServerInfo } from './api';
import { normalizeBaseUrl } from './format';
import { isInsecureRemote, safeHttpUrl } from './url';
import { t } from '../i18n';

export class MovedError extends Error {}

export function readMoved(raw: unknown): MovedNotice | null {
  const m = raw as Partial<MovedNotice> | null;
  if (!m || typeof m !== 'object') return null;
  if (typeof m.instance !== 'string' || typeof m.address !== 'string') return null;
  if (typeof m.at !== 'number' || typeof m.signature !== 'string') return null;
  return { instance: m.instance, address: m.address, at: m.at, signature: m.signature };
}

export function movedText(m: MovedNotice): string {
  return `loom moved ${m.instance} to ${m.address} at ${m.at}`;
}

function fromHex(text: string): Uint8Array<ArrayBuffer> {
  if (!/^(?:[0-9a-f]{2})+$/i.test(text)) throw new MovedError(t('The move notice has a broken signature.'));
  const out = new Uint8Array(text.length / 2);
  for (let i = 0; i < out.length; i += 1) out[i] = parseInt(text.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  try {
    const raw = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
    const out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
    return out;
  } catch {
    throw new MovedError(t('This server\'s key could not be read.'));
  }
}

/** Checks the notice against the server key this browser already trusts. */
export async function verifyMoved(m: MovedNotice, key: string): Promise<boolean> {
  if (!globalThis.crypto?.subtle) {
    throw new MovedError(t('This browser can only check the move over https.'));
  }
  let imported: CryptoKey;
  try {
    imported = await crypto.subtle.importKey('raw', fromBase64(key), { name: 'Ed25519' }, false, ['verify']);
  } catch (err) {
    if (err instanceof MovedError) throw err;
    throw new MovedError(t('This browser cannot check the signature of the move.'));
  }
  return crypto.subtle.verify({ name: 'Ed25519' }, imported, fromHex(m.signature), new TextEncoder().encode(movedText(m)));
}

/**
 * Follows a move and gives back the new address. Throws before anything secret
 * is sent when the notice, the instance or its key does not match.
 */
export async function followMoved(
  notice: MovedNotice,
  oldBaseUrl: string,
  pinnedKey: string | undefined,
  readInfo: (baseUrl: string) => Promise<ServerInfo> = fetchServerInfo
): Promise<{ baseUrl: string; key: string }> {
  const address = safeHttpUrl(notice.address);
  if (!address) throw new MovedError(t('The move notice has no usable address.'));
  const baseUrl = normalizeBaseUrl(address);
  const wasSecure = !isInsecureRemote(oldBaseUrl);
  if (wasSecure && isInsecureRemote(baseUrl)) {
    throw new MovedError(t('The new address is not encrypted, so your sign-in was not sent there.'));
  }
  const key = pinnedKey || (await readInfo(oldBaseUrl)).key;
  if (!key || !(await verifyMoved(notice, key))) {
    throw new MovedError(t('The move notice is not signed by this server.'));
  }
  const info = await readInfo(baseUrl);
  if (info.instance !== notice.instance || info.key !== key) {
    throw new MovedError(t('Another server answers at the new address, so your sign-in was not sent there.'));
  }
  return { baseUrl, key };
}
