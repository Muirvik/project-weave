import React, { useEffect, useState } from 'react';
import { locale, serverText, t } from '../i18n';
import { useWeave } from '../state/store';
import { Dialog, useConfirm } from './ui';
import { RoutineEditor } from './RoutineEditor';

export function RoutineCard({ id, title, fresh }: { id: string; title: string; fresh: boolean }) {
  const { routines, refreshRoutines, act } = useWeave();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const { confirm, node } = useConfirm();
  const rt = routines.find(r => r.id === id);
  useEffect(() => { if (!rt) void refreshRoutines().catch(() => undefined); }, [id, !!rt, refreshRoutines]);
  if (!rt) return <div className="action-card">{title}: {t('Routine unavailable')}</div>;
  const change = async (undo: boolean) => {
    if (undo && !await confirm({title:t('Delete {name}?', {name:rt.name}),body:t('The routine stops running and its settings are removed.'), action:t('Delete routine')})) return;
    setBusy(true);
    if (undo ? await act('routine.delete', {id}, t('Could not delete the routine'))
      : await act('routine.put', {id, on:!rt.on}, t('Could not change the routine'))) await refreshRoutines().catch(() => undefined);
    setBusy(false);
  };
  return <section className="action-card scheduled-card">
    <strong>{rt.name}</strong>
    <div>{serverText(rt.when) || t('Scheduled')}{!rt.on && ` (${t('Paused')})`}</div>
    {rt.on && !!rt.upcoming?.length && <div className="field-hint">
      {t('Next runs')}<ol>{rt.upcoming.slice(0,3).map(at => <li key={at}>{new Date(at).toLocaleString(locale(), {
        weekday:'short', day:'numeric', month:'short', hour:'2-digit', minute:'2-digit'
      })}</li>)}</ol>
    </div>}
    <div className="action-card-footer">
      <button className="btn" disabled={busy} onClick={() => setEditing(true)}>{t('Edit')}</button>
      <button className="btn" disabled={busy} onClick={() => void change(false)}>{rt.on ? t('Pause routine') : t('Resume routine')}</button>
      {fresh && <button className="btn" disabled={busy} onClick={() => void change(true)}>{t('Undo')}</button>}
    </div>
    {editing && <Dialog title={rt.name} onClose={() => setEditing(false)}><RoutineEditor inDialog routine={rt} onClose={() => setEditing(false)} /></Dialog>}
    {node}
  </section>;
}
