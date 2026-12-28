import { describe, expect, it } from 'vitest';
import type { Agent, Conversation, Message } from '../types/protocol';
import { copyOfAgent, cutSnippet, freeName, isUnread, lastSaid } from './chats';

const said = (id: string, role: Message['role'], at: number, text: string): Message => ({
  id,
  role,
  at,
  conversation: 'c',
  status: 'done',
  blocks: [{ kind: 'text', text } as Message['blocks'][number]],
});

describe('the chat list', () => {
  const list = [said('1', 'agent', 10, '**Hello** there'), said('2', 'person', 20, 'Hi')];

  it('shows the last line without its marks', () => {
    expect(lastSaid(list).text).toMatch(/: Hi$/);
    expect(lastSaid(list.slice(0, 1)).text).toBe('Hello there');
  });

  it('is unread only when an agent spoke after the last look', () => {
    const chat = { id: 'c', agent: 'a' } as Conversation;
    expect(isUnread({ ...chat, read: 9 }, list)).toBe(true);
    expect(isUnread({ ...chat, read: 10 }, list)).toBe(false);
    expect(isUnread(chat, [])).toBe(false);
  });

  it('cuts a search hit out of its line', () => {
    expect(cutSnippet('buy \u0002coffee\u0003 beans')).toEqual({ before: 'buy ', hit: 'coffee', after: ' beans' });
    expect(cutSnippet('plain')).toEqual({ before: 'plain', hit: '', after: '' });
  });

  it('copies settings, never a picture', () => {
    const copy = copyOfAgent({ id: 'a', name: 'Genie', instructions: 'x', shape: 'picture', private: true }, 'Genie 2');
    expect(copy).toEqual({ name: 'Genie 2', instructions: 'x', private: true });
    expect(copyOfAgent({ id: 'a', name: 'G', shape: 'Rook' } as Agent, 'H').shape).toBe('Rook');
  });

  it('finds a free name', () => {
    expect(freeName('Genie', ['Genie', 'genie 2'])).toBe('Genie 3');
    expect(freeName('Genie 2', ['Genie', 'Genie 2'])).toBe('Genie 3');
  });
});
