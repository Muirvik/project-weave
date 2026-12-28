import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AppWindow,
  Bell,
  BellOff,
  BookOpen,
  Bot,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Cpu,
  Eye,
  EyeOff,
  Folder,
  FolderOpen,
  FolderPlus,
  Hash,
  Keyboard,
  KeyRound,
  LogOut,
  MessageSquare,
  Moon,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Pin,
  PinOff,
  Plug,
  Plus,
  Search,
  Settings,
  ShoppingBag,
  Sun,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { Agent, Conversation } from '../types/protocol';
import { cutSnippet, isUnread, lastSaid, mainOf, threadsOf, type Found } from '../lib/chats';
import { errorText, formatTime, threadName } from '../lib/format';
import { useWeave, type NavSection } from '../state/store';
import { agentThreadState } from './ThreadLine';
import { AgentAvatar, GroupAvatar } from './AgentAvatar';
import { RoomIcon, useDeleteRoom } from './GroupChatModal';
import { PopMenu, spotBelow, type MenuItem, type MenuSpot } from './PopMenu';
import { RailTooltip } from './RailTooltip';
import { Dialog, useConfirm } from './ui';
import { useAgentActions } from './useAgentActions';
import { UsageDock } from './UsageDock';
import { LanguageSwitch, serverText, t } from '../i18n';

interface SidebarProps {
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  onOpenNewAgent: (group?: string) => void;
  onOpenNewRoom: (group?: string) => void;
  onEditAgent: (agent: Agent) => void;
  onEditRoom: (conversation: Conversation) => void;
}

import { needsAnswer } from '../lib/waiting';

type Row = { id: string; name: string; at: number; pinned: boolean; group?: string; agent?: Agent; room?: Conversation };

export const Sidebar: React.FC<SidebarProps> = ({
  open,
  onOpen,
  onClose,
  onOpenNewAgent,
  onOpenNewRoom,
  onEditAgent,
  onEditRoom,
}) => {
  const {
    theme,
    toggleTheme,
    wsStatus,
    loaded,
    welcome,
    isOwner,
    canManagePeople,
    moved,
    demoMode,
    section,
    setSection,
    openSettings,
    openMemory,
    openBrains,
    programs,
    agents,
    groups,
    conversations,
    messagesByConv,
    loadConversationMessages,
    activeConversationId,
    runs,
    tools,
    approvals,
    proposals,
    linkAsks,
    signOut,
    cmd,
    act,
    pushToast,
  } = useWeave();
  const actions = useAgentActions();

  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [found, setFound] = useState<Found[]>([]);
  const [showHidden, setShowHidden] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem('weave.sidebar.collapsed.v1') === '1';
    } catch {
      return false;
    }
  });
  // On a phone the sidebar is a drawer, and that always shows everything.
  const rail = collapsed && !open;
  // The one menu that is open: that of a chat, or one of the buttons around the list.
  const [menu, setMenu] = useState<{ of: string; label: string; at: MenuSpot; items: MenuItem[] } | null>(null);
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [editingFolder, setEditingFolder] = useState('');
  const [folderName, setFolderName] = useState('');
  const [folderBusy, setFolderBusy] = useState(false);
  const { confirm, node: confirmNode } = useConfirm();
  const { deleteRoom, node: deleteRoomNode } = useDeleteRoom();
  const [shortcuts, setShortcuts] = useState(false);
  const asideRef = useRef<HTMLElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const wantSearch = useRef(false);

  useEffect(() => {
    try {
      localStorage.setItem('weave.sidebar.collapsed.v1', collapsed ? '1' : '0');
    } catch {
      // The rail still works for this tab when storage is unavailable.
    }
    document.querySelector('.app-shell')?.classList.toggle('sidebar-collapsed', collapsed);
  }, [collapsed]);

  // Cmd/Ctrl+B toggles the rail; Cmd/Ctrl+K always opens the search.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.repeat) return;
      if (document.querySelector('[aria-modal="true"], [role="alertdialog"]')) return;
      const target = e.target as HTMLElement | null;
      const typing = target instanceof HTMLElement && target.matches('input, textarea, select, [contenteditable="true"]');
      if (e.key.toLowerCase() === 'b' && (e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && !typing) {
        e.preventDefault();
        if (window.innerWidth <= 900) {
          if (open) onClose();
          else onOpen();
        } else {
          setCollapsed((value) => !value);
        }
      } else if (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        wantSearch.current = true;
        setCollapsed(false);
        setSearching(true);
        onOpen();
        searchRef.current?.focus();
        searchRef.current?.select();
        window.requestAnimationFrame(() => {
          searchRef.current?.focus();
          searchRef.current?.select();
        });
      } else if (e.key === '/' && (e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        setMenu(null);
        setShortcuts(true);
      } else if (e.key === 'Escape') {
        if (open) onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onOpen, onClose]);
  useEffect(() => {
    if (open && wantSearch.current) searchRef.current?.focus();
    wantSearch.current = false;
  }, [open]);

  const q = query.trim().toLowerCase();

  // What was said, beside the names: the server looks through every chat.
  useEffect(() => {
    if (q.length < 2) {
      setFound([]);
      return;
    }
    let gone = false;
    const timer = window.setTimeout(() => {
      cmd<{ results?: { message: { id: string; conversation: string; at: number }; snippet: string }[] }>('messages.search', { query: q, limit: 50 })
        .then((res) => {
          if (gone) return;
          setFound(
            (res?.results || [])
              .map(({ message, snippet }) => ({ message: message.id, conversation: message.conversation, at: message.at, ...cutSnippet(snippet) }))
              .sort((a, b) => b.at - a.at)
              .slice(0, 12)
          );
        })
        .catch(() => {
          if (!gone) setFound([]);
        });
    }, 250);
    return () => {
      gone = true;
      window.clearTimeout(timer);
    };
  }, [q, cmd]);

  // The last line of each chat, so the list says something before it is opened.
  const asked = useRef(new Set<string>());
  const fetching = useRef(0);
  useEffect(() => {
    if (demoMode || wsStatus !== 'connected') return;
    const chats = conversations.filter(c => !c.archived && (c.room || agents.some(a => a.id === c.agent && !a.hidden)));
    for (const chat of chats.filter(c => !messagesByConv[c.id] && !asked.current.has(c.id)).slice(0, Math.max(0, 6 - fetching.current))) {
      if (messagesByConv[chat.id] || asked.current.has(chat.id)) continue;
      asked.current.add(chat.id);
      fetching.current++;
      loadConversationMessages(chat.id).catch(() => undefined).finally(() => { fetching.current--; });
    }
  }, [agents, conversations, messagesByConv, demoMode, wsStatus, loadConversationMessages]);

  const nameOf = (id: string) => agents.find((a) => a.id === id)?.name || '';
  const newestOf = (c?: Conversation) => (c ? Math.max(lastSaid(messagesByConv[c.id]).at, c.at || 0) : 0);

  const waiting = useMemo(
    () => Object.values(approvals).filter((a) => !a.answered),
    [approvals]
  );


  const rows: Row[] = [
    ...agents
      .filter((a) => !a.hidden)
      .map((agent) => ({
        id: agent.id,
        name: agent.name,
        at: Math.max(newestOf(mainOf(conversations, agent.id)), ...threadsOf(conversations, agent.id).map((c) => c.at || 0)),
        pinned: Boolean(agent.pinned),
        group: agent.group,
        agent,
      })),
    ...conversations
      .filter((c) => c.room && !c.archived)
      .map((room) => ({
        id: room.id,
        name: room.room?.name || room.title || t('Channel'),
        at: newestOf(room),
        pinned: false,
        group: room.room?.group,
        room,
      })),
  ]
    .filter((row) => !q || row.name.toLowerCase().includes(q))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.at - a.at || a.name.localeCompare(b.name));
  const folders = groups;
  const loose = rows.filter((row) => !row.group || !groups.some((folder) => folder.id === row.group));
  const hidden = agents.filter((a) => a.hidden);

  const activeConv = conversations.find((c) => c.id === activeConversationId);

  const openConversation = (id: string) => {
    actions.openConversation(id);
    onClose();
  };

  const goSection = (next: NavSection | 'marketplace') => {
    if (next === 'marketplace') openMemory('library');
    else if (next === 'memory') openMemory('memory');
    else if (next === 'brains') openBrains('brains');
    else if (next === 'settings') openSettings('');
    else setSection(next);
    onClose();
  };

  const page = (id: NavSection | 'marketplace', label: string, icon: React.ReactNode, badge?: number): MenuItem => ({
    id,
    label,
    icon,
    badge,
    onSelect: () => goSection(id),
  });
  const waitingProposals = useMemo(
    () => proposals.filter((p) => p.status === 'waiting').length,
    [proposals]
  );

  const pages = (): MenuItem[] => [
    page('settings', t('Settings'), <Settings size={15} />),
    page('spools', t('Spools'), <Plug size={15} />),
    page('apps', t('Apps'), <AppWindow size={15} />),
    page('brains', t('Brains & MCP'), <Cpu size={15} />),
    page('routines', t('Routines'), <Clock size={15} />),
    page('memory', t('Memory & Skills'), <BookOpen size={15} />, waitingProposals),
    page('marketplace', t('Marketplace'), <ShoppingBag size={15} />),
    page('secrets', t('Secrets Vault'), <KeyRound size={15} />),
    page('activity', t('Activity Log'), <Activity size={15} />),
    page('people', canManagePeople ? t('People & Devices') : t('Devices'), <Users size={15} />, linkAsks.length),
    { id: 'shortcuts', label: t('Keyboard shortcuts'), icon: <Keyboard size={15} />, onSelect: () => setShortcuts(true) },
  ];

  const newItems = (): MenuItem[] => [
    { id: 'agent', label: t('New agent'), icon: <Bot size={15} />, onSelect: () => onOpenNewAgent() },
    { id: 'room', label: t('New channel'), icon: <Hash size={15} />, onSelect: () => onOpenNewRoom() },
    { id: 'folder', label: t('New folder'), icon: <FolderPlus size={15} />, onSelect: () => { setCollapsed(false); setEditingFolder(''); setFolderName(''); setCreatingFolder(true); } },
  ];

  const saveFolder = async () => {
    const name = folderName.trim();
    if (!name || folderBusy) return;
    setFolderBusy(true);
    try {
      if (editingFolder) await cmd('group.update', { group: editingFolder, name });
      else await cmd('group.create', { name });
      setCreatingFolder(false);
      setEditingFolder('');
      setFolderName('');
    } catch (err) {
      pushToast(t('Could not change the folder'), errorText(err), 'bad');
    } finally {
      setFolderBusy(false);
    }
  };

  const folderMenu = (folder: (typeof groups)[number]): MenuItem[] => [
    { id: 'rename', label: t('Rename folder'), icon: <FolderOpen size={14} />, onSelect: () => { setEditingFolder(folder.id); setFolderName(folder.name); setCreatingFolder(true); } },
    { id: 'agent', label: t('New agent here'), icon: <Bot size={14} />, onSelect: () => onOpenNewAgent(folder.id) },
    { id: 'room', label: t('New channel here'), icon: <Hash size={14} />, onSelect: () => onOpenNewRoom(folder.id) },
    {
      id: 'delete', label: t('Delete folder'), icon: <Trash2 size={14} />, danger: true,
      onSelect: async () => {
        const yes = await confirm({ title: t('Delete folder?'), body: t('The agents and channels stay, but lose this folder.'), action: t('Delete folder') });
        if (yes) await act('group.delete', { group: folder.id }, t('Could not delete the folder'));
      },
    },
  ];

  const moveItems = (id: string, room: boolean): MenuItem[] => [
    ...groups.map((folder) => ({
      id: `move-${folder.id}`,
      label: t('Move to folder: {name}', { name: folder.name }),
      icon: <Folder size={14} />,
      onSelect: () => void act(room ? 'room.update' : 'agent.group', room ? { conversation: id, group: folder.id } : { agent: id, group: folder.id }, t('Could not move')),
    })),
    ...(groups.length ? [{ id: 'move-none', label: t('No folder'), icon: <FolderOpen size={14} />, onSelect: () => void act(room ? 'room.update' : 'agent.group', room ? { conversation: id, group: '' } : { agent: id, group: '' }, t('Could not move')) }] : []),
  ];

  // What waits for a yes or a no comes first, each a step away.
  const bellItems = (): MenuItem[] => [
    ...waiting.flatMap((ask) => {
      const run = runs[ask.run];
      if (!run) return [];
      return [{
        id: ask.call,
        label: t('{name} waits for approval', { name: nameOf(run.agent) }),
        icon: <Bell size={15} />,
        onSelect: () => openConversation(run.conversation),
      }];
    }),
    ...(waitingProposals > 0
      ? [{
          id: 'proposals',
          label: t('{count} waiting proposals', { count: waitingProposals }),
          icon: <BookOpen size={15} />,
          badge: waitingProposals,
          onSelect: () => {
            openMemory('proposals');
            onClose();
          },
        }]
      : []),
    ...(linkAsks.length ? [page('people', t('A device wants to connect'), <Users size={15} />, linkAsks.length)] : []),
    page('activity', t('Activity Log'), <Activity size={15} />),
  ];
  const bellCount = waiting.length + linkAsks.length + waitingProposals;

  const agentMenu = (agent: Agent): MenuItem[] => [
    { id: 'settings', label: t('Agent settings'), icon: <Settings size={14} />, onSelect: () => onEditAgent(agent) },
    { id: 'thread', label: t('New thread'), icon: <Plus size={14} />, onSelect: () => { void actions.newThread(agent.id); onClose(); } },
    {
      id: 'pin',
      label: agent.pinned ? t('Unpin') : t('Pin to top'),
      icon: agent.pinned ? <PinOff size={14} /> : <Pin size={14} />,
      onSelect: () => void actions.pin(agent),
    },
    {
      id: 'mute',
      label: agent.muted ? t('Unmute') : t('Mute notifications'),
      icon: agent.muted ? <Bell size={14} /> : <BellOff size={14} />,
      onSelect: () => void actions.mute(agent),
    },
    { id: 'copy', label: t('Duplicate'), icon: <Copy size={14} />, onSelect: () => void actions.duplicate(agent) },
    {
      id: 'hide',
      label: agent.hidden ? t('Show in sidebar') : t('Hide from sidebar'),
      icon: agent.hidden ? <Eye size={14} /> : <EyeOff size={14} />,
      onSelect: () => void actions.hide(agent),
    },
    ...moveItems(agent.id, false),
    { id: 'delete', label: t('Delete agent'), icon: <Trash2 size={14} />, danger: true, onSelect: () => void actions.remove(agent) },
  ];

  const roomMenu = (conversation: Conversation): MenuItem[] => [
    { id: 'settings', label: t('Channel settings'), icon: <Settings size={14} />, onSelect: () => onEditRoom(conversation) },
    ...moveItems(conversation.id, true),
    { id: 'delete', label: t('Delete channel'), icon: <Trash2 size={14} />, danger: true, onSelect: () => void deleteRoom(conversation) },
  ];

  const folderInput = () => (
    <div className="folder-create">
      <FolderPlus size={14} aria-hidden="true" />
      <input
        className="input"
        aria-label={editingFolder ? t('Rename folder') : t('New folder')}
        placeholder={t('Folder name')}
        value={folderName}
        maxLength={60}
        autoFocus
        disabled={folderBusy}
        onChange={(event) => setFolderName(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            void saveFolder();
          } else if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            setCreatingFolder(false);
            setEditingFolder('');
            setFolderName('');
          }
        }}
      />
    </div>
  );

  /** Opens a menu from its button; a second press closes it again. */
  const menuButton = (of: string, label: string, items: () => MenuItem[], above = false) => ({
    'aria-haspopup': 'menu' as const,
    'aria-expanded': menu?.of === of,
    onPointerDown: (e: React.PointerEvent) => {
      // The menu closes on any press, and this button is what opened it.
      if (menu?.of === of) e.stopPropagation();
    },
    onClick: (e: React.MouseEvent<HTMLElement>) => {
      const box = e.currentTarget.getBoundingClientRect();
      const list = items();
      const at = rail
        ? { left: box.right + 10, top: box.top }
        : above
          ? { left: box.left, top: box.top - 8 - list.length * 36 - 60 }
          : spotBelow(e.currentTarget);
      setMenu(menu?.of === of ? null : { of, label, at, items: list });
    },
  });

  /** What an agent is doing now, or else the last thing said. */
  const previewOf = (row: Row) => {
    if (row.room) return lastSaid(messagesByConv[row.room.id], nameOf);
    const state = agentThreadState(row.id, runs, tools, approvals, conversations, messagesByConv);
    const now = (text: string) => ({ text, bad: false, at: row.at });
    if (state === 'waiting') return now(t('Waiting for approval'));
    if (state === 'tool') {
      const run = Object.values(runs).find((r) => r.agent === row.id && !r.routine && !r.quiet);
      const running = run ? Object.values(tools).find((tc) => tc.run === run.run && tc.status === 'running') : undefined;
      return now(serverText(running?.doing || running?.title) || t('Running tool'));
    }
    if (state === 'writing') return now(t('Writing...'));
    if (state === 'thinking') return now(t('Thinking...'));
    return lastSaid(messagesByConv[mainOf(conversations, row.id)?.id || '']);
  };

  const renderRow = (row: Row) => {
    const { agent, room } = row;
    const active = section === 'chat' && (room ? activeConversationId === room.id : Boolean(activeConv && !activeConv.room && activeConv.agent === row.id));
    const preview = previewOf(row);
    const related = room ? [room] : conversations.filter(c => !c.room && c.agent === row.id && !c.archived);
    const ask = needsAnswer(related, messagesByConv, waiting, runs);
    const pending = waiting.filter(a => related.some(chat => chat.id === runs[a.run]?.conversation)).length;
    const prompt = ask ? t('Waiting for you: {title}', { title: serverText(ask.title) || t('Action') }) : '';
    const main = agent ? mainOf(conversations, agent.id) : room;
    const thread = agent ? threadsOf(conversations, agent.id).find((c) => isUnread(c, messagesByConv[c.id])) : undefined;
    const mainUnread = Boolean(main && isUnread(main, messagesByConv[main.id]));
    const unread = !active && (mainUnread || Boolean(thread));
    const state = agent ? agentThreadState(agent.id, runs, tools, approvals, conversations, messagesByConv) : 'idle';
    const items = () => (agent ? agentMenu(agent) : room ? roomMenu(room) : []);
    const members = room ? (room.room?.members || []).flatMap((id) => agents.find((a) => a.id === id) || []) : [];
    const said = [row.name, prompt, pending ? t('{count} pending', { count: pending }) : '', unread ? t('Unread') : ''].filter(Boolean).join(', ');

    return (
      <div
        key={row.id}
        className={`row-with-menu ${menu?.of === row.id ? 'menu-open' : ''}`}
        onContextMenu={(e) => {
          e.preventDefault();
          setMenu({ of: row.id, label: row.name, at: { left: e.clientX, top: e.clientY }, items: items() });
        }}
      >
        <button
          type="button"
          className={`chat-row ${active ? 'active' : ''} ${unread ? 'unread' : ''}`}
          aria-current={active ? 'page' : undefined}
          aria-label={said}
          title={rail ? undefined : [row.name, room?.room?.title].filter(Boolean).join('\n')}
          data-tooltip={row.name}
          onClick={() => {
            if (ask) openConversation(ask.id);
            else if (room) openConversation(room.id);
            else if (!mainUnread && thread) openConversation(thread.id);
            else {
              void actions.openChat(row.id);
              onClose();
            }
          }}
        >
          {agent ? <AgentAvatar agent={agent} size={38} state={ask ? 'waiting' : state} /> : room?.room?.icon ? <RoomIcon icon={room.room.icon} color={room.room.color} size={38} /> : <GroupAvatar members={members} size={38} />}
          <span className="chat-row-text">
            <span className="chat-row-top">
              <span className="chat-row-name">{row.name}</span>
              {agent?.pinned ? <Pin size={11} aria-hidden="true" /> : null}
              {agent?.muted ? <BellOff size={11} aria-hidden="true" /> : null}
              <span className="chat-row-time tabular">{row.at ? formatTime(row.at) : ''}</span>
            </span>
            <span className={`chat-row-sub ${ask ? 'needs-answer' : preview.bad ? 'bad' : ''}`}>{prompt || preview.text || (room ? room.room?.title || t('{count} agents', { count: members.length }) : t('Say hello'))}</span>
          </span>
          {ask ? <span className="chat-row-dot needs-answer" /> : unread ? <span className="chat-row-dot" /> : null}
        </button>
        <button type="button" className="btn-icon row-menu-btn" aria-label={t('Options for {name}', { name: row.name })} {...menuButton(row.id, row.name, items)}>
          <MoreHorizontal size={15} />
        </button>
      </div>
    );
  };

  const connectionLabel = demoMode
    ? t('Local Preview')
    : moved
      ? t('Server moved')
      : wsStatus === 'connected'
        ? t('Connected (v{loom})', { loom: welcome?.loom || '2' })
        : wsStatus === 'unauthorized'
          ? t('Signed out')
          : wsStatus === 'connecting'
            ? t('Connecting...')
            : t('Reconnecting...');
  const userName = welcome?.username || t('Signed in');
  const role = !loaded ? connectionLabel : isOwner ? t('Owner') : canManagePeople ? t('Admin') : t('Member');

  const closeSearch = () => {
    setSearching(false);
    setQuery('');
  };

  return (
    <>
      <div className={`drawer-scrim ${open ? 'open' : ''}`} onClick={onClose} aria-hidden="true" />
      <aside ref={asideRef} className={`sidebar ${open ? 'open' : ''} ${collapsed ? 'sidebar-collapsed' : ''}`} aria-label={t('Workspace navigation')}>
        <div className="sidebar-tools">
          <button
            type="button"
            className="btn-icon desktop-collapse-btn"
            aria-expanded={!collapsed}
            aria-label={collapsed ? t('Expand sidebar') : t('Collapse sidebar')}
            title={rail ? undefined : t('Collapse sidebar')}
            data-tooltip={collapsed ? t('Expand sidebar') : t('Collapse sidebar')}
            onClick={() => setCollapsed((value) => !value)}
          >
            {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>
          <button type="button" className="btn-icon mobile-menu-btn" onClick={onClose} aria-label={t('Close navigation')}>
            <X size={18} />
          </button>
          <span className="sidebar-tools-gap" />
          <button
            type="button"
            className="btn-icon"
            aria-label={t('Search')}
            title={rail ? undefined : t('Search')}
            data-tooltip={t('Search')}
            aria-keyshortcuts="Meta+K Control+K"
            aria-expanded={searching}
            onClick={() => {
              if (searching && !rail) {
                closeSearch();
                return;
              }
              setCollapsed(false);
              setSearching(true);
              window.requestAnimationFrame(() => searchRef.current?.focus());
            }}
          >
            <Search size={18} />
          </button>
          <button
            type="button"
            className="btn-icon"
            aria-label={bellCount ? `${t('Notifications')} (${bellCount})` : t('Notifications')}
            title={rail ? undefined : t('Notifications')}
            data-tooltip={t('Notifications')}
            {...menuButton('bell', t('Notifications'), bellItems)}
          >
            <Bell size={18} />
            {bellCount > 0 && <span className="tool-dot tabular" aria-hidden="true">{bellCount}</span>}
          </button>
          <button
            type="button"
            className="btn-icon"
            aria-label={t('New')}
            title={rail ? undefined : t('New')}
            data-tooltip={t('New')}
            {...menuButton('new', t('New'), newItems)}
          >
            <Plus size={20} />
          </button>
        </div>

        {searching && !rail && (
          <div className="sidebar-search">
            <div className="search-wrap">
              <Search size={14} aria-hidden="true" />
              <input
                ref={searchRef}
                type="search"
                className="search-input"
                placeholder={t('Search chats and messages')}
                aria-label={t('Search chats and messages')}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.stopPropagation();
                    closeSearch();
                  }
                }}
              />
            </div>
          </div>
        )}

        <div className="sidebar-scroll">
          <nav className="chat-list" aria-label={t('Chats')}>
            {creatingFolder && !editingFolder && !rail && folderInput()}
            {loose.map(renderRow)}
            {folders.map((folder) => {
              const inside = rows.filter((row) => row.group === folder.id);
              if (q && !inside.length) return null;
              const renaming = creatingFolder && editingFolder === folder.id && !rail;
              return (
                <div key={folder.id} className="row-with-menu chat-folder">
                  {renaming ? folderInput() : (<>
                  <button
                    type="button"
                    className="chat-folder-head"
                    aria-label={folder.name}
                    data-tooltip={folder.name}
                    aria-expanded={!folder.collapsed}
                    onClick={() => act('group.update', { group: folder.id, collapsed: !folder.collapsed }, t('Could not change the folder'))}
                    onContextMenu={(event) => {
                      event.preventDefault();
                      setMenu({ of: `folder-${folder.id}`, label: folder.name, at: { left: event.clientX, top: event.clientY }, items: folderMenu(folder) });
                    }}
                  >
                    {folder.collapsed ? <Folder size={14} /> : <FolderOpen size={14} />}
                    <span>{folder.name}</span>
                    <span className="tabular">{inside.length}</span>
                  </button>
                  <button type="button" className="btn-icon row-menu-btn" aria-label={t('Options for {name}', { name: folder.name })} {...menuButton(`folder-${folder.id}`, folder.name, () => folderMenu(folder))}>
                    <MoreHorizontal size={15} />
                  </button>
                  </>)}
                  {(!folder.collapsed || q) && inside.map(renderRow)}
                </div>
              );
            })}
            {loaded && agents.length === 0 && (
              <button type="button" className="btn btn-primary first-agent" onClick={() => onOpenNewAgent()}>
                <Plus size={15} />
                <span className="sidebar-expanded-only">{t('Create your first agent')}</span>
              </button>
            )}
          </nav>

          {q && !rail && (
            <div className="found-list">
              {found.length > 0 && <div className="sidebar-section-head"><span>{t('Messages')}</span></div>}
              {found.map((one) => {
                const c = conversations.find((conv) => conv.id === one.conversation);
                const where = c?.room?.name || nameOf(c?.agent || '');
                return (
                  <button key={one.message} type="button" className="found-row" onClick={() => openConversation(one.conversation)}>
                    <span className="chat-row-top">
                      <span className="chat-row-name">{where}{c && !c.room && !c.main ? `, ${threadName(c)}` : ''}</span>
                      <span className="chat-row-time tabular">{formatTime(one.at)}</span>
                    </span>
                    <span className="found-text">{one.before}<mark>{one.hit}</mark>{one.after}</span>
                  </button>
                );
              })}
              {rows.length === 0 && found.length === 0 && <p className="field-hint found-none">{t('Nothing found.')}</p>}
            </div>
          )}

          {!q && !rail && hidden.length > 0 && (
            <div className="hidden-list">
              <button type="button" className="chat-folder-head" aria-expanded={showHidden} onClick={() => setShowHidden((on) => !on)}>
                {showHidden ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                <span>{t('Hidden')}</span>
                <span className="tabular">{hidden.length}</span>
              </button>
              {showHidden && hidden.map((agent) => (
                <div key={agent.id} className="hidden-row">
                  <AgentAvatar agent={agent} size={26} />
                  <button type="button" className="hidden-name" onClick={() => { void actions.openChat(agent.id); onClose(); }}>{agent.name}</button>
                  <button type="button" className="btn btn-sm" onClick={() => void actions.hide(agent)}>{t('Show in sidebar')}</button>
                </div>
              ))}
            </div>
          )}
        </div>

        {menu && (
          <PopMenu key={menu.of} id="rowMenu" label={menu.label} at={menu.at} items={menu.items} onClose={() => setMenu(null)}>
            {menu.of === 'user' && (
              <div className="more-popover-actions">
                <LanguageSwitch />
                <button
                  type="button"
                  className="btn-icon"
                  onClick={toggleTheme}
                  aria-label={theme === 'dark' ? t('Switch to light theme') : t('Switch to dark theme')}
                  title={theme === 'dark' ? t('Light theme') : t('Dark theme')}
                >
                  {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
                </button>
                <button type="button" className="btn-icon" onClick={signOut} aria-label={t('Sign out')} title={t('Sign out')}>
                  <LogOut size={15} />
                </button>
              </div>
            )}
          </PopMenu>
        )}
        <RailTooltip container={asideRef} active={rail && !menu} />

        <UsageDock programs={programs} onManage={() => goSection('brains')} />

        <div className="sidebar-footer">
          <button
            type="button"
            className="user-button"
            aria-label={t('Menu of {name}', { name: userName })}
            title={rail ? undefined : `${userName} (${role}), ${connectionLabel}`}
            data-tooltip={userName}
            {...menuButton('user', userName, pages, true)}
          >
            <span className="user-avatar" aria-hidden="true">{userName.slice(0, 1).toUpperCase()}</span>
            <span className={`status-dot ${wsStatus}`} aria-hidden="true" />
          </button>
          <button type="button" className="connect-apps" onClick={() => { setSection('spools'); onClose(); }} aria-label={t('Connect apps')} data-tooltip={t('Connect apps')}>
            <Plug size={15} aria-hidden="true" />
            <span>{t('Connect apps')}</span>
          </button>
        </div>
      </aside>
      {shortcuts && <Dialog title={t('Keyboard shortcuts')} width={440} onClose={() => setShortcuts(false)}>
        <dl className="shortcut-list">
          {[[t('Search chats and messages'), 'K'], [t('Stop'), '.'], [t('Keyboard shortcuts'), '/'],
            [t('Toggle sidebar'), 'B'], [t('Reuse your last text as a draft'), '↑'],
            [t('Live voice in a direct chat'), 'Ctrl + Shift + Space']].map(([label, key]) =>
            <div key={key}><dt>{label}</dt><dd><kbd>{key.length === 1 && key !== '↑' ? 'Ctrl / ⌘ + ' : ''}{key}</kbd></dd></div>)}
        </dl>
      </Dialog>}
      {actions.node}
      {deleteRoomNode}
      {confirmNode}
    </>
  );
};
