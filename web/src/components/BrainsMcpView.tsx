import React, { useState } from 'react';
import { Cpu, Download, KeyRound, Menu, Plug, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { parseSettings, splitArgs } from '../lib/args';
import { errorText, formatNumber } from '../lib/format';
import { startMcpSignIn } from '../lib/mcpSignIn';
import { useWeave } from '../state/store';
import type { RegistryAgent } from '../types/protocol';
import { BrainLogin, loginBadge } from './BrainLogin';
import { LoadNote, TabPanel, Tabs, useConfirm, useLoad } from './ui';
import { msg, serverText, t } from '../i18n';
import { word } from '../i18n/words';

const MCP_NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const MCP_STATUS: Record<string, { label: string; badge: string }> = {
  connected: { label: msg('Connected'), badge: 'badge-ok' },
  failing: { label: msg('Failing'), badge: 'badge-bad' },
  sign_in: { label: msg('Sign-in needed'), badge: 'badge-warn' },
  untested: { label: msg('Not tested'), badge: '' },
};

export const BrainsMcpView: React.FC<{ onOpenMenu: () => void }> = ({ onOpenMenu }) => {
  const { programs, mcpServers, isOwner, refreshBrains, refreshMcp, cmd, act, pushToast, demoMode } = useWeave();
  const [tab, setTab] = useState<'brains' | 'mcp'>('brains');
  const [registry, setRegistry] = useState<RegistryAgent[]>([]);
  const [loadingReg, setLoadingReg] = useState(false);
  const [installingId, setInstallingId] = useState('');

  const [mcpName, setMcpName] = useState('');
  const [mcpUrl, setMcpUrl] = useState('');
  const [mcpCmd, setMcpCmd] = useState('');

  const [mcpSettings, setMcpSettings] = useState('');
  const [mcpError, setMcpError] = useState('');
  const [mcpBusy, setMcpBusy] = useState('');
  const brainLoad = useLoad(refreshBrains);
  const mcpLoad = useLoad(refreshMcp);
  const { confirm, node } = useConfirm();

  const loadRegistry = async () => {
    if (demoMode) {
      setRegistry([
        { id: 'antigravity-acp', name: 'Google Antigravity', version: '1.6.2', description: t('Google models over ACP'), how: 'binary', installed: '1.6.2' },
        { id: 'claude-acp', name: 'Claude Agent', version: '0.12.0', description: t('Claude Code over ACP'), how: 'npx' },
        { id: 'opencode', name: 'OpenCode', version: '2.6.7', description: t('Open-source coding agent, also for local models'), how: 'binary', installed: '2.6.7' },
        { id: 'qwen-token-plan', name: 'Qwen Token Plan', version: '0.32.0', description: t('Qwen Token Plan as a separate brain'), how: 'npx', installed: '0.32.0' },
      ]);
      return;
    }
    setLoadingReg(true);
    try {
      const res = await cmd<{ agents?: RegistryAgent[] }>('acp.registry', { again: true });
      setRegistry(res?.agents || []);
    } catch (err) {
      pushToast(t('Registry error'), errorText(err), 'bad');
    } finally {
      setLoadingReg(false);
    }
  };

  const installBrain = async (id: string) => {
    setInstallingId(id);
    try {
      await cmd('acp.install', { id });
      brainLoad.reload();
      pushToast(t('Brain installed'), t('Sign in to {name} next.', { name: id }), 'ok');
    } catch (err) {
      pushToast(t('Install failed'), errorText(err), 'bad');
    } finally {
      setInstallingId('');
    }
  };

  const addMcp = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = mcpName.trim().toLowerCase();
    setMcpError('');
    if (!MCP_NAME.test(name) || name === 'loom') {
      setMcpError(t('Use lowercase letters, digits and hyphens for the name. "loom" is taken.'));
      return;
    }
    if (Boolean(mcpUrl.trim()) === Boolean(mcpCmd.trim())) {
      setMcpError(t('Fill in either a URL or a command, not both.'));
      return;
    }
    setMcpBusy(name);
    try {
      const payload: Record<string, unknown> = { name };
      if (mcpUrl.trim()) {
        payload.url = mcpUrl.trim();
        const headers = parseSettings(mcpSettings, ':');
        if (Object.keys(headers).length) payload.headers = headers;
      } else {
        const [command, ...args] = splitArgs(mcpCmd.trim());
        payload.command = command;
        payload.args = args;
        const env = parseSettings(mcpSettings, '=');
        if (Object.keys(env).length) payload.env = env;
      }
      await cmd('mcp.put', payload);
      setMcpName('');
      setMcpUrl('');
      setMcpCmd('');
      setMcpSettings('');
      mcpLoad.reload();
      pushToast(t('MCP server saved'), name, 'ok');
    } catch (err) {
      setMcpError(errorText(err, t('Could not save the MCP server.')));
    } finally {
      setMcpBusy('');
    }
  };

  const signInMcp = async (name: string) => {
    setMcpBusy(name);
    try {
      await startMcpSignIn(cmd, name);
    } catch (err) {
      pushToast(t('Could not start signing in'), errorText(err), 'bad');
      setMcpBusy('');
    }
  };

  const testMcp = async (name: string) => {
    setMcpBusy(name);
    try {
      const res = await cmd<{ tools?: string[] }>('mcp.test', { name });
      pushToast(t('MCP test passed'), t('{tools} tools found', { tools: res?.tools?.length || 0 }), 'ok');
    } catch (err) {
      pushToast(t('MCP test failed'), errorText(err), 'bad');
    } finally {
      setMcpBusy('');
      mcpLoad.reload();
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
            <h1 className="topbar-title">{t('Brains & MCP')}</h1>
            <span className="topbar-sub">{t('The programs that think for your agents, and the tool servers they can use')}</span>
          </div>
        </div>
      </header>

      <div className="page-scroll">
        <div className="page-inner">
          <Tabs
            name="brains"
            label={t('Brains and MCP servers')}
            className="filter-pills"
            tabClassName="pill-btn"
            value={tab}
            onChange={setTab}
            tabs={[
              { id: 'brains', label: t('ACP Brains ({programs})', { programs: programs.length }) },
              { id: 'mcp', label: t('MCP Servers ({mcpServers})', { mcpServers: mcpServers.length }) },
            ]}
          />

          <TabPanel name="brains" value={tab} className="tab-panel">
          {tab === 'brains' ? (
            <>
              <div className="panel-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: 14 }}>{t('Installed agent programs')}</strong>
                  {isOwner && (
                    <button type="button" className="btn btn-sm" onClick={loadRegistry} disabled={loadingReg}>
                      <RefreshCw size={13} />
                      <span>{loadingReg ? t('Loading registry...') : t('Browse ACP Registry')}</span>
                    </button>
                  )}
                </div>

                <LoadNote load={brainLoad} empty={programs.length === 0} what={msg('brains')} />
                {programs.length === 0 ? (brainLoad.loading || brainLoad.error ? null : (
                  <div className="empty-state">
                    <Cpu size={22} style={{ color: 'var(--ink-3)' }} />
                    <strong>{t('No ACP brains installed yet')}</strong>
                    <span className="field-hint">
                      {t('The owner can install one from the ACP Registry.')}
                    </span>
                  </div>
                )) : (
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
                          <span className={`badge ${loginBadge(p.login).badge}`}>{loginBadge(p.login).label}</span>
                        </div>
                        {p.share && (
                          <div className="field-hint tabular">
                            {t('Shared budget: {tokens} tokens / {per}', {
                              tokens: formatNumber(p.share.tokens),
                              per: word(p.share.per),
                            })}
                          </div>
                        )}
                        {isOwner && <BrainLogin program={p} />}
                        {isOwner && (
                          <div style={{ display: 'flex', gap: 8 }}>
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={async () => {
                                const yes = await confirm({
                                  title: t('Remove {name}?', { name: p.title || p.name }),
                                  body: t('Agents that use this brain cannot answer until you give them another one.'),
                                  action: t('Remove brain'),
                                });
                                if (yes && (await act('acp.remove', { name: p.name }, t('Could not remove the brain')))) {
                                  brainLoad.reload();
                                }
                              }}
                            >
                              <Trash2 size={13} />
                              <span>{t('Remove')}</span>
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
                  <strong style={{ fontSize: 14 }}>{t('ACP Registry catalog')}</strong>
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
                          {r.installed === r.version ? (
                            <span className="badge badge-ok">{t('Installed')}</span>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              disabled={!r.how || Boolean(installingId)}
                              onClick={() => installBrain(r.id)}
                            >
                              <Download size={13} />
                              <span>{installingId === r.id ? t('Installing...') : r.installed ? t('Update from v{installed}', { installed: r.installed }) : t('Install')}</span>
                            </button>
                          )}
                        </div>
                        {r.description && <p className="field-hint" style={{ margin: 0 }}>{r.description}</p>}
                        {!r.how && r.needs && (
                          <span className="badge badge-warn">{t('Needs {program} on host', { program: r.needs })}</span>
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
                <strong style={{ fontSize: 14 }}>{t('Connect MCP server')}</strong>
                <div className="grid-3">
                  <div className="field">
                    <label className="field-label" htmlFor="mcp-name">
                      {t('Server name')}
                    </label>
                    <input
                      id="mcp-name"
                      className="input mono"
                      required
                      value={mcpName}
                      onChange={(e) => setMcpName(e.target.value)}
                      placeholder="my-tools"
                    />
                  </div>
                  <div className="field">
                    <label className="field-label" htmlFor="mcp-url">
                      {t('HTTP URL (Streamable HTTP)')}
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
                      {t('Or stdio command')}
                    </label>
                    <input
                      id="mcp-cmd"
                      className="input mono"
                      value={mcpCmd}
                      onChange={(e) => setMcpCmd(e.target.value)}
                      placeholder="npx -y my-mcp-server"
                    />
                  </div>
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="mcp-settings">
                    {mcpUrl.trim() ? t('Headers, one per line (optional)') : t('Environment, one per line (optional)')}
                  </label>
                  <textarea
                    id="mcp-settings"
                    className="textarea mono"
                    style={{ minHeight: 60 }}
                    autoComplete="off"
                    spellCheck={false}
                    value={mcpSettings}
                    onChange={(e) => setMcpSettings(e.target.value)}
                    placeholder={mcpUrl.trim() ? 'Authorization: Bearer {secret:MY_TOKEN}' : 'API_KEY={secret:MY_TOKEN}'}
                  />
                  <span className="field-hint">
                    {t('Write {secret:NAME} to use a sealed secret instead of pasting the value here.')}
                  </span>
                </div>
                {mcpError && (
                  <div className="alert-box" role="alert">
                    {mcpError}
                  </div>
                )}
                <div>
                  <button
                    type="submit"
                    className="btn btn-primary btn-sm"
                    disabled={Boolean(mcpBusy) || !mcpName.trim() || (!mcpUrl.trim() && !mcpCmd.trim())}
                  >
                    <Plus size={14} />
                    <span>{t('Add MCP server')}</span>
                  </button>
                </div>
              </form>

              <LoadNote load={mcpLoad} empty={mcpServers.length === 0} what={msg('MCP servers')} />
              <div className="data-table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>{t('Server')}</th>
                      <th>{t('Endpoint / Command')}</th>
                      <th>{t('Status')}</th>
                      <th>{t('Tools')}</th>
                      <th>{t('Actions')}</th>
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
                          <span className={`badge ${MCP_STATUS[s.status || 'untested']?.badge ?? ''}`}>
                            {t(MCP_STATUS[s.status || 'untested']?.label ?? s.status ?? '')}
                          </span>
                          {s.why && <div className="field-error">{serverText(s.why)}</div>}
                        </td>
                        <td className="tabular">{s.tools?.length ?? 0}</td>
                        <td>
                          <div style={{ display: 'flex', gap: 6 }}>
                            {s.status === 'sign_in' && !demoMode && (
                              <button
                                type="button"
                                className="btn btn-sm btn-primary"
                                disabled={mcpBusy === s.name}
                                onClick={() => signInMcp(s.name)}
                              >
                                <KeyRound size={12} />
                                <span>{t('Sign in')}</span>
                              </button>
                            )}
                            <button
                              type="button"
                              className="btn btn-sm"
                              disabled={mcpBusy === s.name}
                              onClick={() => testMcp(s.name)}
                            >
                              <Plug size={12} />
                              <span>{t('Test')}</span>
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              aria-label={t('Delete {name}', { name: s.name })}
                              onClick={async () => {
                                const yes = await confirm({
                                  title: t('Remove {name}?', { name: s.name }),
                                  body: t('Agents that use the tools of this server lose them.'),
                                  action: t('Remove server'),
                                });
                                if (yes && (await act('mcp.delete', { name: s.name }, t('Could not remove the server')))) {
                                  mcpLoad.reload();
                                }
                              }}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {mcpServers.length === 0 && !mcpLoad.loading && !mcpLoad.error && (
                      <tr>
                        <td colSpan={5} style={{ textAlign: 'center', color: 'var(--ink-3)', padding: 24 }}>
                          {t('No MCP servers connected yet.')}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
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
