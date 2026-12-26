import React, { useState } from 'react';
import { X } from 'lucide-react';
import type { Agent } from './types/protocol';
import { useWeave } from './state/store';
import { ActivityView } from './components/ActivityView';
import { AgentModal } from './components/AgentModal';
import { AuthScreen } from './components/AuthScreen';
import { BrainsMcpView } from './components/BrainsMcpView';
import { ChatView } from './components/ChatView';
import { GroupChatModal } from './components/GroupChatModal';
import { MemorySkillsView } from './components/MemorySkillsView';
import { PeopleDevicesView } from './components/PeopleDevicesView';
import { RoutinesView } from './components/RoutinesView';
import { SecretsView } from './components/SecretsView';
import { Sidebar } from './components/Sidebar';

export const App: React.FC = () => {
  const {
    session,
    demoMode,
    worstCase,
    setWorstCase,
    exitDemo,
    section,
    toasts,
    dismissToast,
  } = useWeave();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [agentModal, setAgentModal] = useState<{ open: boolean; agent?: Agent | null }>({
    open: false,
    agent: null,
  });
  const [roomModalOpen, setRoomModalOpen] = useState(false);

  if (!session && !demoMode) {
    return <AuthScreen />;
  }

  return (
    <div className="app-shell">
      <Sidebar
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        onOpenNewAgent={() => {
          setDrawerOpen(false);
          setAgentModal({ open: true, agent: null });
        }}
        onOpenNewRoom={() => {
          setDrawerOpen(false);
          setRoomModalOpen(true);
        }}
      />

      <div className="main-stage">
        {demoMode && (
          <div className="demo-banner" role="status">
            <span>
              <strong>Local Preview Mode:</strong> showing sample workspace data (not connected to a live server).
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setWorstCase(!worstCase)}
              >
                {worstCase ? 'Switch to normal sample' : 'Stress-test worst-case data'}
              </button>
              <button type="button" className="btn btn-primary btn-sm" onClick={exitDemo}>
                Connect to server
              </button>
            </div>
          </div>
        )}

        {section === 'chat' && (
          <ChatView
            onOpenMenu={() => setDrawerOpen(true)}
            onEditAgent={(agent) => setAgentModal({ open: true, agent })}
            onCreateAgent={() => setAgentModal({ open: true, agent: null })}
          />
        )}
        {section === 'secrets' && <SecretsView onOpenMenu={() => setDrawerOpen(true)} />}
        {section === 'routines' && <RoutinesView onOpenMenu={() => setDrawerOpen(true)} />}
        {section === 'memory' && <MemorySkillsView onOpenMenu={() => setDrawerOpen(true)} />}
        {section === 'brains' && <BrainsMcpView onOpenMenu={() => setDrawerOpen(true)} />}
        {section === 'people' && <PeopleDevicesView onOpenMenu={() => setDrawerOpen(true)} />}
        {section === 'activity' && <ActivityView onOpenMenu={() => setDrawerOpen(true)} />}
      </div>

      {agentModal.open && (
        <AgentModal
          agent={agentModal.agent}
          onClose={() => setAgentModal({ open: false, agent: null })}
        />
      )}

      {roomModalOpen && <GroupChatModal onClose={() => setRoomModalOpen(false)} />}

      {toasts.length > 0 && (
        <div className="toast-stack" aria-live="polite">
          {toasts.map((t) => (
            <div
              key={t.id}
              className="toast-item"
              style={{
                borderColor:
                  t.tone === 'bad'
                    ? 'var(--bad)'
                    : t.tone === 'ok'
                      ? 'var(--ok)'
                      : 'var(--border-strong)',
              }}
            >
              <div>
                <strong style={{ display: 'block', fontSize: 13 }}>{t.title}</strong>
                {t.body && <span className="field-hint">{t.body}</span>}
              </div>
              <button
                type="button"
                className="btn-icon"
                style={{ width: 22, height: 22 }}
                onClick={() => dismissToast(t.id)}
                aria-label="Dismiss notification"
              >
                <X size={13} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
