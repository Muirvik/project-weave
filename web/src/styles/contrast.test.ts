import { describe, expect, it } from 'vitest';
import css from './tokens.css?raw';

function light(hex: string): number {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
const [dark, paper] = css
  .split(":root[data-theme='light']")
  .map((part) => Object.fromEntries([...part.matchAll(/--([\w-]+): (#[0-9A-Fa-f]{6})/g)].map((m) => [m[1], m[2]])));

const SURFACES = ['bg', 'surface-side', 'surface-raised', 'surface-elevated', 'surface-hover', 'surface-active', 'surface-bubble', 'surface-code'];

describe.each([
  ['dark', dark],
  ['light', paper],
])('%s theme contrast', (_name, t) => {
  it('has text of at least 4.5:1 on every surface', () => {
    const low: string[] = [];
    for (const ink of ['ink', 'ink-2', 'ink-3', 'accent', 'ok', 'warn', 'bad']) {
      const own = ['ok', 'warn', 'bad'].includes(ink) ? `${ink}-soft` : 'accent-soft';
      for (const s of [...SURFACES, own]) {
        const c = contrast(t[ink], t[s]);
        if (c < 4.5) low.push(`${ink} on ${s}: ${c.toFixed(2)}`);
      }
    }
    for (const s of ['accent', 'accent-hover', 'bad']) {
      const c = contrast(t['accent-ink'], t[s]);
      if (c < 4.5) low.push(`accent-ink on ${s}: ${c.toFixed(2)}`);
    }
    expect(low).toEqual([]);
  });
  it('has field borders and focus rings of at least 3:1', () => {
    for (const s of ['bg', 'surface-side', 'surface-raised']) {
      expect(contrast(t['input-border'], t[s])).toBeGreaterThanOrEqual(3);
      expect(contrast(t['border-focus'], t[s])).toBeGreaterThanOrEqual(3);
    }
  });
});
