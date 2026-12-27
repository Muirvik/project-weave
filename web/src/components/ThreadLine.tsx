import React from 'react';
import { threadColorCss } from '../lib/format';
import type { ActiveRun, ApprovalRequest, Conversation, Message, ToolCallState } from '../types/protocol';

export type ThreadState = 'idle' | 'thinking' | 'writing' | 'tool' | 'waiting' | 'failed';

/** Derives an agent's live thread motion from runs, tools, approvals and the latest reply. */
export function agentThreadState(
  agentId: string,
  runs: Record<string, ActiveRun>,
  tools: Record<string, ToolCallState>,
  approvals: Record<string, ApprovalRequest>,
  conversations: Conversation[],
  messagesByConv: Record<string, Message[]>
): ThreadState {
  const activeRun = Object.values(runs).find((r) => r.agent === agentId && !r.routine && !r.quiet);
  if (activeRun) {
    const waiting = Object.values(approvals).some((a) => !a.answered && a.run === activeRun.run);
    if (waiting) return 'waiting';
    const runningTool = Object.values(tools).some((tc) => tc.run === activeRun.run && tc.status === 'running');
    if (runningTool) return 'tool';
    const list = messagesByConv[activeRun.conversation] || [];
    const reply = list.find((m) => m.id === activeRun.message);
    if (reply && reply.blocks.some((b) => b.kind === 'text' && b.text)) return 'writing';
    return 'thinking';
  }
  const hasWaiting = Object.values(approvals).some((a) => {
    if (a.answered) return false;
    const r = runs[a.run];
    return r?.agent === agentId;
  });
  if (hasWaiting) return 'waiting';

  let latest: Message | undefined;
  for (const c of conversations) {
    if (c.agent !== agentId || c.room) continue;
    const list = messagesByConv[c.id];
    if (!list?.length) continue;
    for (let i = list.length - 1; i >= 0; i -= 1) {
      const m = list[i];
      if (m.role === 'agent' && !m.deleted) {
        if (!latest || m.at > latest.at) latest = m;
        break;
      }
    }
  }
  if (latest?.status === 'failed') return 'failed';
  return 'idle';
}

interface ThreadLineProps {
  color?: string;
  state?: ThreadState;
  size?: 'sm' | 'lg';
}

/** Weave's living thread: the one colour in a near-monochrome workspace. */
export const ThreadLine: React.FC<ThreadLineProps> = ({ color, state = 'idle', size = 'sm' }) => (
  <span
    className={`loom-thread ${state} ${size === 'lg' ? 'lg' : ''}`}
    style={{ '--c': threadColorCss(color) } as React.CSSProperties}
    aria-hidden="true"
  />
);
