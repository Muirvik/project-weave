import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Markdown } from './Markdown';

afterEach(cleanup);
const show = (content: string) => render(<Markdown content={content} />).container;

describe('Markdown that once looped forever', () => {
  it.each([
    ['half a table', '| a | b |', 'a'],
    ['an empty h1', '# ', ''],
    ['an empty h2', '## ', ''],
    ['a lone pipe', '|x', 'x'],
    ['a pipe after text', 'tekst\n| a', 'tekst'],
  ])('ends on %s', (_name, input, words) => {
    expect(show(input).textContent).toContain(words);
  });

  it('ends on every prefix of a reply that streams in', () => {
    const full = '# T\n\n| a | b |\n| - | - |\n| 1 | 2 |\n\n1. x\n   - y\n\n> q\n\n```js\nlet a;\n```\n---\n![i](https://e.com/i.png)';
    for (let i = 0; i <= full.length; i += 1) {
      show(full.slice(0, i));
      cleanup();
    }
  });
});

describe('Markdown safety', () => {
  it('never makes a link of a script or data address', () => {
    const el = show('[a](javascript:alert(1)) [b](JaVaScRiPt:alert(1)) [c](data:text/html,x) ![d](javascript:alert(1))');
    expect(el.querySelectorAll('a')).toHaveLength(0);
  });

  it('shows raw HTML as words', () => {
    const el = show('<img src=x onerror=alert(1)><script>alert(1)</script>');
    expect(el.querySelector('img, script')).toBeNull();
    expect(el.textContent).toContain('<script>');
  });

  it('keeps web links, closed off from this page', () => {
    const a = show('[docs](https://example.com/a)').querySelector('a');
    expect(a?.getAttribute('href')).toBe('https://example.com/a');
    expect(a?.getAttribute('rel')).toContain('noopener');
  });
});

describe('Markdown blocks', () => {
  it('has h4 to h6, start numbers, nested lists and tables', () => {
    const el = show('#### four\n\n###### six\n\n3. c\n4. d\n   - deep\n\n| a | b |\n| --- | --- |\n| 1 | 2 |');
    expect(el.querySelector('h4')?.textContent).toBe('four');
    expect(el.querySelector('h6')?.textContent).toBe('six');
    expect(el.querySelector('ol')?.getAttribute('start')).toBe('3');
    expect(el.querySelector('ol li ul li')?.textContent).toContain('deep');
    expect(el.querySelectorAll('td')).toHaveLength(2);
  });
});
