import React, { useCallback, useEffect, useState } from 'react';
import { Check, Copy, Plus, Trash2 } from 'lucide-react';
import { copyText } from '../lib/clipboard';
import { errorText } from '../lib/format';
import { useWeave } from '../state/store';
import type { AgentAccess, SshServer } from '../types/protocol';
import { serverText, t } from '../i18n';

type Tried = { ok: boolean; error: string } | 'busy';

const BLANK = { name: '', host: '', user: '', port: '22' };

/** Settings > Agent access: sandboxes, installing programs and SSH, for the owner. */
export const AgentAccessPanel: React.FC = () => {
  const { cmd, pushToast, agents } = useWeave();
  const [access, setAccess] = useState<AgentAccess | null>(null);
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState('');
  const [tried, setTried] = useState<Record<string, Tried>>({});
  const [form, setForm] = useState(BLANK);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    setErr('');
    try {
      setAccess((await cmd<{ access: AgentAccess }>('access.get')).access);
    } catch (e) {
      setErr(errorText(e));
    }
  }, [cmd]);

  useEffect(() => {
    void load();
  }, [load]);

  const put = async (what: string, args: Partial<Pick<AgentAccess, 'sudo' | 'ssh' | 'servers'>>) => {
    setSaving(what);
    try {
      setAccess((await cmd<{ access: AgentAccess }>('access.put', args)).access);
      return true;
    } catch (e) {
      pushToast(t('Could not save the setting'), errorText(e), 'bad');
      return false;
    } finally {
      setSaving('');
    }
  };

  const isolate = async (agent: string, on: boolean) => {
    setSaving(agent);
    try {
      await cmd('agent.update', { agent, isolated: on });
    } catch (e) {
      pushToast(t('Could not save the setting'), errorText(e), 'bad');
    } finally {
      setSaving('');
    }
  };

  const check = async (name: string) => {
    setTried((was) => ({ ...was, [name]: 'busy' }));
    try {
      const said = await cmd<{ ok: boolean; error: string }>('access.check', { name });
      setTried((was) => ({ ...was, [name]: said }));
    } catch (e) {
      setTried((was) => ({ ...was, [name]: { ok: false, error: errorText(e) } }));
    }
  };

  if (!access) {
    return (
      <section className="panel-card">
        <h2 className="panel-title">{t('Agent access')}</h2>
        {err ? (
          <div className="alert-box" role="alert">
            {err}
          </div>
        ) : (
          <p className="field-hint">{t('Loading...')}</p>
        )}
      </section>
    );
  }

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawPort = form.port.trim();
    const port = rawPort === '' ? 22 : /^\d+$/.test(rawPort) ? Number(rawPort) : 0;
    const server: SshServer = { name: form.name.trim(), host: form.host.trim(), user: form.user.trim(), port };
    if (await put('servers', { servers: [...access.servers, server] })) setForm(BLANK);
  };

  const remove = async (name: string) => {
    await put('servers', { servers: access.servers.filter((s) => s.name !== name) });
    setTried(({ [name]: _, ...rest }) => rest);
  };

  const field = (key: keyof typeof BLANK, label: string, placeholder: string, size: string) => (
    <div className="field" style={{ flex: size, minWidth: 0 }}>
      <label className="field-label" htmlFor={`ssh-${key}`}>
        {label}
      </label>
      <input
        id={`ssh-${key}`}
        className="input"
        value={form[key]}
        placeholder={placeholder}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        inputMode={key === 'port' ? 'numeric' : undefined}
        required
        onChange={(e) => setForm({ ...form, [key]: e.target.value })}
      />
    </div>
  );

  return (
    <>
      <section className="panel-card">
        <h2 className="panel-title">{t('Install programs')}</h2>
        <div className="setting-row">
          <div>
            <label htmlFor="access-sudo">
              <strong>{t('Agents may use sudo')}</strong>
            </label>
            <div className="field-hint">
              {access.guarded
                ? t('For all agents. They can then install what a task needs in the Weave container, without a password. An agent in a sandbox installs in its own sandbox. This does not reach the server itself.')
                : t('For agents in a sandbox. Outside a sandbox, sudo on this computer decides for itself.')}
            </div>
          </div>
          <input
            id="access-sudo"
            type="checkbox"
            role="switch"
            disabled={saving === 'sudo'}
            checked={access.sudo}
            onChange={(e) => void put('sudo', { sudo: e.target.checked })}
          />
        </div>
        {access.sudo && access.guarded && (
          <p className="field-hint" style={{ margin: 0 }}>
            {t('An agent with sudo can also reach everything else in the Weave container, such as the logins of your brains. Put an agent you trust less in a sandbox.')}
          </p>
        )}
        {access.installed.length > 0 && (
          <details>
            <summary className="field-hint">{t('Installed by agents: {count} packages, put back after an update', { count: access.installed.length })}</summary>
            <p className="field-hint mono" style={{ overflowWrap: 'anywhere' }}>
              {access.installed.join(', ')}
            </p>
          </details>
        )}
      </section>

      <section className="panel-card">
        <h2 className="panel-title">SSH</h2>
        <div className="setting-row">
          <div>
            <label htmlFor="access-ssh">
              <strong>{t('Agents may use SSH')}</strong>
            </label>
            <div className="field-hint">
              {t('Agents reach the servers below with a key of Weave itself. Agents in a sandbox do not get the key.')}
            </div>
          </div>
          <input
            id="access-ssh"
            type="checkbox"
            role="switch"
            disabled={saving === 'ssh'}
            checked={access.ssh}
            onChange={(e) => void put('ssh', { ssh: e.target.checked })}
          />
        </div>

        {access.ssh && access.key && (
          <div className="field">
            <span className="field-label">{t('Public key')}</span>
            <span className="field-hint">{t('Put this line in ~/.ssh/authorized_keys on each server, for the user the agents log in as.')}</span>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <code className="mono" style={{ overflowWrap: 'anywhere', minWidth: 0, fontSize: 'var(--text-xs)' }}>
                {access.key}
              </code>
              <button
                type="button"
                className="btn btn-sm"
                style={{ flex: 'none' }}
                onClick={async () => {
                  setCopied(await copyText(access.key));
                  window.setTimeout(() => setCopied(false), 2000);
                }}
              >
                {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
                <span>{copied ? t('Copied') : t('Copy')}</span>
              </button>
            </div>
          </div>
        )}

        {access.ssh && (
          <>
            <div>
              {access.servers.map((s) => {
                const said = tried[s.name];
                return (
                  <div className="setting-row" key={s.name}>
                    <div>
                      <strong className="mono">{s.name}</strong>
                      <div className="field-hint mono">
                        {s.user}@{s.host}
                        {s.port !== 22 && `:${s.port}`}
                      </div>
                      <div className="field-hint" role="status">
                        {said && said !== 'busy' && (said.ok ? t('It works: agents can log in here.') : serverText(said.error))}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8, flex: 'none' }}>
                      <button type="button" className="btn btn-sm" disabled={said === 'busy'} onClick={() => void check(s.name)}>
                        {said === 'busy' ? t('Testing...') : t('Test')}
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        disabled={saving === 'servers'}
                        aria-label={t('Remove {name}', { name: s.name })}
                        onClick={() => void remove(s.name)}
                      >
                        <Trash2 size={13} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}
              {access.servers.length === 0 && <p className="field-hint">{t('No servers yet.')}</p>}
            </div>
            <form onSubmit={add} style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'flex-end' }}>
              {field('name', t('Name'), 'nas', '1 1 110px')}
              {field('host', t('Address'), '10.0.0.5', '2 1 150px')}
              {field('user', t('User'), 'weave', '1 1 110px')}
              {field('port', t('Port'), '22', '0 1 70px')}
              <button type="submit" className="btn" disabled={saving === 'servers'}>
                <Plus size={14} aria-hidden="true" />
                <span>{t('Add server')}</span>
              </button>
            </form>
          </>
        )}
      </section>

      <section className="panel-card">
        <h2 className="panel-title">{t('Sandboxes')}</h2>
        <p className="field-hint" style={{ margin: 0 }}>
          {access.sandboxes
            ? t('Agents in a sandbox work in a container apart from Weave: only their own files and the internet, not your home network or the logins on this server. Your agents in a sandbox share that container.')
            : t('This Weave was started without sandboxes.')}
        </p>
        {access.sandboxes && (
          <div className="setting-list" tabIndex={agents.length > 6 ? 0 : undefined}>
            {agents.map((a) => (
              <div className="setting-row" key={a.id}>
                <div>
                  <label htmlFor={`box-${a.id}`}>
                    <strong>{a.name}</strong>
                  </label>
                </div>
                <input
                  id={`box-${a.id}`}
                  type="checkbox"
                  role="switch"
                  disabled={saving === a.id}
                  checked={Boolean(a.isolated)}
                  onChange={(e) => void isolate(a.id, e.target.checked)}
                />
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
};
