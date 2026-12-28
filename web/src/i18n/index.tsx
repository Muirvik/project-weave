import React, { useSyncExternalStore } from 'react';
import { nl } from './nl';
import { serverNl } from './server.nl';

export type Lang = 'en' | 'nl';

export const LANGS: { id: Lang; short: string; name: string }[] = [
  { id: 'en', short: 'EN', name: 'English' },
  { id: 'nl', short: 'NL', name: 'Nederlands' },
];

export const LANG_KEY = 'weave.lang.v1';

type Vars = Record<string, string | number>;

const PLACEHOLDER = /\{(\w+)\}/g;

function firstLang(): Lang {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === 'en' || saved === 'nl') return saved;
  } catch {
    // Storage can be off. The browser's own language then decides.
  }
  const wanted = navigator.languages?.length ? navigator.languages : [navigator.language || ''];
  for (const tag of wanted) {
    const base = tag.toLowerCase().split('-')[0];
    if (base === 'nl' || base === 'en') return base;
  }
  return 'en';
}

let current: Lang = firstLang();
const listeners = new Set<() => void>();

function tellPage(): void {
  document.documentElement.lang = current;
}
tellPage();

export function getLang(): Lang {
  return current;
}

export function setLang(next: Lang): void {
  if (next === current) return;
  current = next;
  try {
    localStorage.setItem(LANG_KEY, next);
  } catch {
    // The choice then lasts until the tab closes.
  }
  tellPage();
  for (const tell of listeners) tell();
}

function subscribe(tell: () => void): () => void {
  listeners.add(tell);
  return () => listeners.delete(tell);
}

export function useLang(): Lang {
  return useSyncExternalStore(subscribe, getLang);
}

/** The locale for dates and numbers: the browser's own variant of the chosen language, when it has one. */
export function locale(): string {
  const own = (navigator.languages || []).find((tag) => tag.toLowerCase().split('-')[0] === current);
  return own || (current === 'nl' ? 'nl-NL' : 'en');
}

function pattern(key: string): string {
  return current === 'nl' && Object.hasOwn(nl, key) ? nl[key] : key;
}

/** Gives a text in the chosen language. The English text is the key, so a missing translation still reads well. */
export function t(key: string, vars?: Vars): string {
  const text = pattern(key);
  if (!vars) return text;
  return text.replace(PLACEHOLDER, (all, name: string) => (Object.hasOwn(vars, name) ? String(vars[name]) : all));
}

/** Like `t`, for a sentence with elements in it. */
export function tx(key: string, nodes: Record<string, React.ReactNode>): React.ReactNode {
  return pattern(key)
    .split(/(\{\w+\})/)
    .map((part, idx) => {
      const name = /^\{(\w+)\}$/.exec(part)?.[1];
      return <React.Fragment key={idx}>{name && Object.hasOwn(nodes, name) ? nodes[name] : part}</React.Fragment>;
    });
}

/** Marks a text that is translated later, where `t` shows it. */
export function msg(key: string): string {
  return key;
}

interface Template {
  test: RegExp;
  names: string[];
  text: string;
}

let templates: Template[] | null = null;

function serverTemplates(): Template[] {
  templates ??= Object.entries(serverNl)
    .filter(([key]) => /\{\w+\}/.test(key))
    // The template with the most fixed words wins, so a general one never hides a precise one.
    .sort(([a], [b]) => b.replace(PLACEHOLDER, '').length - a.replace(PLACEHOLDER, '').length)
    .map(([key, text]) => {
      const names: string[] = [];
      const source = key
        .split(/(\{\w+\})/)
        .map((part) => {
          const name = /^\{(\w+)\}$/.exec(part)?.[1];
          if (!name) return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          names.push(name);
          return '([\\s\\S]+?)';
        })
        .join('');
      return { test: new RegExp(`^${source}$`), names, text };
    });
  return templates;
}

const translated = new Map<string, string>();

/** The server writes English. This finds the Dutch for its own sentences and leaves everything else as it is. */
export function serverText(text: string | undefined | null): string {
  if (!text) return '';
  if (current === 'en' || text.length > 2000) return text;
  if (Object.hasOwn(serverNl, text)) return serverNl[text];
  const known = translated.get(text);
  if (known !== undefined) return known;
  let out = text;
  for (const { test, names, text: to } of serverTemplates()) {
    const found = test.exec(text);
    if (!found) continue;
    out = to.replace(PLACEHOLDER, (all, name: string) => {
      const at = names.indexOf(name);
      if (at < 0) return all;
      // When a routine runs is a text of its own.
      if (name === 'when') return serverText(found[at + 1]);
      // A state is one of the words the app already knows.
      if (name === 'status' || name === 'state') return t(found[at + 1].replace(/_/g, ' '));
      return found[at + 1];
    });
    break;
  }
  if (translated.size > 500) translated.clear();
  translated.set(text, out);
  return out;
}

/** The languages by their own short names, so everybody finds theirs. */
export const LanguageSwitch: React.FC = () => {
  const lang = useLang();
  return (
    <div className="lang-switch" role="group" aria-label={t('Language')}>
      {LANGS.map((l) => (
        <button
          key={l.id}
          type="button"
          lang={l.id}
          aria-label={l.name}
          title={l.name}
          aria-pressed={lang === l.id}
          onClick={() => setLang(l.id)}
        >
          {l.short}
        </button>
      ))}
    </div>
  );
};
