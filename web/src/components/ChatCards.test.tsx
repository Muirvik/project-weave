import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { Message } from '../types/protocol';
import { chatCard, ComputerCard } from './ChatCards';

const cmd = vi.fn();
const sendMessage = vi.fn();
const signIn = vi.fn();
const store: Record<string, unknown> = {};
vi.mock('../state/store', () => ({ useWeave: () => store }));
vi.mock('../lib/mcpSignIn', () => ({ startMcpSignIn: (...args: unknown[]) => signIn(...args) }));

beforeEach(() => {
  cmd.mockResolvedValue({});
  sendMessage.mockResolvedValue(undefined);
  signIn.mockResolvedValue(undefined);
  Object.assign(store, { cmd, sendMessage, mcpServers: [], browserStates: {}, demoMode: false, wsStatus: 'connected' });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const msg = { id: 'm_1', conversation: 'c_1', role: 'agent', at: 1, blocks: [] } as unknown as Message;
const view = (card: Record<string, unknown>, live = true) => {
  const Card = chatCard(String(card.type))!;
  return <Card msg={msg} card={{ id: 'k_1', ...card }} live={live} />;
};
const gmail = { type: 'spool_connect', state: 'asking', name: 'Gmail', server: 'gmail', agents: [{ id: 'a', name: 'Piper' }], secrets: [], tools: [] };

it('connects from the chat and leaves for the sign-in page once', async () => {
  const { rerender } = render(view(gmail));
  expect(screen.getByRole('status').textContent).toBe('For Piper');
  fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
  await waitFor(() => expect(cmd).toHaveBeenCalledWith('spool.connect', { message: 'm_1', card: 'k_1' }));
  rerender(view({ ...gmail, state: 'sign_in' }));
  await waitFor(() => expect(signIn).toHaveBeenCalledWith(cmd, 'gmail', 'c_1'));
  rerender(view({ ...gmail, state: 'connecting' }));
  rerender(view({ ...gmail, state: 'sign_in' }));
  await act(async () => {});
  expect(signIn).toHaveBeenCalledTimes(1);
  rerender(view({ ...gmail, state: 'connected', tools: ['a', 'b'] }));
  expect(screen.getByRole('status').textContent).toBe('Connected, 2 tools');
  expect(screen.queryByRole('button')).toBeNull();
});

it('never leaves the page for a sign-in that somebody else started', async () => {
  render(view({ ...gmail, state: 'sign_in' }));
  await act(async () => {});
  expect(signIn).not.toHaveBeenCalled();
});

it('lets the agent go on without the app, and only while it still waits', async () => {
  const { rerender } = render(view(gmail));
  fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
  await waitFor(() => expect(sendMessage).toHaveBeenCalledWith('c_1', 'Not now. Go on without Gmail.'));
  rerender(view(gmail, false));
  expect(screen.queryByRole('button', { name: 'Not now' })).toBeNull();
});

it('keeps a key masked, sends it once and says why it failed', async () => {
  cmd.mockRejectedValueOnce(new Error('That key was refused.'));
  render(view({ ...gmail, secrets: [{ name: 'KEY', label: 'API key' }] }));
  const field = screen.getByLabelText('API key') as HTMLInputElement;
  expect(field.type).toBe('password');
  fireEvent.change(field, { target: { value: 'abc' } });
  fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
  expect(await screen.findByText('That key was refused.')).toBeTruthy();
  expect(cmd).toHaveBeenCalledWith('spool.connect', { message: 'm_1', card: 'k_1', secrets: { KEY: 'abc' } });
});

it('adds a server only after a press', async () => {
  const card = { type: 'mcp_add', state: 'asking', call: 'tc_1', server: 'notes', url: 'https://notes.example.com/mcp', settings: [{ name: 'Authorization', secret: 'NOTES', have: true }] };
  render(view(card));
  expect(screen.getByText('notes.example.com')).toBeTruthy();
  expect(cmd).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Add' }));
  await waitFor(() => expect(cmd).toHaveBeenCalledWith('mcp.add_answer', { call: 'tc_1', answer: 'add' }));
});

it('sends a form as one answer by label', async () => {
  const card = { type: 'form', title: 'Order', fields: [
    { label: 'Size', kind: 'choice', options: ['S', 'L'], required: true },
    { label: 'How many', kind: 'number' },
    { label: 'Gift', kind: 'toggle' },
  ] };
  const { rerender } = render(view(card));
  const send = screen.getByRole('button', { name: 'Send' }) as HTMLButtonElement;
  expect(send.disabled).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'L' }));
  fireEvent.click(screen.getByLabelText('Gift'));
  fireEvent.click(send);
  await waitFor(() => expect(sendMessage).toHaveBeenCalledWith('c_1', '', { form: { message: 'm_1', card: 'k_1', answers: { Size: 'L', Gift: true } } }));
  rerender(view({ ...card, answers: { Size: 'L', Gift: true } }));
  expect(screen.getByText('Yes')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Send' })).toBeNull();
});

it('sends a draft only on Send, with the edits, and can take it back', async () => {
  const card = { type: 'draft', state: 'draft', title: 'Email', body: 'Hello', rows: [{ key: 'to', label: 'To', value: 'a@example.com', edit: true }] };
  const { rerender } = render(view(card));
  fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
  fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'Hello there' } });
  expect(cmd).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Send' }));
  await waitFor(() => expect(cmd).toHaveBeenCalledWith('draft.answer', { message: 'm_1', card: 'k_1', answer: 'send', edits: { body: 'Hello there' } }));
  rerender(view({ ...card, state: 'sending', until: Date.now() + 5000 }));
  fireEvent.click(await screen.findByRole('button', { name: 'Undo' }));
  await waitFor(() => expect(cmd).toHaveBeenLastCalledWith('draft.answer', { message: 'm_1', card: 'k_1', answer: 'undo' }));
});

it('will not send before an account is picked', () => {
  render(view({ type: 'draft', state: 'draft', body: 'Hi', rows: [], accounts: [{ id: '1', who: 'a' }, { id: '2', who: 'b' }] }));
  expect((screen.getByRole('button', { name: 'Send' }) as HTMLButtonElement).disabled).toBe(true);
});

it('shows the computer that needs a person, and answers it from the chat', async () => {
  store.browserStates = { a_1: { agent: 'a_1', open: true, person: false, asked: 'Fill in the code' } };
  const onOpen = vi.fn();
  const { unmount } = render(<ComputerCard agentId="a_1" onOpen={onOpen} />);
  const card = screen.getByRole('region', { name: 'Computer' });
  expect(within(card).getByText('Fill in the code')).toBeTruthy();
  expect(cmd).toHaveBeenCalledWith('browser.watch', { agent: 'a_1', on: true, follow: true, width: 1280, height: 800 });
  fireEvent.click(within(card).getByRole('button', { name: 'Take over' }));
  await waitFor(() => expect(onOpen).toHaveBeenCalled());
  expect(cmd).toHaveBeenCalledWith('browser.take', { agent: 'a_1' });
  fireEvent.click(within(card).getByRole('button', { name: 'Skip' }));
  await waitFor(() => expect(cmd).toHaveBeenCalledWith('browser.give', { agent: 'a_1' }));
  unmount();
  expect(cmd).toHaveBeenLastCalledWith('browser.watch', { agent: 'a_1', on: false });
});
