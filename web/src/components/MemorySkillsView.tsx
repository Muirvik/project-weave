import React, { useEffect, useState } from 'react';
import { BookOpen, Menu, Plus, Trash2 } from 'lucide-react';
import { formatDateShort } from '../lib/format';
import { useWeave } from '../state/store';

export const MemorySkillsView: React.FC<{ onOpenMenu: () => void }> = ({ onOpenMenu }) => {
  const { memories, skills, agents, refreshMemories, refreshSkills, cmd, pushToast } = useWeave();
  const [tab, setTab] = useState<'memory' | 'skills'>('memory');

  const [memText, setMemText] = useState('');
  const [memAgent, setMemAgent] = useState('');
  const [memSite, setMemSite] = useState('');

  const [skName, setSkName] = useState('');
  const [skDesc, setSkDesc] = useState('');
  const [skBody, setSkBody] = useState('');

  useEffect(() => {
    refreshMemories().catch(() => {});
    refreshSkills().catch(() => {});
  }, [refreshMemories, refreshSkills]);

  const addMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memText.trim()) return;
    try {
      await cmd('memory.put', {
        text: memText.trim(),
        agent: memAgent || undefined,
        site: memSite.trim() || undefined,
      });
      setMemText('');
      setMemSite('');
      await refreshMemories();
      pushToast('Memory saved', 'Agents will recall this note.', 'ok');
    } catch (err) {
      pushToast('Error', err instanceof Error ? err.message : 'Failed', 'bad');
    }
  };

  const addSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!skName.trim() || !skBody.trim()) return;
    try {
      await cmd('skill.put', {
        name: skName.trim().toLowerCase(),
        description: skDesc.trim(),
        body: skBody.trim(),
      });
      setSkName('');
      setSkDesc('');
      setSkBody('');
      await refreshSkills();
      pushToast('Skill saved', skName.trim(), 'ok');
    } catch (err) {
      pushToast('Error', err instanceof Error ? err.message : 'Failed', 'bad');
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
            <h1 className="topbar-title">Memory & Skills</h1>
            <span className="topbar-sub">Persistent agent notes, site-scoped hints, and reusable Markdown skills</span>
          </div>
        </div>
      </header>

      <div className="page-scroll">
        <div className="page-inner">
          <div className="filter-pills" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'memory'}
              className={`pill-btn ${tab === 'memory' ? 'active' : ''}`}
              onClick={() => setTab('memory')}
            >
              Memories ({memories.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'skills'}
              className={`pill-btn ${tab === 'skills' ? 'active' : ''}`}
              onClick={() => setTab('skills')}
            >
              Skills ({skills.length})
            </button>
          </div>

          {tab === 'memory' ? (
            <>
              <form className="panel-card" onSubmit={addMemory}>
                <strong style={{ fontSize: 14 }}>Add a note</strong>
                <div className="grid-2">
                  <div className="field">
                    <label className="field-label" htmlFor="mem-agent">
                      Scope
                    </label>
                    <select
                      id="mem-agent"
                      className="select"
                      value={memAgent}
                      onChange={(e) => setMemAgent(e.target.value)}
                    >
                      <option value="">Shared across all your agents</option>
                      {agents.map((a) => (
                        <option key={a.id} value={a.id}>
                          Only {a.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label className="field-label" htmlFor="mem-site">
                      Site scope (optional, shown when browsing that host)
                    </label>
                    <input
                      id="mem-site"
                      className="input mono"
                      value={memSite}
                      onChange={(e) => setMemSite(e.target.value)}
                      placeholder="discord.com"
                    />
                  </div>
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="mem-text">
                    Memory note
                  </label>
                  <textarea
                    id="mem-text"
                    className="textarea"
                    style={{ minHeight: 68 }}
                    value={memText}
                    onChange={(e) => setMemText(e.target.value)}
                    placeholder="Durable preference, workflow decision, or site login quirk..."
                  />
                </div>
                <div>
                  <button type="submit" className="btn btn-primary btn-sm" disabled={!memText.trim()}>
                    <Plus size={14} />
                    <span>Save note</span>
                  </button>
                </div>
              </form>

              <div className="data-table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Note</th>
                      <th>Scope</th>
                      <th>Saved</th>
                      <th></th>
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
                          <td>{m.shared || !m.agent ? 'Shared' : ag?.name || m.agent}</td>
                          <td className="tabular">{formatDateShort(m.at)}</td>
                          <td>
                            <button
                              type="button"
                              className="btn-icon"
                              aria-label="Delete note"
                              onClick={async () => {
                                await cmd('memory.delete', { id: m.id }).catch(() => {});
                                refreshMemories().catch(() => {});
                              }}
                            >
                              <Trash2 size={14} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                    {memories.length === 0 && (
                      <tr>
                        <td colSpan={4} style={{ textAlign: 'center', color: 'var(--ink-3)', padding: 24 }}>
                          No saved memories yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <>
              <form className="panel-card" onSubmit={addSkill}>
                <strong style={{ fontSize: 14 }}>Create or update skill</strong>
                <div className="grid-2">
                  <div className="field">
                    <label className="field-label" htmlFor="sk-name">
                      Slug (lowercase, digits, hyphens)
                    </label>
                    <input
                      id="sk-name"
                      className="input mono"
                      value={skName}
                      onChange={(e) => setSkName(e.target.value)}
                      placeholder="homelab-audit"
                    />
                  </div>
                  <div className="field">
                    <label className="field-label" htmlFor="sk-desc">
                      When to use it
                    </label>
                    <input
                      id="sk-desc"
                      className="input"
                      value={skDesc}
                      onChange={(e) => setSkDesc(e.target.value)}
                      placeholder="Read-only Docker and disk audit"
                    />
                  </div>
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="sk-body">
                    Skill instructions (Markdown)
                  </label>
                  <textarea
                    id="sk-body"
                    className="textarea mono"
                    value={skBody}
                    onChange={(e) => setSkBody(e.target.value)}
                    placeholder="# Procedure\n\n1. Check live status..."
                  />
                </div>
                <div>
                  <button type="submit" className="btn btn-primary btn-sm" disabled={!skName.trim() || !skBody.trim()}>
                    <BookOpen size={14} />
                    <span>Save skill</span>
                  </button>
                </div>
              </form>

              <div className="grid-2">
                {skills.map((s) => (
                  <div key={s.name} className="panel-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <strong className="mono">{s.name}</strong>
                      <button
                        type="button"
                        className="btn-icon"
                        aria-label={`Delete skill ${s.name}`}
                        onClick={async () => {
                          if (!window.confirm(`Delete skill "${s.name}"?`)) return;
                          await cmd('skill.delete', { name: s.name }).catch(() => {});
                          refreshSkills().catch(() => {});
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                    <p className="field-hint" style={{ margin: 0 }}>
                      {s.description}
                    </p>
                    {s.body && <pre className="action-card-code">{s.body}</pre>}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
