import React, { useState } from 'react';
import { Plus, RefreshCw } from 'lucide-react';
import { errorText } from '../lib/format';
import { t } from '../i18n';
import { poolAccountName, poolSupported, retryText, usageLine, waitText } from '../lib/pool';
import { useWeave } from '../state/store';
import type { AccountPool as Pool, AcpProgram, PoolAccount } from '../types/protocol';

export interface PoolSwitchNotice {
  from: string;
  to: string;
}

function fallbackPool(program: AcpProgram): Pool {
  const accounts: PoolAccount[] = (program.login?.profiles || []).map((profile) => ({
    profile: profile.dir,
    account: profile.account || profile.dir,
    state: 'unknown',
    until: 0,
    retryAt: 0,
    usage: { profile: profile.dir, measuredAt: 0, unknown: true, windows: [] },
  }));
  return {
    program: program.name,
    enabled: false,
    current: program.login?.profile || '',
    accounts,
    unknown: true,
  };
}

export const AccountPool: React.FC<{
  program: AcpProgram;
  notice?: PoolSwitchNotice;
}> = ({ program, notice }) => {
  const { cmd, refreshBrains, pushToast } = useWeave();
  const [busy, setBusy] = useState(false);
  const pool = program.accountPool || fallbackPool(program);
  const accounts = pool.accounts || [];
  // The active account may not have been measured yet, but it does work.
  const ready = accounts.filter((account) => account.state === 'ready' || (account.state === 'unknown' && account.profile === pool.current)).length;
  const single = accounts.length <= 1;
  const supported = poolSupported(program);
  if (single && (!accounts.length || program.login?.state === 'signed_out' || accounts[0].state === 'signed_out')) return null;

  const run = async (name: string, args: Record<string, unknown>, failed: string) => {
    setBusy(true);
    try {
      await cmd(name, { name: program.name, ...args });
      await refreshBrains();
      return true;
    } catch (err) {
      pushToast(failed, errorText(err), 'bad');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const switchNotice = notice
    ? notice.to
      ? t('Switched to {active} because {previous} reached its limit.', {
          active: poolAccountName(pool, notice.to),
          previous: poolAccountName(pool, notice.from),
        })
      : t('All accounts have reached their limit.')
    : '';

  return (
    <div className="account-pool" aria-label={t('Account pool')}>
      <div className="pool-header">
        <div className="pool-header-text">
          <strong>{t('Account pool')}</strong>
          <span className="field-hint tabular">{t('{ready} / {total} ready', { ready, total: accounts.length })}</span>
        </div>
        {supported && !single && (
          <label className="pool-switch-wrap">
            <span>{t('Auto-switch')}</span>
            <input
              type="checkbox"
              role="switch"
              aria-label={t('Auto-switch')}
              checked={pool.enabled}
              disabled={busy}
              onChange={(event) => void run('acp.account_pool', { on: event.target.checked }, t('Could not change the account pool'))}
            />
          </label>
        )}
      </div>
      {!supported ? (
        <span className="field-hint">{t('This platform supports one account at a time.')}</span>
      ) : single ? (
        <span className="field-hint">{t('Add a second account and Weave can switch to it when the first one reaches its limit.')}</span>
      ) : null}

      {switchNotice && <div className="alert-box info" role="status">{switchNotice}</div>}

      <div className="pool-list">
        {accounts.map((account) => {
          const active = account.profile === pool.current;
          const waiting = account.state === 'over';
          const signedOut = account.state === 'signed_out';
          const state = signedOut
            ? t('Not signed in')
            : waiting
              ? waitText(account.until)
              : account.state === 'unknown'
                ? active ? '' : t('Not measured yet')
                : active ? '' : t('Ready');
          return (
            <div className={`pool-account-row ${active ? 'is-active' : ''} ${waiting ? 'is-cooldown' : ''}`} key={account.profile || account.account}>
              <div className="pool-account-left">
                <div className="pool-account-id">
                  <span>{account.account || account.profile || t('One account')}</span>
                  {active && <span className="badge badge-ok">{t('Active now')}</span>}
                  {state && <span className={`badge ${waiting || signedOut ? 'badge-bad' : ''}`}>{state}</span>}
                </div>
                <div className="pool-account-usage tabular">
                  <span>{usageLine(account)}</span>
                  {account.retryAt ? <span>{retryText(account.retryAt)}</span> : null}
                </div>
              </div>
              <div className="pool-account-right">
                {!active && !signedOut && !single && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={busy}
                    onClick={() => void run('acp.login', { profile: account.profile }, t('Could not switch account'))}
                  >
                    {t('Use')}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="brain-actions-row">
        {supported && <button type="button" className="btn btn-sm" disabled={busy} onClick={() => void run('acp.sign_in', { another: true }, t('Could not start signing in'))}>
          <Plus size={13} />
          <span>{t('Add account')}</span>
        </button>}
        <button type="button" className="btn btn-sm" disabled={busy} onClick={() => void refreshBrains()}>
          <RefreshCw size={13} />
          <span>{t('Refresh')}</span>
        </button>
      </div>
    </div>
  );
};
