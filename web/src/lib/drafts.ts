import { useSyncExternalStore } from 'react';
import type { UploadedFile } from '../types/protocol';

export interface DraftReply {
  message: string;
  quote?: string;
}

export interface Draft {
  text: string;
  files: UploadedFile[];
  reply: DraftReply | null;
  uploading: number;
  error: string;
  /** The client id of a send that was never confirmed, with what it carried. */
  retry?: { cid: string; print: string };
}

export const EMPTY_DRAFT: Draft = Object.freeze({
  text: '',
  files: [] as UploadedFile[],
  reply: null,
  uploading: 0,
  error: '',
}) as Draft;

const drafts = new Map<string, Draft>();
const listeners = new Set<() => void>();

function changed(): void {
  for (const fn of listeners) fn();
}

export function getDraft(conversation: string): Draft {
  return drafts.get(conversation) ?? EMPTY_DRAFT;
}

/** Changes one chat's draft. Every other chat keeps its own. */
export function patchDraft(
  conversation: string,
  patch: Partial<Draft> | ((draft: Draft) => Partial<Draft>)
): void {
  if (!conversation) return;
  const current = getDraft(conversation);
  const next = { ...current, ...(typeof patch === 'function' ? patch(current) : patch) };
  const empty = !next.text && !next.files.length && !next.reply && !next.uploading && !next.error && !next.retry;
  if (empty) drafts.delete(conversation);
  else drafts.set(conversation, next);
  changed();
}

export function clearDrafts(): void {
  drafts.clear();
  changed();
}

/** What a send carries, so a retry reuses its client id only when nothing changed. */
export function draftPrint(draft: Pick<Draft, 'text' | 'files' | 'reply'>): string {
  return JSON.stringify([draft.text.trim(), draft.files.map((f) => f.file), draft.reply]);
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function useDraft(conversation: string | null): Draft {
  return useSyncExternalStore(subscribe, () => (conversation ? getDraft(conversation) : EMPTY_DRAFT));
}
