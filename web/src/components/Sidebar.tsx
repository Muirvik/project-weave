import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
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
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Pin,
  Plus,
  Search,
  Settings,
  ShoppingBag,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { errorText, formatTime, threadColorCss, threadName } from '../lib/format';
import { useWeave, type NavSection } from '../state/store';
import { agentThreadState } from './ThreadLine';
import { AgentAvatar } from './AgentAvatar';
import { RailTooltip } from './RailTooltip';
import { UsageDock } from './UsageDock';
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
    openMemory,
    programs,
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
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem('weave.sidebar.collapsed.v1') === '1';
    } catch {
      return false;
    }
  });
  // On a phone the sidebar is a drawer, and that always shows everything.
  const rail = collapsed && !open;
  const [moreAt, setMoreAt] = useState<{ left: number; top: number } | null>(null);
  const moreOpen = moreAt !== null;
  const asideRef = useRef<HTMLElement | null>(null);
  const moreRef = useRef<HTMLButtonElement | null>(null);
  const [allThreads, setAllThreads] = useState(false);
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

  // Cmd/Ctrl+B toggles the rail; Cmd/Ctrl+K always reveals the agent filter.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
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
        onOpen();
        searchRef.current?.focus();
        searchRef.current?.select();
        window.requestAnimationFrame(() => {
          searchRef.current?.focus();
          searchRef.current?.select();
        });
      } else if (e.key === 'Escape') {
        if (open) onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onOpen, onClose]);
  useEffect(() => {
    if (!moreOpen) return;
    document.querySelector<HTMLElement>('#morePopover [role="menuitem"]')?.focus();
    const close = () => setMoreAt(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        close();
        moreRef.current?.focus();
      }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      const items = [...document.querySelectorAll<HTMLElement>('#morePopover [role="menuitem"]')];
      const at = items.indexOf(document.activeElement as HTMLElement);
      if (!items.length) return;
      e.preventDefault();
      items[(at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
    };
    const onPointer = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (!target?.closest('#morePopover') && !moreRef.current?.contains(target)) close();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('resize', close);
    };
  }, [moreOpen]);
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

  const goSection = (next: NavSection | 'marketplace') => {
    if (next === 'marketplace') openMemory('library');
    else if (next === 'settings') openSettings('');
    else setSection(next);
    setMoreAt(null);
    onClose();
  };

  const pinnedAgents = visibleAgents.filter((a) => Boolean(a.pinned) && !a.group);
  const ungroupedAgents = visibleAgents.filter((a) => !a.pinned && !a.group);

  const activeConv = conversations.find((c) => c.id === activeConversationId);

  const navItems: { id: NavSection | 'marketplace'; label: string; icon: React.ReactNode; badge?: number; hideInRail?: boolean }[] = [
    { id: 'marketplace', label: t('Marketplace'), icon: <ShoppingBag size={14} /> },
    { id: 'brains', label: t('Brains & MCP'), icon: <Cpu size={14} /> },
    { id: 'routines', label: t('Routines'), icon: <Clock size={14} /> },
    { id: 'memory', label: t('Memory & Skills'), icon: <BookOpen size={14} /> },
    { id: 'activity', label: t('Activity Log'), icon: <Activity size={14} /> },
    { id: 'secrets', label: t('Secrets Vault'), icon: <KeyRound size={14} />, hideInRail: true },
    { id: 'people', label: canManagePeople ? t('People & Devices') : t('Devices'), icon: <Users size={14} />, badge: linkAsks.length, hideInRail: true },
    { id: 'settings', label: t('Settings'), icon: <Settings size={14} />, hideInRail: true },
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
          aria-label={rail ? (pending > 0 ? `${agent.name}: ${t('{count} pending', { count: pending })}` : agent.name) : undefined}
          title={rail ? undefined : agent.name}
          data-tooltip={agent.name}
        >
          <AgentAvatar agent={agent} size={rail ? 28 : 24} state={state} />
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

  const renderNavItem = (item: typeof navItems[number]) => (
    <button
      key={item.id}
      type="button"
      className={`nav-item ${section === item.id ? 'active' : ''} ${item.hideInRail ? 'hide-in-rail' : ''}`}
      aria-current={section === item.id ? 'page' : undefined}
      aria-label={item.badge ? `${item.label} (${item.badge})` : item.label}
      data-tooltip={item.label}
      onClick={() => goSection(item.id)}
    >
      {item.icon}
      <span className="nav-item-label">{item.label}</span>
      {item.badge ? <span className="badge badge-accent tabular">{item.badge}</span> : null}
    </button>
  );

  const themeButton = (
    <button
      type="button"
      className="btn-icon"
      onClick={toggleTheme}
      aria-label={theme === 'dark' ? t('Switch to light theme') : t('Switch to dark theme')}
      title={theme === 'dark' ? t('Light theme') : t('Dark theme')}
    >
      {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
    </button>
  );
  const signOutButton = (
    <button type="button" className="btn-icon" onClick={signOut} aria-label={t('Sign out')} title={t('Sign out')}>
      <LogOut size={14} />
    </button>
  );

  return (
    <>
      <div className={`drawer-scrim ${open ? 'open' : ''}`} onClick={onClose} aria-hidden="true" />
      <aside ref={asideRef} className={`sidebar ${open ? 'open' : ''} ${collapsed ? 'sidebar-collapsed' : ''}`} aria-label={t('Workspace navigation')}>
        <div className="sidebar-top">
          <div className="brand-lockup">
            <WeaveLogo size={24} />
            <span className="brand-name">Weave</span>
          </div>
          <div className="sidebar-top-actions">
            <button
              type="button"
              className="btn-icon desktop-collapse-btn"
              aria-expanded={!collapsed}
              aria-label={collapsed ? t('Expand sidebar') : t('Collapse sidebar')}
              title={rail ? undefined : t('Collapse sidebar')}
              data-tooltip={collapsed ? t('Expand sidebar') : t('Collapse sidebar')}
              onClick={() => setCollapsed((value) => !value)}
            >
              {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
            </button>
            {pendingApprovalsCount > 0 && (
              <span className="badge badge-warn tabular sidebar-expanded-only" title={t('{count} pending', { count: pendingApprovalsCount })}>
                {t('{count} pending', { count: pendingApprovalsCount })}
              </span>
            )}
            <button
              type="button"
              className="btn-icon"
              onClick={onOpenNewAgent}
              aria-label={t('New agent')}
              title={rail ? undefined : t('New agent')}
              data-tooltip={t('New agent')}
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
              id="agentFilterInput"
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

        <div className="nav-list sidebar-shortcut">{navItems.filter((item) => item.id === 'marketplace').map(renderNavItem)}</div>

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
                      aria-label={folder.name}
                      data-tooltip={folder.name}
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
                      <div className="folder-agents">
                        {folderAgents.map(renderAgentRow)}
                      </div>
                    )}
                  </div>
                );
              })}

              {visibleAgents.length === 0 && (
                <button type="button" className="nav-item" aria-label={t('Create your first agent')} data-tooltip={t('Create your first agent')} onClick={onOpenNewAgent}>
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
                    aria-label={r.room?.name || r.title || t('Group chat')}
                    title={rail ? undefined : r.room?.name || r.title}
                    data-tooltip={r.room?.name || r.title || t('Group chat')}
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
                <span className="sidebar-expanded-only" style={{ padding: '4px 8px', fontSize: 12, color: 'var(--ink-3)' }}>
                  {t('No group chats yet')}
                </span>
              )}
            </div>
          </div>

          <div className="rail-divider" aria-hidden="true" />

          <div>
            <div className="sidebar-section-head">
              <span>{t('Workspace')}</span>
            </div>
            <div className="nav-list">
              {navItems.filter((item) => item.id !== 'marketplace').map(renderNavItem)}
              <button
                type="button"
                ref={moreRef}
                className="nav-item sidebar-collapsed-only"
                aria-haspopup="menu"
                aria-expanded={moreOpen}
                aria-label={t('More')}
                data-tooltip={t('More')}
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  setMoreAt((at) => (at ? null : { left: rect.right + 10, top: Math.max(12, Math.min(rect.top, window.innerHeight - 230)) }));
                }}
              >
                <MoreHorizontal size={16} />
                <span className="nav-item-label">{t('More')}</span>
              </button>
            </div>
          </div>
        </div>

        {moreAt && rail && createPortal(
          <div id="morePopover" className="floating-popover more-popover open" role="menu" aria-label={t('More')} style={moreAt}>
            {navItems.filter((item) => item.hideInRail).map((item) => (
              <button key={item.id} type="button" role="menuitem" className="nav-item" onClick={() => goSection(item.id)}>
                {item.icon}
                <span className="nav-item-label">{item.label}</span>
                {item.badge ? <span className="badge badge-accent tabular">{item.badge}</span> : null}
              </button>
            ))}
            <button type="button" role="menuitem" className="nav-item" onClick={() => { setMoreAt(null); onOpenNewRoom(); }}>
              <MessageSquare size={14} />
              <span className="nav-item-label">{t('New group chat')}</span>
            </button>
            <div className="more-popover-actions">
              <LanguageSwitch />
              {themeButton}
              {signOutButton}
            </div>
          </div>,
          document.body
        )}
        <RailTooltip container={asideRef} active={rail && !moreOpen} />

        <UsageDock programs={programs} onManage={() => goSection('brains')} />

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
          <div className="sidebar-footer-actions">
            <LanguageSwitch />
            {themeButton}
            {signOutButton}
          </div>
        </div>
      </aside>
    </>
  );
};
