import React, { useState } from 'react';
import type { Agent } from '../types/protocol';
import { mainOf } from '../lib/chats';
import { errorText } from '../lib/format';
import { t } from '../i18n';
import { useWeave } from '../state/store';
import { DuplicateAgentModal } from './DuplicateAgentModal';
import { useConfirm } from './ui';

type Made = { conversation?: string | { id: string } };
const idOf = (made?: Made) => (typeof made?.conversation === 'string' ? made.conversation : made?.conversation?.id);

/** What can be done with an agent, the same from the chat list and from its details. */
export function useAgentActions() {
  const { conversations, cmd, act, pushToast, setSection, setActiveConversationId } = useWeave();
  const { confirm, node: confirmNode } = useConfirm();
  const [duplicating, setDuplicating] = useState<Agent | null>(null);

  const openConversation = (id: string) => {
    setSection('chat');
    setActiveConversationId(id);
  };

  const openChat = async (agent: string) => {
    setSection('chat');
    const main = mainOf(conversations, agent);
    if (main) {
      setActiveConversationId(main.id);
      return;
    }
    try {
      const id = idOf(await cmd<Made>('conversation.create', { agent }));
      if (id) setActiveConversationId(id);
    } catch (err) {
      pushToast(t('Could not open the chat'), errorText(err), 'bad');
    }
  };

  const newThread = async (agent: string) => {
    setSection('chat');
    try {
      const id = idOf(await cmd<Made>('conversation.create', { agent, beside: true }));
      if (id) setActiveConversationId(id);
    } catch (err) {
      pushToast(t('New chat failed'), errorText(err), 'bad');
    }
  };

  const pin = (agent: Agent) => act('agent.pin', { agent: agent.id, pinned: !agent.pinned }, t('Could not save agent.'));
  const mute = (agent: Agent) => act('agent.mute', { agent: agent.id, muted: !agent.muted }, t('Could not save agent.'));
  const hide = async (agent: Agent) => {
    const done = await act('agent.hide', { agent: agent.id, hidden: !agent.hidden }, t('Could not save agent.'));
    if (done && !agent.hidden) {
      pushToast(t('{name} is hidden', { name: agent.name }), t('It keeps working. Find it under Hidden, below your chats.'), 'info');
    }
  };

  const duplicate = (agent: Agent) => {
    setDuplicating(agent);
  };

  const remove = async (agent: Agent) => {
    const yes = await confirm({
      title: t('Delete {name}?', { name: agent.name }),
      body: t('This removes the agent with its chats and browser profile. It cannot be undone.'),
      action: t('Delete agent'),
    });
    if (yes && (await act('agent.delete', { agent: agent.id }, t('Could not delete agent.')))) {
      pushToast(t('Agent deleted'), agent.name, 'info');
      return true;
    }
    return false;
  };

  const node = (
    <>
      {confirmNode}
      {duplicating && (
        <DuplicateAgentModal
          agent={duplicating}
          onClose={() => setDuplicating(null)}
          onDone={(id, main) => {
            setDuplicating(null);
            if (main) openConversation(main);
            else void openChat(id);
          }}
        />
      )}
    </>
  );

  return { openConversation, openChat, newThread, pin, mute, hide, duplicate, remove, node };
}
