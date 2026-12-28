import React, { useEffect, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  Bell,
  BellOff,
  BookOpen,
  Copy,
  Eye,
  EyeOff,
  GraduationCap,
  Pencil,
  Pin,
  PinOff,
  Plus,
  RefreshCw,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import type { Agent, Conversation, MessageBlock } from '../types/protocol';
import { mainOf } from '../lib/chats';
import { errorText, formatBytes, formatNumber, formatTime, threadColorCss, threadName, threadTitle } from '../lib/format';
import { useWeave } from '../state/store';
import { AgentAvatar, GroupAvatar } from './AgentAvatar';
import { FileBlock } from './FileBlock';
import { RoomIcon, useDeleteRoom } from './GroupChatModal';
import { ChatModelPicker } from './ModelPicker';
import { RoutineEditor } from './RoutineEditor';
import { useAgentActions } from './useAgentActions';
import { Dialog, TabPanel } from './ui';
import { serverText, t } from '../i18n';

interface Summary {
  memories?: number;
  skills?: number;
  files?: number;
  bytes?: number;
  tokens_today?: number;
  tokens_month?: number;
}

type RecentFile = Pick<MessageBlock, 'file' | 'name' | 'mime' | 'size'>;

const Section: React.FC<{ title: string; action?: React.ReactNode; children: React.ReactNode }> = ({ title, action, children }) => (
  <section className="detail-section">
    <div className="detail-section-head">
      <h3>{title}</h3>
      {action}
    </div>
    {children}
  </section>
);

const ContextMeter: React.FC<{ used: number; size: number }> = ({ used, size }) => {
  const pct = Math.min(100, Math.round((used / size) * 100));
  return (
    <div className="context-meter">
      <span className="field-hint">{t('Context in use')}</span>
      <span className="field-hint tabular">{pct}% ({formatNumber(used)} / {formatNumber(size)})</span>
      <progress className={pct >= 85 ? 'full' : ''} max={100} value={pct} aria-label={t('Context in use')} />
    </div>
  );
};

interface AgentDetailsProps {
  agent: Agent;
  conversation: Conversation;
  onClose: () => void;
  onEdit: () => void;
  tabs: React.ReactNode;
  tab: string;
  onTeach: () => void;
}

/** Everything about one agent, beside its chat: who it is, what it does by itself and what it keeps. */
export const AgentDetails: React.FC<AgentDetailsProps> = ({ agent, conversation, onClose, onEdit, tabs, tab, onTeach }) => {
  const { conversations, routines, refreshRoutines, cmd, act, pushToast, setActiveConversationId, openMemory, messagesByConv } = useWeave();
  const actions = useAgentActions();
  const [name, setName] = useState(agent.name);
  const [title, setTitle] = useState(agent.for || '');
  const [routine, setRoutine] = useState('');
  const [summary, setSummary] = useState<Summary>({});
  const [files, setFiles] = useState<RecentFile[]>([]);
  const [showArchive, setShowArchive] = useState(false);
  const [renaming, setRenaming] = useState<{ id: string; title: string } | null>(null);

  useEffect(() => setName(agent.name), [agent.name]);
  useEffect(() => setTitle(agent.for || ''), [agent.for]);
  useEffect(() => {
    void refreshRoutines().catch(() => undefined);
  }, [refreshRoutines]);

  // Counted again after each reply, for that is when they change.
  const said = messagesByConv[conversation.id]?.length || 0;
  useEffect(() => {
    let gone = false;
    cmd<Summary>('agent.summary', { agent: agent.id }).then((res) => !gone && setSummary(res || {})).catch(() => undefined);
    cmd<{ files?: RecentFile[] }>('files.recent', { agent: agent.id, limit: 5 }).then((res) => !gone && setFiles(res?.files || [])).catch(() => undefined);
    return () => {
      gone = true;
    };
  }, [agent.id, said, cmd]);

  const own = routines.filter((rt) => rt.agent === agent.id);
  const editing = own.find((rt) => rt.id === routine);
  const main = mainOf(conversations, agent.id);
  const threads = conversations
    .filter((c) => c.agent === agent.id && !c.room && !c.side && !c.main)
    .sort((a, b) => (b.at || 0) - (a.at || 0));
  const archived = threads.filter((c) => c.archived);
  const shown = threads.filter((c) => showArchive || !c.archived || c.id === conversation.id);
  const size = conversation.context?.size || 0;

  const saveName = () => {
    const next = name.trim();
    if (!next || next === agent.name) {
      setName(agent.name);
      return;
    }
    void act('agent.update', { agent: agent.id, name: next }, t('Could not save agent.')).then((ok) => {
      if (!ok) setName(agent.name);
    });
  };

  const saveAgentTitle = () => {
    const next = title.trim();
    if (next === (agent.for || '')) return;
    void act('agent.update', { agent: agent.id, for: next }, t('Could not save agent.')).then((ok) => {
      if (!ok) setTitle(agent.for || '');
    });
  };

  const setArchived = async (c: Conversation, on: boolean) => {
    const done = await act(
      'conversation.archive',
      { conversation: c.id, archived: on },
      on ? t('Could not archive the thread') : t('Could not take the thread out of the archive')
    );
    if (!done || !on) return;
    pushToast(t('Thread archived'), t('Say something in it and it comes back.'), 'ok');
    if (c.id === conversation.id && main) setActiveConversationId(main.id);
  };

  const saveTitle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renaming?.title.trim()) return;
    if (await act('conversation.rename', { conversation: renaming.id, title: renaming.title.trim() }, t('Could not rename the thread'))) setRenaming(null);
  };

  const fresh = async () => {
    try {
      await cmd('conversation.fresh', { conversation: conversation.id });
      pushToast(t('Fresh session'), t('Next turn starts with a clean context window.'), 'ok');
    } catch (err) {
      pushToast(t('Action failed'), errorText(err), 'bad');
    }
  };

  if (routine === 'new' || editing) {
    return (
      <aside className="details-panel" aria-label={t('Routine')}>
        <RoutineEditor key={routine} routine={editing} agent={agent.id} onClose={() => setRoutine('')} />
      </aside>
    );
  }

  return (
    <aside className="details-panel" aria-label={t('Details of {name}', { name: agent.name })}>
      <div className="details-top">
        <button type="button" className="btn-icon" onClick={onClose} aria-label={t('Close details')} title={t('Close details')}>
          <X size={18} />
        </button>
        <button type="button" className="btn-icon" onClick={onEdit} aria-label={t('Agent settings')} title={t('Agent settings')}>
          <Settings size={17} />
        </button>
      </div>

      <div className="details-who">
        <button type="button" className="details-face" onClick={onEdit} aria-label={t('Change how {name} looks', { name: agent.name })}>
          <AgentAvatar agent={agent} size={92} />
        </button>
        <input
          className="agent-look-name"
          aria-label={t('Name')}
          value={name}
          maxLength={80}
          onChange={(e) => setName(e.target.value)}
          onBlur={saveName}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
          }}
        />
        <input
          className="input"
          aria-label={t('Title')}
          maxLength={200}
          value={title}
          placeholder={t('What does this agent, in a line')}
          onChange={(event) => setTitle(event.target.value)}
          onBlur={saveAgentTitle}
          onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }}
        />
      </div>

      {tabs}
      <TabPanel name="agent-info" value={tab}>
      {tab === 'details' ? <>
      <Section
        title={t('Routines')}
        action={
          <button type="button" className="btn-icon" onClick={() => setRoutine('new')} aria-label={t('New routine')} title={t('New routine')}>
            <Plus size={16} />
          </button>
        }
      >
        {own.length === 0 && <p className="field-hint">{t('Work it does by itself, at the times you choose.')}</p>}
        {own.map((rt) => (
          <div className="routine-line" key={rt.id}><button type="button" className="detail-row" onClick={() => setRoutine(rt.id)}>
            <span className={`history-mark ${rt.last?.status === 'failed' ? 'bad' : rt.on ? 'on' : ''}`} aria-hidden="true" />
            <span className="detail-row-text">
              <span>{rt.name}</span>
              <span className="field-hint">{rt.on ? serverText(rt.when) || t('Scheduled') : t('Paused')}</span>
            </span>
            {rt.on && rt.next ? <span className="field-hint tabular">{formatTime(rt.next)}</span> : null}
          </button>
          <label><input type="checkbox" role="switch" aria-label={rt.name} checked={rt.on}
            onChange={async () => {
              if (await act('routine.put', {id: rt.id, on: !rt.on}, t('Could not change the routine'))) await refreshRoutines().catch(() => undefined);
            }} /></label>
          </div>
        ))}
      </Section>

      <Section title={t('Instructions')}>
        <button type="button" className="detail-instructions" onClick={onEdit}>
          {agent.instructions?.trim() || t('None yet. Say what this agent is for and how it should work.')}
        </button>
      </Section>

      <Section title={t('Brain')}>
        <ChatModelPicker key={`${conversation.id}:${conversation.program || ''}:${agent.id}`} agent={agent} conversation={conversation} />
        {size > 0 && <ContextMeter used={conversation.context?.used || 0} size={size} />}
        <button type="button" className="btn btn-sm detail-fresh" onClick={() => void fresh()}>
          <RefreshCw size={13} />
          <span>{t('Start fresh context session')}</span>
        </button>
        <button type="button" className="btn btn-sm detail-fresh" onClick={() => void actions.newThread(agent.id)}>
          <Plus size={13} />
          <span>{t('New thread')}</span>
        </button>
      </Section>

      {summary.tokens_month ? <Section title={t('Usage')}>
        {summary.tokens_month ? (
          <p className="field-hint">
            {t('{today} tokens today, {month} this month', { today: formatNumber(summary.tokens_today || 0), month: formatNumber(summary.tokens_month) })}
          </p>
        ) : null}
      </Section> : null}
      <Section title={t('Do')}>
        <button type="button" className="btn btn-sm detail-fresh" onClick={onTeach}>
          <GraduationCap size={13} />
          <span>{t('Teach a task')}</span>
        </button>
      </Section>

      </> : <>
      <Section title={t('What it keeps')}>
        <button type="button" className="detail-row" onClick={() => openMemory('memory')}>
          <BookOpen size={15} aria-hidden="true" />
          <span className="detail-row-text"><span>{summary.memories === 1 ? t('1 memory') : t('{count} memories', { count: summary.memories || 0 })}</span></span>
        </button>
        <button type="button" className="detail-row" onClick={() => openMemory('skills')}>
          <Settings size={15} aria-hidden="true" />
          <span className="detail-row-text"><span>{summary.skills === 1 ? t('1 skill') : t('{count} skills', { count: summary.skills || 0 })}</span></span>
        </button>
        <button type="button" className="detail-row" onClick={() => openMemory('apps')}>{t('Apps')}</button>
        <button type="button" className="detail-row" onClick={onEdit}>{t('Voice and access')}</button>
        {files.length > 0 && <div className="detail-files">{files.map((file, index) => <FileBlock key={file.file || index} block={{ kind: 'file', ...file }} plain />)}</div>}
        {summary.bytes !== undefined && <p className="field-hint">{t('Files')}: {formatNumber(summary.files || 0)} · {formatBytes(summary.bytes)}</p>}
      </Section>

      <Section title={t('Threads')}>
        {main && (
          <button type="button" className={`detail-row ${conversation.id === main.id ? 'active' : ''}`} onClick={() => setActiveConversationId(main.id)}>
            <span className="detail-row-text"><span>{t('Main chat')}</span></span>
          </button>
        )}
        {shown.map((c) => (
          <div key={c.id} className={`detail-row ${c.id === conversation.id ? 'active' : ''}`}>
            <button type="button" className="detail-row-text" onClick={() => setActiveConversationId(c.id)}>
              <span>{threadName(c)}</span>
            </button>
            <button type="button" className="btn-icon" onClick={() => setRenaming({ id: c.id, title: threadTitle(c.title) })} aria-label={t('Rename {name}', { name: threadName(c) })} title={t('Rename thread')}>
              <Pencil size={13} />
            </button>
            <button
              type="button"
              className="btn-icon"
              onClick={() => void setArchived(c, !c.archived)}
              aria-label={c.archived ? t('Take out of the archive') : t('Archive {name}', { name: threadName(c) })}
              title={c.archived ? t('Take out of the archive') : t('Archive thread')}
            >
              {c.archived ? <ArchiveRestore size={13} /> : <Archive size={13} />}
            </button>
          </div>
        ))}
        {archived.length > 0 && (
          <button type="button" className="btn btn-sm detail-fresh" aria-pressed={showArchive} onClick={() => setShowArchive((on) => !on)}>
            <Archive size={13} />
            <span>{showArchive ? t('Hide archive') : t('Archive ({count})', { count: archived.length })}</span>
          </button>
        )}
      </Section>

      <div className="detail-actions">
        <button type="button" className="detail-row" onClick={() => void actions.pin(agent)}>
          {agent.pinned ? <PinOff size={15} /> : <Pin size={15} />}
          <span>{agent.pinned ? t('Unpin') : t('Pin to top')}</span>
        </button>
        <button type="button" className="detail-row" onClick={() => void actions.mute(agent)}>
          {agent.muted ? <Bell size={15} /> : <BellOff size={15} />}
          <span>{agent.muted ? t('Unmute') : t('Mute notifications')}</span>
        </button>
        <button type="button" className="detail-row" onClick={() => void actions.duplicate(agent)}>
          <Copy size={15} />
          <span>{t('Duplicate')}</span>
        </button>
        <button type="button" className="detail-row" onClick={() => void actions.hide(agent)}>
          {agent.hidden ? <Eye size={15} /> : <EyeOff size={15} />}
          <span>{agent.hidden ? t('Show in sidebar') : t('Hide from sidebar')}</span>
        </button>
        <button type="button" className="detail-row danger" onClick={() => void actions.remove(agent)}>
          <Trash2 size={15} />
          <span>{t('Delete agent')}</span>
        </button>
      </div>

      {actions.node}
      </>}
      </TabPanel>
      {renaming && (
        <Dialog title={t('Rename thread')} onClose={() => setRenaming(null)} width={420}>
          <form className="modal-form" onSubmit={saveTitle}>
            <div className="field">
              <label className="field-label" htmlFor="thread-title">{t('Title')}</label>
              <input id="thread-title" className="input" data-autofocus required maxLength={120} value={renaming.title} onChange={(e) => setRenaming({ ...renaming, title: e.target.value })} />
              <span className="field-hint">{t('A title of your own is never changed automatically.')}</span>
            </div>
            <div className="modal-foot">
              <button type="button" className="btn" onClick={() => setRenaming(null)}>{t('Cancel')}</button>
              <button type="submit" className="btn btn-primary" disabled={!renaming.title.trim()}>{t('Save')}</button>
            </div>
          </form>
        </Dialog>
      )}
    </aside>
  );
};

/** A channel: its name, who is in it, and how to change either. */
export const GroupDetails: React.FC<{ conversation: Conversation; members: Agent[]; onClose: () => void; onEdit: () => void }> = ({
  conversation,
  members,
  onClose,
  onEdit,
}) => {
  const actions = useAgentActions();
  const { deleteRoom, node } = useDeleteRoom();
  const room = conversation.room;
  return (
    <aside className="details-panel" aria-label={t('Details of {name}', { name: room?.name || t('Channel') })}>
      <div className="details-top">
        <button type="button" className="btn-icon" onClick={onClose} aria-label={t('Close details')} title={t('Close details')}>
          <X size={18} />
        </button>
        <button type="button" className="btn-icon" onClick={onEdit} aria-label={t('Channel settings')} title={t('Channel settings')}>
          <Settings size={17} />
        </button>
      </div>
      <div className="details-who">
        {room?.icon ? <RoomIcon icon={room.icon} color={room.color} size={92} /> : <GroupAvatar members={members} size={92} />}
        <h2 className="details-name">{room?.name}</h2>
        {room?.title && <span className="field-hint">{room.title}</span>}
        <button type="button" className="btn" onClick={onEdit}>
          <Plus size={15} />
          <span>{t('Add or remove agents')}</span>
        </button>
      </div>
      <Section title={t('Agents')}>
        {members.map((agent) => (
          <button key={agent.id} type="button" className="detail-row" onClick={() => void actions.openChat(agent.id)}>
            <AgentAvatar agent={agent} size={28} />
            <span className="detail-row-text">
              <span style={{ color: threadColorCss(agent.color) }}>{agent.name}</span>
              {room?.default === agent.id && <span className="field-hint">{t('Answers when nobody else fits better')}</span>}
            </span>
          </button>
        ))}
      </Section>
      <div className="detail-actions">
        <button type="button" className="detail-row danger" onClick={() => void deleteRoom(conversation)}>
          <Trash2 size={15} />
          <span>{t('Delete channel')}</span>
        </button>
      </div>
      {node}
      {actions.node}
    </aside>
  );
};
