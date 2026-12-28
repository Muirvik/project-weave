import type { Agent, Conversation, Message } from '../types/protocol';
import { serverText, t } from '../i18n';

/** Strips Markdown markers so a preview reads like plain text. */
export function plainPreview(raw: string): string {
  const cleaned = raw
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*\|.*$/gm, ' ')
    .replace(/[`*_~]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.length > 100 ? `${cleaned.slice(0, 100)}...` : cleaned;
}

/** The one conversation an agent is read in. Its other threads live in the details panel. */
export const mainOf = (conversations: Conversation[], agent: string): Conversation | undefined =>
  conversations.find((c) => c.agent === agent && c.main && !c.room) ||
  conversations.find((c) => c.agent === agent && !c.room && !c.side && !c.archived);

/** The threads beside the main conversation, the newest first. */
export const threadsOf = (conversations: Conversation[], agent: string): Conversation[] =>
  conversations
    .filter((c) => c.agent === agent && !c.room && !c.side && !c.main && !c.archived)
    .sort((a, b) => (b.at || 0) - (a.at || 0));

export interface Preview {
  text: string;
  bad: boolean;
  at: number;
}

/** The last thing said in a chat, as one line. */
export function lastSaid(list: Message[] | undefined, nameOf?: (agent: string) => string): Preview {
  const messages = list || [];
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const m = messages[i];
    if (m.deleted || m.role === 'loom' || m.answer) continue;
    if (m.status === 'failed') return { text: serverText(m.error) || t('Failed'), bad: true, at: m.at };
    const line = plainPreview(m.blocks.find((b) => b.kind === 'text' && b.text)?.text || '');
    if (!line) continue;
    const who = m.role === 'person' ? t('You') : nameOf && m.agent ? nameOf(m.agent) : '';
    return { text: who ? `${who}: ${line}` : line, bad: false, at: m.at };
  }
  return { text: '', bad: false, at: 0 };
}

/** The newest message that is not the reader's own. */
export function newestReply(list: Message[] | undefined): Message | undefined {
  const messages = list || [];
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const m = messages[i];
    if (m.role === 'agent' && !m.deleted && m.status !== 'streaming') return m;
  }
  return undefined;
}

/** Something was said after the reader last looked. */
export const isUnread = (c: Conversation, list: Message[] | undefined): boolean => {
  const newest = newestReply(list);
  return Boolean(newest && newest.at > (c.read || 0));
};

export interface Found {
  conversation: string;
  message: string;
  before: string;
  hit: string;
  after: string;
  at: number;
}

/** The server marks a hit with two control characters; this cuts the snippet at them. */
export function cutSnippet(snippet: string): Pick<Found, 'before' | 'hit' | 'after'> {
  const start = snippet.indexOf('\u0002');
  const end = snippet.indexOf('\u0003', start + 1);
  const clean = (text: string) => text.replace(/[\u0002\u0003]/g, '').replace(/\s+/g, ' ');
  if (start < 0 || end < 0) return { before: clean(snippet), hit: '', after: '' };
  return { before: clean(snippet.slice(0, start)), hit: clean(snippet.slice(start, end)), after: clean(snippet.slice(end)) };
}

/** What a copy of an agent takes along. History, memory, routines and skills stay with the first. */
export function copyOfAgent(agent: Agent, name: string): Record<string, unknown> {
  const copied: Record<string, unknown> = { name };
  const keys = ['acp_agent', 'backup', 'instructions', 'color', 'mcp', 'isolated', 'private', 'network'] as const;
  for (const key of keys) {
    const value = agent[key];
    if (value !== undefined && value !== null && value !== '') copied[key] = value;
  }
  // A drawing or picture belongs to the first agent; the copy gets a character of its own.
  if (agent.shape && agent.shape !== 'drawn' && agent.shape !== 'picture') copied.shape = agent.shape;
  return copied;
}

/** "Genie", "Genie 2", "Genie 3": the first name that is still free. */
export function freeName(name: string, taken: string[]): string {
  const used = new Set(taken.map((one) => one.toLowerCase()));
  const stem = name.replace(/ \d+$/, '');
  for (let n = 2; ; n += 1) {
    const next = `${stem} ${n}`;
    if (!used.has(next.toLowerCase())) return next;
  }
}
