import React, { useState } from 'react';
import { Clock, Menu, Play, Plus, Trash2 } from 'lucide-react';
import { formatTime } from '../lib/format';
import { useWeave } from '../state/store';
import { RoutineEditor } from './RoutineEditor';
import { Dialog, LoadNote, useConfirm, useLoad } from './ui';
import { msg, serverText, t } from '../i18n';
import { word } from '../i18n/words';

export const RoutinesView: React.FC<{ onOpenMenu: () => void }> = ({ onOpenMenu }) => {
  const { routines, agents, refreshRoutines, act, pushToast } = useWeave();
  // 'new', or the id of the one that is open.
  const [editing, setEditing] = useState('');
  const editingRoutine = routines.find((rt) => rt.id === editing);

  const [busyId, setBusyId] = useState('');
  const load = useLoad(refreshRoutines);
  const { confirm, node } = useConfirm();

  const change = async (id: string, command: string, args: Record<string, unknown>, failed: string) => {
    setBusyId(id);
    if (await act(command, args, failed)) load.reload();
    setBusyId('');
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
        <button type="button" className="btn btn-primary btn-sm" onClick={() => setEditing('new')}>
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
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setEditing('new')}>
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
                          <button type="button" className="link-button" onClick={() => setEditing(rt.id)}>{rt.name}</button>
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
                              <span>{t('Run now')}</span>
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

      {(editing === 'new' || editingRoutine) && (
        <Dialog title={editingRoutine ? editingRoutine.name : t('New routine')} onClose={() => setEditing('')}>
          <RoutineEditor key={editing} routine={editingRoutine} onClose={() => setEditing('')} />
        </Dialog>
      )}
      {node}
    </div>
  );
};
