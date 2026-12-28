import React, { useId, useState } from 'react';
import { Check, Copy, ExternalLink, KeyRound, LogIn, X } from 'lucide-react';
import { copyText } from '../lib/clipboard';
import { errorText } from '../lib/format';
import { useWeave } from '../state/store';
import type { AcpProgram, BrainLogin as Login } from '../types/protocol';
import { serverText, t } from '../i18n';
import { AccountPool } from './AccountPool';
import { PLAN_ADDRESS, poolSupported } from '../lib/pool';

/** What is known about the sign-in. The server can also know nothing, and then this says only that. */
export function loginBadge(login?: Login): { label: string; badge: string } {
  const now = login?.signing;
  if (now && !now.error) return { label: now.checking ? t('Checking...') : t('Signing in...'), badge: 'badge-warn' };
  if (login?.failing) return { label: t('Does not answer'), badge: 'badge-warn' };
  if (login?.state !== 'signed_in' && login?.providers?.some((p) => p.refused)) return { label: t('Key refused'), badge: 'badge-warn' };
  switch (login?.state) {
    case 'signed_in':
      return { label: login.account || t('Signed in'), badge: 'badge-ok' };
    case 'api_key':
      return { label: t('API key'), badge: 'badge-ok' };
    case 'choose':
      return { label: t('Choose an account'), badge: 'badge-warn' };
    case 'signed_out':
      return { label: t('Not signed in'), badge: 'badge-warn' };
    default:
      return { label: t('Installed'), badge: '' };
  }
}

/** Only a real web page is worth a click, whatever the program said. */
const isPage = (url: string) => /^https?:\/\//i.test(url);

/** The code in "Sign in to ChatGPT and enter this code: ABCD-1234". */
const codeIn = (message: string) => /code:\s*([A-Z0-9][A-Z0-9-]{3,})\s*$/i.exec(message)?.[1] ?? '';

/** A program's error ends with its reason. What it printed before that is only how it got there. */
const reason = (error: string) => error.trim().split('\n').at(-1)?.trim() ?? '';

/** Signs one brain in, with an account or a key, and says whether it answers. For the owner. */
export const BrainLogin: React.FC<{ program: AcpProgram }> = ({ program }) => {
  const { cmd, pushToast, poolSwitches } = useWeave();
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState('');
  const [sentFor, setSentFor] = useState('');
  const [keyOpen, setKeyOpen] = useState(false);
  const [key, setKey] = useState('');
  const [provider, setProvider] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [model, setModel] = useState('');
  const [planUrl, setPlanUrl] = useState('');
  const [copied, setCopied] = useState(false);

  const login = program.login || {};
  if (!program.login && !program.accountPool) return null;

  const run = async (name: string, args: Record<string, unknown>, failed: string): Promise<boolean> => {
    setBusy(true);
    try {
      // The new state itself arrives as an event, for every open window.
      await cmd(name, { name: program.name, ...args });
      return true;
    } catch (err) {
      pushToast(failed, errorText(err), 'bad');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const signIn = (another = false) => {
    setCode('');
    setSentFor('');
    setCopied(false);
    return run('acp.sign_in', another ? { another: true } : {}, t('Could not start signing in'));
  };
  const stop = () => run('acp.sign_in_stop', {}, t('Could not stop signing in'));

  const signing = login.signing;
  if (signing && !signing.error) {
    const url = signing.url && isPage(signing.url) ? signing.url : '';
    const userCode = codeIn(signing.message || '');
    const sent = Boolean(url) && sentFor === url;
    return (
      <div className="alert-box info brain-login" aria-live="polite">
        {signing.checking ? (
          <span>{t('Checking that it answers. This can take a minute.')}</span>
        ) : !url ? (
          <span>{t('Asking for the sign-in page...')}</span>
        ) : (
          <>
            {signing.message ? (
              <>
                <span>{userCode ? t('Open the page, sign in and enter this code:') : serverText(signing.message)}</span>
                {userCode && (
                  <div className="brain-login-row">
                    <strong className="mono brain-login-code">{userCode}</strong>
                    <button type="button" className="btn btn-sm" onClick={async () => setCopied(await copyText(userCode))}>
                      {copied ? <Check size={13} /> : <Copy size={13} />}
                      <span>{copied ? t('Copied') : t('Copy code')}</span>
                    </button>
                  </div>
                )}
              </>
            ) : (
              <span>{t('Open the page, sign in, and paste the code you get there below.')}</span>
            )}
            <div className="brain-login-row">
              <a className="btn btn-primary btn-sm" href={url} target="_blank" rel="noopener noreferrer">
                <ExternalLink size={13} />
                <span>{t('Open sign-in page')}</span>
              </a>
            </div>
            {!signing.message && (
              <form
                className="brain-login-row"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!code.trim()) return;
                  if (await run('acp.sign_in_code', { code: code.trim() }, t('Could not send the code'))) {
                    setCode('');
                    setSentFor(url);
                  }
                }}
              >
                <input
                  className="input mono"
                  aria-label={t('Code from the sign-in page')}
                  placeholder={t('Code from the sign-in page')}
                  autoComplete="off"
                  spellCheck={false}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                />
                <button type="submit" className="btn btn-primary btn-sm" disabled={busy || !code.trim()}>
                  {t('Continue')}
                </button>
              </form>
            )}
            {login.kind === 'codex' && userCode && (
              <span className="field-hint">
                {t('ChatGPT refuses the code? Turn on device code sign-in in your ChatGPT security settings.')}
              </span>
            )}
            <span className="field-hint">
              {sent ? t('Code sent. Does nothing happen after a few seconds? Copy the whole code and send it again.') : t('This closes by itself once you are signed in.')}
            </span>
          </>
        )}
        <div className="brain-login-row">
          <button type="button" className="btn btn-sm" onClick={stop} disabled={busy}>
            <X size={13} />
            <span>{t('Stop')}</span>
          </button>
        </div>
      </div>
    );
  }

  const providers = login.providers || [];
  const profiles = login.profiles || [];
  const kept = providers.filter((p) => p.kept);
  const usable = login.state === 'signed_in' || login.state === 'api_key';
  const takesKey = Boolean(login.api_key) || providers.length > 0;
  const chosen = provider || providers[0]?.id || '';
  const plan = chosen === 'qwen-token-plan' || login.kind === 'qwen-plan';
  const own = login.kind === 'qwen' && !plan;
  const refused = providers.filter((p) => p.refused);

  return (
    <div className="brain-login">
      {signing?.error && (
        <div className="alert-box" role="alert">
          {t('That did not work: {error}', { error: serverText(reason(signing.error)) })}
        </div>
      )}

      {!signing?.error && refused.length > 0 && (
        <div className="alert-box" role="alert">
          {t('{name} did not accept the key. Paste a new one.', { name: refused.map((p) => p.name).join(', ') })}
        </div>
      )}
      {!signing?.error && login.failing && (
        <div className="alert-box" role="alert">
          {t('This account signed in, but Google gives it no answer in Gemini CLI. Use Antigravity with the same account, or add a Gemini API key.')}
        </div>
      )}

      <AccountPool program={program} notice={poolSwitches[program.name]} />

      {!program.accountPool && (login.state === 'choose' || profiles.length > 1) && (
        <div className="field">
          <label className="field-label" htmlFor={`${id}-account`}>
            {t('Account this brain uses')}
          </label>
          <select
            id={`${id}-account`}
            className="select"
            disabled={busy}
            value={login.state === 'choose' ? '' : login.profile || ''}
            onChange={(e) => run('acp.login', { profile: e.target.value }, t('Could not switch account'))}
          >
            {!profiles.some((p) => p.dir === login.profile) && <option value="">{t('Choose an account')}</option>}
            {profiles.map((p) => (
              <option key={p.dir} value={p.dir}>
                {p.account || p.dir}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="brain-login-row">
        {providers.length === 0 && !(poolSupported(program) && login.state === 'signed_in') && (
          <button type="button" className={`btn btn-sm ${usable ? '' : 'btn-primary'}`} disabled={busy} onClick={() => signIn(login.state === 'signed_in')}>
            <LogIn size={13} />
            <span>{login.state === 'signed_in' ? t('Use another account') : t('Sign in')}</span>
          </button>
        )}
        {takesKey && (
          <button
            type="button"
            className="btn btn-sm"
            aria-expanded={keyOpen}
            onClick={() => {
              if (!keyOpen) {
                setBaseUrl(login.baseUrl || '');
                setModel(login.model || '');
                setPlanUrl(login.planUrl || PLAN_ADDRESS);
              }
              setKeyOpen((on) => !on);
            }}
          >
            <KeyRound size={13} />
            <span>{t('Use an API key')}</span>
          </button>
        )}
        <button type="button" className="btn btn-sm" disabled={busy} onClick={() => run('acp.check', {}, t('Could not check the brain'))}>
          <Check size={13} />
          <span>{login.kind === 'qwen' || login.kind === 'qwen-plan' ? t('Test session') : t('Check that it answers')}</span>
        </button>
      </div>

      {takesKey && keyOpen && (
        <form
          className="brain-login"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!key.trim()) return;
            const args = {
              key: key.trim(),
              ...(chosen ? { provider: chosen } : {}),
              ...(own ? { baseUrl: baseUrl.trim(), model: model.trim() } : {}),
              ...(plan ? { baseUrl: planUrl.trim() } : {}),
            };
            if (await run('acp.api_key', args, t('Could not save the key'))) {
              setKey('');
              setKeyOpen(false);
              // A saved key says nothing yet: ask right away whether it works.
              await run('acp.check', {}, t('Could not check the brain'));
            }
          }}
        >
          {providers.length > 1 && (
            <div className="field">
              <label className="field-label" htmlFor={`${id}-provider`}>
                {t('Provider')}
              </label>
              <select id={`${id}-provider`} className="select" value={chosen} onChange={(e) => setProvider(e.target.value)}>
                {providers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.refused ? t('{name} (refused)', { name: p.name }) : p.connected ? t('{name} (connected)', { name: p.name }) : p.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          {plan && (
            <details className="field">
              <summary className="field-label">{t('Advanced')}</summary>
              <label className="field-label" htmlFor={`${id}-plan-url`}>
                {t('Base URL')}
              </label>
              <input
                id={`${id}-plan-url`}
                className="input mono"
                type="url"
                inputMode="url"
                autoComplete="url"
                spellCheck={false}
                value={planUrl}
                onChange={(e) => setPlanUrl(e.target.value)}
              />
              <span className="field-hint">{t('Weave fetches the models of your plan with this key. You pick one per agent.')}</span>
            </details>
          )}
          {own && (
            <>
              <div className="field">
                <label className="field-label" htmlFor={`${id}-base-url`}>
                  {t('Base URL')}
                </label>
                <input
                  id={`${id}-base-url`}
                  className="input mono"
                  type="url"
                  inputMode="url"
                  autoComplete="url"
                  spellCheck={false}
                  placeholder="https://openrouter.ai/api/v1"
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                />
                <span className="field-hint">{t('For Alibaba, OpenRouter, or your own OpenAI-compatible address.')}</span>
              </div>
              <div className="field">
                <label className="field-label" htmlFor={`${id}-model`}>
                  {t('Model')}
                </label>
                <input
                  id={`${id}-model`}
                  className="input mono"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="qwen/qwen3-coder-next"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                />
              </div>
            </>
          )}
          <div className="field">
            <label className="field-label" htmlFor={`${id}-key`}>
              {t('API key')}
            </label>
            <input
              id={`${id}-key`}
              className="input mono"
              type="password"
              autoComplete="off"
              spellCheck={false}
              value={key}
              onChange={(e) => setKey(e.target.value)}
            />
            <span className="field-hint">{plan ? t('Use the key of your Token Plan, not a regular Alibaba key.') : t('The provider bills use of a key separately from a subscription.')}</span>
          </div>
          <div className="brain-login-row">
            <button type="submit" className="btn btn-primary btn-sm" disabled={busy || !key.trim()}>
              {t('Save key')}
            </button>
          </div>
        </form>
      )}

      {login.state === 'api_key' && providers.length === 0 && (
        <div className="brain-login-row">
          <button type="button" className="btn btn-sm" disabled={busy} onClick={() => run('acp.api_key', { key: '' }, t('Could not remove the key'))}>
            {t('Remove key')}
          </button>
        </div>
      )}
      {kept.length > 0 && (
        <div className="brain-login-row">
          {kept.map((p) => (
            <button
              key={p.id}
              type="button"
              className="btn btn-sm"
              disabled={busy}
              onClick={() => run('acp.api_key', { key: '', provider: p.id }, t('Could not remove the key'))}
            >
              {t('Remove {name} key', { name: p.name })}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
