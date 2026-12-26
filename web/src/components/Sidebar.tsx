import React, { useMemo, useState } from 'react';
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
  Sun,
  Users,
  X,
} from 'lucide-react';
import { threadColorCss } from '../lib/format';
import { useWeave, type NavSection } from '../state/store';
import { WeaveLogo } from './WeaveLogo';

interface SidebarProps {
  open: boolean;
  onClose: () => void;
  onOpenNewAgent: () => void;
  onOpenNewRoom: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  open,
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
    demoMode,
    section,
    setSection,
    agents,
    groups,
    conversations,
    activeConversationId,
    setActiveConversationId,
    runs,
    approvals,
    linkAsks,
    signOut,
    cmd,
  } = useWeave();

  const [query, setQuery] = useState('');

  const pendingApprovalsCount = useMemo(
    () => Object.values(approvals).filter((a) => !a.answered).length,
    [approvals]
  );

  const runningAgentIds = useMemo(() => {
    const set = new Set<string>();
    for (const r of Object.values(runs)) {
      if (!r.routine && !r.quiet) set.add(r.agent);
    }
    return set;
  }, [runs]);

  const rooms = useMemo(
    () => conversations.filter((c) => Boolean(c.room)),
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
      } catch {
        // Error toast handled in store
      }
    }
    onClose();
  };

  const openRoom = (convId: string) => {
    setSection('chat');
    setActiveConversationId(convId);
    onClose();
  };

  const goSection = (next: NavSection) => {
    setSection(next);
    onClose();
  };

  const pinnedAgents = visibleAgents.filter((a) => Boolean(a.pinned) && !a.group);
  const ungroupedAgents = visibleAgents.filter((a) => !a.pinned && !a.group);

  const activeConv = conversations.find((c) => c.id === activeConversationId);

  const navItems: { id: NavSection; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'secrets', label: 'Secrets Vault', icon: <KeyRound size={15} /> },
    { id: 'routines', label: 'Routines', icon: <Clock size={15} /> },
    { id: 'memory', label: 'Memory & Skills', icon: <BookOpen size={15} /> },
    { id: 'brains', label: 'Brains & MCP', icon: <Cpu size={15} /> },
    { id: 'people', label: isOwner ? 'People & Devices' : 'Devices', icon: <Users size={15} />, badge: linkAsks.length },
    { id: 'activity', label: 'Activity Log', icon: <Activity size={15} /> },
  ];

  const renderAgentRow = (agent: typeof agents[number]) => {
    const isActive = section === 'chat' && activeConv && !activeConv.room && activeConv.agent === agent.id;
    const isWorking = runningAgentIds.has(agent.id);
    return (
      <button
        key={agent.id}
        type="button"
        className={`nav-item ${isActive ? 'active' : ''}`}
        onClick={() => openAgentChat(agent.id)}
        title={agent.name}
      >
        <span
          className={`thread-bar ${isWorking ? 'working' : ''}`}
          style={{ background: threadColorCss(agent.color) }}
          aria-hidden="true"
        />
        <span className="nav-item-label">{agent.name}</span>
        {agent.pinned ? <Pin size={12} style={{ color: 'var(--ink-3)', flexShrink: 0 }} /> : null}
      </button>
    );
  };

  return (
    <>
      <div className={`drawer-scrim ${open ? 'open' : ''}`} onClick={onClose} aria-hidden="true" />
      <aside className={`sidebar ${open ? 'open' : ''}`} aria-label="Workspace navigation">
        <div className="sidebar-top">
          <div className="brand-lockup">
            <WeaveLogo size={26} />
            <span className="brand-name">Weave</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <button
              type="button"
              className="btn-icon"
              onClick={onOpenNewAgent}
              aria-label="New agent"
              title="New agent"
            >
              <Plus size={16} />
            </button>
            <button
              type="button"
              className="btn-icon mobile-menu-btn"
              onClick={onClose}
              aria-label="Close navigation"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="status-row">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
            <span className={`status-dot ${wsStatus}`} aria-hidden="true" />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {demoMode
                ? 'Local Preview'
                : wsStatus === 'connected'
                  ? `Connected (v${welcome?.loom || '2'})`
                  : wsStatus === 'connecting'
                    ? 'Connecting...'
                    : 'Reconnecting...'}
            </span>
          </span>
          {pendingApprovalsCount > 0 && (
            <span className="badge badge-warn tabular">{pendingApprovalsCount} pending</span>
          )}
        </div>

        <div className="sidebar-search">
          <div className="search-wrap">
            <Search size={14} aria-hidden="true" />
            <input
              type="search"
              className="search-input"
              placeholder="Filter agents..."
              aria-label="Filter agents"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>

        <div className="sidebar-scroll">
          <div>
            <div className="sidebar-section-head">
              <span>Agents</span>
              <span className="tabular">{visibleAgents.length}</span>
            </div>
            <div className="nav-list">
              {pinnedAgents.map(renderAgentRow)}
              {ungroupedAgents.map(renderAgentRow)}

              {groups.map((folder) => {
                const folderAgents = visibleAgents.filter((a) => a.group === folder.id);
                if (query.trim() && folderAgents.length === 0) return null;
                return (
                  <div key={folder.id} style={{ marginTop: 6 }}>
                    <button
                      type="button"
                      className="nav-item"
                      onClick={() =>
                        cmd('group.update', { group: folder.id, collapsed: !folder.collapsed }).catch(() => {})
                      }
                      style={{ fontSize: 12.5, color: 'var(--ink-3)', minHeight: 28 }}
                    >
                      {folder.collapsed ? <Folder size={13} /> : <FolderOpen size={13} />}
                      <span className="nav-item-label">{folder.name}</span>
                      <span className="nav-count">{folderAgents.length}</span>
                    </button>
                    {!folder.collapsed && (
                      <div style={{ paddingLeft: 10 }}>
                        {folderAgents.map(renderAgentRow)}
                      </div>
                    )}
                  </div>
                );
              })}

              {visibleAgents.length === 0 && (
                <button type="button" className="nav-item" onClick={onOpenNewAgent}>
                  <Bot size={15} />
                  <span className="nav-item-label">Create your first agent</span>
                </button>
              )}
            </div>
          </div>

          <div>
            <div className="sidebar-section-head">
              <span>Group Chats</span>
              <button
                type="button"
                className="btn-icon"
                style={{ width: 22, height: 22 }}
                onClick={onOpenNewRoom}
                aria-label="New group chat"
                title="New group chat"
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
                    onClick={() => openRoom(r.id)}
                    title={r.room?.name || r.title}
                  >
                    <MessageSquare
                      size={14}
                      style={{ color: threadColorCss(r.room?.color), flexShrink: 0 }}
                    />
                    <span className="nav-item-label">{r.room?.name || r.title || 'Group chat'}</span>
                  </button>
                );
              })}
              {rooms.length === 0 && (
                <span style={{ padding: '4px 8px', fontSize: 12, color: 'var(--ink-3)' }}>
                  No group chats yet
                </span>
              )}
            </div>
          </div>

          <div>
            <div className="sidebar-section-head">
              <span>Workspace</span>
            </div>
            <div className="nav-list">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`nav-item ${section === item.id ? 'active' : ''}`}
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
          <div className="user-chip">
            <div className="user-avatar" aria-hidden="true">
              {(welcome?.username || 'U').slice(0, 1).toUpperCase()}
            </div>
            <div className="user-meta">
              <span className="user-name">{welcome?.username || 'Signed in'}</span>
              <span className="user-role">{isOwner ? 'Owner' : 'Member'}</span>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <button
              type="button"
              className="btn-icon"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
            >
              {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
            </button>
            <button
              type="button"
              className="btn-icon"
              onClick={signOut}
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut size={15} />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
};
