import { t } from '../i18n';
import { safeHttpUrl } from './url';

type Cmd = <T = unknown>(name: string, args?: Record<string, unknown>) => Promise<T>;

const KEY = 'weave.mcp.sign-in';
const CHAT = 'weave.mcp.sign-in.chat';

/** Leaves this page for the sign-in page of an MCP server. The browser comes back to `takeReturn`, in `chat` if it left from one. */
export async function startMcpSignIn(cmd: Cmd, name: string, chat = ''): Promise<void> {
  const res = await cmd<{ url?: string }>('mcp.sign_in', { name, redirect: `${window.location.origin}/` });
  const url = safeHttpUrl(res?.url);
  if (!url) throw new Error(t('The server gave no address to sign in at.'));
  sessionStorage.setItem(KEY, name);
  if (chat) sessionStorage.setItem(CHAT, chat);
  else sessionStorage.removeItem(CHAT);
  window.location.assign(url);
}

/**
 * What a sign-in page sent back in the address, once: for the server this tab left for, and only
 * with the `state` that belongs to a sign-in. The address is cleaned, so a reload never sends it again.
 */
export function takeReturn(): { name: string; query: string; chat?: string } | null {
  let name: string | null = null;
  try {
    name = sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
  const query = window.location.search.slice(1);
  const params = new URLSearchParams(query);
  if (!name || !params.get('state') || !(params.get('code') || params.get('error'))) return null;
  const chat = sessionStorage.getItem(CHAT);
  sessionStorage.removeItem(KEY);
  sessionStorage.removeItem(CHAT);
  window.history.replaceState(null, '', window.location.pathname);
  return { name, query, ...(chat ? { chat } : {}) };
}
