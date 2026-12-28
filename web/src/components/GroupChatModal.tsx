import React, { useId, useState } from 'react';
import {
  BarChart3, Bell, BookOpen, Brain, Briefcase, Calendar, Code2, CreditCard, Crown, Folder, Gift, Globe, Hash, Layers, LifeBuoy, Mail, Megaphone, MessageCircle,
  MessageSquare, MoreHorizontal, Palette, Pencil, Plus, Search, Shield, Sparkles, Star, Store, Trash2, UserMinus, Users, Workflow, Zap,
} from 'lucide-react';
import { errorText, threadColorCss } from '../lib/format';
import { useWeave } from '../state/store';
import type { Agent, Conversation } from '../types/protocol';
import { AgentAvatar, GroupAvatar } from './AgentAvatar';
import { PopMenu, spotBelow, type MenuItem, type MenuSpot } from './PopMenu';
import { SetAction, SetGroup, SetRow, SetSelect, SetSwitch, SetText } from './SettingRows';
import { ColorSwatches, Dialog, useConfirm } from './ui';
import { msg, t } from '../i18n';

const ROOM_ICONS = [
  { id: 'hash', label: msg('Hash'), Icon: Hash },
  { id: 'users', label: msg('Users'), Icon: Users },
  { id: 'briefcase', label: msg('Briefcase'), Icon: Briefcase },
  { id: 'code', label: msg('Code'), Icon: Code2 },
  { id: 'globe', label: msg('Globe'), Icon: Globe },
  { id: 'mail', label: msg('Mail'), Icon: Mail },
  { id: 'calendar', label: msg('Calendar'), Icon: Calendar },
  { id: 'gift', label: msg('Gift'), Icon: Gift },
  { id: 'palette', label: msg('Palette'), Icon: Palette },
  { id: 'brain', label: msg('Brain'), Icon: Brain },
  { id: 'book', label: msg('Book'), Icon: BookOpen },
  { id: 'sparkles', label: msg('Sparkles'), Icon: Sparkles },
  { id: 'star', label: msg('Star'), Icon: Star },
  { id: 'zap', label: msg('Zap'), Icon: Zap },
  { id: 'shield', label: msg('Shield'), Icon: Shield },
  { id: 'store', label: msg('Store'), Icon: Store },
  { id: 'workflow', label: msg('Workflow'), Icon: Workflow },
  { id: 'credit-card', label: msg('Credit card'), Icon: CreditCard },
  { id: 'search', label: msg('Search'), Icon: Search },
  { id: 'megaphone', label: msg('Megaphone'), Icon: Megaphone },
  { id: 'bar-chart-3', label: msg('Bar chart'), Icon: BarChart3 },
  { id: 'life-buoy', label: msg('Life buoy'), Icon: LifeBuoy },
  { id: 'folder', label: msg('Folder'), Icon: Folder },
  { id: 'message-circle', label: msg('Message circle'), Icon: MessageCircle },
];

export const RoomIcon: React.FC<{ icon?: string; color?: string; size?: number }> = ({ icon, color, size = 38 }) => {
  const Icon = ROOM_ICONS.find((entry) => entry.id === icon)?.Icon || MessageSquare;
  return (
    <span className="room-icon" style={{ color: threadColorCss(color), width: size, height: size }} aria-hidden="true">
      <Icon size={Math.round(size * 0.48)} />
    </span>
  );
};

/** Asks first, then deletes a channel. `node` has to be in the page. */
export function useDeleteRoom(): { deleteRoom: (conversation: Conversation) => Promise<boolean>; node: React.ReactNode } {
  const { cmd, pushToast } = useWeave();
  const { confirm, node } = useConfirm();
  const deleteRoom = async (conversation: Conversation) => {
    const name = conversation.room?.name || t('Channel');
    const yes = await confirm({
      title: t('Delete {name}?', { name }),
      body: t('This removes the channel and its messages. The agents stay. It cannot be undone.'),
      action: t('Delete channel'),
    });
    if (!yes) return false;
    try {
      await cmd('conversation.delete', { conversation: conversation.id });
      pushToast(t('Channel deleted'), name, 'info');
      return true;
    } catch (err) {
      pushToast(t('Could not delete the channel'), errorText(err), 'bad');
      return false;
    }
  };
  return { deleteRoom, node };
}

interface GroupChatModalProps {
  /** The channel to change. Without one, this makes a new one. */
  conversation?: Conversation | null;
  group?: string;
  onClose: () => void;
}

export const GroupChatModal: React.FC<GroupChatModalProps> = ({ conversation, group, onClose }) => {
  const { conversations } = useWeave();
  if (!conversation) return <NewChannel group={group} onClose={onClose} />;
  // The one passed in is from when this opened. A save changes the one in the list.
  return <ChannelSettings conversation={conversations.find((one) => one.id === conversation.id) || conversation} onClose={onClose} />;
};

const NewChannel: React.FC<{ group?: string; onClose: () => void }> = ({ group, onClose }) => {
  const { agents, cmd, setActiveConversationId, setSection, pushToast } = useWeave();
  const eligible = agents.filter((a) => !a.private && !a.hidden);
  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  // An agent can be removed or secluded while this is open.
  const members = selected.filter((id) => eligible.some((a) => a.id === id));
  const ready = Boolean(name.trim()) && members.length >= 2;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready || saving) return;
    setSaving(true);
    setError('');
    try {
      const res = await cmd<{ conversation?: { id: string } | string }>('room.create', {
        name: name.trim(),
        title: title.trim() || undefined,
        group: group || undefined,
        members,
        color: 'gold',
        default: members[0],
      });
      const id = typeof res?.conversation === 'string' ? res.conversation : res?.conversation?.id;
      if (id) {
        setSection('chat');
        setActiveConversationId(id);
      }
      pushToast(t('Channel created'), name.trim(), 'ok');
      onClose();
    } catch (err) {
      setError(errorText(err, t('Could not create the channel.')));
      setSaving(false);
    }
  };

  return (
    <Dialog title={t('New channel')} onClose={onClose} dirty={Boolean(name || title || selected.length)} busy={saving} width={480}>
      <form onSubmit={submit} className="modal-form">
        <div className="field">
          <label className="field-label" htmlFor="room-name">{t('Name')}</label>
          <input id="room-name" className="input name-input" required data-autofocus maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder={t('Project team')} />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="room-title">{t('Title (optional)')}</label>
          <input id="room-title" className="input" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('What is this channel for?')} />
        </div>
        <fieldset className="field plain-fieldset">
          <legend className="field-label">{t('Members')}</legend>
          <div className="set-card member-pick">
            {eligible.map((a) => (
              <label key={a.id} className="set-row">
                <AgentAvatar agent={a} size={30} />
                <span className="set-text">{a.name}{a.for && <small>{a.for}</small>}</span>
                <input
                  type="checkbox"
                  aria-label={a.name}
                  checked={members.includes(a.id)}
                  onChange={() => setSelected((prev) => (prev.includes(a.id) ? prev.filter((id) => id !== a.id) : [...prev, a.id]))}
                />
              </label>
            ))}
          </div>
          {eligible.length < 2 ? (
            <span className="field-hint">{t('Create at least two agents that are not secluded first.')}</span>
          ) : members.length < 2 ? (
            <span className="field-hint" role="status">{t('Pick at least two agents for a channel.')}</span>
          ) : null}
        </fieldset>
        {error && <div className="alert-box" role="alert">{error}</div>}
        <button type="submit" className="btn btn-primary btn-wide" disabled={saving || !ready}>{saving ? t('Saving...') : t('Create channel')}</button>
      </form>
    </Dialog>
  );
};

type RoomAction = 'fresh' | 'compact' | 'clear';

type ChannelNote = { id: string; text: string };

function ChannelNotes({ conversation }: { conversation: string }) {
  const { cmd } = useWeave();
  const [notes, setNotes] = useState<ChannelNote[]>([]);
  const [draft, setDraft] = useState({ id: '', text: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);
  React.useEffect(() => {
    let current = true;
    cmd<{ notes: ChannelNote[] }>('room.notes', { conversation })
      .then(data => { if (current) setNotes(data.notes); })
      .catch(e => { if (current) setError(errorText(e)); })
      .finally(() => { if (current) setBusy(false); });
    return () => { current = false; };
  }, [cmd, conversation]);
  async function save(change: ChannelNote | { id: string; remove: true }) {
    setBusy(true);
    setError('');
    try {
      const result = await cmd<{ notes: ChannelNote[] }>('room.notes', { conversation, ...change });
      setNotes(result.notes);
      if (draft.id === change.id) setDraft({ id: '', text: '' });
    } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  }
  return <div className="channel-notes">
    {notes.map(n => <div key={n.id}>
      <span>{n.text}</span>
      <button type="button" className="btn-icon" disabled={busy} onClick={() => setDraft(n)} aria-label={t('Edit')}><Pencil size={15}/></button>
      <button type="button" className="btn-icon" disabled={busy} onClick={() => void save({ id: n.id, remove: true })} aria-label={t('Forget')}><Trash2 size={15}/></button>
    </div>)}
    <div><textarea className="input" aria-label={t('Channel note')} placeholder={t('Channel note')} value={draft.text} disabled={busy}
      onChange={event => setDraft({ ...draft, text: event.target.value })} />
      {draft.id && <button type="button" className="btn" onClick={() => setDraft({ id: '', text: '' })}>{t('Cancel')}</button>}
      <button type="button" className="btn btn-primary" disabled={busy || !draft.text.trim()} onClick={() => void save(draft)}>{draft.id ? t('Save') : t('Add')}</button>
    </div>
    {error && <span role="alert">{error}</span>}
  </div>;
}

/** The settings of one channel. Every change counts right away. */
const ChannelSettings: React.FC<{ conversation: Conversation; onClose: () => void }> = ({ conversation, onClose }) => {
  const { agents, cmd, pushToast, demoMode } = useWeave();
  const room = conversation.room!;
  const membersId = useId();
  const [picking, setPicking] = useState(false);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState<RoomAction | ''>('');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [menu, setMenu] = useState<{ agent: Agent; at: MenuSpot } | null>(null);
  const { deleteRoom, node } = useDeleteRoom();
  const { confirm, node: confirmNode } = useConfirm();

  const members = room.members.flatMap((id) => agents.find((a) => a.id === id) || []);
  const others = agents.filter((a) => !a.private && !a.hidden && !room.members.includes(a.id));
  const first = members.some((a) => a.id === room.default) ? room.default || '' : '';
  const nameOf = (id: string) => agents.find((a) => a.id === id)?.name || id;

  const put = (fields: Record<string, unknown>) => cmd('room.update', { conversation: conversation.id, ...fields });
  const press = async (fields: Record<string, unknown>) => {
    setError('');
    try {
      await put(fields);
    } catch (err) {
      setError(errorText(err, t('Could not save the channel.')));
    }
  };

  /** A context belongs to one member, so each is asked, and who refused is named with the reason. */
  const forMembers = async (command: string) => {
    const cannot: string[] = [];
    const failed: string[] = [];
    let done = 0;
    for (const { id } of members) {
      try {
        await cmd(command, { conversation: conversation.id, agent: id });
        done += 1;
      } catch (err) {
        if ((err as { code?: string })?.code === 'not_supported') cannot.push(nameOf(id));
        else failed.push(`${nameOf(id)}: ${errorText(err)}`);
      }
    }
    setNote([
      done ? t('Done for {count} of {all} members.', { count: done, all: members.length }) : '',
      cannot.length ? t('Not possible with the brain of {names}.', { names: cannot.join(', ') }) : '',
    ].filter(Boolean).join(' '));
    if (failed.length) setError(failed.join('\n'));
  };

  const run = async (kind: RoomAction) => {
    if (busy) return;
    setError('');
    setNote('');
    if (kind === 'clear') {
      const yes = await confirm({
        title: t('Clear the history of {name}?', { name: room.name }),
        body: t('All messages here are removed for good. The channel, its members and settings stay.'),
        action: t('Clear history'),
      });
      if (!yes) return;
    }
    setBusy(kind);
    try {
      if (kind === 'clear') {
        await cmd('conversation.clear', { conversation: conversation.id });
        setNote(t('The history is cleared.'));
      } else await forMembers(kind === 'fresh' ? 'conversation.fresh' : 'conversation.compact');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy('');
    }
  };

  const removeMember = (id: string) =>
    press({ members: room.members.filter((one) => one !== id), ...(room.default === id ? { default: '' } : {}) });

  const memberMenu = (a: Agent): MenuItem[] => [
    ...(first === a.id
      ? []
      : [{ id: 'first', label: t('Make first responder'), icon: <Crown size={14} />, onSelect: () => void press({ default: a.id }) }]),
    ...(members.length > 2
      ? [{ id: 'out', label: t('Take out of the channel'), icon: <UserMinus size={14} />, danger: true, onSelect: () => void removeMember(a.id) }]
      : []),
  ];

  const actionRow = (kind: RoomAction, label: string, about: string, button: string) => (
    <SetRow label={label} about={about}>
      <button type="button" className={`btn btn-sm ${kind === 'clear' ? 'btn-danger' : ''}`} aria-label={label} disabled={Boolean(busy)} onClick={() => void run(kind)}>
        {busy === kind ? t('Working...') : button}
      </button>
    </SetRow>
  );

  return (
    <>
      <Dialog title={t('Channel settings')} onClose={onClose} width={560}>
        <div className="set-stack">
          <div className="set-identity">
            <div className="look">
              <button type="button" className="look-face" aria-expanded={picking} aria-label={t('Change the icon')} onClick={() => setPicking((on) => !on)}>
                {room.icon ? <RoomIcon icon={room.icon} color={room.color} size={88} /> : <GroupAvatar members={members} size={88} />}
                <span className="look-pencil" aria-hidden="true"><Pencil size={13} /></span>
              </button>
              {picking && (
                <>
                  <div className="shape-grid" role="group" aria-label={t('Icon')}>
                    {ROOM_ICONS.map(({ id, label, Icon }) => (
                      <button type="button" key={id} className={`shape-chip ${room.icon === id ? 'active' : ''}`} aria-label={t(label)} title={t(label)} aria-pressed={room.icon === id} onClick={() => void press({ icon: id })}>
                        <Icon size={18} />
                      </button>
                    ))}
                    <button type="button" className={`shape-chip is-text ${room.icon ? '' : 'active'}`} aria-pressed={!room.icon} onClick={() => void press({ icon: '' })}>{t('Faces of the members')}</button>
                  </div>
                  <ColorSwatches label={t('Color')} value={room.color || ''} onChange={(color) => void press({ color })} />
                </>
              )}
            </div>
            <SetText label={t('Name')} value={room.name} required maxLength={80} onSave={(name) => put({ name })} />
            <SetText label={t('Title')} value={room.title || ''} maxLength={120} placeholder={t('What is this channel for?')} onSave={(title) => put({ title })} />
            <SetText label={t('Instructions')} value={room.instructions || ''} multiline maxLength={8000} placeholder={t('Instructions for every agent in this channel')} onSave={(instructions) => put({ instructions })} />
          </div>
          {error && <div className="alert-box alert-lines" role="alert">{error}</div>}

          <SetGroup title={t('Answers')} id="answers">
            <SetSelect icon={<Users size={17} />} label={t('Who replies?')} value={room.respond || 'auto'}
              choices={[{ value: 'auto', label: t('Automatic') }, { value: 'all', label: t('All members') },
                { value: 'mentions', label: t('Mentioned only') }, { value: 'lead', label: t('First responder assigns') }]}
              onSave={respond => put({ respond })} />
            {!room.room_browser && room.respond !== 'lead' && <SetSelect
              icon={<Layers size={17} />}
              label={t('Agents at once')}
              about={t('How many may answer at the same time')}
              value={String(room.at_once || 6)}
              choices={Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))}
              onSave={(value) => put({ at_once: Number(value) })}
            />}
            {(!room.respond || room.respond === 'auto' || room.respond === 'lead') && <SetSelect
              icon={<Crown size={17} />}
              label={t('First responder')}
              about={room.respond === 'lead' ? t('Replies or hands off to a member') : t('Answers when nobody else fits better')}
              value={first}
              choices={[{ value: '', label: room.respond === 'lead' ? t('First member') : t('Whoever answered last') }, ...members.map((a) => ({ value: a.id, label: a.name }))]}
              onSave={(value) => put({ default: value })}
            />}
          </SetGroup>

          <SetGroup title={t('Shared in this channel')}>
            <SetSwitch icon={<Globe size={17} />} label={t('Own browser')} checked={!!room.room_browser}
              about={t('Members share sign-ins and take turns. Private, sandboxed and network-limited agents cannot use it.')}
              onSave={room_browser => put({ room_browser })} />
            {room.room_browser && !demoMode && <SetAction danger plain icon={<Trash2 size={17}/>} label={t('Clear sign-ins in this browser')} onClick={async () => {
              if (!await confirm({ title: t('Clear sign-ins in this browser'), body: t('This closes the channel browser and permanently removes its local profile, including cookies and history.'), action: t('Clear') })) return;
              try {
                await cmd('room.reset_browser', { conversation: conversation.id, confirm: true });
                pushToast(t('Browser data cleared'), room.name, 'ok');
              } catch (e) { setError(errorText(e)); }
            }} />}
            <SetSwitch icon={<Brain size={17} />} label={t('Channel memory')} checked={!!room.room_memory}
              about={t('Members can read and add notes here. Turning this off keeps existing notes.')}
              onSave={room_memory => put({ room_memory })} />
            {room.room_memory && <ChannelNotes conversation={conversation.id} key={conversation.id} />}
          </SetGroup>

          <section className="set-group" aria-labelledby={membersId}>
            <h3 id={membersId}>{t('Members')}</h3>
            <div className="set-card">
              {members.map((a) => {
                const items = memberMenu(a);
                return (
                  <div key={a.id} className="set-row" data-member={a.id}>
                    <AgentAvatar agent={a} size={32} />
                    <span className="set-text">{a.name}{a.for && <small>{a.for}</small>}</span>
                    <span className="set-control">
                      {first === a.id && <span className="member-crown" role="img" aria-label={t('First responder')} title={t('First responder')}><Crown size={16} /></span>}
                      {items.length > 0 && (
                        <button
                          type="button"
                          className="btn-icon"
                          aria-haspopup="menu"
                          aria-expanded={menu?.agent.id === a.id}
                          aria-label={t('Options for {name}', { name: a.name })}
                          onPointerDown={(e) => {
                            if (menu?.agent.id === a.id) e.stopPropagation();
                          }}
                          onClick={(e) => setMenu(menu?.agent.id === a.id ? null : { agent: a, at: spotBelow(e.currentTarget) })}
                        >
                          <MoreHorizontal size={16} />
                        </button>
                      )}
                    </span>
                  </div>
                );
              })}
              {others.length > 0 && <SetAction icon={<Plus size={17} />} label={t('Add member')} open={adding} onClick={() => setAdding((on) => !on)} />}
              {adding && others.map((a) => (
                <button key={a.id} type="button" className="set-row set-action" aria-label={t('Add {name}', { name: a.name })} onClick={() => void press({ members: [...room.members, a.id] })}>
                  <AgentAvatar agent={a} size={32} />
                  <span className="set-text">{a.name}{a.for && <small>{a.for}</small>}</span>
                  <Plus size={15} aria-hidden="true" />
                </button>
              ))}
            </div>
            {members.length <= 2 && <span className="field-hint">{t('A channel needs at least two members.')}</span>}
          </section>

          <SetGroup title={t('Actions')} id="actions">
            {actionRow('fresh', t('New conversation'), t('Every member starts with a clean context. The messages stay.'), t('Start'))}
            {actionRow('compact', t('Compact context'), t('Members shorten what they remember of this chat, to make room.'), t('Compact'))}
            {actionRow('clear', t('Clear history'), t('Removes all messages here for good.'), t('Clear'))}
          </SetGroup>
          {note && <p className="field-hint" role="status">{note}</p>}

          <SetGroup>
            <SetAction plain danger icon={<Trash2 size={17} />} label={t('Delete channel')} onClick={() => void deleteRoom(conversation).then((gone) => gone && onClose())} />
          </SetGroup>
        </div>
      </Dialog>
      {menu && <PopMenu key={menu.agent.id} label={menu.agent.name} at={menu.at} items={memberMenu(menu.agent)} onClose={() => setMenu(null)} />}
      {node}
      {confirmNode}
    </>
  );
};
