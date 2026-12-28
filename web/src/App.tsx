import React, { useCallback, useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { Agent, Conversation } from './types/protocol';
import { useWeave } from './state/store';
import { ActivityView } from './components/ActivityView';
import { AgentModal } from './components/AgentModal';
import { SpoolsView } from './components/SpoolsView';
import { AppsView } from './components/AppsView';
import { AuthScreen } from './components/AuthScreen';
import { BrainsMcpView } from './components/BrainsMcpView';
import { ChatView } from './components/ChatView';
import { GroupChatModal } from './components/GroupChatModal';
import { MemorySkillsView } from './components/MemorySkillsView';
import { PeopleDevicesView } from './components/PeopleDevicesView';
import { RoutinesView } from './components/RoutinesView';
import { SecretsView } from './components/SecretsView';
import { SettingsView } from './components/SettingsView';
import { Sidebar } from './components/Sidebar';
import { t } from './i18n';

export const App: React.FC = () => {
  const {
    session,
    demoMode,
    wsStatus,
    wsDetail,
    moved,
    worstCase,
    setWorstCase,
    exitDemo,
    section,
    toasts,
    dismissToast,
  } = useWeave();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const openDrawer = useCallback(() => setDrawerOpen(true), []);
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);
  const [agentModal, setAgentModal] = useState<{ open: boolean; agent?: Agent | null; group?: string }>({
    open: false,
    agent: null,
  });
  const [roomModal, setRoomModal] = useState<{ open: boolean; conversation?: Conversation | null; group?: string }>({ open: false });

  // A short drop heals by itself, so the banner waits before it says anything.
  const [late, setLate] = useState(false);
  const away = Boolean(session) && !demoMode && wsStatus !== 'connected';
  useEffect(() => {
    if (!away) {
      setLate(false);
      return;
    }
    const timer = window.setTimeout(() => setLate(true), 4000);
    return () => window.clearTimeout(timer);
  }, [away]);

  if (!session && !demoMode) {
    return <AuthScreen />;
  }

  return (
    <div className="app-shell">
      <Sidebar
        open={drawerOpen}
        onOpen={openDrawer}
        onClose={closeDrawer}
        onOpenNewAgent={(group) => {
          setDrawerOpen(false);
          setAgentModal({ open: true, agent: null, group });
        }}
        onOpenNewRoom={(group) => {
          setDrawerOpen(false);
          setRoomModal({ open: true, group });
        }}
        onEditAgent={(agent) => {
          setDrawerOpen(false);
          setAgentModal({ open: true, agent });
        }}
        onEditRoom={(conversation) => {
          setDrawerOpen(false);
          setRoomModal({ open: true, conversation });
        }}
      />

      <div className="main-stage">
        {demoMode && (
          <div className="demo-banner" role="status">
            <span>
              <strong>{t('Preview:')}</strong> {t('sample data, not connected to a server.')}
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              {import.meta.env.DEV && (
                <button type="button" className="btn btn-sm" onClick={() => setWorstCase(!worstCase)}>
                  {worstCase ? t('Switch to normal sample') : t('Stress-test worst-case data')}
                </button>
              )}
              <button type="button" className="btn btn-primary btn-sm" onClick={exitDemo}>
                {t('Connect to server')}
              </button>
            </div>
          </div>
        )}

        {!demoMode && moved && (
          <div className="demo-banner" role="alert">
            <span>
              <strong>{t('The server moved.')}</strong> {moved.reason}
              {moved.address && (
                <>
                  {' '}
                  {t('New address:')} <span className="mono">{moved.address}</span>
                </>
              )}
            </span>
          </div>
        )}
        {!demoMode && !moved && late && (
          <div className="demo-banner" role="status">
            <span>
              <strong>{t('Not connected.')}</strong> {wsDetail || t('Trying again by itself. What you type stays here.')}
            </span>
          </div>
        )}

        {section === 'chat' && (
          <ChatView
            onOpenMenu={() => setDrawerOpen(true)}
            onEditAgent={(agent) => setAgentModal({ open: true, agent })}
            onEditRoom={(conversation) => setRoomModal({ open: true, conversation })}
            onCreateAgent={() => setAgentModal({ open: true, agent: null })}
          />
        )}
        {section === 'spools' && <SpoolsView onOpenMenu={() => setDrawerOpen(true)} />}
        {section === 'apps' && <AppsView onOpenMenu={() => setDrawerOpen(true)} />}
        {section === 'secrets' && <SecretsView onOpenMenu={() => setDrawerOpen(true)} />}
        {section === 'routines' && <RoutinesView onOpenMenu={() => setDrawerOpen(true)} />}
        {section === 'memory' && <MemorySkillsView onOpenMenu={() => setDrawerOpen(true)} />}
        {section === 'brains' && <BrainsMcpView onOpenMenu={() => setDrawerOpen(true)} />}
        {section === 'people' && <PeopleDevicesView onOpenMenu={() => setDrawerOpen(true)} />}
        {section === 'settings' && <SettingsView onOpenMenu={() => setDrawerOpen(true)} />}
        {section === 'activity' && <ActivityView onOpenMenu={() => setDrawerOpen(true)} />}
      </div>

      {agentModal.open && (
        <AgentModal
          agent={agentModal.agent}
          group={agentModal.group}
          onClose={() => setAgentModal({ open: false, agent: null })}
        />
      )}

      {roomModal.open && <GroupChatModal conversation={roomModal.conversation} group={roomModal.group} onClose={() => setRoomModal({ open: false })} />}

      {toasts.length > 0 && (
        <div className="toast-stack">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className="toast-item"
              role={toast.tone === 'bad' ? 'alert' : 'status'}
              style={{
                borderColor:
                  toast.tone === 'bad'
                    ? 'var(--bad)'
                    : toast.tone === 'ok'
                      ? 'var(--ok)'
                      : 'var(--border-strong)',
              }}
            >
              <div>
                <strong style={{ display: 'block', fontSize: 13 }}>{toast.title}</strong>
                {toast.body && <span className="field-hint">{toast.body}</span>}
              </div>
              <button
                type="button"
                className="btn-icon"
                style={{ width: 22, height: 22 }}
                onClick={() => dismissToast(toast.id)}
                aria-label={t('Dismiss notification')}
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
