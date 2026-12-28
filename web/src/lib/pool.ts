import { formatTime } from './format';
import { getLang, t } from '../i18n';
import type { AccountPool, AcpProgram, AccountUsage, PoolAccount, ProgramUsage, UsageWindow } from '../types/protocol';

export const PLAN_ADDRESS = 'https://token-plan.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1';
export const PLAN_KEY = 'QWEN_TOKEN_PLAN_API_KEY';

export const clampPercent = (value: number): number => Math.max(0, Math.min(100, Math.round(value)));

/** A reset that has passed makes the old percentage unknown again. */
export function windowExpired(window: UsageWindow, now = Date.now()): boolean {
  return Boolean(window.resets && window.resets <= now);
}

/** Weave never turns a missing or expired reading into a guess. */
export function remainingPercent(window: UsageWindow, now = Date.now()): number | null {
  if (windowExpired(window, now) || window.state === 'unknown') return null;
  if (typeof window.used === 'number' && Number.isFinite(window.used)) return clampPercent(100 - window.used);
  if (typeof window.remaining === 'number' && Number.isFinite(window.remaining)) {
    if (!window.unit || /^(%|percent|percentage)$/i.test(window.unit)) return clampPercent(window.remaining);
  }
  // Some providers only say that a window is used up, without a number.
  return window.state === 'exhausted' ? 0 : null;
}

export function usageWindows(usage: AccountUsage | undefined, now = Date.now()): UsageWindow[] {
  return (usage?.windows || []).map((window) => ({ ...window, remaining: remainingPercent(window, now) ?? undefined }));
}

export function hasKnownUsage(usage: AccountUsage | undefined, now = Date.now()): boolean {
  return (usage?.windows || []).some((window) => remainingPercent(window, now) !== null);
}

export function currentAccount(pool: AccountPool | ProgramUsage | undefined): PoolAccount | undefined {
  if (!pool?.accounts?.length) return undefined;
  return pool.accounts.find((account) => account.profile === pool.current) || pool.accounts[0];
}

export function accountName(account: PoolAccount | undefined): string {
  return account?.account || account?.profile || '';
}

export function poolAccountName(pool: AccountPool | ProgramUsage | undefined, profile: string): string {
  const account = pool?.accounts?.find((row) => row.profile === profile);
  return accountName(account) || profile;
}

/** Short labels are derived only from the minutes the provider reported. */
export function windowLabel(window: UsageWindow): string {
  const minutes = window.minutes || 0;
  if (minutes > 0 && minutes % 1440 === 0) return `${minutes / 1440}d`;
  if (minutes > 0 && minutes % 60 === 0) return `${minutes / 60}${getLang() === 'nl' ? 'u' : 'h'}`;
  return window.label || window.id;
}

/** The same window in full words, for places with room. */
export function windowName(window: UsageWindow): string {
  const minutes = window.minutes || 0;
  if (minutes === 10080) return t('Week');
  if (minutes > 0 && minutes % 1440 === 0) return minutes === 1440 ? t('1 day') : t('{count} days', { count: minutes / 1440 });
  if (minutes > 0 && minutes % 60 === 0) return minutes === 60 ? t('1 hour') : t('{count} hours', { count: minutes / 60 });
  return window.label || window.id;
}

/** An older server does not say it, so then the kind of program decides. */
export function poolSupported(program: AcpProgram): boolean {
  const said = program.accountPool?.supported ?? program.usage?.supported;
  return said ?? /^(claude|codex|gemini|devin)$/.test(program.login?.kind || '');
}

/** Only these programs tell Weave their limits. */
export const reportsUsage = (program: string): boolean => /claude|codex/i.test(program);

export function usageLine(account: PoolAccount | undefined, now = Date.now()): string {
  if (!account?.usage?.windows?.length || !hasKnownUsage(account.usage, now)) return t('Unknown');
  return account.usage.windows
    .map((window) => {
      const left = remainingPercent(window, now);
      return left === null ? null : `${windowLabel(window)}: ${left}% ${t('left')}`;
    })
    .filter((line): line is string => Boolean(line))
    .join(', ') || t('Unknown');
}

export function resetText(reset: number | undefined): string {
  return reset ? formatTime(reset) : '';
}

export function retryText(retryAt: number | undefined): string {
  const when = resetText(retryAt);
  return when ? t('New attempt at {time}', { time: when }) : '';
}

export function waitText(until: number | undefined): string {
  const when = resetText(until);
  return when ? t('Waits until {time}', { time: when }) : t('Wait');
}

export function providerColor(program: string): string {
  if (/claude/i.test(program)) return 'var(--thread-apricot)';
  if (/codex|openai/i.test(program)) return 'var(--thread-lavender)';
  if (/antigravity|gemini/i.test(program)) return 'var(--thread-mint)';
  if (/copilot|github/i.test(program)) return 'var(--thread-sky)';
  if (/qwen/i.test(program)) return 'var(--thread-periwinkle)';
  if (/opencode/i.test(program)) return 'var(--thread-teal)';
  return 'var(--ink)';
}

export function providerSignedOut(program: ProgramUsage | AccountPool | undefined, loginState?: string): boolean {
  if (loginState === 'signed_out') return true;
  const accounts = program?.accounts || [];
  return accounts.length > 0 && accounts.every((account) => account.state === 'signed_out');
}

/** Whether a brain can't answer until someone signs it in. What the brain itself says goes first. */
export function brainSignedOut(program: AcpProgram): boolean {
  const state = program.login?.state;
  if (state === 'signed_in' || state === 'api_key') return false;
  return providerSignedOut(program.accountPool || program.usage, state);
}

export function providerUnknown(program: ProgramUsage | AccountPool | undefined, now = Date.now()): boolean {
  if (!program) return true;
  if (program.unknown) return true;
  return !program.accounts.some((account) => hasKnownUsage(account.usage, now));
}
