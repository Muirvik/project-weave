import { describe, expect, it } from 'vitest';
import { setLang } from '../i18n';
import { applyDeltaText, shownTaskSteps, threadTitle, utf8ByteLength } from './format';

describe('applyDeltaText', () => {
  it('appends at the end', () => {
    expect(applyDeltaText('Hel', 3, 'lo')).toBe('Hello');
  });
  it('counts bytes, not letters', () => {
    const have = 'caf\u00e9 \u{1F366}';
    expect(utf8ByteLength(have)).toBe(10);
    expect(applyDeltaText(have, 10, '!')).toBe(`${have}!`);
  });
  it('does not repeat what it already has', () => {
    expect(applyDeltaText('Hello', 3, 'lo!')).toBe('Hello!');
  });
  it('reports a gap instead of gluing over it', () => {
    expect(applyDeltaText('Hel', 9, 'x')).toBeNull();
  });
});

describe('shownTaskSteps', () => {
  it('finds the steps of a shown task, and leaves what a person wrote alone', () => {
    expect(shownTaskSteps('Your person taught you a task: write it up.\n\nWhat they did:\n\n1. On the page Shop')).toBe('1. On the page Shop');
    expect(shownTaskSteps('What they did:\n\nnothing')).toBeNull();
    expect(shownTaskSteps(undefined)).toBeNull();
  });
});

describe('threadTitle', () => {
  it('translates only the names the server gives', () => {
    setLang('nl');
    expect(threadTitle('New conversation')).toBe('Nieuw gesprek');
    expect(threadTitle('Branch: Holiday')).toBe('Aftakking: Holiday');
    expect(threadTitle('Holiday')).toBe('Holiday');
    setLang('en');
    expect(threadTitle('New conversation')).toBe('New conversation');
  });
});
