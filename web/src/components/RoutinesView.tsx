import React, { useState } from 'react';
import { Clock, Menu, Play, Plus, Trash2 } from 'lucide-react';
import { browserTimeZone, errorText, formatTime } from '../lib/format';
import { useWeave } from '../state/store';
import { Dialog, LoadNote, useConfirm, useLoad } from './ui';
import { msg, serverText, t } from '../i18n';
import { word } from '../i18n/words';

export const RoutinesView: React.FC<{ onOpenMenu: () => void }> = ({ onOpenMenu }) => {
  const { routines, agents, refreshRoutines, cmd, act, pushToast } = useWeave();
  const [showAdd, setShowAdd] = useState(false);

  const [name, setName] = useState('');
  const [agentId, setAgentId] = useState(agents[0]?.id || '');
  const [timeOfDay, setTimeOfDay] = useState('08:00');
  const [tz, setTz] = useState(browserTimeZone);
  const [prompt, setPrompt] = useState('');
  const [gateCmd, setGateCmd] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [busyId, setBusyId] = useState('');
  const load = useLoad(refreshRoutines);
  const { confirm, node } = useConfirm();
  const dirty = Boolean(name.trim() || prompt.trim() || gateCmd.trim());

  const change = async (id: string, command: string, args: Record<string, unknown>, failed: string) => {
    setBusyId(id);
    if (await act(command, args, failed)) load.reload();
    setBusyId('');
  };

  const closeAdd = () => {
    setShowAdd(false);
    setFormError('');
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError('');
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
      load.reload();
      closeAdd();
      setName('');
      setPrompt('');
      setGateCmd('');
      pushToast(t('Routine created'), name.trim(), 'ok');
    } catch (err) {
      setFormError(errorText(err, t('Could not save the routine.')));
    } finally {
      setSaving(false);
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
            <h1 className="topbar-title">{t('Routines')}</h1>
            <span className="topbar-sub">{t('Jobs your agents run on a schedule, with an optional check first')}</span>
          </div>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowAdd(true)}>
          <Plus size={14} />
          <span>{t('New routine')}</span>
        </button>
      </header>

      <div className="page-scroll">
        <div className="page-inner">
          <LoadNote load={load} empty={routines.length === 0} what={msg('routines')} />
          {routines.length === 0 ? (load.loading || load.error ? null : (
            <div className="empty-state">
              <Clock size={24} style={{ color: 'var(--ink-3)' }} />
              <strong>{t('No routines scheduled yet')}</strong>
              <span className="field-hint">
                {t('Add a schedule and optional pre-check gate script so agents wake only when something needs attention.')}
              </span>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowAdd(true)}>
                <Plus size={14} />
                <span>{t('Create routine')}</span>
              </button>
            </div>
          )) : (
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{t('Routine')}</th>
                    <th>{t('Agent')}</th>
                    <th>{t('Schedule')}</th>
                    <th>{t('Last run')}</th>
                    <th>{t('Status')}</th>
                    <th>{t('Actions')}</th>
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
                          <div>{serverText(rt.when) || t('Scheduled')}</div>
                          {rt.next ? <div className="field-hint tabular">{t('Next: {time}', { time: formatTime(rt.next) })}</div> : null}
                        </td>
                        <td className="tabular">
                          {rt.last ? (
                            <span className={`badge ${rt.last.status === 'failed' ? 'badge-bad' : 'badge-ok'}`}>
                              {word(rt.last.status)} ({formatTime(rt.last.at)})
                            </span>
                          ) : (
                            <span className="field-hint">{t('Never')}</span>
                          )}
                          {rt.last?.error && <div className="field-error">{serverText(rt.last.error)}</div>}
                        </td>
                        <td>
                          <button
                            type="button"
                            className={`btn btn-sm ${rt.on ? 'btn-on' : ''}`}
                            aria-pressed={rt.on}
                            aria-label={rt.on ? t('{name} is active', { name: rt.name }) : t('{name} is paused', { name: rt.name })}
                            title={rt.on ? t('Pause routine') : t('Resume routine')}
                            disabled={busyId === rt.id}
                            onClick={() => change(rt.id, 'routine.put', { id: rt.id, on: !rt.on }, t('Could not change the routine'))}
                          >
                            {rt.on ? t('Active') : t('Paused')}
                          </button>
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={async () => {
                                if (await act('routine.run', { id: rt.id }, t('Run failed'))) {
                                  pushToast(t('Routine started'), rt.name, 'ok');
                                }
                              }}
                            >
                              <Play size={12} />
                              <span>{t('Run')}</span>
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              aria-label={t('Delete {name}', { name: rt.name })}
                              onClick={async () => {
                                const yes = await confirm({
                                  title: t('Delete {name}?', { name: rt.name }),
                                  body: t('The routine stops running and its settings are removed.'),
                                  action: t('Delete routine'),
                                });
                                if (yes) await change(rt.id, 'routine.delete', { id: rt.id }, t('Could not delete the routine'));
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
        <Dialog title={t('New routine')} onClose={closeAdd} dirty={dirty} busy={saving}>
            <form onSubmit={handleCreate} className="modal-form">
              <div className="field">
                <label className="field-label" htmlFor="rt-name">
                  {t('Name')}
                </label>
                <input
                  id="rt-name"
                  className="input"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t('Morning check')}
                />
              </div>
              <div className="grid-2">
                <div className="field">
                  <label className="field-label" htmlFor="rt-agent">
                    {t('Agent')}
                  </label>
                  <select
                    id="rt-agent"
                    className="select"
                    disabled={agents.length === 0}
                    value={agentId || agents[0]?.id || ''}
                    onChange={(e) => setAgentId(e.target.value)}
                  >
                    {agents.length === 0 && <option value="">{t('Create an agent first.')}</option>}
                    {agents.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="rt-time">
                    {t('Daily time (24h)')}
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
                  {t('Time zone (IANA)')}
                </label>
                <input
                  id="rt-tz"
                  className="input mono"
                  required
                  value={tz}
                  onChange={(e) => setTz(e.target.value)}
                />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="rt-prompt">
                  {t('Prompt')}
                </label>
                <textarea
                  id="rt-prompt"
                  className="textarea"
                  required
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder={t('Check the news on my topics and tell me what changed.')}
                />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="rt-gate">
                  {t('Check first (optional shell command; the agent wakes only when it prints something)')}
                </label>
                <input
                  id="rt-gate"
                  className="input mono"
                  value={gateCmd}
                  onChange={(e) => setGateCmd(e.target.value)}
                  placeholder="find /data/inbox -newer /data/.last-check"
                />
              </div>
              {formError && (
                <div className="alert-box" role="alert">
                  {formError}
                </div>
              )}
              <div className="modal-foot">
                <button type="button" className="btn" onClick={closeAdd} disabled={saving}>
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={saving || !name.trim() || !prompt.trim() || !(agentId || agents[0]?.id)}
                >
                  {saving ? t('Saving...') : t('Create routine')}
                </button>
              </div>
            </form>
        </Dialog>
      )}
      {node}
    </div>
  );
};
