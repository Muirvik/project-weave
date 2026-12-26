import React, { useEffect, useState } from 'react';
import { Download, Menu, RefreshCw } from 'lucide-react';
import { formatTime } from '../lib/format';
import { useWeave } from '../state/store';

export const ActivityView: React.FC<{ onOpenMenu: () => void }> = ({ onOpenMenu }) => {
  const { activity, agents, refreshActivity, cmd, pushToast } = useWeave();
  const [kindFilter, setKindFilter] = useState('all');

  useEffect(() => {
    refreshActivity().catch(() => {});
  }, [refreshActivity]);

  const filtered = activity.filter((a) => kindFilter === 'all' || a.kind === kindFilter);

  const exportCsv = async () => {
    try {
      const res = await cmd<{ csv?: string }>('activity.export');
      if (!res?.csv) return;
      const blob = new Blob([res.csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `weave-activity-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      pushToast('Export failed', err instanceof Error ? err.message : 'Failed', 'bad');
    }
  };

  return (
    <div className="main-stage">
      <header className="topbar">
        <div className="topbar-left">
          <button type="button" className="btn-icon mobile-menu-btn" onClick={onOpenMenu} aria-label="Open navigation">
            <Menu size={18} />
          </button>
          <div className="topbar-title-wrap">
            <h1 className="topbar-title">Activity Log</h1>
            <span className="topbar-sub">Auditable record of agent tool runs, approvals, secrets, and browser actions</span>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button type="button" className="btn btn-sm" onClick={() => refreshActivity().catch(() => {})}>
            <RefreshCw size={13} />
            <span>Refresh</span>
          </button>
          <button type="button" className="btn btn-sm" onClick={exportCsv}>
            <Download size={13} />
            <span>Export CSV</span>
          </button>
        </div>
      </header>

      <div className="page-scroll">
        <div className="page-inner">
          <div className="filter-pills">
            {['all', 'tool', 'secret', 'approval', 'browser', 'routine', 'agent'].map((k) => (
              <button
                key={k}
                type="button"
                className={`pill-btn ${kindFilter === k ? 'active' : ''}`}
                onClick={() => setKindFilter(k)}
              >
                {k[0].toUpperCase() + k.slice(1)}
              </button>
            ))}
          </div>

          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Kind</th>
                  <th>Agent</th>
                  <th>Action</th>
                  <th>Status</th>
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
                        <span className="badge mono">{entry.kind}</span>
                      </td>
                      <td>{ag?.name || entry.agent || 'Instance'}</td>
                      <td>
                        <div>{entry.text}</div>
                        {entry.why && <div className="field-hint">{entry.why}</div>}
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
                            {entry.status}
                          </span>
                        ) : (
                          <span className="field-hint">Recorded</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={5} style={{ textAlign: 'center', color: 'var(--ink-3)', padding: 24 }}>
                      No activity entries recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
