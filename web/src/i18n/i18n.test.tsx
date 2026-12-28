import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { errorText, formatBytes } from '../lib/format';
import { readKeys } from '../test/keys';
import { LANG_KEY, LanguageSwitch, serverText, setLang, t, useLang } from './index';
import { nl } from './nl';
import { serverNl } from './server.nl';

const sources = import.meta.glob<string>(['../**/*.{ts,tsx}', '!../**/*.test.*', '!../test/**'], {
  query: '?raw',
  import: 'default',
  eager: true,
});
const holes = (text: string) => [...new Set(text.match(/\{\w+\}/g) || [])].sort();

afterEach(() => {
  cleanup();
  setLang('en');
  localStorage.clear();
});

describe('the Dutch texts', () => {
  const used = new Set<string>();
  const notLiteral: string[] = [];
  for (const [file, source] of Object.entries(sources)) {
    const found = readKeys(file, source);
    found.keys.forEach((key) => used.add(key));
    notLiteral.push(...found.notLiteral.filter((call) => call.startsWith('msg(')).map((call) => `${file}: ${call}`));
  }

  it('cover every text in the code', () => {
    expect(used.size).toBeGreaterThan(500);
    expect([...used].filter((key) => !Object.hasOwn(nl, key))).toEqual([]);
    expect(notLiteral).toEqual([]);
  });

  it('hold nothing the code no longer uses', () => {
    expect(Object.keys(nl).filter((key) => !used.has(key))).toEqual([]);
  });

  it('keep the same placeholders', () => {
    for (const texts of [nl, serverNl]) {
      expect(Object.entries(texts).filter(([en, dutch]) => holes(en).join() !== holes(dutch).join())).toEqual([]);
      expect(Object.values(texts).filter((dutch) => !dutch.trim() || /[\u2013\u2014]/.test(dutch))).toEqual([]);
    }
  });
});

const Shown = () => {
  useLang();
  return <p>{t('Sign in')}</p>;
};

describe('the language switch', () => {
  it('changes the page at once and is remembered', () => {
    render(
      <>
        <LanguageSwitch />
        <Shown />
      </>
    );
    expect(screen.getByText('Sign in')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Nederlands' }));
    expect(screen.getByText('Inloggen')).toBeTruthy();
    expect(document.documentElement.lang).toBe('nl');
    expect(localStorage.getItem(LANG_KEY)).toBe('nl');
    expect(screen.getByRole('button', { name: 'Nederlands' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('writes numbers the Dutch way', () => {
    setLang('nl');
    expect(formatBytes(1536)).toBe('1,5 KB');
    setLang('en');
    expect(formatBytes(1536)).toBe('1.5 KB');
  });

  it('translates errors and leaves unknown server text alone', () => {
    setLang('nl');
    expect(errorText(null)).toBe('Er ging iets mis. Probeer het opnieuw.');
    expect(serverText('Something nobody translated')).toBe('Something nobody translated');
    expect(serverText("It didn't finish (failed): no data")).toBe('Niet afgerond (mislukt): no data');
    expect(t('Not sent. {reason}', { reason: '{reason}' })).toBe('Niet verstuurd. {reason}');
  });
});
