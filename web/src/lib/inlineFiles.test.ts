import { describe, expect, it } from 'vitest';
import type { MessageBlock } from '../types/protocol';
import { editDraft, filesInWords, freeName, kindOfFile, placesIn, plainWords, putTokens, sentText, tokenOf, type DraftFile } from './inlineFiles';

const file = (name: string, size = 2048): DraftFile => ({ file: `sha-${name}`, name, mime: 'image/png', size, token: tokenOf(name, size) });

describe('files inside the words', () => {
  const a = file('foto-van mij.png');
  const text = `kijk ${a.token} mooi`;

  it('puts a file at the caret, with room around it', () => {
    const put = putTokens('kijkmooi', 4, [a.token || '']);
    expect(put.text).toBe(`kijk ${a.token} mooi`);
    expect(put.caret).toBe(`kijk ${a.token} `.length);
  });

  it('takes a file out whole when one key touches it', () => {
    const end = text.indexOf(' mooi');
    const cut = editDraft(text, text.slice(0, end - 1) + text.slice(end), [a], end - 1);
    expect(cut).toEqual({ text: 'kijk  mooi', files: [], caret: 5 });
    const typed = editDraft(text, `${text.slice(0, 9)}x${text.slice(9)}`, [a], 10);
    expect(typed.text).toBe('kijk x mooi');
  });

  it('leaves it alone when the words around it change', () => {
    const next = `${text}!`;
    expect(editDraft(text, next, [a], next.length)).toEqual({ text: next, files: [a], caret: next.length });
    expect(editDraft(text, `x${text}`, [a], 1).files).toEqual([a]);
  });

  it('keeps a pasted copy as words only', () => {
    const twice = editDraft(text, `${text} ${a.token}`, [a], 0);
    expect(placesIn(twice.text)).toHaveLength(1);
    expect(twice.files).toEqual([a]);
  });

  it('sends the name alone, which finds its file again', () => {
    const sent = sentText(text, [a]);
    expect(plainWords(sent)).toBe('kijk foto-van mij.png mooi');
    const block: MessageBlock = { kind: 'file', file: 'sha', name: 'foto-van mij.png' };
    expect(filesInWords([{ kind: 'text', text: sent }, block]).get('foto-van mij.png')).toBe(block);
  });

  it('gives a second file of the same name another one', () => {
    expect(freeName('image.png', 5, [file('image.png'), file('image-2.png')])).toBe('image-3.png');
    expect(kindOfFile('video/mp4')).toBe('video');
    expect(kindOfFile('image/svg+xml')).toBe('other');
  });
});
