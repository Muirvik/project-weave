import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, Menu, Plus, Search } from 'lucide-react';
import { errorText } from '../lib/format';
import { startMcpSignIn } from '../lib/mcpSignIn';
import { categoriesOf, entryStatus, FEATURED, formGaps, matches, rememberEntry, serverName, serversOf, serverStatus, takeEntry, waitingEntry, type SpoolStatus } from '../lib/spools';
import { safeHttpUrl } from '../lib/url';
import { useWeave } from '../state/store';
import type { CatalogConnect, CatalogEntry, CatalogField, CatalogSecret, McpServerItem } from '../types/protocol';
import { Dialog, LoadNote, TabPanel, Tabs, useConfirm, useLoad } from './ui';
import { SetAction, SetGroup, SetRow, SetSwitch } from './SettingRows';
import { ShopPanel } from './ShopPanel';
import { SpoolMark } from './SpoolMark';
import { msg, serverText, t } from '../i18n';

const StatusLine: React.FC<{ status: SpoolStatus }> = ({ status }) => (
  <span className="spool-status">
    <span className={`status-dot ${status.tone}`} aria-hidden="true" />
    {status.text}
  </span>
);

const EntryCard: React.FC<{ entry: CatalogEntry; servers: McpServerItem[]; wide?: boolean; onOpen: () => void }> = ({ entry, servers, wide, onOpen }) => {
  const status = entryStatus(servers);
  return (
    <button type="button" className={`spool-card ${wide ? 'wide' : ''}`} onClick={onOpen}>
      <SpoolMark entry={entry} on={servers.length > 0} tone={status?.tone} />
      <span className="spool-card-text">
        <strong>{entry.name}</strong>
        {wide && <small>{serverText(entry.description)}</small>}
        {!wide && entry.community && <small>{t('Community')}</small>}
      </span>
      {status && <span className="sr-only">{status.text}</span>}
    </button>
  );
};

const FormFields: React.FC<{
  fields: CatalogField[];
  secrets: CatalogSecret[];
  values: Record<string, string>;
  onChange: (name: string, value: string) => void;
}> = ({ fields, secrets, values, onChange }) => (
  <>
    {fields.map((f) => (
      <div className="field" key={f.name}>
        <label className="field-label" htmlFor={`spool-${f.name}`}>{serverText(f.label)}</label>
        {f.choices?.length ? (
          <select id={`spool-${f.name}`} className="select" value={values[f.name] ?? f.default ?? f.choices[0]} onChange={(e) => onChange(f.name, e.target.value)}>
            {f.choices.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        ) : (
          <input id={`spool-${f.name}`} className="input" value={values[f.name] ?? f.default ?? ''} placeholder={f.placeholder} onChange={(e) => onChange(f.name, e.target.value)} />
        )}
        {f.description && <span className="field-hint">{serverText(f.description)}</span>}
      </div>
    ))}
    {secrets.map((s) => (
      <div className="field" key={s.name}>
        <label className="field-label" htmlFor={`spool-${s.name}`}>
          {serverText(s.label)}
          {s.optional && !s.have ? ` (${t('optional')})` : ''}
        </label>
        <input
          id={`spool-${s.name}`}
          type="password"
          autoComplete="off"
          className="input mono"
          value={values[s.name] ?? ''}
          placeholder={s.have ? t('Saved') : s.placeholder}
          onChange={(e) => onChange(s.name, e.target.value)}
        />
        {s.description && <span className="field-hint">{serverText(s.description)}</span>}
      </div>
    ))}
  </>
);

/** Which agents may use a connected app: all of them, or the ones picked. */
const AgentPick: React.FC<{ server: string; onDone: () => void }> = ({ server, onDone }) => {
  const { agents, cmd, refreshMcp } = useWeave();
  const open = agents.filter((a) => !a.private);
  const [all, setAll] = useState(true);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const done = async () => {
    setBusy(true);
    setError('');
    try {
      await cmd('mcp.agents', { name: server, agents: all ? [] : picked, everyone: all });
      await refreshMcp();
      onDone();
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };
  return (
    <>
      <SetGroup title={t('Who may use it')}>
        <SetRow label={t('All agents')} about={t('Also agents you make later')} htmlFor="spool-all">
          <input id="spool-all" type="checkbox" role="switch" checked={all} onChange={(e) => setAll(e.target.checked)} />
        </SetRow>
        {!all &&
          open.map((a) => (
            <SetRow key={a.id} label={a.name} htmlFor={`spool-agent-${a.id}`}>
              <input
                id={`spool-agent-${a.id}`}
                type="checkbox"
                role="switch"
                checked={picked.includes(a.id)}
                onChange={(e) => setPicked((prev) => (e.target.checked ? [...prev, a.id] : prev.filter((id) => id !== a.id)))}
              />
            </SetRow>
          ))}
      </SetGroup>
      {error && <div className="alert-box" role="alert">{error}</div>}
      <div className="modal-foot">
        <button type="button" className="btn btn-primary" disabled={busy || (!all && !picked.length)} onClick={() => void done()}>
          {busy ? t('Saving...') : t('Done')}
        </button>
      </div>
    </>
  );
};

/** One app: what it does, its connections, and connecting it. */
const EntryDialog: React.FC<{ entry: CatalogEntry; onClose: () => void; onChanged: () => void }> = ({ entry, onClose, onChanged }) => {
  const { cmd, connecting, mcpServers, pushToast } = useWeave();
  const mine = serversOf(entry, mcpServers);
  const [step, setStep] = useState<CatalogConnect | null>(null);
  const [another, setAnother] = useState(false);
  const [own, setOwn] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [links, setLinks] = useState<Record<string, string>>({});
  const seen = useRef(connecting);

  const signIn = async (server: string) => {
    try {
      rememberEntry(entry.id);
      await startMcpSignIn(cmd, server);
    } catch (err) {
      takeEntry();
      setStep(null);
      setError(errorText(err));
    }
  };

  const follow = (next: CatalogConnect) => {
    setStep(next);
    if (next.step === 'failed') setError(serverText(next.said) || t('It could not be connected.'));
    if (next.step === 'done') onChanged();
    if (next.step === 'sign_in') void signIn(next.server);
  };

  useEffect(() => {
    if (!connecting || connecting === seen.current || connecting.entry !== entry.id) return;
    // A sign-in that already started leaves this page: the same step again changes nothing.
    if (connecting.step === seen.current?.step && connecting.server === seen.current.server && connecting.step === 'sign_in') return;
    seen.current = connecting;
    follow(connecting);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connecting, entry.id]);

  const from = own && entry.own ? entry.own : entry;
  const fields = from.fields || [];
  const secrets = from.secrets || [];
  const signInKind = from.sign_in;
  const working = step?.step === 'adding' || step?.step === 'sign_in';
  const showForm = (!mine.length || another) && step?.step !== 'agents' && step?.step !== 'done';

  const connect = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const gap = formGaps(fields, secrets, values);
    if (gap) {
      setError(t('Fill in {label}', { label: gap }));
      return;
    }
    setError('');
    setStep({ entry: entry.id, server: '', step: 'adding' });
    try {
      const pick = (names: string[]) => Object.fromEntries(names.filter((n) => values[n]?.trim()).map((n) => [n, values[n].trim()]));
      const chosen = name.trim() || (another ? serverName(entry.id, values, mcpServers) : '');
      const res = await cmd<{ connect?: CatalogConnect }>('catalog.connect', {
        ...(entry.registry ? { registry: entry.registry, ...(entry.version ? { version: entry.version } : {}) } : { id: entry.id }),
        fields: pick(fields.map((f) => f.name)),
        secrets: pick(secrets.map((s) => s.name)),
        ...(own ? { own: true } : {}),
        ...(chosen ? { name: chosen } : {}),
      });
      // The frames can be ahead of the answer.
      if (res?.connect) setStep((prev) => (prev?.step === 'adding' && !prev.server ? res.connect! : prev));
      if (res?.connect && (res.connect.step === 'sign_in' || res.connect.step === 'failed')) follow(res.connect);
    } catch (err) {
      setStep(null);
      setError(errorText(err));
    }
  };

  const linkApp = async (toolkit: string) => {
    try {
      const res = await cmd<{ link?: string }>('catalog.app', { server: mine[0]?.name || '', toolkit });
      const url = safeHttpUrl(res?.link);
      if (url) setLinks((prev) => ({ ...prev, [toolkit]: url }));
      onChanged();
    } catch (err) {
      pushToast(t('Could not connect the app'), errorText(err), 'bad');
    }
  };

  const tools = entry.tools || [];
  const button = signInKind === 'oauth' ? t('Sign in with {name}', { name: entry.name }) : t('Connect');

  return (
    <Dialog title={entry.name} onClose={onClose} width={520} dirty={Object.values(values).some(Boolean)}>
      <div className="modal-form spool-dialog">
        <div className="spool-about">
          <SpoolMark entry={entry} on={mine.length > 0} />
          <div>
            <p>{serverText(entry.description)}</p>
            <span className="field-hint">
              {entry.maker && t('by {maker}', { maker: entry.maker })}
              {entry.community && <> · {t('Community')}</>}
              {safeHttpUrl(entry.website) && (
                <a href={safeHttpUrl(entry.website)!} target="_blank" rel="noopener noreferrer">
                  {t('Website')} <ExternalLink size={11} aria-hidden="true" />
                </a>
              )}
            </span>
          </div>
        </div>

        {entry.note && <p className="field-hint">{serverText(entry.note)}</p>}
        {step?.step === 'agents' && step.server ? (
          <AgentPick server={step.server} onDone={() => { onChanged(); onClose(); }} />
        ) : (
          <>
            {mine.length > 0 && (
              <SetGroup title={t('Connected')}>
                {mine.map((s) => <ServerRow key={s.name} server={s} onChanged={onChanged} />)}
              </SetGroup>
            )}

            {(entry.apps || []).length > 0 && mine.length > 0 && (
              <SetGroup title={t('Connect apps')}>
                {entry.apps!.map((app) => (
                  <SetRow key={app.toolkit} label={app.name || app.toolkit} about={serverText(app.why) || undefined}>
                    {app.status === 'linked' ? (
                      <StatusLine status={{ tone: 'ok', text: t('Connected') }} />
                    ) : links[app.toolkit] || safeHttpUrl(app.link) ? (
                      <a className="btn btn-sm" href={links[app.toolkit] || safeHttpUrl(app.link)!} target="_blank" rel="noopener noreferrer">{t('Open the sign-in page')}</a>
                    ) : (
                      <button type="button" className="btn btn-sm" onClick={() => void linkApp(app.toolkit)}>{t('Connect')}</button>
                    )}
                  </SetRow>
                ))}
              </SetGroup>
            )}

            {tools.length > 0 && (
              <SetGroup title={t('Tools')}>
                <div className="spool-tools">
                  {(showAll ? tools : tools.slice(0, 8)).map((tool) => (
                    <span key={tool.name} className="spool-tool">
                      <code>{tool.name}</code>
                      <small>{tool.kind === 'read' ? t('Reads') : tool.kind === 'change' ? t('Changes things') : ''}</small>
                    </span>
                  ))}
                  {tools.length > 8 && !showAll && (
                    <button type="button" className="btn btn-sm" onClick={() => setShowAll(true)}>{t('Show all {count}', { count: tools.length })}</button>
                  )}
                </div>
              </SetGroup>
            )}

            {entry.unsupported ? (
              <div className="alert-box">{serverText(entry.unsupported)}</div>
            ) : showForm ? (
              <form className="modal-form" onSubmit={connect} noValidate>
                <FormFields fields={fields} secrets={secrets} values={values} onChange={(key, value) => setValues((prev) => ({ ...prev, [key]: value }))} />
                {another && (
                  <div className="field">
                    <label className="field-label" htmlFor="spool-name">{t('Name for this connection')}</label>
                    <input id="spool-name" className="input mono" value={name} placeholder={serverName(entry.id, values, mcpServers)} onChange={(e) => setName(e.target.value)} />
                  </div>
                )}
                {entry.own && (
                  <label className="spool-own">
                    <input type="checkbox" checked={own} onChange={(e) => { setOwn(e.target.checked); setValues({}); setError(''); }} />
                    <span>{t('Use your own {name} server', { name: entry.name })}</span>
                  </label>
                )}
                {error && <div className="alert-box" role="alert">{error}</div>}
                <div className="modal-foot">
                  {working && <span className="field-hint" role="status">{step?.step === 'sign_in' ? t('Opening the sign-in page...') : t('Connecting...')}</span>}
                  <button type="button" className="btn" onClick={another ? () => { setAnother(false); setError(''); } : onClose}>{t('Cancel')}</button>
                  <button type="submit" className="btn btn-primary" disabled={working}>{error && step?.step === 'failed' ? t('Try again') : button}</button>
                </div>
              </form>
            ) : (
              <div className="modal-foot">
                {error && <div className="alert-box" role="alert">{error}</div>}
                {entry.several && <button type="button" className="btn" onClick={() => setAnother(true)}>{t('Connect another')}</button>}
                <button type="button" className="btn btn-primary" onClick={onClose}>{t('Done')}</button>
              </div>
            )}
          </>
        )}
      </div>
    </Dialog>
  );
};

/** A connection that opens to its actions and the agents that have it. */
const ServerRow: React.FC<{ server: McpServerItem; entry?: CatalogEntry; onChanged: () => void }> = ({ server, entry, onChanged }) => {
  const { agents, cmd, pushToast, refreshMcp } = useWeave();
  const { confirm, node } = useConfirm();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const status = serverStatus(server);
  const having = server.agents || [];

  const run = async (work: () => Promise<unknown>, failed: string, ok?: string) => {
    setBusy(true);
    try {
      await work();
      if (ok) pushToast(ok, server.name, 'ok');
    } catch (err) {
      pushToast(failed, errorText(err), 'bad');
    } finally {
      setBusy(false);
      await refreshMcp().catch(() => undefined);
      onChanged();
    }
  };
  const signIn = () => {
    if (server.catalog) rememberEntry(server.catalog);
    return run(() => startMcpSignIn(cmd, server.name), t('Could not start signing in'));
  };
  const remove = async () => {
    const yes = await confirm({
      title: t('Remove {name}?', { name: server.name }),
      body: t('Your agents can no longer use it. You can connect it again later.'),
      action: t('Remove'),
    });
    if (yes) await run(() => cmd('mcp.delete', { name: server.name }), t('Could not remove it'));
  };

  return (
    <div className="spool-server">
      <SetAction icon={entry ? <SpoolMark entry={entry} on small /> : undefined} label={server.name} about={status.text} open={open} value={<span className={`status-dot ${status.tone}`} />} onClick={() => setOpen(!open)} />
      {open && (
        <div className="spool-server-open">
          <div className="spool-actions">
            {(server.status === 'sign_in' || server.sign_in === 'oauth') && !server.signed_in_as && (
              <button type="button" className="btn btn-sm" disabled={busy} onClick={() => void signIn()}>{t('Sign in')}</button>
            )}
            <button type="button" className="btn btn-sm" disabled={busy} onClick={() => void run(() => cmd('mcp.test', { name: server.name }), t('It did not answer'), t('It works'))}>
              {busy ? t('Trying...') : t('Try it')}
            </button>
            {server.catalog && (
              <button type="button" className="btn btn-sm" disabled={busy} onClick={() => void run(() => cmd('catalog.connect', { id: server.catalog, name: server.name }), t('Could not reconnect'))}>{t('Reconnect')}</button>
            )}
            {server.signed_in_as !== undefined && server.status === 'connected' && server.sign_in !== 'none' && (
              <button type="button" className="btn btn-sm" disabled={busy} onClick={() => void run(() => cmd('mcp.sign_out', { name: server.name }), t('Could not sign out'))}>{t('Sign out')}</button>
            )}
            <button type="button" className="btn btn-sm btn-danger" disabled={busy} onClick={() => void remove()}>{t('Remove')}</button>
          </div>
          {agents.filter((a) => !a.private || having.includes(a.id)).map((a) => (
            <SetSwitch
              key={a.id}
              label={a.name}
              checked={having.includes(a.id)}
              onSave={async (on) => {
                await cmd('mcp.agents', { name: server.name, agents: on ? [...having, a.id] : having.filter((id) => id !== a.id) });
                await refreshMcp();
              }}
            />
          ))}
        </div>
      )}
      {node}
    </div>
  );
};

const FindPanel: React.FC<{ entries: CatalogEntry[]; load: ReturnType<typeof useLoad>; onOpen: (entry: CatalogEntry) => void }> = ({ entries, load, onOpen }) => {
  const { cmd, mcpServers } = useWeave();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [found, setFound] = useState<{ query: string; entries: CatalogEntry[]; error: string } | null>(null);
  const wanted = query.trim();

  useEffect(() => {
    if (wanted.length < 3) {
      setFound(null);
      return;
    }
    let gone = false;
    const timer = window.setTimeout(() => {
      cmd<{ entries?: CatalogEntry[]; error?: string }>('catalog.search', { query: wanted }).then(
        (res) => !gone && setFound({ query: wanted, entries: res?.entries || [], error: serverText(res?.error) || '' }),
        (err) => !gone && setFound({ query: wanted, entries: [], error: errorText(err) })
      );
    }, 350);
    return () => {
      gone = true;
      window.clearTimeout(timer);
    };
  }, [cmd, wanted]);

  const categories = useMemo(() => categoriesOf(entries), [entries]);
  const shown = entries.filter((e) => (!category || e.category === category) && matches(e, wanted));
  const wide = wanted || category ? [] : FEATURED.map((id) => shown.find((e) => e.id === id)).filter((e): e is CatalogEntry => Boolean(e));
  const rest = shown.filter((e) => !wide.includes(e));
  const more = (found?.entries || []).filter((e) => !entries.some((x) => x.id === e.id));
  const card = (entry: CatalogEntry, big = false) => (
    <EntryCard key={entry.registry || entry.id} entry={entry} servers={serversOf(entry, mcpServers)} wide={big} onOpen={() => onOpen(entry)} />
  );

  return (
    <>
      <div className="search-wrap">
        <Search size={15} aria-hidden="true" />
        <input type="search" className="input" value={query} placeholder={t('Search apps and services')} aria-label={t('Search apps and services')} onChange={(e) => setQuery(e.target.value)} />
      </div>
      <div className="choice-pills" role="group" aria-label={t('Category')}>
        {['', ...categories].map((c) => (
          <button key={c || 'all'} type="button" aria-pressed={category === c} onClick={() => setCategory(c)}>{c ? t(c) : t('All')}</button>
        ))}
      </div>
      <LoadNote load={load} empty={!entries.length} what={msg('the list of apps')} />
      {wide.length > 0 && <div className="spool-grid wide">{wide.map((e) => card(e, true))}</div>}
      {rest.length > 0 && <div className="spool-grid">{rest.map((e) => card(e))}</div>}
      {wanted.length >= 3 && !category && (
        <section className="page-section" aria-live="polite">
          <h2 className="panel-title">{t('From the public list')}</h2>
          {found?.query !== wanted ? (
            <p className="field-hint">{t('Searching...')}</p>
          ) : found.error ? (
            <p className="field-hint">{found.error}</p>
          ) : more.length ? (
            <div className="spool-grid">{more.map((e) => card(e))}</div>
          ) : (
            <p className="field-hint">{t('Nothing found')}</p>
          )}
        </section>
      )}
      {!shown.length && entries.length > 0 && wanted.length < 3 && <p className="field-hint">{t('Nothing found')}</p>}
    </>
  );
};

/** Spools: the apps, services and shop packages agents can use. */
export const SpoolsView: React.FC<{ onOpenMenu: () => void }> = ({ onOpenMenu }) => {
  const { cmd, mcpServers, openBrains, refreshMcp, spoolsNews } = useWeave();
  const [tab, setTab] = useState<'find' | 'shop' | 'installed'>('find');
  const [entries, setEntries] = useState<CatalogEntry[]>([]);
  const [openEntry, setOpenEntry] = useState<CatalogEntry | null>(null);
  const load = useLoad(
    useCallback(async () => {
      const res = await cmd<{ entries?: CatalogEntry[] }>('catalog.list');
      setEntries(res?.entries || []);
    }, [cmd])
  );
  const mcpLoad = useLoad(refreshMcp);
  const reload = load.reload;

  const first = useRef(spoolsNews);
  useEffect(() => {
    if (first.current === spoolsNews) return;
    first.current = spoolsNews;
    reload();
  }, [reload, spoolsNews]);

  // Back from a sign-in page: the app that was being connected opens again.
  const [came, setCame] = useState(waitingEntry);
  useEffect(() => void takeEntry(), []);
  useEffect(() => {
    const entry = came && entries.find((e) => e.id === came);
    if (!entry) return;
    setCame('');
    setOpenEntry(entry);
  }, [came, entries]);

  const entryOf = (server: McpServerItem) =>
    entries.find((e) => e.id === server.catalog) || { id: server.name, name: server.name, icon_svg: server.icon_svg, mark: server.mark };
  const opened = openEntry && (entries.find((e) => e.id === openEntry.id) || openEntry);

  return (
    <div className="main-stage">
      <header className="topbar">
        <div className="topbar-left">
          <button type="button" className="btn-icon mobile-menu-btn" onClick={onOpenMenu} aria-label={t('Open navigation')}>
            <Menu size={18} />
          </button>
          <div className="topbar-title-wrap">
            <h1 className="topbar-title">{t('Spools')}</h1>
            <span className="topbar-sub">{t('Apps and services your agents can use')}</span>
          </div>
        </div>
      </header>
      <div className="page-scroll">
        <div className="page-inner">
          <Tabs
            name="spools"
            label={t('Spools')}
            className="filter-pills"
            tabClassName="pill-btn"
            value={tab}
            onChange={setTab}
            tabs={[
              { id: 'find', label: t('Find') },
              { id: 'shop', label: t('Shop') },
              { id: 'installed', label: t('Installed') },
            ]}
          />
          <TabPanel name="spools" value={tab} className="tab-panel">
            {tab === 'find' ? (
              <FindPanel entries={entries} load={load} onOpen={setOpenEntry} />
            ) : tab === 'shop' ? (
              <ShopPanel />
            ) : (
              <>
                <LoadNote load={mcpLoad} empty={!mcpServers.length} what={msg('the connected apps')} />
                {mcpServers.length > 0 ? (
                  <SetGroup>
                    {mcpServers.map((s) => <ServerRow key={s.name} server={s} entry={entryOf(s)} onChanged={reload} />)}
                  </SetGroup>
                ) : (
                  !mcpLoad.loading && !mcpLoad.error && (
                    <div className="spool-empty">
                      <p className="field-hint">{t('Nothing connected yet.')}</p>
                      <button type="button" className="btn btn-sm" onClick={() => setTab('find')}>{t('Find one')}</button>
                    </div>
                  )
                )}
                <div>
                  <button type="button" className="btn btn-sm" onClick={() => openBrains('mcp')}>
                    <Plus size={13} aria-hidden="true" />
                    <span>{t('Add by hand')}</span>
                  </button>
                </div>
                <ShopPanel installedOnly />
              </>
            )}
          </TabPanel>
        </div>
      </div>
      {opened && <EntryDialog key={opened.registry || opened.id} entry={opened} onClose={() => setOpenEntry(null)} onChanged={reload} />}
    </div>
  );
};

