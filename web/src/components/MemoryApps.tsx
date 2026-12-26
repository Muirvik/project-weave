import React, { useState } from 'react';
import { ExternalLink, KeyRound, Plug, Plus, Trash2 } from 'lucide-react';
import { errorText } from '../lib/format';
import { startMcpSignIn } from '../lib/mcpSignIn';
import { MEMORY_APPS, type MemoryApp } from '../lib/memoryApps';
import { useWeave } from '../state/store';
import { LoadNote, useConfirm, useLoad } from './ui';
import { msg, serverText, t } from '../i18n';

/** Memory programs an agent can use beside its own notes. Each one is an MCP server. */
export const MemoryApps: React.FC = () => {
  const { mcpServers, refreshMcp, openSettings, cmd, act, pushToast, demoMode } = useWeave();
  const [busy, setBusy] = useState('');
  const load = useLoad(refreshMcp);
  const { confirm, node } = useConfirm();

  const test = async (app: MemoryApp) => {
    setBusy(app.name);
    try {
      const res = await cmd<{ tools?: string[] }>('mcp.test', { name: app.name });
      pushToast(t('{name} works', { name: app.title }), t('{tools} tools found', { tools: res?.tools?.length || 0 }), 'ok');
    } catch (err) {
      // A hosted one that wants a sign-in first shows its button, that is no failure.
      if (!app.url) pushToast(t('MCP test failed'), errorText(err), 'bad');
    } finally {
      setBusy('');
      load.reload();
    }
  };

  const add = async (app: MemoryApp) => {
    if (app.url) {
      const yes = await confirm({
        title: t('Connect {name}?', { name: app.title }),
        body: t('This is a service of another company. What your agents store there leaves your server, and it can cost money.'),
        action: t('Connect'),
      });
      if (!yes) return;
    }
    setBusy(app.name);
    try {
      await cmd(
        'mcp.put',
        app.url ? { name: app.name, url: app.url } : { name: app.name, command: app.command, args: app.args, env: app.env },
      );
    } catch (err) {
      pushToast(t('Could not add {name}', { name: app.title }), errorText(err), 'bad');
      setBusy('');
      return;
    }
    await test(app);
  };

  const signIn = async (app: MemoryApp) => {
    setBusy(app.name);
    try {
      await startMcpSignIn(cmd, app.name);
    } catch (err) {
      pushToast(t('Could not start signing in'), errorText(err), 'bad');
      setBusy('');
    }
  };

  const remove = async (app: MemoryApp) => {
    const yes = await confirm({
      title: t('Remove {name}?', { name: app.title }),
      body: t('Your agents can no longer use it. What it stored is kept.'),
      action: t('Remove'),
    });
    if (yes && (await act('mcp.delete', { name: app.name }, t('Could not remove the server')))) load.reload();
  };

  return (
    <>
      <p className="field-hint" style={{ margin: 0 }}>
        {t('Your agents already keep notes in Weave itself. These apps add a second, separate memory, for example for links between people and projects.')}
      </p>
      <LoadNote load={load} empty={false} what={msg('MCP servers')} />
      <div className="grid-2">
        {MEMORY_APPS.map((app) => {
          const server = mcpServers.find((s) => s.name === app.name);
          return (
            <div key={app.name} className="panel-card library-card">
              <div>
                <strong>{app.title}</strong>{' '}
                <span className={`badge ${app.url ? 'badge-warn' : ''}`}>
                  {app.url ? t('Outside your server') : t('On your own server')}
                </span>
                {server && (
                  <>
                    {' '}
                    <span className={`badge ${server.status === 'connected' ? 'badge-ok' : server.status === 'failing' ? 'badge-bad' : ''}`}>
                      {server.status === 'connected'
                        ? t('Connected')
                        : server.status === 'sign_in'
                          ? t('Sign-in needed')
                          : server.status === 'failing'
                            ? t('Failing')
                            : t('Added')}
                    </span>
                  </>
                )}
              </div>
              <p className="library-about">{t(app.about)}</p>
              <p className="field-hint" style={{ margin: 0 }}>
                {t(app.needs)}
              </p>
              {server?.status === 'failing' && server.why && <div className="field-error">{serverText(server.why)}</div>}
              <div className="library-actions">
                <a className="btn btn-sm" href={app.page} target="_blank" rel="noopener noreferrer">
                  <ExternalLink size={13} />
                  <span>{t('More about it')}</span>
                </a>
                {!server && (
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    disabled={Boolean(busy)}
                    aria-label={t('Add {name}', { name: app.title })}
                    onClick={() => add(app)}
                  >
                    <Plus size={13} />
                    <span>{busy === app.name ? t('Adding...') : t('Add')}</span>
                  </button>
                )}
                {server?.status === 'sign_in' && !demoMode && (
                  <button type="button" className="btn btn-sm btn-primary" disabled={Boolean(busy)} onClick={() => signIn(app)}>
                    <KeyRound size={13} />
                    <span>{t('Sign in')}</span>
                  </button>
                )}
                {server && (
                  <>
                    <button type="button" className="btn btn-sm" disabled={Boolean(busy)} onClick={() => test(app)}>
                      <Plug size={13} />
                      <span>{t('Test')}</span>
                    </button>
                    <button type="button" className="btn btn-sm" onClick={() => openSettings('')}>
                      {t('Choose agents')}
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-danger"
                      disabled={Boolean(busy)}
                      aria-label={t('Remove {name}', { name: app.title })}
                      onClick={() => remove(app)}
                    >
                      <Trash2 size={13} />
                    </button>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {node}
    </>
  );
};
