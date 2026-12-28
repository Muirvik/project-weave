import type { Message, Conversation, ApprovalRequest, ActiveRun } from '../types/protocol';

/** The questions still open, newest first. Another agent's words don't close one; the person's own next message does. */
export function questions(messages: Message[] = []) {
  const open: Record<string, unknown>[] = [];
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (m.role === 'person' && !m.deleted && !m.answer) break;
    if (m.deleted || m.role !== 'agent' || (m.status && m.status !== 'done')) continue;
    for (const { kind, card } of m.blocks) {
      if (kind === 'card' && ((card?.type === 'choices' && !card.answered && !card.chosen
        && Array.isArray(card.options) && card.options.length) || (card?.type === 'form' && !card.answers))) open.push(card);
    }
  }
  return open;
}

export function question(messages?: Message[]) {
  return questions(messages)[0];
}

export function needsAnswer(chats: Conversation[], messages: Record<string, Message[]>,
  requests: ApprovalRequest[], runs: Record<string, ActiveRun>) {
  for (const request of requests) {
    const chat = chats.find(c => c.id === runs[request.run]?.conversation);
    if (chat && !request.answered) return { id: chat.id, title: request.title };
  }
  for (const chat of chats) {
    const ask = question(messages[chat.id]);
    if (ask) return { id: chat.id, title: String(ask.title || '') };
  }
}
