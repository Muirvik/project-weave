import React, { useMemo, useRef, useState } from 'react';
import { BookOpen, Menu, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { errorText, formatDateShort } from '../lib/format';
import { useWeave } from '../state/store';
import type { MemoryItem } from '../types/protocol';
import { LoadNote, TabPanel, Tabs, useConfirm, useLoad } from './ui';
import { msg, t } from '../i18n';
import { MemoryApps } from './MemoryApps';
import { ProposalsPanel } from './ProposalsPanel';
import { SkillLibrary } from './SkillLibrary';

export const MemorySkillsView: React.FC<{ onOpenMenu: () => void }> = ({ onOpenMenu }) => {
  const { memories, skills, proposals, agents, refreshMemories, refreshSkills, cmd, act, pushToast, memoryTab: tab, setMemoryTab: setTab, setSection } = useWeave();
  const waitingProposals = useMemo(() => proposals.filter((p) => p.status === 'waiting').length, [proposals]);

  const [removed, setRemoved] = useState<MemoryItem[]>([]);
  const restore = async (m: MemoryItem) => {
    if (saving) return;
    setSaving(true);
    try {
      const result = await cmd<{ full?: boolean }>('memory.put', {
        text:m.text, agent:m.shared ? undefined : m.agent || undefined, site:m.site || undefined, essential:m.essential,
      });
      setRemoved(prev => prev.filter(item => item.id !== m.id));
      if (result?.full) pushToast(t('Saved, but not as essential'), t('There is no room for more essential notes. Agents still find this one by searching.'), 'info');
      memoryLoad.reload();
    } catch (e) { pushToast(t('Could not save the note'), errorText(e), 'bad'); }
    finally { setSaving(false); }
  };
  const [memText, setMemText] = useState('');
  const [memAgent, setMemAgent] = useState('');
  const [memSite, setMemSite] = useState('');
  const [memEssential, setMemEssential] = useState(false);
  /** The note the form changes, or none for a new one. */
  const [memId, setMemId] = useState<number | null>(null);
  const [memQuery, setMemQuery] = useState('');
  const memForm = useRef<HTMLTextAreaElement>(null);

  const [skName, setSkName] = useState('');
  const [skDesc, setSkDesc] = useState('');
  const [skBody, setSkBody] = useState('');

  const [saving, setSaving] = useState(false);
  const memoryLoad = useLoad(refreshMemories);
  const skillLoad = useLoad(refreshSkills);
  const { confirm, node } = useConfirm();

  const found = useMemo(() => {
    const words = memQuery.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return memories;
    return memories.filter((m) => {
      const text = `${m.text} ${m.site || ''} ${agents.find((a) => a.id === m.agent)?.name || ''}`.toLowerCase();
      return words.every((w) => text.includes(w));
    });
  }, [memories, agents, memQuery]);

  const clearMemory = () => {
    setMemId(null);
    setMemText('');
    setMemSite('');
    setMemEssential(false);
  };

  const editMemory = (m: MemoryItem) => {
    setMemId(m.id);
    setMemText(m.text);
    setMemSite(m.site || '');
    setMemAgent(m.shared ? '' : m.agent || '');
    setMemEssential(Boolean(m.essential));
    memForm.current?.focus();
  };

  const addMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memText.trim() || saving) return;
    setSaving(true);
    try {
      const res = await cmd<{ full?: boolean }>('memory.put', {
        text: memText.trim(),
        id: memId ?? undefined,
        agent: memId === null ? memAgent || undefined : undefined,
        site: memSite.trim(),
        essential: memEssential,
      });
      clearMemory();
      memoryLoad.reload();
      if (res?.full) {
        pushToast(t('Saved, but not as essential'), t('There is no room for more essential notes. Agents still find this one by searching.'), 'info');
      } else {
        pushToast(t('Memory saved'), t('Agents will recall this note.'), 'ok');
      }
    } catch (err) {
      pushToast(t('Could not save the note'), errorText(err), 'bad');
    } finally {
      setSaving(false);
    }
  };

  const addSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!skName.trim() || !skBody.trim() || saving) return;
    setSaving(true);
    try {
      await cmd('skill.put', {
        name: skName.trim().toLowerCase(),
        description: skDesc.trim(),
        body: skBody.trim(),
      });
      setSkName('');
      setSkDesc('');
      setSkBody('');
      skillLoad.reload();
      pushToast(t('Skill saved'), skName.trim(), 'ok');
    } catch (err) {
      pushToast(t('Could not save the skill'), errorText(err), 'bad');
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
            <h1 className="topbar-title">{t('Memory & Skills')}</h1>
            <span className="topbar-sub">{t('Persistent agent notes, site-scoped hints, and reusable Markdown skills')}</span>
          </div>
        </div>
      </header>

      <div className="page-scroll">
        <div className="page-inner">
          <div className="market-tabs-row">
          <Tabs
            name="memory"
            label={t('Memory and skills')}
            className="filter-pills"
            tabClassName="pill-btn"
            value={tab}
            onChange={setTab}
            tabs={[
              { id: 'memory', label: t('Memories ({memories})', { memories: memories.length }) },
              { id: 'apps', label: t('Memory apps') },
              { id: 'skills', label: t('Skills ({skills})', { skills: skills.length }) },
              { id: 'proposals', label: t('Proposals ({count})', { count: waitingProposals }) },
              { id: 'library', label: t('Skill library') },
            ]}
          />
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSection('brains')}>
            {t('ACP Registry & MCP')}
          </button>
          </div>

          <TabPanel name="memory" value={tab} className="tab-panel">
          {tab === 'memory' ? (
            <>
              <form className="panel-card" onSubmit={addMemory}>
                <strong style={{ fontSize: 14 }}>{memId === null ? t('Add a note') : t('Change the note')}</strong>
                <div className="grid-2">
                  <div className="field">
                    <label className="field-label" htmlFor="mem-agent">
                      {t('Scope')}
                    </label>
                    <select
                      id="mem-agent"
                      className="select"
                      value={memAgent}
                      disabled={memId !== null}
                      onChange={(e) => setMemAgent(e.target.value)}
                    >
                      <option value="">{t('Shared across all your agents')}</option>
                      {agents.map((a) => (
                        <option key={a.id} value={a.id}>
                          {t('Only {name}', { name: a.name })}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label className="field-label" htmlFor="mem-site">
                      {t('Site scope (optional, shown when browsing that host)')}
                    </label>
                    <input
                      id="mem-site"
                      className="input mono"
                      value={memSite}
                      onChange={(e) => setMemSite(e.target.value)}
                      placeholder="example.com"
                    />
                  </div>
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="mem-text">
                    {t('Memory note')}
                  </label>
                  <textarea
                    id="mem-text"
                    ref={memForm}
                    className="textarea"
                    style={{ minHeight: 68 }}
                    value={memText}
                    onChange={(e) => setMemText(e.target.value)}
                    placeholder={t('A lasting preference, decision or fact')}
                  />
                </div>
                <label className="check-row">
                  <input type="checkbox" checked={memEssential} onChange={(e) => setMemEssential(e.target.checked)} />
                  <span>{t('Essential: agents always know this. Other notes they look up when needed.')}</span>
                </label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="submit" className="btn btn-primary btn-sm" disabled={saving || !memText.trim()}>
                    <Plus size={14} />
                    <span>{t('Save note')}</span>
                  </button>
                  {memId !== null && (
                    <button type="button" className="btn btn-sm" onClick={clearMemory}>
                      {t('Cancel')}
                    </button>
                  )}
                </div>
              </form>

              <LoadNote load={memoryLoad} empty={memories.length === 0} what={msg('memories')} />
              {memories.length > 5 && (
                <div className="search-wrap">
                  <Search size={14} />
                  <input
                    type="search"
                    className="search-input"
                    aria-label={t('Search notes')}
                    placeholder={t('Search notes')}
                    value={memQuery}
                    onChange={(e) => setMemQuery(e.target.value)}
                  />
                </div>
              )}
              <div aria-live="polite">
                {removed.map(m => <div className="alert-box info" key={m.id}>
                  <span>{t('Note forgotten')} · {m.text.slice(0,60)}</span>
                  <button type="button" disabled={saving} className="btn" onClick={() => void restore(m)}>{t('Undo')}</button>
                </div>)}
              </div>
              <div className="note-list" aria-label={t('Note')}>
                    {found.map((m) => {
                      const ag = agents.find((a) => a.id === m.agent);
                      return (
                        <article key={m.id}>
                          <div>
                            <div className="note-text">{m.text}</div>
                            {m.essential && <span className="badge badge-accent" style={{ marginTop: 4, marginRight: 4 }}>{t('Essential')}</span>}
                            {m.site && <span className="badge mono" style={{ marginTop: 4 }}>{m.site}</span>}
                          </div>
                          <div className="field-hint" aria-label={t('Scope')}>{m.shared || !m.agent ? t('Shared') : ag?.name || m.agent}</div>
                          <div className="field-hint" aria-label={t('Saved')}>
                            {agents.find(a => a.id === m.by)?.name || (m.by?.startsWith('d_') ? t('Added by you') : t('Source unknown'))}
                            {' · '}{new Date(m.at).toDateString() === new Date().toDateString() ? t('Today') : formatDateShort(m.at)}</div>
                          <div>
                            <div style={{ display: 'flex', gap: 4 }}>
                            <button type="button" className="btn-icon" aria-label={t('Edit note')} onClick={() => editMemory(m)}>
                              <Pencil size={14} />
                            </button>
                            <button
                              type="button"
                              className="btn-icon"
                              aria-label={t('Delete note')}
                              onClick={async () => {
                                const yes = await confirm({
                                  title: t('Delete this note?'),
                                  body: m.text.length > 160 ? `${m.text.slice(0, 160)}...` : m.text,
                                  action: t('Delete note'),
                                });
                                if (yes && (await act('memory.delete', { id: m.id }, t('Could not delete the note')))) {
                                  setRemoved(prev => [m,...prev]);
                                  if (memId === m.id) clearMemory();
                                  memoryLoad.reload();
                                }
                              }}
                            >
                              <Trash2 size={14} />
                            </button>
                            </div>
                          </div>
                        </article>
                      );
                    })}
              </div>
              {found.length === 0 && !memoryLoad.loading && !memoryLoad.error && (
                <p className="field-hint">{memories.length === 0 ? t('No saved memories yet.') : t('No note matches your search')}</p>
              )}
            </>
          ) : tab === 'apps' ? (
            <MemoryApps />
          ) : tab === 'proposals' ? (
            <ProposalsPanel />
          ) : tab === 'library' ? (
            <SkillLibrary onAdded={skillLoad.reload} />
          ) : (
            <>
              {waitingProposals > 0 && (
                <div className="alert-box info" role="status">
                  <span>{t('{count} proposals are waiting for your review.', { count: waitingProposals })}</span>
                  <button type="button" className="btn btn-sm" onClick={() => setTab('proposals')}>
                    {t('Open proposals')}
                  </button>
                </div>
              )}
              <form className="panel-card" onSubmit={addSkill}>
                <strong style={{ fontSize: 14 }}>{t('Create or update skill')}</strong>
                <div className="grid-2">
                  <div className="field">
                    <label className="field-label" htmlFor="sk-name">
                      {t('Slug (lowercase, digits, hyphens)')}
                    </label>
                    <input
                      id="sk-name"
                      className="input mono"
                      value={skName}
                      onChange={(e) => setSkName(e.target.value)}
                      pattern="[A-Za-z0-9]+(-[A-Za-z0-9]+)*"
                      title={t('Letters, digits and single hyphens')}
                      placeholder="weekly-report"
                    />
                  </div>
                  <div className="field">
                    <label className="field-label" htmlFor="sk-desc">
                      {t('When to use it')}
                    </label>
                    <input
                      id="sk-desc"
                      className="input"
                      value={skDesc}
                      onChange={(e) => setSkDesc(e.target.value)}
                      placeholder={t('Writing the weekly report')}
                    />
                  </div>
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="sk-body">
                    {t('Skill instructions (Markdown)')}
                  </label>
                  <textarea
                    id="sk-body"
                    className="textarea mono"
                    value={skBody}
                    onChange={(e) => setSkBody(e.target.value)}
                    placeholder={t('# Procedure\n\n1. Check the current state\n2. Report what changed')}
                  />
                </div>
                <div>
                  <button type="submit" className="btn btn-primary btn-sm" disabled={saving || !skName.trim() || !skBody.trim()}>
                    <BookOpen size={14} />
                    <span>{t('Save skill')}</span>
                  </button>
                </div>
              </form>

              <LoadNote load={skillLoad} empty={skills.length === 0} what={msg('skills')} />
              {skills.length === 0 && !skillLoad.loading && !skillLoad.error && (
                <div className="empty-state">
                  <BookOpen size={22} style={{ color: 'var(--ink-3)' }} />
                  <strong>{t('No skills yet')}</strong>
                  <span className="field-hint">
                    {t('A skill is a written procedure that any of your agents can follow when it fits the task.')}
                  </span>
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => setTab('library')}>
                    {t('Open the skill library')}
                  </button>
                </div>
              )}
              <div className="grid-2">
                {skills.map((s) => (
                  <div key={s.name} className="panel-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <strong className="mono">{s.name}</strong>
                      <button
                        type="button"
                        className="btn-icon"
                        aria-label={t('Delete skill {name}', { name: s.name })}
                        onClick={async () => {
                          const yes = await confirm({
                            title: t('Delete {name}?', { name: s.name }),
                            body: t('Your agents can no longer use this skill.'),
                            action: t('Delete skill'),
                          });
                          if (yes && (await act('skill.delete', { name: s.name }, t('Could not delete the skill')))) {
                            skillLoad.reload();
                          }
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                    <p className="field-hint" style={{ margin: 0 }}>
                      {s.description}
                    </p>
                    {s.body && <pre className="action-card-code skill-text" tabIndex={0}>{s.body}</pre>}
                  </div>
                ))}
              </div>
            </>
          )}
          </TabPanel>
        </div>
      </div>
      {node}
    </div>
  );
};
