import React, { useCallback, useState } from 'react';
import { Download, Menu, RefreshCw } from 'lucide-react';
import { errorText, formatTime } from '../lib/format';
import { useWeave } from '../state/store';
import { LoadNote, useLoad } from './ui';
import { msg, serverText, t } from '../i18n';
import { word } from '../i18n/words';

const KINDS: Record<string, string> = {
  all: msg('All'),
  tool: msg('Tools'),
  secret: msg('Secrets'),
  approval: msg('Approvals'),
  browser: msg('Browser'),
  routine: msg('Routines'),
  agent: msg('Agents'),
};

export const ActivityView: React.FC<{ onOpenMenu: () => void }> = ({ onOpenMenu }) => {
  const { activity, activityMore, agents, refreshActivity, cmd, pushToast } = useWeave();
  const [kindFilter, setKindFilter] = useState('all');

  const [loadingMore, setLoadingMore] = useState(false);
  const load = useLoad(useCallback(() => refreshActivity(), [refreshActivity]));

  const filtered = activity.filter((a) => kindFilter === 'all' || a.kind === kindFilter);

  const exportCsv = async () => {
    try {
      const res = await cmd<{ csv?: string }>('activity.export');
      if (!res?.csv) {
        pushToast(t('Nothing to export'), t('The activity log has no entries yet.'), 'info');
        return;
      }
      const blob = new Blob([res.csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `weave-activity-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      // Some browsers read the address only after the click has ended.
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
    } catch (err) {
      pushToast(t('Export failed'), errorText(err), 'bad');
    }
  };

  const loadMore = async () => {
    const last = activity[activity.length - 1];
    if (!last) return;
    setLoadingMore(true);
    try {
      await refreshActivity(last.id);
    } catch (err) {
      pushToast(t('Could not load older entries'), errorText(err), 'bad');
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <div className="main-stage">
      <header className="topbar">
        <div className="topbar-left">
          <button type="button" className="btn-icon mobile-menu-btn" onClick={onOpenMenu} aria-label={t('Open navigation')}>
            <Menu size={18} />
          </button>
          <div className="topbar-title-wrap">
            <h1 className="topbar-title">{t('Activity Log')}</h1>
            <span className="topbar-sub">{t('Auditable record of agent tool runs, approvals, secrets, and browser actions')}</span>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button type="button" className="btn btn-sm" onClick={load.reload} disabled={load.loading}>
            <RefreshCw size={13} />
            <span>{t('Refresh')}</span>
          </button>
          <button type="button" className="btn btn-sm" onClick={exportCsv}>
            <Download size={13} />
            <span>{t('Export CSV')}</span>
          </button>
        </div>
      </header>

      <div className="page-scroll">
        <div className="page-inner">
          <div className="filter-pills" role="group" aria-label={t('Filter by kind')}>
            {Object.keys(KINDS).map((k) => (
              <button
                key={k}
                type="button"
                className={`pill-btn ${kindFilter === k ? 'active' : ''}`}
                aria-pressed={kindFilter === k}
                onClick={() => setKindFilter(k)}
              >
                {t(KINDS[k])}
              </button>
            ))}
          </div>

          <LoadNote load={load} empty={activity.length === 0} what={msg('the activity log')} />

          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{t('Time')}</th>
                  <th>{t('Kind')}</th>
                  <th>{t('Agent')}</th>
                  <th>{t('Action')}</th>
                  <th>{t('Status')}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((entry) => {
                  const ag = agents.find((a) => a.id === entry.agent);
                  return (
                    <tr key={entry.id}>
                      <td className="tabular" style={{ whiteSpace: 'nowrap' }}>
                        {formatTime(entry.at)}
                      </td>
                      <td>
                        <span className="badge mono">{word(entry.kind)}</span>
                      </td>
                      <td>{ag?.name || entry.agent || t('Instance')}</td>
                      <td>
                        <div>{serverText(entry.text)}</div>
                        {entry.why && <div className="field-hint">{serverText(entry.why)}</div>}
                      </td>
                      <td>
                        {entry.status ? (
                          <span
                            className={`badge ${
                              entry.status === 'failed' || entry.status === 'refused'
                                ? 'badge-bad'
                                : 'badge-ok'
                            }`}
                          >
                            {word(entry.status)}
                          </span>
                        ) : (
                          <span className="field-hint">{t('Recorded')}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {filtered.length === 0 && !load.loading && !load.error && (
                  <tr>
                    <td colSpan={5} style={{ textAlign: 'center', color: 'var(--ink-3)', padding: 24 }}>
                      {activity.length === 0
                        ? t('No activity entries recorded yet.')
                        : t('None of the loaded entries are of this kind.')}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {activityMore && (
            <div style={{ textAlign: 'center' }}>
              <button type="button" className="btn btn-sm" onClick={loadMore} disabled={loadingMore}>
                {loadingMore ? t('Loading...') : t('Load older entries')}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
