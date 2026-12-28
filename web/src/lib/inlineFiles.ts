import type { MessageBlock, UploadedFile } from '../types/protocol';
import { formatBytes } from './format';

/**
 * Files inside the words. In a draft each file is a token in the text: its name and size
 * between two characters without a width, so the text box needs no parts of its own and
 * dictation, mentions and selecting go on as they were. In a sent message only the name is
 * left between them, which every place that knows nothing of this shows as that name.
 */
const START = '\u2063';
const END = '\u2064';
const ROOM = '\u00a0'.repeat(6); // where the picture or icon is drawn
const TOKEN = /\u2063[^\u2063\u2064\n]*\u2064/g;
const MARKS = /[\u2063\u2064]/g;

/** A file of a draft. `token` is its place in the text, and `file` is empty while it uploads. */
export interface DraftFile extends UploadedFile {
  token?: string;
  /** A local picture to show before it was sent. */
  preview?: string;
}

/** Every file given in this window, so one that was cut or undone can come back. */
const given = new Map<string, DraftFile>();
export const remember = (file: DraftFile): void => {
  if (file.token) given.set(file.token, file);
};

function shortened(name: string): string {
  const all = Array.from(name);
  if (all.length <= 32) return name;
  return `${all.slice(0, 20).join('')}\u2026${all.slice(-11).join('')}`;
}

export function tokenOf(name: string, size: number): string {
  const label = shortened(name.replace(MARKS, '')).replace(/\s/g, '\u00a0').replace(/-/g, '\u2011');
  return `${START}${ROOM}${label}\u00a0${formatBytes(size).replace(/\s/g, '\u00a0')}\u00a0${END}`;
}

/** `name`, or `name-2` and so on when it is taken, since a message finds its files by name. */
export function freeName(name: string, size: number, taken: DraftFile[]): string {
  const dot = name.lastIndexOf('.');
  const [stem, ext] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ''];
  for (let n = 1; ; n += 1) {
    const tried = n === 1 ? name : `${stem}-${n}${ext}`;
    if (!taken.some((f) => f.name === tried || f.token === tokenOf(tried, size))) return tried;
  }
}

/** `text` with `tokens` put in at `at`, with a space where one is needed, and the caret after them. */
export function putTokens(text: string, at: number, tokens: string[]): { text: string; caret: number } {
  let place = Math.min(Math.max(at, 0), text.length);
  for (const { start, end } of placesIn(text)) if (place > start && place < end) place = end;
  const before = text.slice(0, place);
  const after = text.slice(place);
  const put = `${before && !/\s$/.test(before) ? ' ' : ''}${tokens.join(' ')}${/^\s/.test(after) ? '' : ' '}`;
  return { text: before + put + after, caret: before.length + put.length };
}

export function placesIn(text: string): { start: number; end: number; token: string }[] {
  return Array.from(text.matchAll(TOKEN), (m) => ({ start: m.index, end: m.index + m[0].length, token: m[0] }));
}

/** The text and files of a draft after its box went from `before` to `after`. A file goes whole or stays whole. */
export function editDraft(
  before: string,
  after: string,
  files: DraftFile[],
  caret: number
): { text: string; files: DraftFile[]; caret: number } {
  if (before.search(MARKS) < 0 && after.search(MARKS) < 0) return { text: after, files, caret };
  let from = 0;
  const most = Math.min(before.length, after.length);
  while (from < most && before[from] === after[from]) from += 1;
  let tail = 0;
  while (tail < most - from && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail += 1;
  const put = after.slice(from, after.length - tail);
  let start = from;
  let end = before.length - tail;
  for (const p of placesIn(before)) {
    const touched = start === end ? start > p.start && start < p.end : start < p.end && end > p.start;
    if (!touched) continue;
    start = Math.min(start, p.start);
    end = Math.max(end, p.end);
  }
  const whole = start !== from || end !== before.length - tail;
  const text = whole ? before.slice(0, start) + put + before.slice(end) : after;
  const at = whole ? start + put.length : caret;
  return settle(text, files, at);
}

/** Keeps each token of a known file once, and leaves only the name of any other. */
function settle(text: string, files: DraftFile[], caret: number): { text: string; files: DraftFile[]; caret: number } {
  const kept: DraftFile[] = files.filter((f) => !f.token);
  let out = '';
  let last = 0;
  let at = caret;
  const add = (piece: string, was: string, end: number) => {
    if (piece.length !== was.length && caret >= end) at -= was.length - piece.length;
    out += piece;
  };
  const plain = (piece: string) => piece.replace(MARKS, '');
  for (const p of placesIn(text)) {
    const between = text.slice(last, p.start);
    add(plain(between), between, p.start);
    const file = files.find((f) => f.token === p.token) ?? given.get(p.token);
    const good = file && !kept.some((f) => f.token === p.token);
    add(good ? p.token : plain(p.token).trim(), p.token, p.end);
    if (good) kept.push(file);
    last = p.end;
  }
  const rest = text.slice(last);
  add(plain(rest), rest, text.length);
  return { text: out, files: kept, caret: Math.max(0, Math.min(at, out.length)) };
}

/** A draft's text as it is sent: each file by its name alone. */
export function sentText(text: string, files: DraftFile[]): string {
  return text.replace(TOKEN, (token) => {
    const file = files.find((f) => f.token === token);
    return file ? `${START}${file.name.replace(MARKS, '')}${END}` : '';
  });
}

/** The files a message has inside its words, by name. */
export function filesInWords(blocks: MessageBlock[]): Map<string, MessageBlock> {
  const found = new Map<string, MessageBlock>();
  for (const b of blocks) {
    if (b.kind !== 'text' || !b.text) continue;
    for (const { token } of placesIn(b.text)) {
      const name = token.slice(1, -1);
      const file = blocks.find((x) => x.kind === 'file' && x.name === name);
      if (file) found.set(name, file);
    }
  }
  return found;
}

/** The words as anyone reads or copies them. */
export const plainWords = (text: string): string => text.replace(MARKS, '');

export type FileKind = 'image' | 'video' | 'audio' | 'pdf' | 'text' | 'other';

export function kindOfFile(mime = '', name = ''): FileKind {
  if (/^image\/(png|jpe?g|gif|webp|avif)$/.test(mime)) return 'image';
  if (/^video\/(mp4|webm|ogg|quicktime)$/.test(mime)) return 'video';
  if (mime.startsWith('audio/')) return 'audio';
  if (mime === 'application/pdf') return 'pdf';
  if (mime.startsWith('text/') || mime === 'application/json' || /\.(md|txt|csv|json|ya?ml|log|ts|tsx|js|py|sh|html|css)$/i.test(name)) return 'text';
  return 'other';
}
