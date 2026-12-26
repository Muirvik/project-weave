import { t } from '../i18n';

/** Splits a command line into arguments, keeping quoted parts together. */
export function splitArgs(input: string): string[] {
  const out: string[] = [];
  let current = '';
  let open = false;
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (quote) {
      if (ch === quote) quote = null;
      else if (ch === '\\' && quote === '"' && (input[i + 1] === '"' || input[i + 1] === '\\')) {
        current += input[i + 1];
        i += 1;
      } else current += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      open = true;
    } else if (/\s/.test(ch)) {
      if (open) out.push(current);
      current = '';
      open = false;
    } else {
      current += ch;
      open = true;
    }
  }
  if (quote) throw new Error(t('A quote in the arguments is not closed.'));
  if (open) out.push(current);
  return out;
}

export type SettingValue = string | { secret: string; prefix?: string };

/**
 * Reads `NAME=value` or `Header: value` lines. `{secret:NAME}` at the end of a
 * value points at a sealed secret instead of storing the value itself.
 */
export function parseSettings(input: string, separator: '=' | ':'): Record<string, SettingValue> {
  const out: Record<string, SettingValue> = {};
  for (const raw of input.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const at = line.indexOf(separator);
    if (at < 1) throw new Error(t('Write each line as NAME{separator}value.', { separator }));
    const name = line.slice(0, at).trim();
    const value = line.slice(at + 1).trim();
    const secret = /^(.*)\{secret:([^}\s]+)\}$/.exec(value);
    if (secret) {
      // Trimmed above, so "Bearer {secret:X}" still keeps its space here.
      out[name] = secret[1] ? { secret: secret[2], prefix: secret[1] } : { secret: secret[2] };
    } else {
      out[name] = value;
    }
  }
  return out;
}
