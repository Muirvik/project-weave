import React, { useMemo, useState } from 'react';
import { BookOpen, Check, Clock, Pencil, RotateCcw, Sparkles, Trash2, Wrench } from 'lucide-react';
import type { ProposalItem, ProposalStep } from '../types/protocol';
import { errorText, formatDateShort } from '../lib/format';
import { useWeave } from '../state/store';
import { LoadNote, useLoad } from './ui';
import { msg, serverText, t } from '../i18n';

function stepLabel(step: ProposalStep): string {
  if (step.kind === 'page') return t('Opened {title}', { title: step.title || step.url || t('a page') });
  if (step.kind === 'click') return t('Clicked {target}', { target: step.on || t('element') });
  if (step.kind === 'type') {
    if (step.secret) return t('Typed secret into {field} (not saved)', { field: step.into || t('password field') });
    return t('Typed "{text}" into {field}', { text: step.text || '', field: step.into || t('field') });
  }
  if (step.kind === 'key') return t('Pressed {key}', { key: step.key || '' });
  if (step.kind === 'scroll') return t('Scrolled {direction}', { direction: step.direction || '' });
  return step.kind;
}

function kindLabel(kind: ProposalItem['kind']): string {
  if (kind === 'skill') return t('Skill');
  if (kind === 'fix') return t('Skill fix');
  return t('Note');
}

function statusLabel(status: ProposalItem['status']): string {
  if (status === 'waiting') return t('Waiting');
  if (status === 'kept') return t('Kept');
  if (status === 'dropped') return t('Dropped');
  return t('Undone');
}

interface EditDraft {
  name?: string;
  description?: string;
  body?: string;
  text?: string;
  site?: string;
  shared?: boolean;
}

/** Full proposal review screen: inspect, edit, Keep, Later, Drop, and Undo (for kept notes and fixes). */
export const ProposalsPanel: React.FC = () => {
  const { proposals, agents, refreshProposals, refreshMemories, refreshSkills, cmd, pushToast } = useWeave();
  const load = useLoad(refreshProposals);
  const [filter, setFilter] = useState<'waiting' | 'all'>('waiting');
  const [busyId, setBusyId] = useState('');
  const [editingId, setEditingId] = useState('');
  const [draft, setDraft] = useState<EditDraft>({});

  const agentName = (id: string) => agents.find((a) => a.id === id)?.name || id;

  const shown = useMemo(() => {
    const list = filter === 'waiting' ? proposals.filter((p) => p.status === 'waiting') : proposals;
    return [...list].sort((a, b) => (b.at || 0) - (a.at || 0));
  }, [proposals, filter]);

  const waitingCount = useMemo(() => proposals.filter((p) => p.status === 'waiting').length, [proposals]);

  const startEdit = (p: ProposalItem) => {
    setEditingId(p.id);
    if (p.kind === 'skill') {
      setDraft({
        name: p.skill?.name || '',
        description: p.skill?.description || '',
        body: p.skill?.body || '',
      });
    } else if (p.kind === 'fix') {
      setDraft({
        description: p.fix?.description || '',
        body: p.fix?.body || '',
      });
    } else {
      setDraft({
        text: p.note?.text || '',
        site: p.note?.site || '',
        shared: Boolean(p.note?.shared),
      });
    }
  };

  const keep = async (p: ProposalItem) => {
    setBusyId(p.id);
    try {
      const payload: Record<string, unknown> = { id: p.id };
      if (editingId === p.id) {
        if (p.kind === 'skill') {
          payload.skill = {
            name: (draft.name || '').trim().toLowerCase(),
            description: (draft.description || '').trim(),
            body: (draft.body || '').trim(),
          };
        } else if (p.kind === 'fix') {
          payload.fix = {
            body: (draft.body || '').trim(),
            ...(draft.description?.trim() ? { description: draft.description.trim() } : {}),
          };
        } else {
          payload.note = {
            text: (draft.text || '').trim(),
            site: (draft.site || '').trim(),
            shared: Boolean(draft.shared),
          };
        }
      }
      await cmd('proposal.keep', payload);
      setEditingId('');
      pushToast(t('Proposal kept'), undefined, 'ok');
      void refreshProposals().catch(() => undefined);
      if (p.kind === 'note') void refreshMemories().catch(() => undefined);
      else void refreshSkills().catch(() => undefined);
    } catch (err) {
      pushToast(t('Could not keep proposal'), errorText(err), 'bad');
    } finally {
      setBusyId('');
    }
  };

  const drop = async (p: ProposalItem) => {
    setBusyId(p.id);
    try {
      await cmd('proposal.drop', { id: p.id });
      if (editingId === p.id) setEditingId('');
      pushToast(t('Proposal dropped'), undefined, 'info');
      void refreshProposals().catch(() => undefined);
    } catch (err) {
      pushToast(t('Could not drop proposal'), errorText(err), 'bad');
    } finally {
      setBusyId('');
    }
  };

  const later = async (p: ProposalItem) => {
    setBusyId(p.id);
    try {
      await cmd('proposal.later', { ids: [p.id] });
      pushToast(t('Saved for later'), undefined, 'info');
      void refreshProposals().catch(() => undefined);
    } catch (err) {
      pushToast(t('Could not postpone proposal'), errorText(err), 'bad');
    } finally {
      setBusyId('');
    }
  };

  const undo = async (p: ProposalItem) => {
    setBusyId(p.id);
    try {
      await cmd('proposal.undo', { id: p.id });
      pushToast(t('Undone'), undefined, 'info');
      void refreshProposals().catch(() => undefined);
      if (p.kind === 'note') void refreshMemories().catch(() => undefined);
      else void refreshSkills().catch(() => undefined);
    } catch (err) {
      pushToast(t('Could not undo'), errorText(err), 'bad');
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="proposals-stack">
      <div className="proposals-head">
        <div className="filter-pills" role="group" aria-label={t('Filter proposals')}>
          <button
            type="button"
            className={`pill-btn ${filter === 'waiting' ? 'active' : ''}`}
            aria-pressed={filter === 'waiting'}
            onClick={() => setFilter('waiting')}
          >
            {t('Waiting ({count})', { count: waitingCount })}
          </button>
          <button
            type="button"
            className={`pill-btn ${filter === 'all' ? 'active' : ''}`}
            aria-pressed={filter === 'all'}
            onClick={() => setFilter('all')}
          >
            {t('All ({count})', { count: proposals.length })}
          </button>
        </div>
      </div>

      <LoadNote load={load} empty={proposals.length === 0} what={msg('proposals')} />

      {shown.length === 0 && !load.loading && !load.error ? (
        <div className="empty-state">
          <Sparkles size={22} style={{ color: 'var(--ink-3)' }} aria-hidden="true" />
          <strong>{filter === 'waiting' ? t('No waiting proposals') : t('No proposals yet')}</strong>
          <span className="field-hint">
            {t('Teach a task in an agent browser or let agents propose skills, notes and fixes from your chats.')}
          </span>
        </div>
      ) : (
        <div className="proposals-list">
          {shown.map((p) => {
            const busy = busyId === p.id;
            const editing = editingId === p.id;
            const canUndo = p.status === 'kept' && (p.kind === 'note' || p.kind === 'fix');
            return (
              <article key={p.id} className="panel-card proposal-card" data-proposal-id={p.id}>
                <div className="proposal-card-head">
                  <div className="proposal-card-meta">
                    <span className="badge badge-accent">
                      {p.kind === 'skill' ? <BookOpen size={11} aria-hidden="true" /> : p.kind === 'fix' ? <Wrench size={11} aria-hidden="true" /> : <Sparkles size={11} aria-hidden="true" />}
                      <span>{kindLabel(p.kind)}</span>
                    </span>
                    <span className="badge">{agentName(p.agent)}</span>
                    <span className={`badge ${p.status === 'kept' ? 'badge-ok' : ''}`}>{statusLabel(p.status)}</span>
                    {p.later && p.status === 'waiting' && <span className="badge">{t('Later')}</span>}
                  </div>
                  {p.at ? <span className="field-hint tabular">{formatDateShort(p.at)}</span> : null}
                </div>

                {p.why && <p className="field-hint" style={{ margin: 0 }}>{serverText(p.why)}</p>}

                {!editing ? (
                  <div className="proposal-body">
                    {p.kind === 'skill' && p.skill && (
                      <>
                        <strong className="mono">{p.skill.name}</strong>
                        {p.skill.description && <p className="field-hint" style={{ margin: 0 }}>{p.skill.description}</p>}
                        {p.skill.body && <pre className="action-card-code skill-text" tabIndex={0}>{p.skill.body}</pre>}
                      </>
                    )}
                    {p.kind === 'note' && p.note && (
                      <>
                        <p style={{ margin: 0 }}>{p.note.text}</p>
                        <div className="proposal-card-meta">
                          <span className="badge">{p.note.shared ? t('Shared') : agentName(p.agent)}</span>
                          {p.note.site && <span className="badge mono">{p.note.site}</span>}
                        </div>
                      </>
                    )}
                    {p.kind === 'fix' && p.fix && (
                      <>
                        <strong className="mono">{p.fix.name}</strong>
                        {p.fix.failed && (p.fix.failed.step || p.fix.failed.why) && (
                          <p className="field-hint" style={{ margin: 0 }}>
                            {t('Failed at {step}: {why}', {
                              step: p.fix.failed.step || t('a step'),
                              why: p.fix.failed.why || '',
                            })}
                          </p>
                        )}
                        {p.fix.lines && p.fix.lines.length > 0 ? (
                          <pre className="proposal-diff" tabIndex={0}>
                            {p.fix.lines.map((line, i) => (
                              <span key={i} className={`diff-line diff-${line.op === '+' ? 'add' : line.op === '-' ? 'del' : 'ctx'}`}>
                                {line.op} {line.text}
                              </span>
                            ))}
                          </pre>
                        ) : (
                          p.fix.body && <pre className="action-card-code skill-text" tabIndex={0}>{p.fix.body}</pre>
                        )}
                      </>
                    )}

                    {p.steps && p.steps.length > 0 && (
                      <details className="proposal-steps">
                        <summary>{t('Recorded steps ({count})', { count: p.steps.length })}</summary>
                        <ol>
                          {p.steps.map((s, i) => (
                            <li key={i}>{stepLabel(s)}</li>
                          ))}
                        </ol>
                      </details>
                    )}
                  </div>
                ) : (
                  <div className="proposal-edit">
                    {p.kind === 'skill' && (
                      <>
                        <div className="grid-2">
                          <div className="field">
                            <label className="field-label" htmlFor={`prop-name-${p.id}`}>{t('Name')}</label>
                            <input
                              id={`prop-name-${p.id}`}
                              className="input mono"
                              value={draft.name || ''}
                              onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
                            />
                          </div>
                          <div className="field">
                            <label className="field-label" htmlFor={`prop-desc-${p.id}`}>{t('When to use it')}</label>
                            <input
                              id={`prop-desc-${p.id}`}
                              className="input"
                              value={draft.description || ''}
                              onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))}
                            />
                          </div>
                        </div>
                        <div className="field">
                          <label className="field-label" htmlFor={`prop-body-${p.id}`}>{t('Skill instructions (Markdown)')}</label>
                          <textarea
                            id={`prop-body-${p.id}`}
                            className="textarea mono"
                            value={draft.body || ''}
                            onChange={(e) => setDraft((d) => ({ ...d, body: e.target.value }))}
                          />
                        </div>
                      </>
                    )}
                    {p.kind === 'note' && (
                      <>
                        <div className="field">
                          <label className="field-label" htmlFor={`prop-text-${p.id}`}>{t('Memory note')}</label>
                          <textarea
                            id={`prop-text-${p.id}`}
                            className="textarea"
                            value={draft.text || ''}
                            onChange={(e) => setDraft((d) => ({ ...d, text: e.target.value }))}
                          />
                        </div>
                        <div className="grid-2">
                          <div className="field">
                            <label className="field-label" htmlFor={`prop-site-${p.id}`}>{t('Site scope (optional, shown when browsing that host)')}</label>
                            <input
                              id={`prop-site-${p.id}`}
                              className="input mono"
                              value={draft.site || ''}
                              onChange={(e) => setDraft((d) => ({ ...d, site: e.target.value }))}
                            />
                          </div>
                          <label className="check-row" style={{ alignSelf: 'end', paddingBottom: 8 }}>
                            <input
                              type="checkbox"
                              checked={Boolean(draft.shared)}
                              onChange={(e) => setDraft((d) => ({ ...d, shared: e.target.checked }))}
                            />
                            <span>{t('Shared across all your agents')}</span>
                          </label>
                        </div>
                      </>
                    )}
                    {p.kind === 'fix' && (
                      <>
                        <div className="field">
                          <label className="field-label" htmlFor={`prop-fix-desc-${p.id}`}>{t('When to use it')}</label>
                          <input
                            id={`prop-fix-desc-${p.id}`}
                            className="input"
                            value={draft.description || ''}
                            onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))}
                          />
                        </div>
                        <div className="field">
                          <label className="field-label" htmlFor={`prop-fix-body-${p.id}`}>{t('Fixed skill (Markdown)')}</label>
                          <textarea
                            id={`prop-fix-body-${p.id}`}
                            className="textarea mono"
                            value={draft.body || ''}
                            onChange={(e) => setDraft((d) => ({ ...d, body: e.target.value }))}
                          />
                        </div>
                      </>
                    )}
                  </div>
                )}

                <div className="proposal-actions">
                  {p.status === 'waiting' && (
                    <>
                      <button type="button" className="btn btn-sm btn-primary" disabled={busy} onClick={() => void keep(p)}>
                        <Check size={13} aria-hidden="true" />
                        <span>{t('Keep')}</span>
                      </button>
                      {!editing ? (
                        <button type="button" className="btn btn-sm" disabled={busy} onClick={() => startEdit(p)}>
                          <Pencil size={13} aria-hidden="true" />
                          <span>{t('Edit')}</span>
                        </button>
                      ) : (
                        <button type="button" className="btn btn-sm" disabled={busy} onClick={() => setEditingId('')}>
                          {t('Cancel')}
                        </button>
                      )}
                      {!p.later && (
                        <button type="button" className="btn btn-sm" disabled={busy} onClick={() => void later(p)}>
                          <Clock size={13} aria-hidden="true" />
                          <span>{t('Later')}</span>
                        </button>
                      )}
                      <button type="button" className="btn btn-sm" disabled={busy} onClick={() => void drop(p)}>
                        <Trash2 size={13} aria-hidden="true" />
                        <span>{t('Drop')}</span>
                      </button>
                    </>
                  )}
                  {canUndo && (
                    <button type="button" className="btn btn-sm" disabled={busy} onClick={() => void undo(p)}>
                      <RotateCcw size={13} aria-hidden="true" />
                      <span>{t('Undo')}</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};

/** Compact strip rendered under an agent reply when `msg.learned` has notes, fixes, or proposed skills. */
export const LearnedStrip: React.FC<{ items: ProposalItem[] }> = ({ items }) => {
  const { cmd, pushToast, openMemory, refreshProposals, refreshMemories, refreshSkills } = useWeave();
  const [busyId, setBusyId] = useState('');

  const visible = items.filter((p) => !(p.status === 'waiting' && p.later) && p.status !== 'dropped');
  if (visible.length === 0) return null;

  const runAction = async (p: ProposalItem, command: 'proposal.keep' | 'proposal.later' | 'proposal.drop' | 'proposal.undo') => {
    setBusyId(p.id);
    try {
      const args = command === 'proposal.later' ? { ids: [p.id] } : { id: p.id };
      await cmd(command, args);
      void refreshProposals().catch(() => undefined);
      if (p.kind === 'note') void refreshMemories().catch(() => undefined);
      else void refreshSkills().catch(() => undefined);
      if (command === 'proposal.keep') pushToast(t('Proposal kept'), undefined, 'ok');
      else if (command === 'proposal.later') pushToast(t('Saved for later'), undefined, 'info');
      else if (command === 'proposal.drop') pushToast(t('Proposal dropped'), undefined, 'info');
      else pushToast(t('Undone'), undefined, 'info');
    } catch (err) {
      pushToast(t('Action failed'), errorText(err), 'bad');
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="learned-strip" aria-label={t('Learned from this reply')}>
      {visible.map((p) => {
        const busy = busyId === p.id;
        const summary =
          p.kind === 'note'
            ? p.note?.text || ''
            : p.kind === 'fix'
              ? t('Fix for {name}', { name: p.fix?.name || t('skill') })
              : p.skill?.name || t('New skill');
        const label =
          p.status === 'kept'
            ? p.kind === 'note'
              ? t('Remembered')
              : t('Updated skill')
            : p.status === 'undone'
              ? t('Undone')
              : t('Proposed {kind}', { kind: kindLabel(p.kind).toLowerCase() });
        return (
          <div key={p.id} className="learned-row">
            <div className="learned-text">
              <span className="badge">{label}</span>
              <span className="learned-summary">{summary}</span>
            </div>
            <div className="learned-actions">
              {p.status === 'waiting' && (
                <>
                  <button type="button" className="btn btn-sm btn-primary" disabled={busy} onClick={() => void runAction(p, 'proposal.keep')}>
                    {t('Keep')}
                  </button>
                  <button type="button" className="btn btn-sm" disabled={busy} onClick={() => openMemory('proposals')}>
                    {t('Review')}
                  </button>
                  <button type="button" className="btn btn-sm" disabled={busy} onClick={() => void runAction(p, 'proposal.later')}>
                    {t('Later')}
                  </button>
                  <button type="button" className="btn btn-sm" disabled={busy} onClick={() => void runAction(p, 'proposal.drop')}>
                    {t('Drop')}
                  </button>
                </>
              )}
              {p.status === 'kept' && (p.kind === 'note' || p.kind === 'fix') && (
                <button type="button" className="btn btn-sm" disabled={busy} onClick={() => void runAction(p, 'proposal.undo')}>
                  <RotateCcw size={12} aria-hidden="true" />
                  <span>{t('Undo')}</span>
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
