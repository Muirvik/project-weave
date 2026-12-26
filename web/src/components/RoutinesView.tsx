import React, { useEffect, useState } from 'react';
import { Clock, Menu, Play, Plus, Trash2, X } from 'lucide-react';
import { formatTime } from '../lib/format';
import { useWeave } from '../state/store';

export const RoutinesView: React.FC<{ onOpenMenu: () => void }> = ({ onOpenMenu }) => {
  const { routines, agents, refreshRoutines, cmd, pushToast } = useWeave();
  const [showAdd, setShowAdd] = useState(false);

  const [name, setName] = useState('');
  const [agentId, setAgentId] = useState(agents[0]?.id || '');
  const [timeOfDay, setTimeOfDay] = useState('08:00');
  const [tz, setTz] = useState(Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Dublin');
  const [prompt, setPrompt] = useState('');
  const [gateCmd, setGateCmd] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    refreshRoutines().catch(() => {});
  }, [refreshRoutines]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await cmd('routine.put', {
        name: name.trim(),
        agent: agentId || agents[0]?.id,
        prompt: prompt.trim(),
        schedule: { times: [timeOfDay] },
        tz,
        on: true,
        notify: true,
        gate: gateCmd.trim() ? { command: gateCmd.trim(), timeout: 60 } : undefined,
      });
      await refreshRoutines();
      setShowAdd(false);
      setName('');
      setPrompt('');
      setGateCmd('');
      pushToast('Routine created', name.trim(), 'ok');
    } catch (err) {
      pushToast('Routine error', err instanceof Error ? err.message : 'Failed', 'bad');
    } finally {
      setSaving(false);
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
            <h1 className="topbar-title">Routines</h1>
            <span className="topbar-sub">Scheduled, webhook, and zero-token gated agent jobs</span>
          </div>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowAdd(true)}>
          <Plus size={14} />
          <span>New routine</span>
        </button>
      </header>

      <div className="page-scroll">
        <div className="page-inner">
          {routines.length === 0 ? (
            <div className="empty-state">
              <Clock size={24} style={{ color: 'var(--ink-3)' }} />
              <strong>No routines scheduled yet</strong>
              <span className="field-hint">
                Add a schedule and optional pre-check gate script so agents wake only when something needs attention.
              </span>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowAdd(true)}>
                <Plus size={14} />
                <span>Create routine</span>
              </button>
            </div>
          ) : (
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Routine</th>
                    <th>Agent</th>
                    <th>Schedule</th>
                    <th>Last run</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {routines.map((rt) => {
                    const ag = agents.find((a) => a.id === rt.agent);
                    return (
                      <tr key={rt.id}>
                        <td>
                          <strong>{rt.name}</strong>
                          {rt.prompt && (
                            <div className="field-hint" style={{ maxWidth: 320, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {rt.prompt}
                            </div>
                          )}
                        </td>
                        <td>{ag?.name || rt.agent}</td>
                        <td>
                          <div>{rt.when || 'Scheduled'}</div>
                          {rt.next ? <div className="field-hint tabular">Next: {formatTime(rt.next)}</div> : null}
                        </td>
                        <td className="tabular">
                          {rt.last ? (
                            <span className={`badge ${rt.last.status === 'failed' ? 'badge-bad' : 'badge-ok'}`}>
                              {rt.last.status} ({formatTime(rt.last.at)})
                            </span>
                          ) : (
                            <span className="field-hint">Never</span>
                          )}
                        </td>
                        <td>
                          <button
                            type="button"
                            className={`badge ${rt.on ? 'badge-ok' : ''}`}
                            onClick={async () => {
                              await cmd('routine.put', { id: rt.id, on: !rt.on }).catch(() => {});
                              refreshRoutines().catch(() => {});
                            }}
                          >
                            {rt.on ? 'Active' : 'Paused'}
                          </button>
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={async () => {
                                try {
                                  await cmd('routine.run', { id: rt.id });
                                  pushToast('Routine started', rt.name, 'ok');
                                } catch (err) {
                                  pushToast('Run failed', err instanceof Error ? err.message : 'Failed', 'bad');
                                }
                              }}
                            >
                              <Play size={12} />
                              <span>Run</span>
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              aria-label={`Delete ${rt.name}`}
                              onClick={async () => {
                                if (!window.confirm(`Delete routine "${rt.name}"?`)) return;
                                await cmd('routine.delete', { id: rt.id }).catch(() => {});
                                refreshRoutines().catch(() => {});
                              }}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {showAdd && (
        <div className="modal-backdrop" onClick={() => setShowAdd(false)}>
          <div className="modal-card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h2 className="modal-title">New routine</h2>
              <button type="button" className="btn-icon" onClick={() => setShowAdd(false)} aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="field">
                <label className="field-label" htmlFor="rt-name">
                  Name
                </label>
                <input
                  id="rt-name"
                  className="input"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Morning Fleet Check"
                />
              </div>
              <div className="grid-2">
                <div className="field">
                  <label className="field-label" htmlFor="rt-agent">
                    Agent
                  </label>
                  <select
                    id="rt-agent"
                    className="select"
                    value={agentId || agents[0]?.id || ''}
                    onChange={(e) => setAgentId(e.target.value)}
                  >
                    {agents.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="rt-time">
                    Daily time (24h)
                  </label>
                  <input
                    id="rt-time"
                    className="input mono"
                    type="time"
                    required
                    value={timeOfDay}
                    onChange={(e) => setTimeOfDay(e.target.value)}
                  />
                </div>
              </div>
              <div className="field">
                <label className="field-label" htmlFor="rt-tz">
                  Time zone (IANA)
                </label>
                <input
                  id="rt-tz"
                  className="input mono"
                  value={tz}
                  onChange={(e) => setTz(e.target.value)}
                />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="rt-prompt">
                  Prompt
                </label>
                <textarea
                  id="rt-prompt"
                  className="textarea"
                  required
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Check container health and post only if a service is unhealthy."
                />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="rt-gate">
                  Optional zero-token shell gate (wakes agent only when command prints output)
                </label>
                <input
                  id="rt-gate"
                  className="input mono"
                  value={gateCmd}
                  onChange={(e) => setGateCmd(e.target.value)}
                  placeholder="docker ps --filter health=unhealthy -q"
                />
              </div>
              <div className="modal-foot">
                <button type="button" className="btn" onClick={() => setShowAdd(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving || !name.trim() || !prompt.trim()}>
                  {saving ? 'Saving...' : 'Create routine'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
