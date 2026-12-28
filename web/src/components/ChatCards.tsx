import React, { useEffect, useId, useRef, useState } from 'react';
import { Check, Monitor } from 'lucide-react';
import { errorText, formatMoment, formatNumber } from '../lib/format';
import { useBrowserFrame } from '../lib/frames';
import { startMcpSignIn } from '../lib/mcpSignIn';
import { safeHttpUrl } from '../lib/url';
import { useWeave } from '../state/store';
import { serverText, t } from '../i18n';
import type { Message } from '../types/protocol';
import { SpoolMark } from './SpoolMark';

type Card = Record<string, unknown>;
interface CardProps {
  msg: Message;
  card: Card;
  /** The person hasn't said anything since, so it can still be answered. */
  live: boolean;
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const list = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const shortAddress = (address: string) => address.replace(/^https?:\/\//, '').replace(/\/mcp$/, '');

function toolsLine(count: number): string {
  if (!count) return t('Connected');
  return count === 1 ? t('Connected, 1 tool') : t('Connected, {count} tools', { count: formatNumber(count) });
}

/** One command at a time, with what went wrong kept on the card. */
function useAnswer() {
  const { cmd } = useWeave();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (work: () => Promise<unknown>): Promise<boolean> => {
    setBusy(true);
    setError('');
    try {
      await work();
      return true;
    } catch (err) {
      setError(errorText(err));
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { cmd, busy, error, run };
}

/** Leaves for a server's sign-in page by itself, once, when this tab asked for the connection. */
function useSignIn(msg: Message, server: string, wanted: boolean, run: (work: () => Promise<unknown>) => Promise<boolean>) {
  const { cmd } = useWeave();
  const asked = useRef(false);
  const signIn = () => run(() => startMcpSignIn(cmd, server, msg.conversation));
  const latest = useRef(signIn);
  latest.current = signIn;
  useEffect(() => {
    if (!wanted || !asked.current) return;
    asked.current = false;
    void latest.current();
  }, [wanted]);
  return { asked, signIn };
}

interface ServerCardProps {
  name: string;
  icon?: string;
  address?: string;
  on?: boolean;
  status: string;
  bad?: boolean;
  buttons?: React.ReactNode;
  children?: React.ReactNode;
  onSubmit?: () => void;
}

/** One look for every app an agent wants: its mark, its name, how it stands, and what to press. */
const ServerCard: React.FC<ServerCardProps> = ({ name, icon, address, on, status, bad, buttons, children, onSubmit }) => (
  <form
    className="action-card server-card"
    autoComplete="off"
    onSubmit={(e) => {
      e.preventDefault();
      onSubmit?.();
    }}
  >
    <div className="server-card-row">
      <SpoolMark entry={{ name, icon_svg: icon }} on={on} tone={on ? 'ok' : undefined} />
      <div className="server-card-text">
        <strong>{name}</strong>
        {address && <small>{address}</small>}
        <span className={bad ? 'bad' : ''} role="status">{status}</span>
      </div>
      {buttons && <div className="server-card-buttons">{buttons}</div>}
    </div>
    {children}
  </form>
);

const KeyField: React.FC<{ label: string; placeholder?: string; value: string; onChange: (value: string) => void }> = ({ label, placeholder, value, onChange }) => {
  const id = useId();
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>{label}</label>
      <input id={id} className="input" type="password" autoComplete="new-password" required placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
};

interface AskedApp {
  toolkit: string;
  name?: string;
  status?: string;
  link?: string;
  why?: string;
}

/** An app an agent asks to use: Connect does the whole thing, and the agent goes on by itself. */
const ConnectCard: React.FC<CardProps> = ({ msg, card, live }) => {
  const { sendMessage } = useWeave();
  const { cmd, busy, error, run } = useAnswer();
  const [typed, setTyped] = useState<Record<string, string>>({});
  const state = str(card.state);
  const said = serverText(str(card.said));
  const server = str(card.server);
  const name = str(card.name) || server;
  const secrets = list<{ name: string; label?: string; placeholder?: string }>(card.secrets);
  const { asked, signIn } = useSignIn(msg, server, state === 'sign_in' && !said, run);
  const where = { message: msg.id, card: str(card.id) };
  const open = state === 'asking' || state === 'failed';

  const connect = async () => {
    if (state === 'sign_in') return void signIn();
    asked.current = true;
    const ok = await run(() => cmd('spool.connect', { ...where, ...(secrets.length ? { secrets: typed } : {}) }));
    if (ok) setTyped({});
    else asked.current = false;
  };
  const connectApp = (app: AskedApp) => {
    // Opened by the press itself, or the browser holds the new tab back.
    const tab = window.open('', '_blank');
    void run(async () => {
      try {
        const known = safeHttpUrl(app.link);
        const res = known ? { link: known } : await cmd<{ link?: string }>('spool.app', { ...where, toolkit: app.toolkit });
        const link = safeHttpUrl(res?.link);
        if (!link) return tab?.close();
        if (!tab) return window.location.assign(link);
        tab.opener = null;
        tab.location.href = link;
      } catch (err) {
        tab?.close();
        throw err;
      }
    });
  };

  const forAgents = list<{ name: string }>(card.agents).map((a) => a.name).join(', ');
  const status =
    error ||
    (state === 'connected' ? toolsLine(list(card.tools).length)
      : state === 'connecting' || busy ? t('Connecting...')
      : state === 'sign_in' ? said || t('Waiting for you to sign in')
      : state === 'failed' ? said || t('Not working')
      : forAgents ? t('For {names}', { names: forAgents }) : t('Not connected'));
  const apps = state === 'connected' ? list<AskedApp>(card.apps) : [];

  return (
    <ServerCard
      name={name}
      icon={str(card.icon_svg)}
      address={shortAddress(str(card.address))}
      on={state === 'connected'}
      status={status}
      bad={Boolean(error) || state === 'failed' || (state === 'sign_in' && Boolean(said))}
      onSubmit={() => void connect()}
      buttons={(open || state === 'sign_in') && (
        <>
          {live && (
            <button type="button" className="btn" disabled={busy} onClick={() => void run(() => sendMessage(msg.conversation, t('Not now. Go on without {name}.', { name })))}>
              {t('Not now')}
            </button>
          )}
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {state === 'failed' ? t('Try again') : state === 'sign_in' ? t('Sign in') : t('Connect')}
          </button>
        </>
      )}
    >
      {open && secrets.map((s) => (
        <KeyField key={s.name} label={serverText(s.label) || s.name} placeholder={serverText(s.placeholder)} value={typed[s.name] || ''} onChange={(value) => setTyped((prev) => ({ ...prev, [s.name]: value }))} />
      ))}
      {open && secrets.length > 0 && <span className="field-hint">{t('The key goes to your secrets. The agent never sees it.')}</span>}
      {apps.map((app) => (
        <div className="server-card-app" key={app.toolkit}>
          <span>
            {app.name || app.toolkit}
            {app.status === 'failed' && app.why && <small className="bad">{serverText(app.why)}</small>}
          </span>
          {app.status === 'linked' ? (
            <span className="badge badge-ok"><Check size={12} /> {t('Connected')}</span>
          ) : (
            <button type="button" className="btn btn-sm" disabled={busy} onClick={() => connectApp(app)}>
              {app.status === 'failed' ? t('Try again') : app.status === 'linking' ? t('Open the sign-in page') : t('Connect')}
            </button>
          )}
        </div>
      ))}
    </ServerCard>
  );
};

const SignInCard: React.FC<CardProps> = ({ msg, card }) => {
  const { mcpServers } = useWeave();
  const { busy, error, run } = useAnswer();
  const server = str(card.server);
  const { signIn } = useSignIn(msg, server, false, run);
  const who = mcpServers.find((s) => s.name === server)?.signed_in_as;
  const signed = who !== undefined;
  return (
    <ServerCard
      name={server}
      icon={str(card.icon_svg)}
      address={shortAddress(str(card.address))}
      on={signed}
      status={error || (signed ? (who ? t('Connected as {name}', { name: who }) : t('Signed in')) : t('Needs you to sign in'))}
      bad={Boolean(error)}
      onSubmit={() => void signIn()}
      buttons={!signed && <button type="submit" className="btn btn-primary" disabled={busy}>{t('Sign in')}</button>}
    />
  );
};

interface AddSetting {
  name: string;
  value?: string;
  secret?: string;
  have?: boolean;
}

/** A server an agent found itself, which only gets added when the person says so. */
const AddServerCard: React.FC<CardProps> = ({ msg, card }) => {
  const { mcpServers } = useWeave();
  const { cmd, busy, error, run } = useAnswer();
  const [typed, setTyped] = useState<Record<string, string>>({});
  const state = str(card.state);
  const said = serverText(str(card.said));
  const server = str(card.server);
  const settings = list<AddSetting>(card.settings);
  const wanted = [...new Set(settings.filter((s) => s.secret && !s.have).map((s) => s.secret as string))];
  const { asked, signIn } = useSignIn(msg, server, state === 'sign_in' && !said, run);
  const signed = mcpServers.find((s) => s.name === server)?.signed_in_as !== undefined;
  const on = state === 'ready' || state === 'added' || (state === 'later' && signed);
  const needsSignIn = state === 'sign_in' || (state === 'later' && !signed);

  const answer = async (what: 'add' | 'cancel' | 'later') => {
    asked.current = what === 'add';
    const ok = await run(() => cmd('mcp.add_answer', { call: str(card.call), answer: what, ...(what === 'add' && wanted.length ? { secrets: typed } : {}) }));
    if (ok) setTyped({});
    else asked.current = false;
  };
  const status =
    error ||
    (on ? toolsLine(list(card.tools).length)
      : state === 'adding' || busy ? t('Connecting...')
      : state === 'sign_in' ? said || t('Waiting for you to sign in')
      : state === 'later' ? t('Added. Sign in to use it.')
      : state === 'failed' ? t('It did not start: {why}', { why: said })
      : state === 'cancelled' ? t('Not added')
      : t('Your agent wants to add this'));
  const command = [str(card.command), ...list<string>(card.args)].join(' ').trim();

  return (
    <ServerCard
      name={server}
      icon={str(card.icon_svg)}
      address={shortAddress(str(card.address) || str(card.url)) || command}
      on={on}
      status={status}
      bad={Boolean(error) || state === 'failed' || (state === 'sign_in' && Boolean(said))}
      onSubmit={() => void (needsSignIn ? signIn() : answer('add'))}
      buttons={
        state === 'asking' ? (
          <>
            <button type="button" className="btn" disabled={busy} onClick={() => void answer('cancel')}>{t('Not now')}</button>
            <button type="submit" className="btn btn-primary" disabled={busy}>{t('Add')}</button>
          </>
        ) : needsSignIn ? (
          <>
            {state === 'sign_in' && <button type="button" className="btn" disabled={busy} onClick={() => void answer('later')}>{t('Later')}</button>}
            <button type="submit" className="btn btn-primary" disabled={busy}>{t('Sign in')}</button>
          </>
        ) : undefined
      }
    >
      {state === 'asking' && settings.some((s) => !s.secret) && (
        <dl className="card-facts">
          {settings.filter((s) => !s.secret).map((s) => <div key={s.name}><dt>{s.name}</dt><dd>{s.value}</dd></div>)}
        </dl>
      )}
      {state === 'asking' && wanted.map((secret) => (
        <KeyField key={secret} label={secret} value={typed[secret] || ''} onChange={(value) => setTyped((prev) => ({ ...prev, [secret]: value }))} />
      ))}
      {state === 'asking' && wanted.length > 0 && <span className="field-hint">{t('The key goes to your secrets. The agent never sees it.')}</span>}
    </ServerCard>
  );
};

interface FormField {
  label: string;
  kind?: string;
  required?: boolean;
  value?: unknown;
  options?: string[];
  placeholder?: string;
}

/** A few questions at once, sent as one answer. */
const FormCard: React.FC<CardProps> = ({ msg, card, live }) => {
  const { sendMessage } = useWeave();
  const { busy, error, run } = useAnswer();
  const id = useId();
  const fields = list<FormField>(card.fields);
  const sent = card.answers && typeof card.answers === 'object' ? (card.answers as Record<string, unknown>) : null;
  const [values, setValues] = useState<Record<string, unknown>>(() =>
    Object.fromEntries(fields.map((f) => [f.label, f.value ?? (f.kind === 'toggle' ? false : '')]))
  );
  const title = serverText(str(card.title));

  if (sent) {
    const shown = fields.filter((f) => sent[f.label] !== undefined);
    return (
      <div className="action-card">
        <div className="action-card-head">
          <span className="action-card-title">{title}</span>
          <span className="badge badge-ok">{t('Sent')}</span>
        </div>
        <Facts items={shown.map((f) => ({ label: f.label, value: typeof sent[f.label] === 'boolean' ? (sent[f.label] ? t('Yes') : t('No')) : String(sent[f.label]) }))} />
      </div>
    );
  }
  if (!live) return <DoneCard title={title} state={t('Not sent')} />;

  const set = (label: string, value: unknown) => setValues((prev) => ({ ...prev, [label]: value }));
  const missing = fields.some((f) => f.required && f.kind !== 'toggle' && !String(values[f.label] ?? '').trim());
  return (
    <form
      className="action-card"
      onSubmit={(e) => {
        e.preventDefault();
        if (missing || busy) return;
        const answers = Object.fromEntries(Object.entries(values).filter(([, value]) => value !== ''));
        void run(() => sendMessage(msg.conversation, '', { form: { message: msg.id, card: str(card.id), answers } }));
      }}
    >
      <div className="action-card-title">{title}</div>
      {fields.map((f, i) => {
        const optional = !f.required && f.kind !== 'toggle' && <small className="optional">{t('Optional')}</small>;
        if (f.kind === 'toggle')
          return (
            <label className="card-toggle" key={f.label}>
              <input type="checkbox" checked={Boolean(values[f.label])} onChange={(e) => set(f.label, e.target.checked)} />
              {f.label}
            </label>
          );
        if (f.kind === 'choice')
          return (
            <div className="field" key={f.label} role="group" aria-labelledby={`${id}-${i}`}>
              <span className="field-label" id={`${id}-${i}`}>{f.label} {optional}</span>
              <div className="choice-pills">
                {list<string>(f.options).map((option) => (
                  <button key={option} type="button" aria-pressed={values[f.label] === option} onClick={() => set(f.label, values[f.label] === option && !f.required ? '' : option)}>
                    {option}
                  </button>
                ))}
              </div>
            </div>
          );
        return (
          <div className="field" key={f.label}>
            <label className="field-label" htmlFor={`${id}-${i}`}>{f.label} {optional}</label>
            <input id={`${id}-${i}`} className="input" inputMode={f.kind === 'number' ? 'decimal' : undefined} placeholder={f.placeholder} value={String(values[f.label] ?? '')} onChange={(e) => set(f.label, e.target.value)} />
          </div>
        );
      })}
      {error && <p className="action-card-note bad" role="alert">{error}</p>}
      <div className="action-card-footer">
        <button type="submit" className="btn btn-primary" disabled={busy || missing}>{t('Send')}</button>
      </div>
    </form>
  );
};

const Facts: React.FC<{ items: { label: string; value: string }[] }> = ({ items }) => (
  <dl className="card-facts">
    {items.map((item, i) => <div key={i}><dt>{item.label}</dt><dd>{item.value}</dd></div>)}
  </dl>
);

const DoneCard: React.FC<{ title: string; state: string; ok?: boolean }> = ({ title, state, ok }) => (
  <div className="action-card">
    <div className="action-card-head">
      <span className="action-card-title">{title}</span>
      <span className={`badge ${ok ? 'badge-ok' : ''}`}>{state}</span>
    </div>
  </div>
);

const ShownCard: React.FC<{ card: Card }> = ({ card }) => {
  const title = serverText(str(card.title));
  const type = str(card.type);
  if (type === 'progress') {
    const percent = Math.round(Math.min(1, Math.max(0, Number(card.value) || 0)) * 100);
    const label = str(card.label);
    return (
      <div className="action-card">
        <div className="action-card-head">
          <span className="action-card-title">{title || label}</span>
          <span className="tabular">{percent}%</span>
        </div>
        {title && label && <p className="action-card-note">{label}</p>}
        <progress className="card-progress" max={100} value={percent} aria-label={title || label} />
      </div>
    );
  }
  if (type === 'table') {
    return (
      <div className="action-card">
        {title && <div className="action-card-title">{title}</div>}
        <div className="card-table" tabIndex={0} role="group" aria-label={title || t('Table')}>
          <table>
            <thead><tr>{list<unknown>(card.columns).map((c, i) => <th key={i}>{String(c)}</th>)}</tr></thead>
            <tbody>{list<unknown[]>(card.rows).map((row, i) => <tr key={i}>{list<unknown>(row).map((c, k) => <td key={k}>{String(c)}</td>)}</tr>)}</tbody>
          </table>
        </div>
      </div>
    );
  }
  if (type === 'checklist') {
    const items = list<{ text: string; done?: boolean }>(card.items);
    return (
      <div className="action-card">
        <div className="action-card-head">
          <span className="action-card-title">{title}</span>
          <span className="field-hint tabular">{t('{done} of {count}', { done: items.filter((i) => i.done).length, count: items.length })}</span>
        </div>
        <ul className="card-checks">
          {items.map((item, i) => (
            <li key={i} className={item.done ? 'done' : ''}>
              <span className="card-check" role="img" aria-label={item.done ? t('Done') : t('Not done')}>{item.done && <Check size={11} strokeWidth={3} />}</span>
              {item.text}
            </li>
          ))}
        </ul>
      </div>
    );
  }
  return (
    <div className="action-card">
      {title && <div className="action-card-title">{title}</div>}
      <Facts items={list<{ label: string; value: string }>(card.items)} />
    </div>
  );
};

const AccessCard: React.FC<CardProps> = ({ card }) => {
  const { cmd, busy, error, run } = useAnswer();
  const title = serverText(str(card.title));
  const state = str(card.state);
  if (state !== 'asking') {
    const done: Record<string, string> = { allowed: t('Allowed'), ask: t('Ask every time'), once: t('Just this once'), declined: t('Not now') };
    return <DoneCard title={title} state={done[state] || t('Not answered')} ok={state === 'allowed' || state === 'once'} />;
  }
  const labels: Record<string, string> = { allow: t('Allow'), ask: t('Ask every time'), once: t('Just this once'), not_now: t('Not now') };
  const where = str(card.folder) || [str(card.device_name), str(card.host)].filter(Boolean).join(', ');
  return (
    <div className="action-card">
      <div className="action-card-title">{title}</div>
      {where && <p className="action-card-note">{where}</p>}
      {str(card.note) && <p className="action-card-note">{serverText(str(card.note))}</p>}
      {error && <p className="action-card-note bad" role="alert">{error}</p>}
      <div className="action-card-footer">
        {list<string>(card.actions).filter((a) => labels[a]).map((a, i) => (
          <button key={a} type="button" className={`btn ${i === 0 ? 'btn-primary' : ''}`} disabled={busy} onClick={() => void run(() => cmd('access.answer', { call: str(card.call), answer: a }))}>
            {labels[a]}
          </button>
        ))}
      </div>
    </div>
  );
};

const InstallCard: React.FC<CardProps> = ({ msg, card }) => {
  const { cmd, busy, error, run } = useAnswer();
  const state = str(card.state);
  const name = str(card.name);
  const answer = (what: 'install' | 'not_now') => void run(() => cmd('shop.install_answer', { message: msg.id, card: str(card.id), answer: what }));
  const status =
    error ||
    (state === 'installed' ? t('Installed')
      : state === 'installing' || busy ? t('Installing...')
      : state === 'declined' ? t('Not installed')
      : state === 'failed' ? serverText(str(card.said)) || t('Failed')
      : t('By {author}', { author: str(card.author) }));
  return (
    <ServerCard
      name={name}
      on={state === 'installed'}
      status={status}
      bad={Boolean(error) || state === 'failed'}
      onSubmit={() => answer('install')}
      buttons={(state === 'asking' || state === 'failed') && (
        <>
          <button type="button" className="btn" disabled={busy} onClick={() => answer('not_now')}>{t('Not now')}</button>
          <button type="submit" className="btn btn-primary" disabled={busy}>{state === 'failed' ? t('Try again') : t('Install')}</button>
        </>
      )}
    >
      {state === 'asking' && str(card.description) && <p className="action-card-note">{str(card.description)}</p>}
      {state === 'asking' && list<string>(card.can_do).length > 0 && (
        <ul className="card-can">{list<string>(card.can_do).map((line) => <li key={line}>{serverText(line)}</li>)}</ul>
      )}
    </ServerCard>
  );
};

const VoiceCard: React.FC<CardProps> = ({ msg, card }) => {
  const { cmd, busy, error, run } = useAnswer();
  const [key, setKey] = useState('');
  const engine = (card.engine || {}) as { name?: string };
  const set = str(card.state) === 'set';
  const name = str(engine.name) || str(card.service) || serverText(str(card.title));
  const save = async () => {
    if (await run(() => cmd('voice.card', { message: msg.id, card: str(card.id), key: key.trim() }))) setKey('');
  };
  return (
    <ServerCard name={name} on={set} status={error || (set ? t('Connected') : serverText(str(card.said)) || serverText(str(card.title)))} bad={Boolean(error)} onSubmit={() => void save()}
      buttons={!set && <button type="submit" className="btn btn-primary" disabled={busy || !key.trim()}>{t('Connect')}</button>}
    >
      {!set && <KeyField label={t('API key')} value={key} onChange={setKey} />}
      {!set && <span className="field-hint">{t('The key goes to your secrets. The agent never sees it.')}</span>}
    </ServerCard>
  );
};

interface DraftRow {
  key: string;
  label: string;
  value: string;
  edit?: boolean;
}

/** An email or message that waits for the person: nothing goes out before Send. */
const DraftCard: React.FC<CardProps> = ({ msg, card }) => {
  const { cmd, busy, error, run } = useAnswer();
  const id = useId();
  const [now, setNow] = useState(Date.now);
  const [edits, setEdits] = useState<Record<string, string> | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const state = str(card.state);
  const until = Number(card.until) || 0;
  const rows = list<DraftRow>(card.rows);
  const accounts = list<{ id: string; who: string }>(card.accounts);
  const account = str(card.account);
  const counting = state === 'sending' && until > now;
  useEffect(() => {
    if (state !== 'sending') return;
    setNow(Date.now());
    if (until <= Date.now()) return;
    const timer = window.setInterval(() => {
      setNow(Date.now());
      if (Date.now() >= until) window.clearInterval(timer);
    }, 250);
    return () => window.clearInterval(timer);
  }, [state, until]);

  const answer = async (what: string, more: Card = {}) => {
    const withEdits = edits && (what === 'send' || what === 'retry') ? { edits } : {};
    const ok = await run(() => cmd('draft.answer', { message: msg.id, card: str(card.id), answer: what, ...withEdits, ...more }));
    if (ok && what !== 'account') {
      setEdits(null);
      setNote(null);
    }
  };
  const valueOf = (key: string) => rows.find((r) => r.key === key)?.value || '';
  const body = str(card.body);
  const line = [valueOf('subject') || body.replace(/\s+/g, ' ').slice(0, 60), valueOf('to')].filter(Boolean).join(', ');
  const problem = error && <p className="action-card-note bad" role="alert">{error}</p>;

  if (state === 'sent' || state === 'rejected' || state === 'later' || state === 'sending') {
    const status =
      state === 'sent' ? t('Sent')
        : state === 'rejected' ? t('Rejected')
        : state === 'later' ? t('Goes {when}', { when: formatMoment(Number(card.at)) })
        : counting ? t('Sending in {seconds}s', { seconds: Math.ceil((until - now) / 1000) }) : t('Sending...');
    return (
      <div className="action-card">
        <div className="action-card-head">
          <span className="action-card-title">{line}</span>
          <span className={`badge tabular ${state === 'sent' ? 'badge-ok' : ''}`}>{status}</span>
        </div>
        {problem}
        {(counting || state === 'later') && (
          <div className="action-card-footer">
            <button type="button" className="btn" disabled={busy} onClick={() => void answer('undo')}>{t('Undo')}</button>
          </div>
        )}
      </div>
    );
  }

  const failed = state === 'failed';
  const picks = accounts.length > 1;
  const edit = (key: string, value: string) => setEdits((prev) => ({ ...prev, [key]: value }));
  return (
    <form
      className="action-card draft-card"
      onSubmit={(e) => {
        e.preventDefault();
        void answer(failed ? 'retry' : 'send');
      }}
    >
      <div className="action-card-title">{serverText(str(card.title)) || t('Draft')}</div>
      <dl className="card-facts">
        {picks && (
          <div>
            <dt><label htmlFor={`${id}-from`}>{t('From')}</label></dt>
            <dd>
              <select id={`${id}-from`} className="select" value={account} disabled={busy} onChange={(e) => void answer('account', { account: e.target.value })}>
                {!account && <option value="">{t('Choose an account')}</option>}
                {accounts.map((a) => <option key={a.id} value={a.id}>{a.who || a.id}</option>)}
              </select>
            </dd>
          </div>
        )}
        {rows.filter((r) => !(picks && r.key === 'from')).map((row) => (
          <div key={row.key}>
            <dt>{edits && row.edit ? <label htmlFor={`${id}-${row.key}`}>{serverText(row.label)}</label> : serverText(row.label)}</dt>
            <dd>{edits && row.edit ? <input id={`${id}-${row.key}`} className="input" value={edits[row.key] ?? row.value} onChange={(e) => edit(row.key, e.target.value)} /> : row.value}</dd>
          </div>
        ))}
      </dl>
      {edits
        ? <textarea className="textarea" rows={8} aria-label={t('Message')} value={edits.body ?? body} onChange={(e) => edit('body', e.target.value)} />
        : <p className="draft-body">{body}</p>}
      {failed && <p className="action-card-note bad">{serverText(str(card.why)) || t('Failed')}</p>}
      {failed && str(card.details) && <details className="more-options"><summary>{t('Details')}</summary><pre className="action-card-code">{str(card.details)}</pre></details>}
      {problem}
      {note !== null && (
        <div className="field">
          <label className="field-label" htmlFor={`${id}-note`}>{t('What should be different?')} <small className="optional">{t('Optional')}</small></label>
          <input id={`${id}-note`} className="input" autoFocus value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
      )}
      <div className="action-card-footer">
        {note !== null ? (
          <>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void answer('reject', { note })}>{t('Reject')}</button>
            <button type="button" className="btn" disabled={busy} onClick={() => setNote(null)}>{t('Cancel')}</button>
          </>
        ) : (
          <>
            <button type="submit" className="btn btn-primary" disabled={busy || (picks && !account)}>{failed ? t('Try again') : t('Send')}</button>
            {edits
              ? <button type="button" className="btn" disabled={busy} onClick={() => setEdits(null)}>{t('Cancel')}</button>
              : <button type="button" className="btn" disabled={busy} onClick={() => setEdits({})}>{t('Edit')}</button>}
            {!edits && <button type="button" className="btn" disabled={busy} onClick={() => setNote('')}>{t('Reject')}</button>}
          </>
        )}
      </div>
    </form>
  );
};

const CARDS: Record<string, React.FC<CardProps>> = {
  spool_connect: ConnectCard,
  sign_in: SignInCard,
  mcp_add: AddServerCard,
  form: FormCard,
  checklist: ShownCard,
  table: ShownCard,
  progress: ShownCard,
  facts: ShownCard,
  access: AccessCard,
  shop_install: InstallCard,
  voice_setup: VoiceCard,
  draft: DraftCard,
};

export const chatCard = (type: string): React.FC<CardProps> | undefined => (Object.hasOwn(CARDS, type) ? CARDS[type] : undefined);

/** The agent's browser needs a person: what it sees, why, and the two ways to answer. */
export const ComputerCard: React.FC<{ agentId: string; onOpen: () => void }> = ({ agentId, onOpen }) => {
  const { browserStates, demoMode, wsStatus } = useWeave();
  const { cmd, busy, error, run } = useAnswer();
  const frame = useBrowserFrame(agentId);
  const state = browserStates[agentId];
  const person = Boolean(state?.person);

  // Only looks along: it never starts a browser, and the side panel takes the picture over.
  useEffect(() => {
    if (demoMode || wsStatus !== 'connected') return;
    cmd('browser.watch', { agent: agentId, on: true, follow: true, width: 1280, height: 800 }).catch(() => {});
    return () => {
      cmd('browser.watch', { agent: agentId, on: false }).catch(() => {});
    };
  }, [agentId, cmd, demoMode, wsStatus]);

  return (
    <section className="action-card computer-card" aria-label={t('Computer')}>
      <div className="action-card-head">
        <span className="action-card-title"><Monitor size={16} /> {t('Computer')}</span>
        <span className="badge badge-warn">{t('Needs you')}</span>
      </div>
      <button type="button" className="computer-card-view" aria-label={t('Open the browser')} onClick={onOpen}>
        {frame ? <img src={frame.url} alt="" /> : <Monitor size={28} />}
      </button>
      <p className="action-card-note">{state?.asked}</p>
      {error && <p className="action-card-note bad" role="alert">{error}</p>}
      <div className="action-card-footer">
        <button type="button" className="btn btn-primary" disabled={busy} onClick={async () => {
          if (person || (await run(() => cmd('browser.take', { agent: agentId })))) onOpen();
        }}>
          {t('Take over')}
        </button>
        <button type="button" className="btn" disabled={busy} onClick={() => void run(() => cmd('browser.give', { agent: agentId }))}>
          {person ? t("I'm done") : t('Skip')}
        </button>
      </div>
    </section>
  );
};
