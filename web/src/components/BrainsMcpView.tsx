import React, { useEffect, useState } from 'react';
import { Cpu, Download, Menu, Plug, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useWeave } from '../state/store';
import type { RegistryAgent } from '../types/protocol';

export const BrainsMcpView: React.FC<{ onOpenMenu: () => void }> = ({ onOpenMenu }) => {
  const { programs, mcpServers, isOwner, refreshBrains, refreshMcp, cmd, pushToast, demoMode } = useWeave();
  const [tab, setTab] = useState<'brains' | 'mcp'>('brains');
  const [registry, setRegistry] = useState<RegistryAgent[]>([]);
  const [loadingReg, setLoadingReg] = useState(false);
  const [installingId, setInstallingId] = useState('');

  const [mcpName, setMcpName] = useState('');
  const [mcpUrl, setMcpUrl] = useState('');
  const [mcpCmd, setMcpCmd] = useState('');

  useEffect(() => {
    refreshBrains().catch(() => {});
    refreshMcp().catch(() => {});
  }, [refreshBrains, refreshMcp]);

  const loadRegistry = async () => {
    if (demoMode) {
      setRegistry([
        { id: 'antigravity-acp', name: 'Google Antigravity', version: '1.6.2', description: 'Google AI Pro & Ultra ACP harness', how: 'binary', installed: '1.6.2' },
        { id: 'claude-acp', name: 'Claude Agent', version: '0.12.0', description: 'Claude Code over ACP', how: 'npx' },
        { id: 'opencode', name: 'OpenCode', version: '2.6.7', description: 'Open-source coding agent for local OpenAI-compatible servers', how: 'binary', installed: '2.6.7' },
      ]);
      return;
    }
    setLoadingReg(true);
    try {
      const res = await cmd<{ agents?: RegistryAgent[] }>('acp.registry', { again: true });
      setRegistry(res?.agents || []);
    } catch (err) {
      pushToast('Registry error', err instanceof Error ? err.message : 'Failed', 'bad');
    } finally {
      setLoadingReg(false);
    }
  };

  const installBrain = async (id: string) => {
    setInstallingId(id);
    try {
      await cmd('acp.install', { id });
      await refreshBrains();
      pushToast('Brain installed', id, 'ok');
    } catch (err) {
      pushToast('Install failed', err instanceof Error ? err.message : 'Failed', 'bad');
    } finally {
      setInstallingId('');
    }
  };

  const addMcp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mcpName.trim()) return;
    try {
      const payload: Record<string, unknown> = { name: mcpName.trim().toLowerCase() };
      if (mcpUrl.trim()) {
        payload.url = mcpUrl.trim();
      } else if (mcpCmd.trim()) {
        const parts = mcpCmd.trim().split(/\s+/);
        payload.command = parts[0];
        payload.args = parts.slice(1);
      }
      await cmd('mcp.put', payload);
      setMcpName('');
      setMcpUrl('');
      setMcpCmd('');
      await refreshMcp();
      pushToast('MCP server saved', String(payload.name), 'ok');
    } catch (err) {
      pushToast('MCP error', err instanceof Error ? err.message : 'Failed', 'bad');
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
            <h1 className="topbar-title">Brains & MCP</h1>
            <span className="topbar-sub">ACP agent programs (Google Antigravity, Claude, Codex, OpenCode) and MCP tool servers</span>
          </div>
        </div>
      </header>

      <div className="page-scroll">
        <div className="page-inner">
          <div className="filter-pills" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'brains'}
              className={`pill-btn ${tab === 'brains' ? 'active' : ''}`}
              onClick={() => setTab('brains')}
            >
              ACP Brains ({programs.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'mcp'}
              className={`pill-btn ${tab === 'mcp' ? 'active' : ''}`}
              onClick={() => setTab('mcp')}
            >
              MCP Servers ({mcpServers.length})
            </button>
          </div>

          {tab === 'brains' ? (
            <>
              <div className="panel-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                  <strong style={{ fontSize: 14 }}>Installed agent programs</strong>
                  {isOwner && (
                    <button type="button" className="btn btn-sm" onClick={loadRegistry} disabled={loadingReg}>
                      <RefreshCw size={13} />
                      <span>{loadingReg ? 'Loading registry...' : 'Browse ACP Registry'}</span>
                    </button>
                  )}
                </div>

                {programs.length === 0 ? (
                  <div className="empty-state">
                    <Cpu size={22} style={{ color: 'var(--ink-3)' }} />
                    <strong>No ACP brains installed yet</strong>
                    <span className="field-hint">
                      Owners can install antigravity-acp, claude-acp, codex, or opencode straight from the ACP Registry.
                    </span>
                  </div>
                ) : (
                  <div className="grid-2">
                    {programs.map((p) => (
                      <div key={p.name} className="panel-card" style={{ background: 'var(--surface-raised)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                          <div>
                            <strong>{p.title || p.name}</strong>
                            <div className="field-hint mono">
                              {p.name} {p.version ? `v${p.version}` : ''}
                            </div>
                          </div>
                          {p.login?.signed_in ? (
                            <span className="badge badge-ok">{p.login.who || 'Signed in'}</span>
                          ) : (
                            <span className="badge">Ready</span>
                          )}
                        </div>
                        {p.share && (
                          <div className="field-hint tabular">
                            Shared budget: {p.share.tokens.toLocaleString()} tokens / {p.share.per}
                          </div>
                        )}
                        {isOwner && (
                          <div style={{ display: 'flex', gap: 8 }}>
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={async () => {
                                if (!window.confirm(`Remove brain "${p.name}"?`)) return;
                                await cmd('acp.remove', { name: p.name }).catch(() => {});
                                refreshBrains().catch(() => {});
                              }}
                            >
                              <Trash2 size={13} />
                              <span>Remove</span>
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {registry.length > 0 && (
                <div className="panel-card">
                  <strong style={{ fontSize: 14 }}>ACP Registry catalog</strong>
                  <div className="grid-2">
                    {registry.map((r) => (
                      <div key={r.id} className="panel-card" style={{ background: 'var(--surface-raised)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                          <div>
                            <strong>{r.name}</strong>
                            <div className="field-hint mono">
                              {r.id} v{r.version}
                            </div>
                          </div>
                          {r.installed ? (
                            <span className="badge badge-ok">Installed</span>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              disabled={!r.how || installingId === r.id}
                              onClick={() => installBrain(r.id)}
                            >
                              <Download size={13} />
                              <span>{installingId === r.id ? 'Installing...' : 'Install'}</span>
                            </button>
                          )}
                        </div>
                        {r.description && <p className="field-hint" style={{ margin: 0 }}>{r.description}</p>}
                        {!r.how && r.needs && (
                          <span className="badge badge-warn">Needs {r.needs} on host</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
              <form className="panel-card" onSubmit={addMcp}>
                <strong style={{ fontSize: 14 }}>Connect MCP server</strong>
                <div className="grid-3">
                  <div className="field">
                    <label className="field-label" htmlFor="mcp-name">
                      Server name
                    </label>
                    <input
                      id="mcp-name"
                      className="input mono"
                      required
                      value={mcpName}
                      onChange={(e) => setMcpName(e.target.value)}
                      placeholder="mnemosyne"
                    />
                  </div>
                  <div className="field">
                    <label className="field-label" htmlFor="mcp-url">
                      HTTP URL (Streamable HTTP)
                    </label>
                    <input
                      id="mcp-url"
                      className="input mono"
                      value={mcpUrl}
                      onChange={(e) => setMcpUrl(e.target.value)}
                      placeholder="http://127.0.0.1:8765/mcp"
                    />
                  </div>
                  <div className="field">
                    <label className="field-label" htmlFor="mcp-cmd">
                      Or stdio command
                    </label>
                    <input
                      id="mcp-cmd"
                      className="input mono"
                      value={mcpCmd}
                      onChange={(e) => setMcpCmd(e.target.value)}
                      placeholder="npx -y @modelcontextprotocol/server-github"
                    />
                  </div>
                </div>
                <div>
                  <button
                    type="submit"
                    className="btn btn-primary btn-sm"
                    disabled={!mcpName.trim() || (!mcpUrl.trim() && !mcpCmd.trim())}
                  >
                    <Plus size={14} />
                    <span>Add MCP server</span>
                  </button>
                </div>
              </form>

              <div className="data-table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Server</th>
                      <th>Endpoint / Command</th>
                      <th>Status</th>
                      <th>Tools</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mcpServers.map((s) => (
                      <tr key={s.name}>
                        <td className="mono">
                          <strong>{s.name}</strong>
                        </td>
                        <td className="mono" style={{ fontSize: 12 }}>
                          {s.url || [s.command, ...(s.args || [])].filter(Boolean).join(' ')}
                        </td>
                        <td>
                          <span
                            className={`badge ${
                              s.status === 'connected'
                                ? 'badge-ok'
                                : s.status === 'failing'
                                  ? 'badge-bad'
                                  : ''
                            }`}
                          >
                            {s.status || 'untested'}
                          </span>
                        </td>
                        <td className="tabular">{s.tools?.length ?? 0}</td>
                        <td>
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={async () => {
                                try {
                                  const res = await cmd<{ tools?: string[] }>('mcp.test', { name: s.name });
                                  await refreshMcp();
                                  pushToast('MCP test passed', `${res?.tools?.length || 0} tools found`, 'ok');
                                } catch (err) {
                                  pushToast('MCP test failed', err instanceof Error ? err.message : 'Failed', 'bad');
                                }
                              }}
                            >
                              <Plug size={12} />
                              <span>Test</span>
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              aria-label={`Delete ${s.name}`}
                              onClick={async () => {
                                if (!window.confirm(`Remove MCP server "${s.name}"?`)) return;
                                await cmd('mcp.delete', { name: s.name }).catch(() => {});
                                refreshMcp().catch(() => {});
                              }}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {mcpServers.length === 0 && (
                      <tr>
                        <td colSpan={5} style={{ textAlign: 'center', color: 'var(--ink-3)', padding: 24 }}>
                          No MCP servers connected yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
