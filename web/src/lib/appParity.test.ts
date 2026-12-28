import { beforeEach, describe, expect, it } from 'vitest';
import { emojiAsWords, findEmoji, shortcodeAt, smileyAt, withEmoji, type BuiltinEmoji } from './emoji';
import { chatPrefs, soundPrefs, SOUND_DEFAULTS } from './prefs';
import { isQuiet, mayPlay } from './sounds';
import { entryStatus, formGaps, serverName } from './spools';

const at = (time: string) => new Date(`2026-12-28T${time}:00`);
const thumb = { text: '👍', names: ['thumbs_up'], keywords: ['good'], tones: ['👍🏻', '👍🏼', '👍🏽', '👍🏾', '👍🏿'], group: 'people' } as unknown as BuiltinEmoji;

beforeEach(() => localStorage.clear());

describe('sounds', () => {
  it('keeps quiet hours that run past midnight', () => {
    const quiet = { on: true, from: '22:00', to: '07:30' };
    expect([at('23:10'), at('03:00'), at('07:29')].map((d) => isQuiet(quiet, d))).toEqual([true, true, true]);
    expect([at('07:30'), at('21:59')].map((d) => isQuiet(quiet, d))).toEqual([false, false]);
    expect(isQuiet({ ...quiet, on: false }, at('23:10'))).toBe(false);
  });
  it('is silent for the chat in front, a muted chat and a switch that is off', () => {
    expect(mayPlay(SOUND_DEFAULTS, 'reply')).toBe(true);
    expect(mayPlay(SOUND_DEFAULTS, 'reply', { inFront: true })).toBe(false);
    expect(mayPlay(SOUND_DEFAULTS, 'reply', { muted: true })).toBe(false);
    expect(mayPlay(SOUND_DEFAULTS, 'routine')).toBe(false);
    expect(mayPlay({ ...SOUND_DEFAULTS, mode: 'off' }, 'failed')).toBe(false);
  });
});

describe('preferences', () => {
  it('remembers a choice and falls back on nonsense', () => {
    chatPrefs.set({ thoughts: 'hidden' });
    expect(chatPrefs.get().thoughts).toBe('hidden');
    chatPrefs.set({ thoughts: 'loud' as never });
    expect(chatPrefs.get().thoughts).toBe('folded');
    soundPrefs.set({ volume: 9 });
    expect(soundPrefs.get().volume).toBe(SOUND_DEFAULTS.volume);
  });
});

describe('emoji', () => {
  it('turns a finished smiley into an emoji, but not in code', () => {
    expect(smileyAt('Nice :) ', 8)).toEqual({ text: 'Nice 🙂 ', caret: 8 });
    expect(smileyAt('Nice :)', 7)).toBeNull();
    expect(smileyAt('`a :) ', 6)).toBeNull();
  });
  it('finds the name being typed, and leaves times alone', () => {
    expect(shortcodeAt('hi :thu', 7)).toEqual({ start: 3, query: 'thu' });
    expect(shortcodeAt('at 12:30', 8)).toBeNull();
    expect(findEmoji('thu', [], [thumb], 5)).toHaveLength(1);
  });
  it('sends own emoji as a token and shows it as words elsewhere', () => {
    const own = [{ id: 'e_1', name: 'loom' }] as never;
    expect(withEmoji('go :loom: `:loom:` :thumbs_up:', own, [thumb], 2)).toBe('go <:loom:e_1> `:loom:` 👍🏼');
    expect(emojiAsWords('go <:loom:e_1>')).toBe('go :loom:');
  });
});

describe('spools', () => {
  it('shows the worst connection, what is missing, and a free name', () => {
    const server = (status: string, name = 'x') => ({ name, status }) as never;
    expect(entryStatus([server('connected'), server('sign_in')])?.tone).toBe('warn');
    expect(entryStatus([])).toBeNull();
    expect(formGaps([], [{ name: 'k', label: 'Key' }] as never, {})).toBe('Key');
    expect(serverName('home', { url: 'https://ha.example:8123' }, [server('connected', 'home-ha')])).toBe('home-ha-2');
  });
});
