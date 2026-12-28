import React, { useState } from 'react';
import { Clock, Menu, Play, Plus, Trash2 } from 'lucide-react';
import { formatTime, sentence } from '../lib/format';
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
            <span className="topbar-sub">{t('What your agents do by hand, on a schedule, by webhook or on an event')}</span>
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
                {t('Give an agent something to do and say when. It can check first and stay quiet when there is nothing new.')}
              </span>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setEditing('new')}>
                <Plus size={14} />
                <span>{t('Create routine')}</span>
              </button>
            </div>
          )) : (
            <div className="routine-rows">
              {routines.map((rt) => {
                const ag = agents.find((a) => a.id === rt.agent);
                const gone = !ag || Boolean(rt.missing?.length);
                return (
                  <div key={rt.id} className="routine-row">
                    <div>
                      <button type="button" className="link-button" onClick={() => setEditing(rt.id)}>{rt.name}</button>
                      <div className="field-hint">{ag?.name || t('Agent deleted')}</div>
                      {rt.prompt && <div className="field-hint routine-prompt">{rt.prompt}</div>}
                    </div>
                    <div>
                      <div>{sentence(serverText(rt.when)) || t('Scheduled')}</div>
                      {rt.on && rt.next ? <div className="field-hint tabular">{t('Next: {time}', { time: formatTime(rt.next) })}</div> : null}
                    </div>
                    <div>
                      {gone ? (
                        <div className="field-error">
                          {ag ? t('An agent in one of its steps was deleted.') : t('Paused. Open the routine and pick another agent.')}
                        </div>
                      ) : rt.last ? (
                        <>
                          <span className={`badge ${rt.last.status === 'failed' ? 'badge-bad' : 'badge-ok'}`}>{sentence(word(rt.last.status))}</span>
                          <div className="field-hint tabular">{formatTime(rt.last.at)}</div>
                          {rt.last.error && <div className="field-error">{serverText(rt.last.error)}</div>}
                        </>
                      ) : (
                        <span className="field-hint">{t('It has not run yet.')}</span>
                      )}
                    </div>
                    <div className="routine-tools">
                      <input
                        type="checkbox"
                        role="switch"
                        checked={rt.on && !gone}
                        aria-label={rt.on && !gone ? t('{name} is active', { name: rt.name }) : t('{name} is paused', { name: rt.name })}
                        title={rt.on && !gone ? t('Pause routine') : t('Resume routine')}
                        disabled={gone || busyId === rt.id}
                        onChange={() => void change(rt.id, 'routine.put', { id: rt.id, on: !rt.on }, t('Could not change the routine'))}
                      />
                      <button
                        type="button"
                        className="btn btn-sm"
                        disabled={gone}
                        aria-label={t('Run {name} now', { name: rt.name })}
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
                        className="btn-icon danger"
                        aria-label={t('Delete {name}', { name: rt.name })}
                        title={t('Delete routine')}
                        onClick={async () => {
                          const yes = await confirm({
                            title: t('Delete {name}?', { name: rt.name }),
                            body: t('The routine stops running and its settings are removed.'),
                            action: t('Delete routine'),
                          });
                          if (yes) await change(rt.id, 'routine.delete', { id: rt.id }, t('Could not delete the routine'));
                        }}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {(editing === 'new' || editingRoutine) && (
        <Dialog title={editingRoutine ? editingRoutine.name : t('New routine')} onClose={() => setEditing('')}>
          <RoutineEditor inDialog key={editing} routine={editingRoutine} onClose={() => setEditing('')} />
        </Dialog>
      )}
      {node}
    </div>
  );
};
