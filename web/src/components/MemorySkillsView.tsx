import React, { useState } from 'react';
import { BookOpen, Menu, Plus, Trash2 } from 'lucide-react';
import { errorText, formatDateShort } from '../lib/format';
import { useWeave } from '../state/store';
import { LoadNote, TabPanel, Tabs, useConfirm, useLoad } from './ui';
import { msg, t } from '../i18n';
import { SkillLibrary } from './SkillLibrary';

export const MemorySkillsView: React.FC<{ onOpenMenu: () => void }> = ({ onOpenMenu }) => {
  const { memories, skills, agents, refreshMemories, refreshSkills, cmd, act, pushToast } = useWeave();
  const [tab, setTab] = useState<'memory' | 'skills' | 'library'>('memory');

  const [memText, setMemText] = useState('');
  const [memAgent, setMemAgent] = useState('');
  const [memSite, setMemSite] = useState('');

  const [skName, setSkName] = useState('');
  const [skDesc, setSkDesc] = useState('');
  const [skBody, setSkBody] = useState('');

  const [saving, setSaving] = useState(false);
  const memoryLoad = useLoad(refreshMemories);
  const skillLoad = useLoad(refreshSkills);
  const { confirm, node } = useConfirm();

  const addMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memText.trim() || saving) return;
    setSaving(true);
    try {
      await cmd('memory.put', {
        text: memText.trim(),
        agent: memAgent || undefined,
        site: memSite.trim() || undefined,
      });
      setMemText('');
      setMemSite('');
      memoryLoad.reload();
      pushToast(t('Memory saved'), t('Agents will recall this note.'), 'ok');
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
          <Tabs
            name="memory"
            label={t('Memory and skills')}
            className="filter-pills"
            tabClassName="pill-btn"
            value={tab}
            onChange={setTab}
            tabs={[
              { id: 'memory', label: t('Memories ({memories})', { memories: memories.length }) },
              { id: 'skills', label: t('Skills ({skills})', { skills: skills.length }) },
              { id: 'library', label: t('Skill library') },
            ]}
          />

          <TabPanel name="memory" value={tab} className="tab-panel">
          {tab === 'memory' ? (
            <>
              <form className="panel-card" onSubmit={addMemory}>
                <strong style={{ fontSize: 14 }}>{t('Add a note')}</strong>
                <div className="grid-2">
                  <div className="field">
                    <label className="field-label" htmlFor="mem-agent">
                      {t('Scope')}
                    </label>
                    <select
                      id="mem-agent"
                      className="select"
                      value={memAgent}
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
                    className="textarea"
                    style={{ minHeight: 68 }}
                    value={memText}
                    onChange={(e) => setMemText(e.target.value)}
                    placeholder={t('A lasting preference, decision or fact')}
                  />
                </div>
                <div>
                  <button type="submit" className="btn btn-primary btn-sm" disabled={saving || !memText.trim()}>
                    <Plus size={14} />
                    <span>{t('Save note')}</span>
                  </button>
                </div>
              </form>

              <LoadNote load={memoryLoad} empty={memories.length === 0} what={msg('memories')} />
              <div className="data-table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>{t('Note')}</th>
                      <th>{t('Scope')}</th>
                      <th>{t('Saved')}</th>
                      <th>
                        <span className="sr-only">{t('Actions')}</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {memories.map((m) => {
                      const ag = agents.find((a) => a.id === m.agent);
                      return (
                        <tr key={m.id}>
                          <td>
                            <div>{m.text}</div>
                            {m.site && <span className="badge mono" style={{ marginTop: 4 }}>{m.site}</span>}
                          </td>
                          <td>{m.shared || !m.agent ? t('Shared') : ag?.name || m.agent}</td>
                          <td className="tabular">{formatDateShort(m.at)}</td>
                          <td>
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
                                  memoryLoad.reload();
                                }
                              }}
                            >
                              <Trash2 size={14} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                    {memories.length === 0 && !memoryLoad.loading && !memoryLoad.error && (
                      <tr>
                        <td colSpan={4} style={{ textAlign: 'center', color: 'var(--ink-3)', padding: 24 }}>
                          {t('No saved memories yet.')}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </>
          ) : tab === 'library' ? (
            <SkillLibrary onAdded={skillLoad.reload} />
          ) : (
            <>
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
