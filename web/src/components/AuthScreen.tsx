import React, { useEffect, useState } from 'react';
import { Eye, KeyRound, Link2, Moon, RefreshCw, Server, Sun, UserPlus } from 'lucide-react';
import {
  fetchServerInfo,
  joinWithInvite,
  loginUser,
  pollDeviceLink,
  setupOwner,
  startDeviceLink,
} from '../lib/api';
import type { ServerInfo } from '../types/protocol';
import { useWeave } from '../state/store';
import { WeaveLogo } from './WeaveLogo';

type AuthMode = 'login' | 'setup' | 'invite' | 'link';

export const AuthScreen: React.FC = () => {
  const { setSession, startDemo, theme, toggleTheme } = useWeave();

  const [serverUrl, setServerUrl] = useState('');
  const [info, setInfo] = useState<ServerInfo | null>(null);
  const [checking, setChecking] = useState(true);
  const [serverError, setServerError] = useState('');

  const [mode, setMode] = useState<AuthMode>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');

  const [linkWaiting, setLinkWaiting] = useState<{
    waiting: string;
    check: string;
    askOn: string[];
  } | null>(null);

  const probeServer = async (targetUrl: string) => {
    setChecking(true);
    setServerError('');
    try {
      const data = await fetchServerInfo(targetUrl);
      setInfo(data);
      if (data.setup) {
        setMode('setup');
      } else if (mode === 'setup') {
        setMode('login');
      }
    } catch (err) {
      setInfo(null);
      setServerError(
        err instanceof Error
          ? err.message
          : 'Could not reach the Weave server at this address.'
      );
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const inviteParam = params.get('invite');
    if (inviteParam) {
      setCode(inviteParam);
      setMode('invite');
    }
    probeServer('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!linkWaiting) return;
    let active = true;
    const interval = window.setInterval(async () => {
      try {
        const res = await pollDeviceLink(serverUrl, linkWaiting.waiting);
        if (!active) return;
        if (res.token && res.user && res.device) {
          window.clearInterval(interval);
          setLinkWaiting(null);
          setSession({
            baseUrl: serverUrl,
            token: res.token,
            user: res.user,
            device: res.device,
          });
        }
      } catch (err) {
        if (!active) return;
        window.clearInterval(interval);
        setLinkWaiting(null);
        setFormError(err instanceof Error ? err.message : 'Device link was declined or expired.');
      }
    }, 2000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [linkWaiting, serverUrl, setSession]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setBusy(true);
    try {
      if (mode === 'setup') {
        const res = await setupOwner(serverUrl, code, username, password);
        setSession({ baseUrl: serverUrl, token: res.token, user: res.user, device: res.device, username });
      } else if (mode === 'login') {
        const res = await loginUser(serverUrl, username, password);
        setSession({ baseUrl: serverUrl, token: res.token, user: res.user, device: res.device, username });
      } else if (mode === 'invite') {
        const res = await joinWithInvite(serverUrl, code, username, password);
        setSession({ baseUrl: serverUrl, token: res.token, user: res.user, device: res.device, username });
      } else if (mode === 'link') {
        const res = await startDeviceLink(serverUrl, code, username || undefined);
        if (res.token && res.user && res.device) {
          setSession({ baseUrl: serverUrl, token: res.token, user: res.user, device: res.device, username });
        } else if (typeof res.waiting === 'string') {
          setLinkWaiting({
            waiting: res.waiting,
            check: res.check || '',
            askOn: (res.ask_on || []).map((d) => d.name),
          });
        }
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="auth-shell">
      <section className="auth-card" aria-label="Sign in to Project Weave">
        <div className="auth-brand">
          <div className="auth-brand-left">
            <WeaveLogo size={34} />
            <div>
              <h1 className="auth-title">Project Weave</h1>
              <p className="auth-sub">Self-hosted workspace for your AI agents</p>
            </div>
          </div>
          <button
            type="button"
            className="btn-icon"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
          >
            {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
          </button>
        </div>

        <div className="field">
          <label className="field-label" htmlFor="weave-server-url">
            Server address (leave empty for current host)
          </label>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              id="weave-server-url"
              className="input mono"
              type="text"
              placeholder={window.location.origin}
              value={serverUrl}
              onChange={(e) => setServerUrl(e.target.value)}
            />
            <button
              type="button"
              className="btn"
              onClick={() => probeServer(serverUrl)}
              disabled={checking}
              aria-label="Check server connection"
            >
              <RefreshCw size={14} />
              <span>Check</span>
            </button>
          </div>
          {info ? (
            <div className="field-hint" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Server size={13} />
              <span>
                Connected to server v{info.version} (protocol {info.protocol.join(', ')})
                {info.setup ? ' | ready for first-time owner setup' : ''}
              </span>
            </div>
          ) : serverError ? (
            <div className="alert-box" role="alert">
              {serverError}
            </div>
          ) : null}
        </div>

        <div className="tabs-bar" role="tablist" aria-label="Authentication method">
          {info?.setup ? (
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'setup'}
              className={`tab-btn ${mode === 'setup' ? 'active' : ''}`}
              onClick={() => {
                setMode('setup');
                setFormError('');
              }}
            >
              First setup
            </button>
          ) : (
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              className={`tab-btn ${mode === 'login' ? 'active' : ''}`}
              onClick={() => {
                setMode('login');
                setFormError('');
              }}
            >
              Sign in
            </button>
          )}
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'invite'}
            className={`tab-btn ${mode === 'invite' ? 'active' : ''}`}
            onClick={() => {
              setMode('invite');
              setFormError('');
            }}
          >
            Invite code
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'link'}
            className={`tab-btn ${mode === 'link' ? 'active' : ''}`}
            onClick={() => {
              setMode('link');
              setFormError('');
            }}
          >
            Device code
          </button>
        </div>

        {linkWaiting ? (
          <div className="alert-box info">
            <strong>Waiting for approval</strong>
            <p style={{ margin: '6px 0 4px' }}>
              Confirm code <span className="mono" style={{ fontWeight: 700 }}>{linkWaiting.check}</span> on{' '}
              {linkWaiting.askOn.length > 0 ? linkWaiting.askOn.join(', ') : 'a signed-in device'}.
            </p>
            <button
              type="button"
              className="btn btn-sm"
              style={{ marginTop: 8 }}
              onClick={() => setLinkWaiting(null)}
            >
              Cancel
            </button>
          </div>
        ) : (
          <form className="auth-form" onSubmit={handleSubmit}>
            {mode === 'setup' && (
              <div className="field">
                <label className="field-label" htmlFor="auth-setup-code">
                  One-time setup code (from server logs)
                </label>
                <input
                  id="auth-setup-code"
                  className="input mono"
                  type="text"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="Paste setup code"
                />
              </div>
            )}

            {mode === 'invite' && (
              <div className="field">
                <label className="field-label" htmlFor="auth-invite-code">
                  Invite code
                </label>
                <input
                  id="auth-invite-code"
                  className="input mono"
                  type="text"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="Paste invite code from owner"
                />
              </div>
            )}

            {mode === 'link' && (
              <div className="field">
                <label className="field-label" htmlFor="auth-link-code">
                  Device or link code
                </label>
                <input
                  id="auth-link-code"
                  className="input mono"
                  type="text"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="K7QF-M2XD or loom-link-..."
                />
              </div>
            )}

            {mode !== 'link' && (
              <div className="field">
                <label className="field-label" htmlFor="auth-username">
                  Username
                </label>
                <input
                  id="auth-username"
                  className="input"
                  type="text"
                  autoComplete="username"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="maurice"
                />
              </div>
            )}

            {mode !== 'link' && (
              <div className="field">
                <label className="field-label" htmlFor="auth-password">
                  Password
                </label>
                <input
                  id="auth-password"
                  className="input"
                  type="password"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  required
                  minLength={mode === 'login' ? 1 : 8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'login' ? 'Your password' : 'At least 8 characters'}
                />
              </div>
            )}

            {formError && (
              <div className="alert-box" role="alert">
                {formError}
              </div>
            )}

            <button type="submit" className="btn btn-primary" disabled={busy || !info}>
              {mode === 'setup' && <KeyRound size={15} />}
              {mode === 'invite' && <UserPlus size={15} />}
              {mode === 'link' && <Link2 size={15} />}
              <span>
                {busy
                  ? 'Connecting...'
                  : mode === 'setup'
                    ? 'Create owner account'
                    : mode === 'invite'
                      ? 'Join instance'
                      : mode === 'link'
                        ? 'Link this browser'
                        : 'Sign in'}
              </span>
            </button>
          </form>
        )}

        <div
          style={{
            borderTop: '1px solid var(--border)',
            paddingTop: 14,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
          }}
        >
          <span className="field-hint">Inspect the UI offline without a server</span>
          <button type="button" className="btn btn-sm" onClick={startDemo}>
            <Eye size={14} />
            <span>Open preview</span>
          </button>
        </div>
      </section>
    </main>
  );
};
