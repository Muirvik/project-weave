import { describe, expect, it } from 'vitest';
import { applyChatFrame, EMPTY_CHAT, type ChatState } from './chat';

const play = (frames: Record<string, unknown>[], from: ChatState = EMPTY_CHAT) =>
  frames.reduce((state, f) => applyChatFrame(state, { t: 'event', ...f } as unknown as Parameters<typeof applyChatFrame>[1]).state, from);

const started = { seq: 1, kind: 'run.started', at: 10, run: 'run_1', conversation: 'c_1', agent: 'a_1', message: 'msg_2', answering: 'msg_1' };
const tool = { seq: 2, kind: 'tool.started', at: 11, run: 'run_1', call: 'tc_1', block: 0, tool: 'other', title: 'open_topic' };
const ended = { seq: 4, kind: 'run.finished', at: 13, run: 'run_1', status: 'done' };
const reply = { id: 'msg_2', conversation: 'c_1', role: 'agent', agent: 'a_1', at: 12, status: 'done', blocks: [{ kind: 'text', text: 'Hi' }] };

describe('the end of a turn', () => {
  it('drops what was streamed when the server kept no reply', () => {
    const live = play([started, tool]);
    expect(live.messagesByConv.c_1?.[0]?.blocks.length).toBe(1);
    expect(play([ended], live).messagesByConv.c_1).toEqual([]);
  });

  it('keeps a reply the server kept, and what a stopped turn had said', () => {
    const kept = play([started, tool, { seq: 3, kind: 'message.created', at: 12, conversation: 'c_1', message: reply }, ended]);
    expect(kept.messagesByConv.c_1).toHaveLength(1);
    const stopped = play([started, tool, { ...ended, status: 'cancelled' }]);
    expect(stopped.messagesByConv.c_1).toHaveLength(1);
  });
});
