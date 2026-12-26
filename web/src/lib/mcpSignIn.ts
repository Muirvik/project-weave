import { t } from '../i18n';
import { safeHttpUrl } from './url';

type Cmd = <T = unknown>(name: string, args?: Record<string, unknown>) => Promise<T>;

const KEY = 'weave.mcp.sign-in';

/** Leaves this page for the sign-in page of an MCP server. The browser comes back to `takeReturn`. */
export async function startMcpSignIn(cmd: Cmd, name: string): Promise<void> {
  const res = await cmd<{ url?: string }>('mcp.sign_in', { name, redirect: `${window.location.origin}/` });
  const url = safeHttpUrl(res?.url);
  if (!url) throw new Error(t('The server gave no address to sign in at.'));
  sessionStorage.setItem(KEY, name);
  window.location.assign(url);
}

/**
 * What a sign-in page sent back in the address, once: for the server this tab left for, and only
 * with the `state` that belongs to a sign-in. The address is cleaned, so a reload never sends it again.
 */
export function takeReturn(): { name: string; query: string } | null {
  let name: string | null = null;
  try {
    name = sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
  const query = window.location.search.slice(1);
  const params = new URLSearchParams(query);
  if (!name || !params.get('state') || !(params.get('code') || params.get('error'))) return null;
  sessionStorage.removeItem(KEY);
  window.history.replaceState(null, '', window.location.pathname);
  return { name, query };
}
