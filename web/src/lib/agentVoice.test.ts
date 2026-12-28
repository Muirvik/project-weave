import { expect, it } from 'vitest';
import { chooseSpeech, DEFAULT_BROWSER_VOICE_PREFS as prefs } from './voice';

const voices = [{ name: 'A', lang: 'en-US' }, { name: 'B', lang: 'nl-BE' }, { name: 'C', lang: 'nl-NL' }] as SpeechSynthesisVoice[];
it('keeps the agent voice and its speed independent of device preferences', () => {
  expect(chooseSpeech(voices, prefs, { name: 'A', lang: 'en-US', rate: 9 })).toMatchObject({ voice: voices[0], speed: .9, missing: false });
  expect(chooseSpeech(voices, prefs)).toMatchObject({ voice: voices[2], speed: 1 });
});
it('prefers the right region then the same language when the named voice is missing', () => {
  const agent = { name: 'Unknown', lang: 'nl-NL', rate: 0 };
  expect(chooseSpeech(voices, prefs, agent)).toMatchObject({ voice: voices[2], missing: true });
  expect(chooseSpeech(voices.slice(0, 2), prefs, agent).voice).toBe(voices[1]);
  expect(chooseSpeech([], prefs, agent)).toMatchObject({ voice: undefined, lang: 'nl-NL', missing: true });
});
