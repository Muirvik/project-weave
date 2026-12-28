import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { WeaveProvider, SESSION_KEY } from '../state/store';
import { FakeSocket } from '../test/fakeSocket';
import { createDemoDataset, demoBrainConfig, demoOptions, demoPicker } from '../lib/demo';
import { clearDrafts } from '../lib/drafts';

const demo = createDemoDataset();

beforeEach(() => {
  FakeSocket.all = [];
  vi.stubGlobal('WebSocket', FakeSocket);
  localStorage.clear();
  clearDrafts();
  localStorage.setItem(SESSION_KEY, JSON.stringify({ baseUrl: 'https://weave.example', token: 'tok', user: 'u_1', device: 'd_1' }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function open() {
  render(<WeaveProvider><App /></WeaveProvider>);
  await act(async () => {
    const socket = FakeSocket.last;
    socket.welcome();
    socket.say({ t: 'snapshot', seq: 1, agents: demo.agents, groups: demo.groups, conversations: demo.conversations, messages: Object.values(demo.messages).flat(), runs: Object.values(demo.runs), partial: [] });
    socket.say({ t: 'synced', seq: 1, runs: Object.values(demo.runs) });
    socket.answerAll({
      'acp.list': { owner: true, programs: demo.programs },
      'defaults.get': { defaults: { ...demoBrainConfig, memory: true, memory_review: true, auto_title: true, auto_threads: true, archive_days: 30, skills_off: [], config: demoBrainConfig } },
      'acp.picker': demoPicker,
      'acp.models': { options: demoOptions('antigravity-acp') },
    });
  });
  await act(async () => fireEvent.click(screen.getByTitle('Robin')));
  await act(async () => FakeSocket.last.answerAll({ 'acp.picker': demoPicker, 'acp.models': { options: demoOptions('antigravity-acp') } }));
  return FakeSocket.last;
}

/** Opens a page from the menu under the user's picture. */
const visit = (page: string) => {
  fireEvent.click(screen.getByRole('button', { name: /^Menu of/ }));
  fireEvent.click(screen.getByRole('menuitem', { name: page }));
};
const last = (socket: FakeSocket, name: string) => socket.of('cmd').filter((frame) => frame.name === name).at(-1);
const say = async (frame: Record<string, unknown> & { t: string }) => act(async () => FakeSocket.last.say(frame));

/** Opens the model window of a row or form and sets Google Antigravity to think little. */
const pickLow = async (socket: FakeSocket, launcher: HTMLElement) => {
  const lists = { 'acp.picker': demoPicker, 'acp.models': { options: demoOptions('antigravity-acp') } };
  fireEvent.click(launcher);
  await act(async () => socket.answerAll(lists));
  const dialog = screen.getByRole('dialog', { name: 'Choose a model' });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Google Antigravity' }));
  await act(async () => socket.answerAll(lists));
  if (!within(dialog).queryByLabelText('Thinking level')) fireEvent.click(within(dialog).getByRole('radio', { name: /Gemini Neon/ }));
  await act(async () => socket.answerAll(lists));
  fireEvent.change(within(dialog).getByLabelText('Thinking level'), { target: { value: 'low' } });
};

describe('new Weave screens', () => {
  it('remembers the rail and opens the existing skill library from Marketplace', async () => {
    await open();
    fireEvent.keyDown(window, { key: 'b', ctrlKey: true });
    expect(localStorage.getItem('weave.sidebar.collapsed.v1')).toBe('1');
    expect(document.querySelector('.sidebar')?.classList.contains('sidebar-collapsed')).toBe(true);
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    expect(document.activeElement).toBe(screen.getByRole('searchbox', { name: 'Search chats and messages' }));
    visit('Marketplace');
    expect(screen.getByRole('tab', { name: 'Skill library' }).getAttribute('aria-selected')).toBe('true');
  });

  it('shows three pool accounts and explains a switch with no destination', async () => {
    const socket = await open();
    visit('Brains & MCP');
    expect(screen.getAllByText('Account pool').length).toBeGreaterThan(0);
    expect(screen.getAllByText('werk@example.com').length).toBeGreaterThan(0);
    expect(screen.getAllByText('prive@example.com').length).toBeGreaterThan(0);
    expect(screen.getAllByText('lab@example.com').length).toBeGreaterThan(0);
    await say({
      t: 'event', seq: 2, kind: 'account_pool.updated', program: 'codex-acp',
      accountPool: demo.programs.find((program) => program.name === 'codex-acp')?.accountPool,
      reason: 'limit', from: '/tmp/weave-demo/codex-work', to: '',
    });
    expect(screen.getByText('All accounts have reached their limit.')).toBeTruthy();
    expect(last(socket, 'acp.account_pool')).toBeUndefined();
  });

  it('closes the chat of an agent that is deleted', async () => {
    await open();
    expect(screen.getByRole('textbox', { name: 'Message Robin' })).toBeTruthy();
    await say({ t: 'event', seq: 2, kind: 'agent.deleted', agent: 'a_1' });
    expect(screen.queryByRole('textbox', { name: /^Message / })).toBeNull();
  });

  it('saves model and thought level for only this chat', async () => {
    const socket = await open();
    await act(async () => fireEvent.click(screen.getByTitle('Open details')));
    await act(async () => socket.answerAll({ 'acp.picker': demoPicker }));
    fireEvent.click(document.querySelector('.model-chip-btn') as HTMLButtonElement);
    await act(async () => socket.answerAll({ 'acp.picker': demoPicker, 'acp.models': { options: demoOptions('antigravity-acp') } }));
    const popover = await screen.findByRole('dialog', { name: 'Choose a model' });
    fireEvent.change(within(popover).getByLabelText('Thinking level'), { target: { value: 'high' } });
    fireEvent.click(within(popover).getByRole('button', { name: 'Apply to chat' }));
    await act(async () => socket.answerAll());
    expect(last(socket, 'conversation.move')?.args).toEqual({ conversation: 'c_1', program: 'antigravity-acp', config: { effort: 'high' } });
  });

  it('saves model and thought level as the agent default', async () => {
    const socket = await open();
    fireEvent.click(screen.getByTitle('Open details'));
    fireEvent.click(screen.getByRole('button', { name: 'Agent settings' }));
    const modal = await screen.findByRole('dialog', { name: 'Agent settings' });
    await act(async () => socket.answerAll());
    await pickLow(socket, within(modal).getByRole('button', { name: /^Model/ }));
    expect(last(socket, 'agent.update')?.args).toEqual({ agent: 'a_1', config: { effort: 'low' } });
  });

  it('saves model and thought level as the brain default', async () => {
    const socket = await open();
    visit('Settings');
    await screen.findByText('Defaults per brain');
    const before = socket.of('cmd').filter((frame) => frame.name === 'acp.models').length;
    const card = document.querySelector('[data-brain-default="antigravity-acp"]') as HTMLElement;
    fireEvent.click(within(card).getByRole('button', { name: /^Google Antigravity/ }));
    // The server runs one preview per device, so only the open window may ask.
    expect(socket.of('cmd').filter((frame) => frame.name === 'acp.models').length).toBe(before + 1);
    await act(async () => socket.answerAll({ 'acp.picker': demoPicker, 'acp.models': { options: demoOptions('antigravity-acp') } }));
    const dialog = screen.getByRole('dialog', { name: 'Choose a model' });
    // Only this brain, so there is nothing to choose between.
    expect(within(dialog).queryByRole('group', { name: 'Brains' })).toBeNull();
    fireEvent.change(within(dialog).getByLabelText('Thinking level'), { target: { value: 'low' } });
    await act(async () => socket.answerAll());
    expect(last(socket, 'defaults.put')?.args).toEqual({ config: { 'antigravity-acp': { effort: 'low' } } });
  });

  it('gives a new agent a signed-in brain when there is no default one', async () => {
    const socket = await open();
    fireEvent.click(screen.getByRole('button', { name: 'New' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'New agent' }));
    const modal = await screen.findByRole('dialog');
    fireEvent.change(within(modal).getByLabelText('Name'), { target: { value: 'Quick' } });
    fireEvent.click(within(modal).getByRole('button', { name: 'Create agent' }));
    const args = last(socket, 'agent.create')?.args as { acp_agent?: string } | undefined;
    expect(args?.acp_agent).toBeTruthy();
  });

  it('does not create the agent again when the follow-up config update fails', async () => {
    const socket = await open();
    fireEvent.click(screen.getByRole('button', { name: 'New' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'New agent' }));
    const modal = await screen.findByRole('dialog');
    fireEvent.change(within(modal).getByLabelText('Name'), { target: { value: 'New helper' } });
    await pickLow(socket, within(modal).getByRole('button', { name: /^Model/ }));
    fireEvent.click(within(modal).getByRole('button', { name: 'Create agent' }));
    const create = last(socket, 'agent.create');
    await act(async () => socket.say({ t: 'result', id: create?.id, ok: true, value: { agent: { id: 'a_new' }, conversation: 'c_new' } }));
    const update = last(socket, 'agent.update');
    await act(async () => socket.say({ t: 'result', id: update?.id, ok: false, error: { code: 'bad_request', message: 'Config refused' } }));
    expect(screen.getByRole('alert').textContent).toContain('Config refused');
    fireEvent.click(within(modal).getByRole('button', { name: 'Create agent' }));
    await act(async () => socket.answerAll());
    expect(socket.of('cmd').filter((frame) => frame.name === 'agent.create')).toHaveLength(1);
    expect(socket.of('cmd').filter((frame) => frame.name === 'agent.update').length).toBeGreaterThanOrEqual(2);
  });

  it('keeps a clicked usage window open and closes it with Escape', async () => {
    await open();
    const ring = document.querySelector('[data-usage-ring="codex-acp"]') as HTMLButtonElement;
    fireEvent.click(ring);
    const popover = screen.getByRole('dialog', { name: 'Remaining usage: Codex' });
    expect(within(popover).getAllByText('5 hours')).toHaveLength(1);
    expect(within(popover).getByText('lab@example.com')).toBeTruthy();
    fireEvent.mouseLeave(ring);
    await act(async () => new Promise((resolve) => setTimeout(resolve, 260)));
    expect(document.getElementById('usagePopover')).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(document.getElementById('usagePopover')).toBeNull();
    expect(document.activeElement).toBe(ring);
  });

  it('offers a second account only where the platform can hold one', async () => {
    await open();
    visit('Brains & MCP');
    // Codex and Claude can, the others cannot.
    expect(screen.getAllByRole('button', { name: 'Add account' })).toHaveLength(2);
    expect(screen.getAllByRole('switch', { name: 'Auto-switch' })).toHaveLength(2);
  });
  it('adds and removes members of a channel, sending only what changed', async () => {
    const socket = await open();
    fireEvent.click(screen.getByRole('button', { name: /^Project team(, Waiting for you: .+)?$/ }));
    fireEvent.click(screen.getByTitle('Open details'));
    fireEvent.click(screen.getByRole('button', { name: 'Channel settings' }));
    const modal = await screen.findByRole('dialog', { name: 'Channel settings' });
    const members = () => Array.from(modal.querySelectorAll('[data-member]')).map((row) => row.getAttribute('data-member'));
    expect(members()).toEqual(['a_1', 'a_2']);
    // One agent is no channel, so with two nobody can be taken out.
    fireEvent.click(within(modal).getByRole('button', { name: 'Options for Reviewer' }));
    expect(screen.queryByRole('menuitem', { name: 'Take out of the channel' })).toBeNull();
    fireEvent.click(within(modal).getByRole('button', { name: 'Options for Reviewer' }));
    fireEvent.click(within(modal).getByRole('button', { name: 'Add member' }));
    fireEvent.click(within(modal).getByRole('button', { name: 'Add Local Runner' }));
    expect(last(socket, 'room.update')?.args).toEqual({ conversation: 'c_3', members: ['a_1', 'a_2', 'a_3'] });
    await act(async () => socket.answerAll());
    const team = demo.conversations.find((one) => one.id === 'c_3')!;
    await say({ t: 'event', seq: 2, kind: 'conversation.updated', conversation: { ...team, room: { ...team.room, members: ['a_1', 'a_2', 'a_3'] } } });
    expect(members()).toEqual(['a_1', 'a_2', 'a_3']);
    fireEvent.click(within(modal).getByRole('button', { name: 'Options for Robin' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Take out of the channel' }));
    // Robin was the first to answer, so that goes with it.
    expect(last(socket, 'room.update')?.args).toEqual({ conversation: 'c_3', members: ['a_2', 'a_3'], default: '' });
  });

  it('deletes a channel from its menu, after asking', async () => {
    const socket = await open();
    fireEvent.contextMenu(screen.getByRole('button', { name: /^Project team(, Waiting for you: .+)?$/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete channel' }));
    expect(last(socket, 'conversation.delete')).toBeUndefined();
    await act(async () => fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete channel' })));
    expect(last(socket, 'conversation.delete')?.args).toEqual({ conversation: 'c_3' });
    await say({ t: 'event', seq: 2, kind: 'conversation.deleted', conversation: 'c_3' });
    expect(screen.queryByRole('button', { name: /^Project team(, Waiting for you: .+)?$/ })).toBeNull();
  });

  it('offers to sign in, and asks for no models, at a brain nobody is signed in to', async () => {
    const socket = await open();
    expect(document.querySelector('[data-usage-ring="opencode"]')).toBeNull();
    visit('Settings');
    await screen.findByText('Defaults per brain');
    const card = document.querySelector('[data-brain-default="opencode"]') as HTMLElement;
    expect(within(card).queryByRole('button', { name: /^OpenCode/ })).toBeNull();
    fireEvent.click(within(card).getByRole('button', { name: /^Sign in/ }));
    expect(screen.getByRole('heading', { name: /Brains/, level: 1 })).toBeTruthy();
    expect(socket.of('cmd').filter((frame) => frame.name === 'acp.models' && (frame.args as { program?: string }).program === 'opencode')).toHaveLength(0);
  });
});
