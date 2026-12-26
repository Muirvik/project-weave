import React, { useEffect, useState } from 'react';
import { Check, Copy, Laptop, Link2, Menu, Trash2, UserPlus } from 'lucide-react';
import { formatDateShort, formatTime } from '../lib/format';
import { useWeave } from '../state/store';

export const PeopleDevicesView: React.FC<{ onOpenMenu: () => void }> = ({ onOpenMenu }) => {
  const {
    isOwner,
    users,
    invites,
    devices,
    linkAsks,
    welcome,
    refreshPeople,
    refreshDevices,
    cmd,
    pushToast,
  } = useWeave();

  const [inviteRole, setInviteRole] = useState<'member' | 'admin'>('member');
  const [newInviteCode, setNewInviteCode] = useState('');
  const [deviceCode, setDeviceCode] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    refreshDevices().catch(() => {});
    if (isOwner) refreshPeople().catch(() => {});
  }, [isOwner, refreshDevices, refreshPeople]);

  const createInvite = async () => {
    try {
      const res = await cmd<{ code?: string }>('invite.create', {
        role: inviteRole,
        uses: 1,
        days: 7,
      });
      if (res?.code) setNewInviteCode(res.code);
      await refreshPeople();
      pushToast('Invite created', 'Share the link or code once.', 'ok');
    } catch (err) {
      pushToast('Invite failed', err instanceof Error ? err.message : 'Failed', 'bad');
    }
  };

  const createDeviceCode = async () => {
    try {
      const res = await cmd<{ code?: string }>('link.create');
      if (res?.code) setDeviceCode(res.code);
    } catch (err) {
      pushToast('Could not create device code', err instanceof Error ? err.message : 'Failed', 'bad');
    }
  };

  const inviteUrl = newInviteCode
    ? `${window.location.origin}/?invite=${encodeURIComponent(newInviteCode)}`
    : '';

  const copyText = (text: string) => {
    navigator.clipboard?.writeText(text).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    });
  };

  return (
    <div className="main-stage">
      <header className="topbar">
        <div className="topbar-left">
          <button type="button" className="btn-icon mobile-menu-btn" onClick={onOpenMenu} aria-label="Open navigation">
            <Menu size={18} />
          </button>
          <div className="topbar-title-wrap">
            <h1 className="topbar-title">{isOwner ? 'People & Devices' : 'Your Devices'}</h1>
            <span className="topbar-sub">
              {isOwner
                ? 'Invite members with isolated private workspaces and manage connected devices'
                : 'Manage browsers and devices signed in to your account'}
            </span>
          </div>
        </div>
      </header>

      <div className="page-scroll">
        <div className="page-inner">
          {linkAsks.length > 0 && (
            <div className="panel-card" style={{ borderColor: 'var(--accent)' }}>
              <strong>Pending device sign-in approvals</strong>
              {linkAsks.map((ask) => (
                <div
                  key={ask.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    flexWrap: 'wrap',
                  }}
                >
                  <div>
                    Add <strong>{ask.name}</strong> ({ask.kind}) with verification code{' '}
                    <span className="mono badge badge-accent">{ask.check}</span>?
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => cmd('link.answer', { ask: ask.id, allow: true }).catch(() => {})}
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => cmd('link.answer', { ask: ask.id, allow: false }).catch(() => {})}
                    >
                      Refuse
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {isOwner && (
            <div className="panel-card">
              <div className="page-header">
                <div>
                  <strong style={{ fontSize: 15 }}>Accounts & Invites</strong>
                  <p className="field-hint" style={{ margin: '2px 0 0' }}>
                    Invited members get their own private chats, agents, secrets vault, and routines.
                  </p>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <select
                    className="select"
                    style={{ width: 120 }}
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as 'member' | 'admin')}
                    aria-label="Invite role"
                  >
                    <option value="member">Member</option>
                    <option value="admin">Admin</option>
                  </select>
                  <button type="button" className="btn btn-primary btn-sm" onClick={createInvite}>
                    <UserPlus size={14} />
                    <span>Create invite</span>
                  </button>
                </div>
              </div>

              {newInviteCode && (
                <div className="alert-box info">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <div style={{ minWidth: 0 }}>
                      <strong>One-time invite link (shown once):</strong>
                      <div className="mono" style={{ fontSize: 12, marginTop: 4, overflowWrap: 'break-word' }}>
                        {inviteUrl}
                      </div>
                    </div>
                    <button type="button" className="btn btn-sm" onClick={() => copyText(inviteUrl)}>
                      {copied ? <Check size={13} /> : <Copy size={13} />}
                      <span>{copied ? 'Copied' : 'Copy link'}</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="data-table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Username</th>
                      <th>Role</th>
                      <th>Joined</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((u) => (
                      <tr key={u.user}>
                        <td>
                          <strong>{u.username}</strong>
                          {u.user === welcome?.user && (
                            <span className="badge" style={{ marginLeft: 8 }}>
                              You
                            </span>
                          )}
                        </td>
                        <td>
                          <span className={`badge ${u.role === 'owner' ? 'badge-accent' : ''}`}>{u.role}</span>
                        </td>
                        <td className="tabular">{formatDateShort(u.at)}</td>
                        <td>
                          {u.role !== 'owner' && (
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={async () => {
                                if (!window.confirm(`Remove user "${u.username}" and all of their data?`)) return;
                                await cmd('user.remove', { user: u.user }).catch(() => {});
                                refreshPeople().catch(() => {});
                              }}
                            >
                              <Trash2 size={13} />
                              <span>Remove</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {invites.length > 0 && (
                <div className="field">
                  <span className="field-label">Open invites ({invites.length})</span>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {invites.map((inv) => (
                      <div
                        key={inv.invite}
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
                        <span className="tabular">
                          Role: <strong>{inv.role}</strong> | Uses left: {inv.uses} | Expires{' '}
                          {formatDateShort(inv.expires)}
                        </span>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={async () => {
                            await cmd('invite.delete', { invite: inv.invite }).catch(() => {});
                            refreshPeople().catch(() => {});
                          }}
                        >
                          Revoke
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="panel-card">
            <div className="page-header">
              <div>
                <strong style={{ fontSize: 15 }}>Signed-in devices</strong>
                <p className="field-hint" style={{ margin: '2px 0 0' }}>
                  Generate a one-time code to add another browser, desktop app, or phone without typing your password.
                </p>
              </div>
              <button type="button" className="btn btn-sm" onClick={createDeviceCode}>
                <Link2 size={14} />
                <span>Add a device</span>
              </button>
            </div>

            {deviceCode && (
              <div className="alert-box ok">
                One-time device code (valid 10 minutes):{' '}
                <strong className="mono" style={{ fontSize: 15 }}>
                  {deviceCode}
                </strong>
              </div>
            )}

            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Device</th>
                    <th>Type</th>
                    <th>Status</th>
                    <th>Last seen</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {devices.map((d) => (
                    <tr key={d.id}>
                      <td>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                          <Laptop size={14} />
                          <strong>{d.name}</strong>
                          {d.id === welcome?.device && <span className="badge">This browser</span>}
                        </span>
                      </td>
                      <td className="mono">{d.kind}</td>
                      <td>
                        <span className={`badge ${d.online ? 'badge-ok' : ''}`}>
                          {d.online ? 'Online' : 'Offline'}
                        </span>
                      </td>
                      <td className="tabular">{d.seen ? formatTime(d.seen) : formatDateShort(d.at)}</td>
                      <td>
                        {d.id !== welcome?.device && (
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={async () => {
                              await cmd('device.revoke', { device: d.id }).catch(() => {});
                              refreshDevices().catch(() => {});
                            }}
                          >
                            Sign out
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
