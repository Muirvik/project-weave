import React, { useState } from 'react';
import { Check, Copy, Laptop, Link2, Menu, Trash2, UserPlus } from 'lucide-react';
import { copyText } from '../lib/clipboard';
import { errorText, formatDateShort, formatTime } from '../lib/format';
import { useWeave } from '../state/store';
import { LoadNote, useConfirm, useLoad } from './ui';
import { msg, t, tx } from '../i18n';
import { word } from '../i18n/words';

export const PeopleDevicesView: React.FC<{ onOpenMenu: () => void }> = ({ onOpenMenu }) => {
  const {
    isOwner,
    canManagePeople,
    session,
    users,
    invites,
    devices,
    linkAsks,
    welcome,
    refreshPeople,
    refreshDevices,
    cmd,
    act,
    pushToast,
  } = useWeave();

  const [inviteRole, setInviteRole] = useState<'member' | 'admin'>('member');
  const [newInviteCode, setNewInviteCode] = useState('');
  const [deviceCode, setDeviceCode] = useState('');
  const [copyNote, setCopyNote] = useState(msg('Copy link'));
  const [busy, setBusy] = useState(false);
  const deviceLoad = useLoad(refreshDevices);
  const peopleLoad = useLoad(refreshPeople, canManagePeople);
  const { confirm, node } = useConfirm();

  const createInvite = async () => {
    setBusy(true);
    try {
      const res = await cmd<{ code?: string }>('invite.create', {
        role: isOwner ? inviteRole : 'member',
        uses: 1,
        days: 7,
      });
      if (res?.code) setNewInviteCode(res.code);
      peopleLoad.reload();
      pushToast(t('Invite created'), t('Share the link or code once.'), 'ok');
    } catch (err) {
      pushToast(t('Invite failed'), errorText(err), 'bad');
    } finally {
      setBusy(false);
    }
  };

  const createDeviceCode = async () => {
    try {
      const res = await cmd<{ code?: string }>('link.create');
      if (res?.code) setDeviceCode(res.code);
    } catch (err) {
      pushToast(t('Could not create device code'), errorText(err), 'bad');
    }
  };

  const inviteUrl = newInviteCode
    ? `${window.location.origin}/#invite=${encodeURIComponent(newInviteCode)}`
    : '';

  const copyInvite = async () => {
    setCopyNote((await copyText(inviteUrl)) ? msg('Copied') : msg('Copy failed'));
    window.setTimeout(() => setCopyNote(msg('Copy link')), 1800);
  };

  const answerLink = async (ask: string, allow: boolean) => {
    if (await act('link.answer', { ask, allow }, t('Your answer did not arrive'))) deviceLoad.reload();
  };

  return (
    <div className="main-stage">
      <header className="topbar">
        <div className="topbar-left">
          <button type="button" className="btn-icon mobile-menu-btn" onClick={onOpenMenu} aria-label={t('Open navigation')}>
            <Menu size={18} />
          </button>
          <div className="topbar-title-wrap">
            <h1 className="topbar-title">{canManagePeople ? t('People & Devices') : t('Your Devices')}</h1>
            <span className="topbar-sub">
              {canManagePeople
                ? t('Invite members with isolated private workspaces and manage connected devices')
                : t('Manage browsers and devices signed in to your account')}
            </span>
          </div>
        </div>
      </header>

      <div className="page-scroll">
        <div className="page-inner">
          {linkAsks.length > 0 && (
            <div className="panel-card" style={{ borderColor: 'var(--accent)' }}>
              <strong>{t('Pending device sign-in approvals')}</strong>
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
                    {tx('Add {name} ({kind}) with verification code {code}?', {
                      name: <strong>{ask.name}</strong>,
                      kind: word(ask.kind),
                      code: <span className="mono badge badge-accent">{ask.check}</span>,
                    })}
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => answerLink(ask.id, true)}
                    >
                      {t('Approve')}
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => answerLink(ask.id, false)}
                    >
                      {t('Refuse')}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {canManagePeople && (
            <div className="panel-card">
              <div className="page-header">
                <div>
                  <strong style={{ fontSize: 15 }}>{t('Accounts & Invites')}</strong>
                  <p className="field-hint" style={{ margin: '2px 0 0' }}>
                    {t('Invited members get their own private chats, agents, secrets vault, and routines.')}
                  </p>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <select
                    className="select"
                    style={{ width: 120 }}
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as 'member' | 'admin')}
                    aria-label={t('Invite role')}
                  >
                    <option value="member">{t('Member')}</option>
                    {isOwner && <option value="admin">{t('Admin')}</option>}
                  </select>
                  <button type="button" className="btn btn-primary btn-sm" onClick={createInvite} disabled={busy}>
                    <UserPlus size={14} />
                    <span>{t('Create invite')}</span>
                  </button>
                </div>
              </div>

              {newInviteCode && (
                <div className="alert-box info">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <div style={{ minWidth: 0 }}>
                      <strong>{t('One-time invite link (shown once):')}</strong>
                      <div className="mono" style={{ fontSize: 12, marginTop: 4, overflowWrap: 'break-word' }}>
                        {inviteUrl}
                      </div>
                      {session?.baseUrl && session.baseUrl !== window.location.origin && (
                        <div className="field-hint" style={{ marginTop: 4 }}>
                          {t('Also send the server address:')} <span className="mono">{session.baseUrl}</span>
                        </div>
                      )}
                    </div>
                    <button type="button" className="btn btn-sm" onClick={copyInvite}>
                      {copyNote === 'Copied' ? <Check size={13} /> : <Copy size={13} />}
                      <span>{t(copyNote)}</span>
                    </button>
                  </div>
                </div>
              )}

              <LoadNote load={peopleLoad} empty={users.length === 0} what={msg('accounts')} />
              <div className="data-table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>{t('Username')}</th>
                      <th>{t('Role')}</th>
                      <th>{t('Joined')}</th>
                      <th>{t('Actions')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((u) => (
                      <tr key={u.user}>
                        <td>
                          <strong>{u.username}</strong>
                          {u.user === welcome?.user && (
                            <span className="badge" style={{ marginLeft: 8 }}>
                              {t('You')}
                            </span>
                          )}
                        </td>
                        <td>
                          <span className={`badge ${u.role === 'owner' ? 'badge-accent' : ''}`}>{word(u.role)}</span>
                        </td>
                        <td className="tabular">{formatDateShort(u.at)}</td>
                        <td>
                          {u.role !== 'owner' && u.user !== welcome?.user && (isOwner || u.role === 'member') && (
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={async () => {
                                const yes = await confirm({
                                  title: t('Remove {username}?', { username: u.username }),
                                  body: t('This deletes the account with all of its agents, chats, secrets and files. It cannot be undone.'),
                                  action: t('Remove account'),
                                });
                                if (yes && (await act('user.remove', { user: u.user }, t('Could not remove the account')))) {
                                  peopleLoad.reload();
                                }
                              }}
                            >
                              <Trash2 size={13} />
                              <span>{t('Remove')}</span>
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
                  <span className="field-label">{t('Open invites ({count})', { count: invites.length })}</span>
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
                          {tx('Role: {role} | Uses left: {uses} | Expires {date}', {
                            role: <strong>{word(inv.role)}</strong>,
                            uses: inv.uses,
                            date: formatDateShort(inv.expires),
                          })}
                        </span>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={async () => {
                            if (await act('invite.delete', { invite: inv.invite }, t('Could not revoke the invite'))) {
                              peopleLoad.reload();
                            }
                          }}
                        >
                          {t('Revoke')}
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
                <strong style={{ fontSize: 15 }}>{t('Signed-in devices')}</strong>
                <p className="field-hint" style={{ margin: '2px 0 0' }}>
                  {t('Generate a one-time code to add another browser, desktop app, or phone without typing your password.')}
                </p>
              </div>
              <button type="button" className="btn btn-sm" onClick={createDeviceCode}>
                <Link2 size={14} />
                <span>{t('Add a device')}</span>
              </button>
            </div>

            {deviceCode && (
              <div className="alert-box ok">
                {t('One-time device code (valid 10 minutes):')}{' '}
                <strong className="mono" style={{ fontSize: 15 }}>
                  {deviceCode}
                </strong>
              </div>
            )}

            <LoadNote load={deviceLoad} empty={devices.length === 0} what={msg('devices')} />
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{t('Device')}</th>
                    <th>{t('Kind')}</th>
                    <th>{t('Status')}</th>
                    <th>{t('Last seen')}</th>
                    <th>
                      <span className="sr-only">{t('Actions')}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {devices.map((d) => (
                    <tr key={d.id}>
                      <td>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                          <Laptop size={14} />
                          <strong>{d.name}</strong>
                          {d.id === welcome?.device && <span className="badge">{t('This browser')}</span>}
                        </span>
                      </td>
                      <td className="mono">{word(d.kind)}</td>
                      <td>
                        <span className={`badge ${d.online ? 'badge-ok' : ''}`}>
                          {d.online ? t('Online') : t('Offline')}
                        </span>
                      </td>
                      <td className="tabular">{d.seen ? formatTime(d.seen) : formatDateShort(d.at)}</td>
                      <td>
                        {d.id !== welcome?.device && (
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={async () => {
                              const yes = await confirm({
                                title: t('Sign out {name}?', { name: d.name }),
                                body: t('That device has to sign in again before it can use this account.'),
                                action: t('Sign out device'),
                              });
                              if (yes && (await act('device.revoke', { device: d.id }, t('Could not sign out the device')))) {
                                deviceLoad.reload();
                              }
                            }}
                          >
                            {t('Sign out')}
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
      {node}
    </div>
  );
};
