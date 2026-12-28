import { useEffect, useState, useSyncExternalStore } from 'react';
import { normalizeBaseUrl } from './format';
import { msg } from '../i18n';
import type { CustomEmoji } from '../types/protocol';

/** One emoji of the built-in list, which `builtin-emoji.json` holds. */
export interface BuiltinEmoji {
  text: string;
  group: string;
  names: string[];
  keywords: string[];
  tones: string[];
}

export const EMOJI_GROUPS: { id: string; label: string }[] = [
  { id: 'smileys', label: msg('Smileys') },
  { id: 'people', label: msg('People') },
  { id: 'nature', label: msg('Animals and nature') },
  { id: 'food', label: msg('Food and drink') },
  { id: 'travel', label: msg('Travel and places') },
  { id: 'activities', label: msg('Activities') },
  { id: 'objects', label: msg('Objects') },
  { id: 'symbols', label: msg('Symbols') },
  { id: 'flags', label: msg('Flags') },
];

export const HANDS = ['🖐️', '🖐🏻', '🖐🏼', '🖐🏽', '🖐🏾', '🖐🏿'];

let builtin: BuiltinEmoji[] = [];
let loading: Promise<BuiltinEmoji[]> | null = null;

/** The list is read once, the first time something needs it. */
export function loadBuiltinEmoji(): Promise<BuiltinEmoji[]> {
  loading ??= fetch('/builtin-emoji.json')
    .then((res) => {
      if (!res.ok) throw new Error(String(res.status));
      return res.json() as Promise<string[][]>;
    })
    .then((rows) => {
      builtin = rows.map(([text, group, names, keywords, tones]) => ({
        text,
        group,
        names: names.split(' '),
        keywords: keywords ? keywords.split(' ') : [],
        tones: tones ? tones.split(' ') : [],
      }));
      return builtin;
    })
    .catch((err) => {
      loading = null;
      throw err;
    });
  return loading;
}

export function useBuiltinEmoji(wanted: boolean): { list: BuiltinEmoji[]; failed: boolean } {
  const [list, setList] = useState(builtin);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!wanted || list.length) return;
    let gone = false;
    loadBuiltinEmoji().then(
      (all) => !gone && setList(all),
      () => !gone && setFailed(true)
    );
    return () => {
      gone = true;
    };
  }, [wanted, list.length]);
  return { list, failed };
}

export const toned = (emoji: BuiltinEmoji, tone: number) => (tone > 0 && emoji.tones.length === 5 ? emoji.tones[tone - 1] : emoji.text);

/** The name as the server takes it. */
export const cleanEmojiName = (name: string) =>
  name
    .toLowerCase()
    .replace(/[\s-]+/g, '_')
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 32);

// The person's own emoji

let customs: CustomEmoji[] = [];
const listeners = new Set<() => void>();
const pictures = new Map<string, Promise<string>>();

export function setCustomEmoji(list: CustomEmoji[]): void {
  customs = list;
  listeners.forEach((fn) => fn());
}

export function forgetEmoji(): void {
  setCustomEmoji([]);
  for (const picture of pictures.values()) void picture.then((url) => URL.revokeObjectURL(url)).catch(() => undefined);
  pictures.clear();
}

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};

export const getCustomEmoji = () => customs;
export const useCustomEmoji = () => useSyncExternalStore(subscribe, getCustomEmoji);

/** The picture of an own emoji. The page may only draw what it fetched itself, so it becomes a blob. */
export function emojiPicture(baseUrl: string, token: string, id: string): Promise<string> {
  let picture = pictures.get(id);
  if (!picture) {
    picture = fetch(`${normalizeBaseUrl(baseUrl)}/emoji/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${token}` } })
      .then((res) => {
        if (!res.ok) throw new Error(String(res.status));
        return res.blob();
      })
      .then((blob) => URL.createObjectURL(blob));
    picture.catch(() => pictures.delete(id));
    pictures.set(id, picture);
  }
  return picture;
}

const TOKEN = /<a?:([a-z0-9_]{2,32}):[A-Za-z0-9_-]+>/g;

/** A message as one line of plain words, for the list of chats and for copying a name. */
export const emojiAsWords = (text: string) => text.replace(TOKEN, ':$1:');

// Code stays as typed: a fence, or a span between backticks.
const CODE = /(```[\s\S]*?(?:```|$)|`[^`\n]+`)/;

/** Turns `:name:` into the emoji it names, as a message carries it. */
export function withEmoji(text: string, own = customs, all = builtin, tone = 0): string {
  if (!/:[a-z0-9_+-]+:/i.test(text)) return text;
  return text
    .split(CODE)
    .map((part, index) =>
      index % 2
        ? part
        : part.replace(/(^|[^a-z0-9:<])(:([a-z0-9_+-]{1,64}):)/gi, (whole, before: string, _code, typed: string) => {
            const name = typed.toLowerCase();
            const mine = own.find((e) => e.name === name);
            if (mine) return `${before}<${mine.animated ? 'a' : ''}:${mine.name}:${mine.id}>`;
            const found = all.find((e) => e.names.includes(name));
            return found ? before + toned(found, tone) : whole;
          })
    )
    .join('');
}

const FACES: Record<string, string> = Object.fromEntries(
  ":) 🙂|:-) 🙂|(: 🙂|:( 🙁|:-( 🙁|): 🙁|:D 😃|:-D 😃|;) 😉|;-) 😉|:P 😛|:-P 😛|:p 😛|:-p 😛|:O 😮|:-O 😮|:o 😮|:'( 😢|:| 😐|:-| 😐|<3 ❤️|</3 💔|XD 😆|xD 😆|:* 😗|:S 😕|:s 😕|:/ 😕|:-/ 😕|>:( 😠|8) 😎|B) 😎"
    // `:|` holds the mark between two faces, so the cut is only where an emoji ends.
    .split(/(?<=\P{ASCII})\|/u)
    .map((pair) => pair.split(' ') as [string, string])
);

const inCode = (before: string) => (before.match(/```/g) || []).length % 2 === 1 || (before.slice(before.lastIndexOf('\n') + 1).replace(/```/g, '').match(/`/g) || []).length % 2 === 1;

/** A smiley that was just finished with a space, as an emoji. Null when there is none before the caret. */
export function smileyAt(text: string, caret: number): { text: string; caret: number } | null {
  const before = text.slice(0, caret);
  if (!before.endsWith(' ')) return null;
  const face = /(?:^|[ \n])([^ \n]+) $/.exec(before)?.[1];
  const emoji = face && Object.hasOwn(FACES, face) ? FACES[face] : '';
  if (!face || !emoji) return null;
  const start = caret - 1 - face.length;
  if (inCode(before.slice(0, start))) return null;
  return { text: `${text.slice(0, start)}${emoji} ${text.slice(caret)}`, caret: start + emoji.length + 1 };
}

/** The `:na` a person is typing, with where it starts. */
export function shortcodeAt(text: string, caret: number): { start: number; query: string } | null {
  const before = text.slice(0, caret);
  const found = /(?:^|[^a-zA-Z0-9:<]):([a-zA-Z0-9_+-]{2,32})$/.exec(before);
  if (!found) return null;
  const start = caret - found[1].length - 1;
  return inCode(before.slice(0, start)) ? null : { start, query: found[1].toLowerCase() };
}

export type FoundEmoji = { own: CustomEmoji } | { builtin: BuiltinEmoji };

/** Best match first: the whole name, how it starts, a word in it, then the keywords. */
export function findEmoji(query: string, own: CustomEmoji[], all: BuiltinEmoji[], most: number): FoundEmoji[] {
  const wanted = query.trim().toLowerCase().replace(/^:|:$/g, '').replace(/\s+/g, '_');
  if (!wanted) return [];
  const rank = (names: string[], keywords: string[]) => {
    if (names.includes(wanted)) return 0;
    if (names.some((n) => n.startsWith(wanted))) return 1;
    if (names.some((n) => n.includes(`_${wanted}`))) return 2;
    if (keywords.includes(wanted)) return 3;
    if (keywords.some((k) => k.startsWith(wanted)) || names.some((n) => n.includes(wanted))) return 4;
    return -1;
  };
  const hits: { at: number; found: FoundEmoji }[] = [
    ...own.map((e) => ({ at: rank([e.name], []), found: { own: e } })),
    ...all.map((e) => ({ at: rank(e.names, e.keywords), found: { builtin: e } })),
  ];
  return hits
    .filter((hit) => hit.at >= 0)
    .sort((a, b) => a.at - b.at)
    .slice(0, most)
    .map((hit) => hit.found);
}

const RECENT = 'weave.emoji.recent';

/** The ones used last: an emoji itself, or `:name:` for one of the person's own. */
export function recentEmoji(): string[] {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(RECENT) || '[]');
    return Array.isArray(kept) ? kept.filter((e): e is string => typeof e === 'string').slice(0, 24) : [];
  } catch {
    return [];
  }
}

export function usedEmoji(text: string): void {
  try {
    localStorage.setItem(RECENT, JSON.stringify([text, ...recentEmoji().filter((e) => e !== text)].slice(0, 24)));
  } catch {
    // Only the row with recent ones misses it.
  }
}
