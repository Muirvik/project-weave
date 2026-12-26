import React, { useEffect, useState } from 'react';
import { CreditCard, Eye, EyeOff, FileText, Key, Lock, Menu, Plus, ShieldCheck, Trash2, X } from 'lucide-react';
import { formatDateShort } from '../lib/format';
import { useWeave } from '../state/store';
import type { SecretItem } from '../types/protocol';

type SecretFilter = 'all' | 'password' | 'key' | 'card' | 'note';

export const SecretsView: React.FC<{ onOpenMenu: () => void }> = ({ onOpenMenu }) => {
  const { secrets, refreshSecrets, cmd, pushToast } = useWeave();

  const [filter, setFilter] = useState<SecretFilter>('all');
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<Record<string, string>>({});
  const [showAdd, setShowAdd] = useState(false);

  const [name, setName] = useState('');
  const [kind, setKind] = useState<SecretItem['kind']>('password');
  const [username, setUsername] = useState('');
  const [value, setValue] = useState('');
  const [sitesText, setSitesText] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    refreshSecrets().catch(() => {});
  }, [refreshSecrets]);

  const filtered = secrets.filter((s) => filter === 'all' || s.kind === filter);
  const selected = filtered.find((s) => s.name === selectedName) || filtered[0] || null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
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
      await refreshSecrets();
      setShowAdd(false);
      setName('');
      setUsername('');
      setValue('');
      setSitesText('');
      setNote('');
      pushToast('Secret sealed', 'Stored encrypted on the server.', 'ok');
    } catch (err) {
      pushToast('Could not save secret', err instanceof Error ? err.message : 'Failed', 'bad');
    } finally {
      setSaving(false);
    }
  };

  const handleReveal = async (secretName: string) => {
    if (revealed[secretName]) {
      setRevealed((prev) => {
        const next = { ...prev };
        delete next[secretName];
        return next;
      });
      return;
    }
    try {
      const res = await cmd<{ value?: string }>('secret.reveal', { name: secretName });
      if (res?.value !== undefined) {
        setRevealed((prev) => ({ ...prev, [secretName]: res.value || '' }));
      }
    } catch (err) {
      pushToast('Reveal failed', err instanceof Error ? err.message : 'Failed', 'bad');
    }
  };

  const handleDelete = async (secretName: string) => {
    if (!window.confirm(`Permanently delete secret "${secretName}"?`)) return;
    try {
      await cmd('secret.delete', { name: secretName });
      await refreshSecrets();
      pushToast('Secret deleted', secretName, 'info');
    } catch (err) {
      pushToast('Delete failed', err instanceof Error ? err.message : 'Failed', 'bad');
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
          <button type="button" className="btn-icon mobile-menu-btn" onClick={onOpenMenu} aria-label="Open navigation">
            <Menu size={18} />
          </button>
          <div className="topbar-title-wrap">
            <h1 className="topbar-title">Secrets Vault</h1>
            <span className="topbar-sub">
              Sealed with XChaCha20-Poly1305. Agents use entries by name without seeing raw values.
            </span>
          </div>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowAdd(true)}>
          <Plus size={14} />
          <span>New secret</span>
        </button>
      </header>

      <div className="page-scroll">
        <div className="page-inner">
          <div className="page-header">
            <div className="filter-pills" role="tablist" aria-label="Filter secrets by type">
              {(['all', 'password', 'key', 'card', 'note'] as SecretFilter[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={filter === k}
                  className={`pill-btn ${filter === k ? 'active' : ''}`}
                  onClick={() => setFilter(k)}
                >
                  {k === 'all' ? `All (${secrets.length})` : `${k[0].toUpperCase()}${k.slice(1)}s`}
                </button>
              ))}
            </div>
            <span className="badge badge-ok">
              <ShieldCheck size={13} />
              <span>Supports TOTP seeds (otpauth://totp/...)</span>
            </span>
          </div>

          {filtered.length === 0 ? (
            <div className="empty-state">
              <Lock size={24} style={{ color: 'var(--ink-3)' }} />
              <strong>No secrets in this view</strong>
              <span className="field-hint">
                Store passwords, API keys, payment cards, or TOTP authenticator seeds for blind agent use.
              </span>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowAdd(true)}>
                <Plus size={14} />
                <span>Add your first secret</span>
              </button>
            </div>
          ) : (
            <div className="grid-2">
              <div className="panel-card" style={{ padding: 10, gap: 4 }}>
                {filtered.map((item) => (
                  <button
                    key={item.name}
                    type="button"
                    className={`nav-item ${selected?.name === item.name ? 'active' : ''}`}
                    onClick={() => setSelectedName(item.name)}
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
                    <span className="badge">{item.kind}</span>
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
                        Kind: {selected.kind}
                        {selected.used ? ` | Last used ${formatDateShort(selected.used)}` : ''}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => handleDelete(selected.name)}
                    >
                      <Trash2 size={14} />
                      <span>Delete</span>
                    </button>
                  </div>

                  {selected.username && (
                    <div className="field">
                      <span className="field-label">Username</span>
                      <div className="mono" style={{ fontSize: 13, overflowWrap: 'break-word' }}>
                        {selected.username}
                      </div>
                    </div>
                  )}

                  <div className="field">
                    <span className="field-label">Sealed value</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <code
                        className="input mono"
                        style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis' }}
                      >
                        {revealed[selected.name] ?? '••••••••••••••••'}
                      </code>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => handleReveal(selected.name)}
                      >
                        {revealed[selected.name] ? <EyeOff size={14} /> : <Eye size={14} />}
                        <span>{revealed[selected.name] ? 'Hide' : 'Reveal'}</span>
                      </button>
                    </div>
                  </div>

                  {selected.note && (
                    <div className="field">
                      <span className="field-label">Note</span>
                      <div style={{ fontSize: 13, color: 'var(--ink-2)' }}>{selected.note}</div>
                    </div>
                  )}

                  <div className="field">
                    <span className="field-label">Allowed browser sites</span>
                    <div className="attach-chips">
                      {selected.sites.length > 0 ? (
                        selected.sites.map((site) => (
                          <span key={site} className="badge mono">
                            {site}
                          </span>
                        ))
                      ) : (
                        <span className="field-hint">None assigned yet (agents will ask first)</span>
                      )}
                    </div>
                  </div>

                  <div className="field">
                    <span className="field-label">Approved agent uses</span>
                    {selected.uses.length === 0 ? (
                      <span className="field-hint">No pre-approved places yet.</span>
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
                              <strong>{u.agent_name || 'Every agent'}</strong>: {u.words || `${u.how} ${u.place}`}
                            </span>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={async () => {
                                await cmd('secret.use_off', { name: selected.name, use: u }).catch(() => {});
                                refreshSecrets().catch(() => {});
                              }}
                            >
                              Revoke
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
        <div className="modal-backdrop" onClick={() => setShowAdd(false)}>
          <div className="modal-card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h2 className="modal-title">Add sealed secret</h2>
              <button type="button" className="btn-icon" onClick={() => setShowAdd(false)} aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="grid-2">
                <div className="field">
                  <label className="field-label" htmlFor="sec-name">
                    Name (letters, digits, _, -, .)
                  </label>
                  <input
                    id="sec-name"
                    className="input mono"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="GITHUB_TOKEN"
                  />
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="sec-kind">
                    Kind
                  </label>
                  <select
                    id="sec-kind"
                    className="select"
                    value={kind}
                    onChange={(e) => setKind(e.target.value as SecretItem['kind'])}
                  >
                    <option value="password">Password</option>
                    <option value="key">API Key / Token</option>
                    <option value="card">Card</option>
                    <option value="note">Note / TOTP Seed</option>
                  </select>
                </div>
              </div>

              {kind === 'password' && (
                <div className="field">
                  <label className="field-label" htmlFor="sec-user">
                    Username or email (optional)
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
                  Value (or otpauth://totp/... URI for auto 2FA codes)
                </label>
                <input
                  id="sec-val"
                  className="input mono"
                  type="password"
                  required
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                />
              </div>

              <div className="field">
                <label className="field-label" htmlFor="sec-sites">
                  Allowed sites (comma-separated hosts, optional)
                </label>
                <input
                  id="sec-sites"
                  className="input mono"
                  value={sitesText}
                  onChange={(e) => setSitesText(e.target.value)}
                  placeholder="discord.com, github.com"
                />
              </div>

              <div className="field">
                <label className="field-label" htmlFor="sec-note">
                  Note (optional)
                </label>
                <input
                  id="sec-note"
                  className="input"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Recovery hint or account label"
                />
              </div>

              <div className="modal-foot">
                <button type="button" className="btn" onClick={() => setShowAdd(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving || !name.trim() || !value}>
                  {saving ? 'Sealing...' : 'Save secret'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
