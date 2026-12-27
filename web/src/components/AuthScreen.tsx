import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Eye, KeyRound, Link2, Moon, RefreshCw, Server, Sun, UserPlus } from 'lucide-react';
import {
  ApiError,
  cleanUsername,
  fetchServerInfo,
  joinWithInvite,
  loginUser,
  pollDeviceLink,
  setupOwner,
  startDeviceLink,
} from '../lib/api';
import { errorText, normalizeBaseUrl } from '../lib/format';
import { readMoved } from '../lib/moved';
import { isInsecureRemote, safeHttpUrl } from '../lib/url';
import type { ServerInfo } from '../types/protocol';
import { useWeave } from '../state/store';
import { TabPanel, Tabs } from './ui';
import { WeaveLogo } from './WeaveLogo';
import { LanguageSwitch, t, tx } from '../i18n';

type AuthMode = 'login' | 'setup' | 'invite' | 'link';

const POLL_MS = 2000;

/** Takes the invite code out of the address, so it does not stay in the history or go to a server log. */
export function takeInviteCode(): string {
  const url = new URL(window.location.href);
  const hash = new URLSearchParams(url.hash.replace(/^#/, ''));
  const code = hash.get('invite') || url.searchParams.get('invite') || '';
  if (!code) return '';
  hash.delete('invite');
  url.searchParams.delete('invite');
  url.hash = hash.toString();
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
  return code;
}

interface LinkWaiting {
  baseUrl: string;
  waiting: string;
  check: string;
  askOn: string[];
}

export const AuthScreen: React.FC = () => {
  const { setSession, startDemo, theme, toggleTheme } = useWeave();

  const [serverUrl, setServerUrl] = useState('');
  const [showServerInput, setShowServerInput] = useState(false);
  const [info, setInfo] = useState<ServerInfo | null>(null);
  const [checking, setChecking] = useState(true);
  const [serverError, setServerError] = useState('');

  const [mode, setMode] = useState<AuthMode>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [codes, setCodes] = useState({ setup: '', invite: '', link: '' });
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const [linkWaiting, setLinkWaiting] = useState<LinkWaiting | null>(null);
  const [pollNote, setPollNote] = useState('');

  const probeTurn = useRef(0);
  const baseUrl = normalizeBaseUrl(serverUrl);
  const moved = readMoved(info?.moved);
  const movedTo = moved ? safeHttpUrl(moved.address) : null;

  const changeMode = (next: AuthMode) => {
    setMode(next);
    setFormError('');
    setPassword('');
  };

  const probeServer = useCallback(async (targetUrl: string) => {
    probeTurn.current += 1;
    const mine = probeTurn.current;
    setChecking(true);
    setServerError('');
    try {
      const data = await fetchServerInfo(targetUrl);
      if (mine !== probeTurn.current) return;
      if (!data || !Array.isArray(data.protocol) || typeof data.key !== 'string') {
        throw new Error(t('No Weave server answered at this address.'));
      }
      setInfo(data);
      setMode((now) => (data.setup ? 'setup' : now === 'setup' ? 'login' : now));
    } catch (err) {
      if (mine !== probeTurn.current) return;
      setInfo(null);
      setServerError(errorText(err, t('Could not reach the Weave server at this address.')));
    } finally {
      if (mine === probeTurn.current) setChecking(false);
    }
  }, []);

  useEffect(() => {
    const invite = takeInviteCode();
    if (invite) {
      setCodes((prev) => ({ ...prev, invite }));
      setMode('invite');
    }
    void probeServer('');
  }, [probeServer]);

  /** What we knew was about the old address. Nothing is sent until the new one has answered. */
  const changeServerUrl = (next: string) => {
    probeTurn.current += 1;
    setServerUrl(next);
    setInfo(null);
    setServerError('');
    setFormError('');
    setChecking(false);
  };

  const checkIfNeeded = () => {
    if (!info && !checking && !serverError) void probeServer(baseUrl);
  };

  const infoKey = info?.key;
  useEffect(() => {
    if (!linkWaiting) return;
    let active = true;
    let timer: number | undefined;
    // One question at a time: the next one starts only when the last has its answer.
    const poll = async () => {
      try {
        const res = await pollDeviceLink(linkWaiting.baseUrl, linkWaiting.waiting);
        if (!active) return;
        setPollNote('');
        if (res?.token && res.user && res.device) {
          setLinkWaiting(null);
          setSession({
            baseUrl: linkWaiting.baseUrl,
            token: res.token,
            user: res.user,
            device: res.device,
            key: infoKey,
          });
          return;
        }
      } catch (err) {
        if (!active) return;
        const temporary = err instanceof ApiError && (err.status === 0 || err.status === 429 || err.status >= 500);
        if (!temporary) {
          setLinkWaiting(null);
          setFormError(errorText(err, t('Device link was declined or expired.')));
          return;
        }
        setPollNote(t('The connection dropped. Still trying.'));
      }
      timer = window.setTimeout(poll, POLL_MS);
    };
    timer = window.setTimeout(poll, POLL_MS);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [linkWaiting, infoKey, setSession]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!info || busy) return;
    setFormError('');
    setBusy(true);
    try {
      if (mode === 'link') {
        const res = await startDeviceLink(baseUrl, codes.link);
        if (res.token && res.user && res.device) {
          setSession({ baseUrl, token: res.token, user: res.user, device: res.device, key: info.key });
        } else if (typeof res.waiting === 'string') {
          setPollNote('');
          setLinkWaiting({
            baseUrl,
            waiting: res.waiting,
            check: res.check || '',
            askOn: (res.ask_on || []).map((d) => d.name),
          });
        } else {
          setFormError(t('The server gave no usable answer to this code.'));
        }
        setCodes((prev) => ({ ...prev, link: '' }));
      } else {
        const res =
          mode === 'setup'
            ? await setupOwner(baseUrl, codes.setup, username, password)
            : mode === 'invite'
              ? await joinWithInvite(baseUrl, codes.invite, username, password)
              : await loginUser(baseUrl, username, password);
        setSession({ baseUrl, token: res.token, user: res.user, device: res.device, username: cleanUsername(username), key: info.key });
      }
    } catch (err) {
      setFormError(errorText(err, t('Authentication failed.')));
    } finally {
      setPassword('');
      setBusy(false);
    }
  };

  return (
    <main className="auth-shell">
      <section className="auth-card" aria-label={t('Sign in to Project Weave')}>
        <div className="auth-brand">
          <div className="auth-brand-left">
            <WeaveLogo size={34} />
            <div>
              <h1 className="auth-title">Project Weave</h1>
              <p className="auth-sub">{t('Self-hosted workspace for your AI agents')}</p>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <LanguageSwitch />
          <button
            type="button"
            className="btn-icon"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? t('Switch to light theme') : t('Switch to dark theme')}
            title={theme === 'dark' ? t('Light theme') : t('Dark theme')}
          >
            {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
          </button>
          </div>
        </div>

        {!showServerInput && !serverError && !moved && !serverUrl && !isInsecureRemote(baseUrl) ? (
          <div className="auth-server-strip">
            <span className="auth-server-strip-left">
              <span className={`status-dot ${info ? 'connected' : 'connecting'}`} aria-hidden="true" />
              <span className="auth-server-strip-text">
                {info
                  ? `${t('Connected to server v{version} (protocol {protocol})', {
                      version: info.version,
                      protocol: info.protocol.join(', '),
                    })}${info.setup ? t(' | ready for first-time owner setup') : ''}`
                  : t('Checking the server...')}
              </span>
            </span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowServerInput(true)}>
              {t('Change server')}
            </button>
          </div>
        ) : (
        <div className="field">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <label className="field-label" htmlFor="weave-server-url">
              {t('Server address (leave empty for current host)')}
            </label>
            {info && !serverUrl && !serverError && !moved && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowServerInput(false)}>
                {t('Hide server')}
              </button>
            )}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              id="weave-server-url"
              className="input mono"
              type="text"
              placeholder={window.location.origin}
              value={serverUrl}
              autoCapitalize="off"
              spellCheck={false}
              onChange={(e) => changeServerUrl(e.target.value)}
              onBlur={checkIfNeeded}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void probeServer(baseUrl);
                }
              }}
            />
            <button
              type="button"
              className="btn"
              onClick={() => probeServer(baseUrl)}
              disabled={checking}
              aria-label={t('Check server connection')}
            >
              <RefreshCw size={14} />
              <span>{t('Check')}</span>
            </button>
          </div>
          {info ? (
            <div className="field-hint" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Server size={13} />
              <span>
                {t('Connected to server v{version} (protocol {protocol})', {
                  version: info.version,
                  protocol: info.protocol.join(', '),
                })}
                {info.setup ? t(' | ready for first-time owner setup') : ''}
              </span>
            </div>
          ) : serverError ? (
            <div className="alert-box" role="alert">
              {serverError}
            </div>
          ) : (
            <span className="field-hint" role="status">
              {checking ? t('Checking the server...') : t('Check this address before you sign in.')}
            </span>
          )}
          {isInsecureRemote(baseUrl) && (
            <div className="alert-box warn">
              {t('This address uses plain http. Anyone on the network in between can read your password. Use https outside a network you trust.')}
            </div>
          )}
          {moved && (
            <div className="alert-box info" role="status">
              <span>
                {tx('This server moved to {address}.', { address: <span className="mono">{movedTo || moved.address}</span> })}
              </span>{' '}
              {movedTo && (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    changeServerUrl(movedTo);
                    void probeServer(normalizeBaseUrl(movedTo));
                  }}
                >
                  {t('Use the new address')}
                </button>
              )}
            </div>
          )}
        </div>
        )}

        <Tabs<AuthMode>
          name="auth"
          label={t('Sign-in method')}
          value={mode}
          onChange={changeMode}
          tabs={[
            info?.setup ? { id: 'setup', label: t('First setup') } : { id: 'login', label: t('Sign in') },
            { id: 'invite', label: t('Invite code') },
            { id: 'link', label: t('Device code') },
          ]}
        />

        <TabPanel name="auth" value={mode}>
        {linkWaiting ? (
          <div className="alert-box info" role="status">
            <strong>{t('Waiting for approval')}</strong>
            <p style={{ margin: '6px 0 4px' }}>
              {tx('Confirm code {code} on {devices}.', {
                code: <span className="mono" style={{ fontWeight: 700 }}>{linkWaiting.check}</span>,
                devices: linkWaiting.askOn.length > 0 ? linkWaiting.askOn.join(', ') : t('a signed-in device'),
              })}
            </p>
            {pollNote && <p style={{ margin: '6px 0 4px' }}>{pollNote}</p>}
            <button
              type="button"
              className="btn btn-sm"
              style={{ marginTop: 8 }}
              onClick={() => setLinkWaiting(null)}
            >
              {t('Cancel')}
            </button>
          </div>
        ) : (
          <form className="auth-form" onSubmit={handleSubmit}>
            {mode === 'setup' && (
              <div className="field">
                <label className="field-label" htmlFor="auth-setup-code">
                  {t('One-time setup code (from server logs)')}
                </label>
                <input
                  id="auth-setup-code"
                  className="input mono"
                  type="text"
                  required
                  autoComplete="off"
                  value={codes.setup}
                  onChange={(e) => setCodes((prev) => ({ ...prev, setup: e.target.value }))}
                  placeholder={t('Paste setup code')}
                />
              </div>
            )}

            {mode === 'invite' && (
              <div className="field">
                <label className="field-label" htmlFor="auth-invite-code">
                  {t('Invite code')}
                </label>
                <input
                  id="auth-invite-code"
                  className="input mono"
                  type="text"
                  required
                  autoComplete="off"
                  value={codes.invite}
                  onChange={(e) => setCodes((prev) => ({ ...prev, invite: e.target.value }))}
                  placeholder={t('Paste invite code from owner')}
                />
              </div>
            )}

            {mode === 'link' && (
              <div className="field">
                <label className="field-label" htmlFor="auth-link-code">
                  {t('Device or link code')}
                </label>
                <input
                  id="auth-link-code"
                  className="input mono"
                  type="text"
                  required
                  autoComplete="off"
                  value={codes.link}
                  onChange={(e) => setCodes((prev) => ({ ...prev, link: e.target.value }))}
                  placeholder={t('Paste device code')}
                />
              </div>
            )}

            {mode !== 'link' && (
              <div className="field">
                <label className="field-label" htmlFor="auth-username">
                  {t('Username')}
                </label>
                <input
                  id="auth-username"
                  className="input"
                  type="text"
                  autoComplete="username"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  onBlur={() => setUsername(cleanUsername(username))}
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder={t('Your username')}
                />
              </div>
            )}

            {mode !== 'link' && (
              <div className="field">
                <label className="field-label" htmlFor="auth-password">
                  {t('Password')}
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
                  placeholder={mode === 'login' ? t('Your password') : t('At least 8 characters')}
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
                  ? t('Connecting...')
                  : mode === 'setup'
                    ? t('Create owner account')
                    : mode === 'invite'
                      ? t('Join instance')
                      : mode === 'link'
                        ? t('Link this browser')
                        : t('Sign in')}
              </span>
            </button>
          </form>
        )}
        </TabPanel>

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
          <span className="field-hint">{t('Inspect the UI offline without a server')}</span>
          <button type="button" className="btn btn-sm" onClick={startDemo}>
            <Eye size={14} />
            <span>{t('Open preview')}</span>
          </button>
        </div>
      </section>
    </main>
  );
};
