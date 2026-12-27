import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Bot,
  BookOpen,
  Clock,
  Cpu,
  Folder,
  FolderOpen,
  KeyRound,
  LogOut,
  MessageSquare,
  Moon,
  Pin,
  Plus,
  Search,
  Settings,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { errorText, formatTime, threadColorCss, threadName } from '../lib/format';
import { useWeave, type NavSection } from '../state/store';
import { agentThreadState, ThreadLine } from './ThreadLine';
import { WeaveLogo } from './WeaveLogo';
import { LanguageSwitch, serverText, t } from '../i18n';

interface SidebarProps {
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  onOpenNewAgent: () => void;
  onOpenNewRoom: () => void;
}

/** How many threads show under an agent before "more". */
const THREADS = 6;

/** Strips Markdown markers so a sidebar preview reads like plain text. */
function plainPreview(raw: string): string {
  const cleaned = raw
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*\|.*$/gm, ' ')
    .replace(/[`*_~]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.length > 100 ? `${cleaned.slice(0, 100)}...` : cleaned;
}

export const Sidebar: React.FC<SidebarProps> = ({
  open,
  onOpen,
  onClose,
  onOpenNewAgent,
  onOpenNewRoom,
}) => {
  const {
    theme,
    toggleTheme,
    wsStatus,
    welcome,
    isOwner,
    canManagePeople,
    moved,
    demoMode,
    section,
    setSection,
    openSettings,
    agents,
    groups,
    conversations,
    messagesByConv,
    activeConversationId,
    setActiveConversationId,
    runs,
    tools,
    approvals,
    linkAsks,
    signOut,
    cmd,
    act,
    pushToast,
  } = useWeave();

  const [query, setQuery] = useState('');
  const [allThreads, setAllThreads] = useState(false);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const wantSearch = useRef(false);

  // Cmd+K or Ctrl+K goes to the agent filter. On a phone the drawer opens first.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey) {
        if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
        e.preventDefault();
        wantSearch.current = true;
        onOpen();
        searchRef.current?.focus();
        searchRef.current?.select();
      } else if (e.key === 'Escape' && open && !document.querySelector('[role="dialog"], [role="alertdialog"]')) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onOpen, onClose]);
  useEffect(() => {
    if (open && wantSearch.current) searchRef.current?.focus();
    wantSearch.current = false;
  }, [open]);

  const pendingApprovalsByAgent = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const a of Object.values(approvals)) {
      if (a.answered) continue;
      const run = runs[a.run];
      if (run?.agent) counts[run.agent] = (counts[run.agent] || 0) + 1;
    }
    return counts;
  }, [approvals, runs]);

  const pendingApprovalsCount = useMemo(
    () => Object.values(approvals).filter((a) => !a.answered).length,
    [approvals]
  );

  const rooms = useMemo(
    () => conversations.filter((c) => Boolean(c.room) && !c.archived),
    [conversations]
  );

  const visibleAgents = useMemo(() => {
    const q = query.trim().toLowerCase();
    return agents
      .filter((a) => !a.hidden)
      .filter((a) => !q || a.name.toLowerCase().includes(q) || (a.acp_agent || '').toLowerCase().includes(q))
      .sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
        return (a.order ?? 9999) - (b.order ?? 9999);
      });
  }, [agents, query]);

  const openAgentChat = async (agentId: string) => {
    setSection('chat');
    const existing =
      conversations.find((c) => c.agent === agentId && c.main && !c.room) ||
      conversations.find((c) => c.agent === agentId && !c.room);
    if (existing) {
      setActiveConversationId(existing.id);
    } else {
      try {
        const res = await cmd<{ conversation?: string | { id: string } }>('conversation.create', {
          agent: agentId,
        });
        const newId =
          typeof res?.conversation === 'string'
            ? res.conversation
            : res?.conversation?.id;
        if (newId) setActiveConversationId(newId);
      } catch (err) {
        pushToast(t('Could not open the chat'), errorText(err), 'bad');
      }
    }
    onClose();
  };

  const openNewThreadFor = async (agentId: string) => {
    setSection('chat');
    try {
      const res = await cmd<{ conversation?: string | { id: string } }>('conversation.create', {
        agent: agentId,
        beside: true,
      });
      const newId =
        typeof res?.conversation === 'string'
          ? res.conversation
          : res?.conversation?.id;
      if (newId) setActiveConversationId(newId);
    } catch (err) {
      pushToast(t('New chat failed'), errorText(err), 'bad');
    }
    onClose();
  };

  const openRoom = (convId: string) => {
    setSection('chat');
    setActiveConversationId(convId);
    onClose();
  };

  const goSection = (next: NavSection) => {
    if (next === 'settings') openSettings('');
    else setSection(next);
    onClose();
  };

  const pinnedAgents = visibleAgents.filter((a) => Boolean(a.pinned) && !a.group);
  const ungroupedAgents = visibleAgents.filter((a) => !a.pinned && !a.group);

  const activeConv = conversations.find((c) => c.id === activeConversationId);

  const navItems: { id: NavSection; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'secrets', label: t('Secrets Vault'), icon: <KeyRound size={14} /> },
    { id: 'routines', label: t('Routines'), icon: <Clock size={14} /> },
    { id: 'memory', label: t('Memory & Skills'), icon: <BookOpen size={14} /> },
    { id: 'brains', label: t('Brains & MCP'), icon: <Cpu size={14} /> },
    { id: 'people', label: canManagePeople ? t('People & Devices') : t('Devices'), icon: <Users size={14} />, badge: linkAsks.length },
    { id: 'activity', label: t('Activity Log'), icon: <Activity size={14} /> },
    { id: 'settings', label: t('Settings'), icon: <Settings size={14} /> },
  ];

  const agentPreview = (agentId: string, state: ReturnType<typeof agentThreadState>) => {
    if (state === 'waiting') return { text: t('Waiting for approval'), bad: false, time: '' };
    if (state === 'tool') {
      const activeRun = Object.values(runs).find((r) => r.agent === agentId && !r.routine && !r.quiet);
      const running = activeRun
        ? Object.values(tools).find((tc) => tc.run === activeRun.run && tc.status === 'running')
        : undefined;
      return { text: serverText(running?.doing || running?.title) || t('Running tool'), bad: false, time: '' };
    }
    if (state === 'writing') return { text: t('Writing...'), bad: false, time: '' };
    if (state === 'thinking') return { text: t('Thinking...'), bad: false, time: '' };

    const main =
      conversations.find((c) => c.agent === agentId && c.main && !c.room) ||
      conversations.find((c) => c.agent === agentId && !c.room);
    const list = main ? messagesByConv[main.id] || [] : [];
    for (let i = list.length - 1; i >= 0; i -= 1) {
      const m = list[i];
      if (m.deleted || m.role === 'loom' || m.answer) continue;
      if (m.status === 'failed') {
        return { text: serverText(m.error) || t('Failed'), bad: true, time: formatTime(m.at) };
      }
      const line = plainPreview(m.blocks.find((b) => b.kind === 'text' && b.text)?.text || '');
      if (line) return { text: line, bad: false, time: formatTime(m.at) };
    }
    return { text: '', bad: false, time: '' };
  };

  const renderAgentRow = (agent: typeof agents[number]) => {
    const isActive = section === 'chat' && activeConv && !activeConv.room && activeConv.agent === agent.id;
    const state = agentThreadState(agent.id, runs, tools, approvals, conversations, messagesByConv);
    const preview = agentPreview(agent.id, state);
    const pending = pendingApprovalsByAgent[agent.id] || 0;

    // The threads of the agent that is open: the newest, and the one that is read now.
    const threads = isActive
      ? conversations
          .filter((c) => c.agent === agent.id && !c.room && !c.side && !c.main && !c.archived)
          .sort((a, b) => (b.at || 0) - (a.at || 0))
      : [];
    const shown = threads.filter((c, n) => allThreads || n < THREADS || c.id === activeConversationId);

    return (
      <React.Fragment key={agent.id}>
        <button
          type="button"
          className={`agent-row ${isActive ? 'active' : ''}`}
          aria-current={isActive ? 'page' : undefined}
          onClick={() => openAgentChat(agent.id)}
          title={agent.name}
        >
          <ThreadLine color={agent.color} state={state} />
          <span className="agent-row-name">{agent.name}</span>
          <span className="agent-row-meta tabular">
            {pending > 0 ? (
              <span
                className="agent-pending-pill"
                style={{ '--c': threadColorCss(agent.color) } as React.CSSProperties}
              >
                {pending}
              </span>
            ) : (
              <>
                {agent.pinned ? <Pin size={11} aria-hidden="true" /> : null}
                {preview.time ? <span>{preview.time}</span> : null}
              </>
            )}
          </span>
          {preview.text && (
            <span className={`agent-row-sub ${preview.bad ? 'bad' : ''}`} aria-hidden="true">
              {preview.text}
            </span>
          )}
        </button>

        {isActive && (
          <div className="nav-threads" role="group" aria-label={t('Threads of {name}', { name: agent.name })}>
            {shown.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`nav-item ${c.id === activeConversationId ? 'active' : ''}`}
                aria-current={c.id === activeConversationId ? 'page' : undefined}
                onClick={() => openRoom(c.id)}
                title={threadName(c)}
              >
                <span className="nav-item-label">{threadName(c)}</span>
              </button>
            ))}
            {threads.length > THREADS && (
              <button type="button" className="nav-item" aria-expanded={allThreads} onClick={() => setAllThreads((s) => !s)}>
                <span className="nav-item-label">
                  {allThreads ? t('Show fewer') : t('{count} more', { count: threads.length - shown.length })}
                </span>
              </button>
            )}
            <button type="button" className="nav-item" onClick={() => openNewThreadFor(agent.id)}>
              <Plus size={12} aria-hidden="true" />
              <span className="nav-item-label">{t('New thread')}</span>
            </button>
          </div>
        )}
      </React.Fragment>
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

  return (
    <>
      <div className={`drawer-scrim ${open ? 'open' : ''}`} onClick={onClose} aria-hidden="true" />
      <aside className={`sidebar ${open ? 'open' : ''}`} aria-label={t('Workspace navigation')}>
        <div className="sidebar-top">
          <div className="brand-lockup">
            <WeaveLogo size={24} />
            <span className="brand-name">Weave</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            {pendingApprovalsCount > 0 && (
              <span className="badge badge-warn tabular" title={t('{count} pending', { count: pendingApprovalsCount })}>
                {t('{count} pending', { count: pendingApprovalsCount })}
              </span>
            )}
            <button
              type="button"
              className="btn-icon"
              onClick={onOpenNewAgent}
              aria-label={t('New agent')}
              title={t('New agent')}
            >
              <Plus size={16} />
            </button>
            <button
              type="button"
              className="btn-icon mobile-menu-btn"
              onClick={onClose}
              aria-label={t('Close navigation')}
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="sidebar-search">
          <div className="search-wrap">
            <Search size={13} aria-hidden="true" />
            <input
              ref={searchRef}
              type="search"
              aria-keyshortcuts="Meta+K Control+K"
              className="search-input"
              placeholder={t('Filter agents...')}
              aria-label={t('Filter agents')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {!query && <kbd className="search-kbd" aria-hidden="true">⌘K</kbd>}
          </div>
        </div>

        <div className="sidebar-scroll">
          <div>
            <div className="sidebar-section-head">
              <span>{t('Agents')}</span>
              <span className="tabular">{visibleAgents.length}</span>
            </div>
            <div className="nav-list">
              {pinnedAgents.map(renderAgentRow)}
              {ungroupedAgents.map(renderAgentRow)}

              {groups.map((folder) => {
                const folderAgents = visibleAgents.filter((a) => a.group === folder.id);
                if (query.trim() && folderAgents.length === 0) return null;
                return (
                  <div key={folder.id} style={{ marginTop: 4 }}>
                    <button
                      type="button"
                      className="nav-item"
                      aria-expanded={!folder.collapsed}
                      onClick={() =>
                        act(
                          'group.update',
                          { group: folder.id, collapsed: !folder.collapsed },
                          t('Could not change the folder')
                        )
                      }
                      style={{ fontSize: 12, color: 'var(--ink-3)', minHeight: 26 }}
                    >
                      {folder.collapsed ? <Folder size={13} /> : <FolderOpen size={13} />}
                      <span className="nav-item-label">{folder.name}</span>
                      <span className="nav-count">{folderAgents.length}</span>
                    </button>
                    {!folder.collapsed && (
                      <div style={{ paddingLeft: 8 }}>
                        {folderAgents.map(renderAgentRow)}
                      </div>
                    )}
                  </div>
                );
              })}

              {visibleAgents.length === 0 && (
                <button type="button" className="nav-item" onClick={onOpenNewAgent}>
                  <Bot size={14} />
                  <span className="nav-item-label">{t('Create your first agent')}</span>
                </button>
              )}
            </div>
          </div>

          <div>
            <div className="sidebar-section-head">
              <span>{t('Group Chats')}</span>
              <button
                type="button"
                className="btn-icon"
                style={{ width: 22, height: 22 }}
                onClick={onOpenNewRoom}
                aria-label={t('New group chat')}
                title={t('New group chat')}
              >
                <Plus size={13} />
              </button>
            </div>
            <div className="nav-list">
              {rooms.map((r) => {
                const active = section === 'chat' && activeConversationId === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    className={`nav-item ${active ? 'active' : ''}`}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => openRoom(r.id)}
                    title={r.room?.name || r.title}
                  >
                    <MessageSquare
                      size={14}
                      style={{ color: threadColorCss(r.room?.color), flexShrink: 0 }}
                    />
                    <span className="nav-item-label">{r.room?.name || r.title || t('Group chat')}</span>
                  </button>
                );
              })}
              {rooms.length === 0 && (
                <span style={{ padding: '4px 8px', fontSize: 12, color: 'var(--ink-3)' }}>
                  {t('No group chats yet')}
                </span>
              )}
            </div>
          </div>

          <div>
            <div className="sidebar-section-head">
              <span>{t('Workspace')}</span>
            </div>
            <div className="nav-list">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`nav-item ${section === item.id ? 'active' : ''}`}
                  aria-current={section === item.id ? 'page' : undefined}
                  onClick={() => goSection(item.id)}
                >
                  {item.icon}
                  <span className="nav-item-label">{item.label}</span>
                  {item.badge ? <span className="badge badge-accent tabular">{item.badge}</span> : null}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="sidebar-footer">
          <div className="user-chip" title={`${welcome?.username || t('Signed in')} (${isOwner ? t('Owner') : canManagePeople ? t('Admin') : t('Member')}) - ${connectionLabel}`}>
            <div className="user-avatar" aria-hidden="true">
              {(welcome?.username || 'U').slice(0, 1).toUpperCase()}
            </div>
            <div className="user-meta">
              <span className="user-name">{welcome?.username || t('Signed in')}</span>
              <span className="user-status">
                <span className={`status-dot ${wsStatus}`} aria-hidden="true" />
                <span className="user-status-text">{connectionLabel}</span>
              </span>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <LanguageSwitch />
            <button
              type="button"
              className="btn-icon"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? t('Switch to light theme') : t('Switch to dark theme')}
              title={theme === 'dark' ? t('Light theme') : t('Dark theme')}
            >
              {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
            </button>
            <button
              type="button"
              className="btn-icon"
              onClick={signOut}
              aria-label={t('Sign out')}
              title={t('Sign out')}
            >
              <LogOut size={14} />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
};
