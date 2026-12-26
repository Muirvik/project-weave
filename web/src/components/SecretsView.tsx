import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CreditCard, Eye, EyeOff, FileText, Key, Lock, Menu, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { errorText, formatDateShort } from '../lib/format';
import { useWeave } from '../state/store';
import type { SecretItem } from '../types/protocol';
import { Dialog, LoadNote, useConfirm, useLoad } from './ui';
import { msg, serverText, t } from '../i18n';
import { word } from '../i18n/words';

export const REVEAL_MS = 30_000;

type SecretFilter = 'all' | 'password' | 'key' | 'card' | 'note';

const FILTERS: Record<Exclude<SecretFilter, 'all'>, string> = {
  password: msg('Passwords'),
  key: msg('Keys'),
  card: msg('Cards'),
  note: msg('Notes'),
};

export const SecretsView: React.FC<{ onOpenMenu: () => void }> = ({ onOpenMenu }) => {
  const { secrets, refreshSecrets, cmd, act, pushToast } = useWeave();

  const [filter, setFilter] = useState<SecretFilter>('all');
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<{ name: string; value: string } | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  const [name, setName] = useState('');
  const [kind, setKind] = useState<SecretItem['kind']>('password');
  const [username, setUsername] = useState('');
  const [value, setValue] = useState('');
  const [sitesText, setSitesText] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const load = useLoad(refreshSecrets);
  const { confirm, node } = useConfirm();
  const revealTurn = useRef(0);

  const hideValue = useCallback(() => {
    revealTurn.current += 1;
    setRevealed(null);
  }, []);

  // A value on screen goes away by itself, and at once when nobody looks at this tab.
  useEffect(() => {
    if (!revealed) return;
    const timer = window.setTimeout(hideValue, REVEAL_MS);
    return () => window.clearTimeout(timer);
  }, [revealed, hideValue]);
  useEffect(() => {
    const onHide = () => {
      if (document.hidden) hideValue();
    };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      revealTurn.current += 1;
    };
  }, [hideValue]);

  const closeForm = () => {
    setShowAdd(false);
    setFormError('');
    setName('');
    setKind('password');
    setUsername('');
    setValue('');
    setSitesText('');
    setNote('');
  };

  const filtered = secrets.filter((s) => filter === 'all' || s.kind === filter);
  const selected = filtered.find((s) => s.name === selectedName) || filtered[0] || null;
  const shown = selected && revealed?.name === selected.name ? revealed.value : null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    hideValue();
    try {
      const sites = sitesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      await cmd('secret.put', {
        name: name.trim(),
        kind,
        value,
        username: username.trim() || undefined,
        note: note.trim() || undefined,
        sites: sites.length > 0 ? sites : undefined,
      });
      load.reload();
      closeForm();
      pushToast(t('Secret sealed'), t('Stored encrypted on the server.'), 'ok');
    } catch (err) {
      setValue('');
      setFormError(t('{secret} Enter the value again.', { secret: errorText(err, 'Could not save the secret.') }));
    } finally {
      setSaving(false);
    }
  };

  const handleReveal = async (secretName: string) => {
    if (revealed?.name === secretName) {
      hideValue();
      return;
    }
    revealTurn.current += 1;
    const mine = revealTurn.current;
    try {
      const res = await cmd<{ value?: string }>('secret.reveal', { name: secretName });
      // Left the page, hid the tab or picked another one while this was on its way.
      if (mine === revealTurn.current && !document.hidden && res?.value !== undefined) {
        setRevealed({ name: secretName, value: res.value });
      }
    } catch (err) {
      pushToast(t('Reveal failed'), errorText(err), 'bad');
    }
  };

  const handleDelete = async (secretName: string) => {
    const yes = await confirm({
      title: t('Delete {secretName}?', { secretName }),
      body: t('Agents that use this secret stop working with it. It cannot be brought back.'),
      action: t('Delete secret'),
    });
    if (!yes) return;
    hideValue();
    if (await act('secret.delete', { name: secretName }, t('Could not delete the secret'))) {
      load.reload();
      pushToast(t('Secret deleted'), secretName, 'info');
    }
  };

  const kindIcon = (k: SecretItem['kind']) => {
    if (k === 'password') return <Lock size={14} />;
    if (k === 'card') return <CreditCard size={14} />;
    if (k === 'note') return <FileText size={14} />;
    return <Key size={14} />;
  };

  return (
    <div className="main-stage">
      <header className="topbar">
        <div className="topbar-left">
          <button type="button" className="btn-icon mobile-menu-btn" onClick={onOpenMenu} aria-label={t('Open navigation')}>
            <Menu size={18} />
          </button>
          <div className="topbar-title-wrap">
            <h1 className="topbar-title">{t('Secrets Vault')}</h1>
            <span className="topbar-sub">
              {t('Sealed with XChaCha20-Poly1305. Agents use entries by name without seeing raw values.')}
            </span>
          </div>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowAdd(true)}>
          <Plus size={14} />
          <span>{t('New secret')}</span>
        </button>
      </header>

      <div className="page-scroll">
        <div className="page-inner">
          <div className="page-header">
            <div className="filter-pills" role="group" aria-label={t('Filter secrets by type')}>
              {(['all', 'password', 'key', 'card', 'note'] as SecretFilter[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={filter === k}
                  className={`pill-btn ${filter === k ? 'active' : ''}`}
                  onClick={() => {
                    hideValue();
                    setFilter(k);
                  }}
                >
                  {k === 'all' ? t('All ({secrets})', { secrets: secrets.length }) : t(FILTERS[k])}
                </button>
              ))}
            </div>
            <span className="badge badge-ok">
              <ShieldCheck size={13} />
              <span>{t('Supports TOTP seeds (otpauth://totp/...)')}</span>
            </span>
          </div>

          <LoadNote load={load} empty={secrets.length === 0} what={msg('secrets')} />
          {filtered.length === 0 ? (secrets.length === 0 && (load.loading || load.error) ? null : (
            <div className="empty-state">
              <Lock size={24} style={{ color: 'var(--ink-3)' }} />
              <strong>{t('No secrets in this view')}</strong>
              <span className="field-hint">
                {t('Store passwords, API keys, payment cards, or TOTP authenticator seeds for blind agent use.')}
              </span>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowAdd(true)}>
                <Plus size={14} />
                <span>{t('Add your first secret')}</span>
              </button>
            </div>
          )) : (
            <div className="grid-2">
              <div className="panel-card" style={{ padding: 10, gap: 4 }}>
                {filtered.map((item) => (
                  <button
                    key={item.name}
                    type="button"
                    className={`nav-item ${selected?.name === item.name ? 'active' : ''}`}
                    aria-current={selected?.name === item.name ? 'true' : undefined}
                    onClick={() => {
                      hideValue();
                      setSelectedName(item.name);
                    }}
                    style={{ minHeight: 44 }}
                  >
                    {kindIcon(item.kind)}
                    <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                      <span className="nav-item-label mono" style={{ fontSize: 13 }}>
                        {item.name}
                      </span>
                      {item.username && (
                        <span className="field-hint" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {item.username}
                        </span>
                      )}
                    </div>
                    <span className="badge">{word(item.kind)}</span>
                  </button>
                ))}
              </div>

              {selected && (
                <div className="panel-card">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                    <div style={{ minWidth: 0 }}>
                      <h2 className="modal-title mono" style={{ overflowWrap: 'break-word' }}>
                        {selected.name}
                      </h2>
                      <span className="field-hint">
                        {t('Kind: {kind}', { kind: word(selected.kind) })}
                        {selected.used ? t(' | Last used {used}', { used: formatDateShort(selected.used) }) : ''}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => handleDelete(selected.name)}
                    >
                      <Trash2 size={14} />
                      <span>{t('Delete')}</span>
                    </button>
                  </div>

                  {selected.username && (
                    <div className="field">
                      <span className="field-label">{t('Username')}</span>
                      <div className="mono" style={{ fontSize: 13, overflowWrap: 'break-word' }}>
                        {selected.username}
                      </div>
                    </div>
                  )}

                  <div className="field">
                    <span className="field-label">{t('Sealed value')}</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <code
                        className="input mono"
                        style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}
                      >
                        {shown ?? <span aria-label={t('Hidden')}>{'\u2022'.repeat(16)}</span>}
                      </code>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => handleReveal(selected.name)}
                      >
                        {shown !== null ? <EyeOff size={14} /> : <Eye size={14} />}
                        <span>{shown !== null ? t('Hide') : t('Reveal')}</span>
                      </button>
                    </div>
                    {shown !== null && <span className="field-hint">{t('Hides again after 30 seconds.')}</span>}
                  </div>

                  {selected.note && (
                    <div className="field">
                      <span className="field-label">{t('Note')}</span>
                      <div style={{ fontSize: 13, color: 'var(--ink-2)' }}>{selected.note}</div>
                    </div>
                  )}

                  <div className="field">
                    <span className="field-label">{t('Allowed browser sites')}</span>
                    <div className="attach-chips">
                      {selected.sites.length > 0 ? (
                        selected.sites.map((site) => (
                          <span key={site} className="badge mono">
                            {site}
                          </span>
                        ))
                      ) : (
                        <span className="field-hint">{t('None assigned yet (agents will ask first)')}</span>
                      )}
                    </div>
                  </div>

                  <div className="field">
                    <span className="field-label">{t('Approved agent uses')}</span>
                    {selected.uses.length === 0 ? (
                      <span className="field-hint">{t('No pre-approved places yet.')}</span>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {selected.uses.map((u, idx) => (
                          <div
                            key={idx}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 8,
                              padding: '6px 10px',
                              borderRadius: 'var(--radius-md)',
                              border: '1px solid var(--border)',
                              fontSize: 12.5,
                            }}
                          >
                            <span>
                              <strong>{u.agent_name || t('Every agent')}</strong>: {serverText(u.words) || `${u.how} ${u.place}`}
                            </span>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={async () => {
                                if (
                                  await act('secret.use_off', { name: selected.name, use: u }, t('Could not revoke this use'))
                                ) {
                                  load.reload();
                                }
                              }}
                            >
                              {t('Revoke')}
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {showAdd && (
        <Dialog
          title={t('Add sealed secret')}
          onClose={closeForm}
          dirty={Boolean(name || username || value || sitesText || note)}
          busy={saving}
        >
            <form onSubmit={handleSave} className="modal-form" autoComplete="off">
              <div className="grid-2">
                <div className="field">
                  <label className="field-label" htmlFor="sec-name">
                    {t('Name (letters, digits, _, -, .)')}
                  </label>
                  <input
                    id="sec-name"
                    className="input mono"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    pattern="[A-Za-z0-9_.\-]+"
                    title={t('Letters, digits, underscore, hyphen and dot')}
                    placeholder="MY_API_KEY"
                  />
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="sec-kind">
                    {t('Kind')}
                  </label>
                  <select
                    id="sec-kind"
                    className="select"
                    value={kind}
                    onChange={(e) => setKind(e.target.value as SecretItem['kind'])}
                  >
                    <option value="password">{t('Password')}</option>
                    <option value="key">{t('API Key / Token')}</option>
                    <option value="card">{t('Card')}</option>
                    <option value="note">{t('Note / TOTP Seed')}</option>
                  </select>
                </div>
              </div>

              {kind === 'password' && (
                <div className="field">
                  <label className="field-label" htmlFor="sec-user">
                    {t('Username or email (optional)')}
                  </label>
                  <input
                    id="sec-user"
                    className="input"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="user@example.com"
                  />
                </div>
              )}

              <div className="field">
                <label className="field-label" htmlFor="sec-val">
                  {t('Value (or otpauth://totp/... URI for auto 2FA codes)')}
                </label>
                <input
                  id="sec-val"
                  className="input mono"
                  type="password"
                  autoComplete="new-password"
                  required
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                />
              </div>

              <div className="field">
                <label className="field-label" htmlFor="sec-sites">
                  {t('Allowed sites (comma-separated hosts, optional)')}
                </label>
                <input
                  id="sec-sites"
                  className="input mono"
                  value={sitesText}
                  onChange={(e) => setSitesText(e.target.value)}
                  placeholder="example.com, app.example.com"
                />
              </div>

              <div className="field">
                <label className="field-label" htmlFor="sec-note">
                  {t('Note (optional)')}
                </label>
                <input
                  id="sec-note"
                  className="input"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={t('Recovery hint or account label')}
                />
              </div>

              {formError && (
                <div className="alert-box" role="alert">
                  {formError}
                </div>
              )}
              <div className="modal-foot">
                <button type="button" className="btn" onClick={closeForm} disabled={saving}>
                  {t('Cancel')}
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving || !name.trim() || !value}>
                  {saving ? t('Sealing...') : t('Save secret')}
                </button>
              </div>
            </form>
        </Dialog>
      )}
      {node}
    </div>
  );
};
