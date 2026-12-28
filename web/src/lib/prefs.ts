import { useSyncExternalStore } from 'react';

/** Choices that belong to this browser, like the ones the Loom app keeps on a phone. */
export interface PrefStore<T extends object> {
  get: () => T;
  set: (patch: Partial<T>) => void;
  use: () => T;
  subscribe: (fn: () => void) => () => void;
}

export function prefStore<T extends object>(key: string, defaults: T, clean: (value: T) => T = (value) => value): PrefStore<T> {
  const listeners = new Set<() => void>();
  let kept: T | null = null;
  const get = () => {
    if (kept) return kept;
    let saved: Partial<T> = {};
    try {
      const parsed: unknown = JSON.parse(localStorage.getItem(key) || '{}');
      if (parsed && typeof parsed === 'object') saved = parsed as Partial<T>;
    } catch {
      // Unreadable or blocked storage gives the defaults.
    }
    kept = clean({ ...defaults, ...saved });
    return kept;
  };
  const tell = () => listeners.forEach((fn) => fn());
  if (typeof window !== 'undefined') {
    // Another tab of the same browser changed it.
    window.addEventListener('storage', (event) => {
      if (event.key !== key && event.key !== null) return;
      kept = null;
      tell();
    });
  }
  const set = (patch: Partial<T>) => {
    kept = clean({ ...get(), ...patch });
    try {
      localStorage.setItem(key, JSON.stringify(kept));
    } catch {
      // It still counts until the page closes.
    }
    tell();
  };
  const subscribe = (fn: () => void) => {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  };
  return { get, set, subscribe, use: () => useSyncExternalStore(subscribe, get) };
}

const oneOf = <V extends string>(value: V, all: readonly V[], fallback: V): V => (all.includes(value) ? value : fallback);

export interface ChatPrefs {
  replies: 'bubbles' | 'plain';
  vibrant: boolean;
  thoughts: 'hidden' | 'folded' | 'open';
  context: boolean;
  /** Turns :) into a real emoji while typing. */
  smileys: boolean;
  emojiButton: boolean;
  /** 0 is no skin tone, 1 to 5 from light to dark. */
  tone: number;
}

export const chatPrefs = prefStore<ChatPrefs>(
  'weave.chat',
  { replies: 'bubbles', vibrant: true, thoughts: 'folded', context: true, smileys: false, emojiButton: true, tone: 0 },
  (p) => ({
    replies: oneOf(p.replies, ['bubbles', 'plain'], 'bubbles'),
    vibrant: p.vibrant !== false,
    thoughts: oneOf(p.thoughts, ['hidden', 'folded', 'open'], 'folded'),
    context: p.context !== false,
    smileys: p.smileys === true,
    emojiButton: p.emojiButton !== false,
    tone: Number.isInteger(p.tone) && p.tone >= 0 && p.tone <= 5 ? p.tone : 0,
  })
);

export type SoundCue = 'reply' | 'waiting' | 'other' | 'routine' | 'failed' | 'sent' | 'dictation';

export interface SoundPrefs {
  mode: 'loom' | 'system' | 'off';
  volume: number;
  cues: Record<SoundCue, boolean>;
  /** Silent for the chat that is in front. */
  in_front: boolean;
  quiet: { on: boolean; from: string; to: string };
  /** Whether a view an agent drew may play its own sound. */
  views: boolean;
}

export const SOUND_DEFAULTS: SoundPrefs = {
  mode: 'loom',
  volume: 0.8,
  cues: { reply: true, waiting: true, other: true, routine: false, failed: true, sent: false, dictation: true },
  in_front: true,
  quiet: { on: false, from: '22:00', to: '07:30' },
  views: true,
};

const clock = (value: unknown, fallback: string) => (typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : fallback);

export const soundPrefs = prefStore<SoundPrefs>('weave.sounds', SOUND_DEFAULTS, (p) => {
  const cues = { ...SOUND_DEFAULTS.cues };
  for (const cue of Object.keys(cues) as SoundCue[]) if (typeof p.cues?.[cue] === 'boolean') cues[cue] = p.cues[cue];
  return {
    mode: oneOf(p.mode, ['loom', 'system', 'off'], 'loom'),
    volume: typeof p.volume === 'number' && p.volume >= 0 && p.volume <= 1 ? p.volume : SOUND_DEFAULTS.volume,
    cues,
    in_front: p.in_front !== false,
    quiet: { on: p.quiet?.on === true, from: clock(p.quiet?.from, '22:00'), to: clock(p.quiet?.to, '07:30') },
    views: p.views !== false,
  };
});
