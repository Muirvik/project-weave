import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { askedBefore, mentionAt } from './components/ChatView';
import { changedAgentFields, agentForm } from './components/AgentModal';
import { clearDrafts, getDraft, patchDraft } from './lib/drafts';
import { frameCount, setFrame } from './lib/frames';
import { SESSION_KEY, WeaveProvider } from './state/store';
import { FakeSocket } from './test/fakeSocket';
import type { Agent, Message } from './types/protocol';

const agents = [
  { id: 'a_1', name: 'Robin', color: 'mint' },
  { id: 'a_2', name: 'Sam', color: 'sky' },
];
const conversations = [
  { id: 'c_1', agent: 'a_1', main: true, title: 'One', at: 2 },
  { id: 'c_2', agent: 'a_2', main: true, title: 'Two', at: 1 },
];
const run = { run: 'r_1', conversation: 'c_1', agent: 'a_1', message: 'm_2' };

beforeEach(() => {
  FakeSocket.all = [];
  vi.stubGlobal('WebSocket', FakeSocket);
  localStorage.clear();
  clearDrafts();
  localStorage.setItem(SESSION_KEY, JSON.stringify({ baseUrl: 'https://weave.example', token: 'tok', user: 'u_1', device: 'd_1' }));
});
afterEach(() => {
  window.getSelection()?.removeAllRanges();
  cleanup();
  vi.unstubAllGlobals();
});

async function open(messages: unknown[] = [], runs: unknown[] = []) {
  render(
    <WeaveProvider>
      <App />
    </WeaveProvider>
  );
  await act(async () => {
    const s = FakeSocket.last;
    s.welcome();
    s.say({ t: 'snapshot', seq: 1, agents, groups: [], conversations, messages, runs, partial: [] });
    s.say({ t: 'synced', seq: 1, runs });
    s.answerAll();
  });
  await act(async () => fireEvent.click(screen.getByTitle('Robin')));
  return FakeSocket.last;
}
const box = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: /^Message/ });
const say = async (frame: Record<string, unknown> & { t: string }) => act(async () => FakeSocket.last.say(frame));

function selectMessage(text: string) {
  const target = within(screen.getByRole('region', { name: 'Messages' })).getByText(text);
  const range = document.createRange();
  range.selectNodeContents(target);
  range.getBoundingClientRect = () =>
    ({ left: 100, right: 220, top: 100, bottom: 120, width: 120, height: 20, x: 100, y: 100, toJSON: () => ({}) }) as unknown as DOMRect;
  const selection = window.getSelection();
  if (!selection) throw new Error('No selection in the test browser');
  selection.removeAllRanges();
  selection.addRange(range);
  act(() => {
    document.dispatchEvent(new Event('selectionchange'));
  });
}

describe('sending', () => {
  it('gives the words back when the server cannot be reached, and says so', async () => {
    await open();
    await act(async () => FakeSocket.last.hangUp(1006));
    fireEvent.change(box(), { target: { value: 'hello there' } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Send' })));
    expect(box().value).toBe('hello there');
    expect(screen.getByRole('alert').textContent).toContain('Not sent');
  });

  it('gives the words back when the server refuses them', async () => {
    const s = await open();
    fireEvent.change(box(), { target: { value: 'no way' } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Send' })));
    expect(box().value).toBe('');
    const sent = s.of('send')[0];
    await say({ t: 'error', ref: sent.cid, code: 'refused', message: 'Pick a brain first.' });
    expect(box().value).toBe('no way');
    expect(screen.getByText(/Pick a brain first/)).toBeTruthy();
    // The same words go again under the same id, so the server cannot count them twice.
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Send' })));
    expect(s.of('send')[1].cid).toBe(sent.cid);
  });

  it('keeps each chat its own draft', async () => {
    await open();
    fireEvent.change(box(), { target: { value: 'for Robin' } });
    fireEvent.click(screen.getByTitle('Sam'));
    expect(box().value).toBe('');
    fireEvent.change(box(), { target: { value: 'for Sam' } });
    fireEvent.click(screen.getByTitle('Robin'));
    expect(box().value).toBe('for Robin');
    expect(getDraft('c_2').text).toBe('for Sam');
  });

  it('does not send while a word is still being composed', async () => {
    const s = await open();
    fireEvent.change(box(), { target: { value: 'nihon' } });
    fireEvent.keyDown(box(), { key: 'Enter', isComposing: true });
    expect(s.of('send')).toHaveLength(0);
    await act(async () => fireEvent.keyDown(box(), { key: 'Enter' }));
    expect(s.of('send')).toHaveLength(1);
  });
});

describe('files in the words', () => {
  const upload = () =>
    vi.stubGlobal('fetch', async (url: string) => {
      const name = decodeURIComponent(String(url).split('name=')[1] || '');
      return new Response(JSON.stringify({ file: `sha-${name}`, name, mime: 'text/plain', size: 3 }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    });
  const given = (name: string) => new File(['abc'], name, { type: 'text/plain' });

  it('puts a pasted file at the caret and sends its place with the words', async () => {
    upload();
    const s = await open();
    fireEvent.change(box(), { target: { value: 'read this please' } });
    box().setSelectionRange(5, 5);
    await act(async () => {
      fireEvent.paste(box(), { clipboardData: { files: [given('my notes.txt')], getData: () => '' } });
    });
    await waitFor(() => expect(getDraft('c_1').uploading).toBe(0));
    expect(box().value.startsWith('read \u2063')).toBe(true);
    expect(box().value.endsWith('\u2064 this please')).toBe(true);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Send' })));
    const sent = s.of('send')[0];
    expect(JSON.stringify(sent)).toContain('read \u2063my notes.txt\u2064 this please');
    expect(JSON.stringify(sent)).toContain('sha-my notes.txt');
    expect(box().value).toBe('');
  });

  it('drops the file when its chip is deleted', async () => {
    upload();
    await open();
    await act(async () => {
      fireEvent.drop(box(), { dataTransfer: { types: ['Files'], files: [given('a.txt'), given('a.txt')] } });
    });
    await waitFor(() => expect(getDraft('c_1').uploading).toBe(0));
    expect(getDraft('c_1').files.map((f) => f.name)).toEqual(['a.txt', 'a-2.txt']);
    const text = box().value;
    fireEvent.change(box(), { target: { value: text.slice(0, text.lastIndexOf('\u2064')) } });
    expect(getDraft('c_1').files.map((f) => f.name)).toEqual(['a.txt']);
  });

  it('shows a file inside a sent message, once', async () => {
    await open([
      {
        id: 'm_1',
        conversation: 'c_1',
        role: 'person',
        at: 1,
        blocks: [
          { kind: 'text', text: 'see \u2063plan_a_b.pdf\u2064 first' },
          { kind: 'file', file: 'sha', name: 'plan_a_b.pdf', mime: 'application/pdf', size: 2048 },
          { kind: 'file', file: 'sha2', name: 'loose.zip', mime: 'application/zip', size: 5 },
        ],
      },
    ]);
    const chat = within(screen.getByRole('region', { name: 'Messages' }));
    expect(chat.getByRole('button', { name: 'Open plan_a_b.pdf' }).textContent).toContain('plan_a_b.pdf');
    expect(chat.queryByRole('button', { name: /Download plan_a_b/ })).toBeNull();
    expect(chat.getByTitle('Download loose.zip')).toBeTruthy();
    fireEvent.click(chat.getByRole('button', { name: 'Open plan_a_b.pdf' }));
    expect(screen.getByRole('dialog')).toBeTruthy();
  });
});

describe('leaving', () => {
  it('leaves nothing behind when the sign-in expires', async () => {
    const revoke = vi.fn();
    URL.revokeObjectURL = revoke; // jsdom has none
    await open([{ id: 'm_1', conversation: 'c_1', role: 'person', at: 1, blocks: [{ kind: 'text', text: 'private words' }] }]);
    expect(within(screen.getByRole('region', { name: 'Messages' })).getByText('private words')).toBeTruthy();
    patchDraft('c_1', { text: 'half a thought' });
    setFrame({ agent: 'a_1', width: 1, height: 1, url: 'blob:x' });
    await act(async () => FakeSocket.last.hangUp(4001));
    expect(screen.queryByText('private words')).toBeNull();
    expect(screen.queryByTitle('Robin')).toBeNull();
    expect(localStorage.getItem(SESSION_KEY)).toBeNull();
    expect(getDraft('c_1').text).toBe('');
    expect(frameCount()).toBe(0);
    expect(revoke).toHaveBeenCalledWith('blob:x');
  });
});

describe('approvals', () => {
  const ask = (extra: Record<string, unknown>) =>
    say({ t: 'event', seq: 2, kind: 'approval.needed', at: 1, run: 'r_1', call: 'k_1', tool: 'execute', title: 'Remove it?', can_always: true, risky: false, ...extra });

  it('needs a one-second hold for a risky yes', async () => {
    const s = await open([], [run]);
    await ask({ risky: true });
    const hold = screen.getByRole('button', { name: 'Hold to allow' });
    expect(screen.queryByRole('button', { name: 'Always allow' })).toBeNull();
    vi.useFakeTimers();
    try {
      fireEvent.pointerDown(hold, { button: 0 });
      act(() => void vi.advanceTimersByTime(400));
      fireEvent.pointerUp(hold);
      fireEvent.click(hold);
      act(() => void vi.advanceTimersByTime(2000));
      expect(s.of('approve')).toHaveLength(0);
      fireEvent.keyDown(hold, { key: 'Enter' });
      act(() => void vi.advanceTimersByTime(1000));
      expect(s.of('approve')).toMatchObject([{ call: 'k_1', allow: true, always: false }]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('names what a yes to a secret covers', async () => {
    await open([], [run]);
    await ask({ secret: { name: 'K', kind: 'key', how: 'header' } });
    for (const name of ['Allow for this agent', 'Allow once', 'Allow every agent']) {
      expect(screen.getByRole('button', { name })).toBeTruthy();
    }
  });

  it('offers no yes for a call that only the device can approve', async () => {
    await open([], [run]);
    await ask({ device: 'd_9', request: 'q_1', risky: true });
    expect(screen.getByText(/Approve on that device/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /allow/i })).toBeNull();
    expect(screen.getByRole('button', { name: 'Deny' })).toBeTruthy();
  });

  it('keeps an approval out of the chat it is not for', async () => {
    await open([], [run]);
    await ask({});
    expect(screen.getByRole('button', { name: 'Allow' })).toBeTruthy();
    fireEvent.click(screen.getByTitle('Sam'));
    expect(screen.queryByRole('button', { name: 'Allow' })).toBeNull();
  });
});

describe('turns', () => {
  const asked = { id: 'm_1', conversation: 'c_1', role: 'person', at: 1, blocks: [{ kind: 'text', text: 'do it' }] };
  it('says why a turn failed and sends the question again', async () => {
    const s = await open([asked, { id: 'm_2', conversation: 'c_1', role: 'agent', agent: 'a_1', at: 2, status: 'failed', error: 'Out of tokens.', blocks: [] }]);
    expect(screen.getByText('Failed')).toBeTruthy();
    expect(within(screen.getByRole('region', { name: 'Messages' })).getByText('Out of tokens.')).toBeTruthy();
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Retry' })));
    expect(s.of('send')).toMatchObject([{ conversation: 'c_1', text: 'do it' }]);
  });
  it('offers no retry when there is no question to repeat', () => {
    const failed = { id: 'm_2', status: 'failed', role: 'agent' } as Message;
    expect(askedBefore([failed], failed)).toBeNull();
    expect(askedBefore([asked as Message, failed], { ...failed, routine: 'rt' })).toBeNull();
  });
  it('asks before it deletes a message', async () => {
    const s = await open([asked]);
    fireEvent.click(screen.getByRole('button', { name: 'Delete message' }));
    const names = () => s.of('cmd').map((f) => f.name);
    expect(names()).not.toContain('message.delete');
    await act(async () => fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete message' })));
    expect(names()).toContain('message.delete');
  });
});

describe('secrets on screen', () => {
  it('hides a shown value when the tab is hidden', async () => {
    const s = await open();
    fireEvent.click(screen.getByRole('button', { name: /^Menu of/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Secrets Vault/ }));
    await act(async () => s.answerAll({ 'secret.list': { secrets: [{ name: 'KEY_A', kind: 'key', sites: [], uses: [] }] } }));
    await waitFor(() => screen.getByRole('button', { name: /Reveal|Show/ }));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: /Reveal|Show/ })));
    const ask = s.of('cmd').filter((f) => /reveal|show/.test(String(f.name)))[0];
    await say({ t: 'result', id: ask.id, ok: true, value: { value: 'plain-value' } });
    expect(screen.getByText('plain-value')).toBeTruthy();
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    hidden.mockRestore();
    expect(screen.queryByText('plain-value')).toBeNull();
  });
});

describe('agent settings', () => {
  it('sends only what changed, and null to follow the default again', () => {
    const before = agentForm({ id: 'a_1', name: 'Robin', permission: 'ask' } as Agent);
    expect(changedAgentFields(before, before)).toEqual({});
    expect(changedAgentFields(before, { ...before, name: 'Rob' })).toEqual({ name: 'Rob' });
    expect(changedAgentFields(before, { ...before, permission: '' })).toEqual({ permission: null });
  });
});

describe('signing a brain in', () => {
  const login = { state: 'signed_out', api_key: true, profiles: [] };
  async function brains(extra: Record<string, unknown> = {}) {
    const s = await open();
    fireEvent.click(screen.getByRole('button', { name: /^Menu of/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Brains & MCP/ }));
    await act(async () => s.answerAll({ 'acp.list': { owner: true, programs: [{ name: 'claude-acp', title: 'Claude', login: { ...login, ...extra } }] } }));
    return s;
  }
  const signing = (now: Record<string, unknown>) =>
    say({ t: 'event', seq: 2, kind: 'login.updated', program: 'claude-acp', login: { ...login, signing: now } });
  const last = (s: FakeSocket) => s.of('cmd').at(-1);

  it('opens the page the brain names and sends the pasted code', async () => {
    const s = await brains();
    expect(screen.getByText('Not signed in')).toBeTruthy();
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Sign in' })));
    expect(last(s)).toMatchObject({ name: 'acp.sign_in', args: { name: 'claude-acp' } });
    await act(async () => s.answerAll());
    await signing({ url: 'https://claude.example/authorize', message: '' });
    expect(screen.getByRole('link', { name: 'Open sign-in page' }).getAttribute('href')).toBe('https://claude.example/authorize');
    fireEvent.change(screen.getByRole('textbox', { name: 'Code from the sign-in page' }), { target: { value: ' abc#1 ' } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Continue' })));
    expect(last(s)).toMatchObject({ name: 'acp.sign_in_code', args: { name: 'claude-acp', code: 'abc#1' } });
    await say({ t: 'event', seq: 3, kind: 'login.updated', program: 'claude-acp', login: { state: 'signed_in', account: 'me@example.com', profiles: [] } });
    expect(screen.getByText('me@example.com')).toBeTruthy();
  });

  it('shows a code to enter there, and never links to anything but a web page', async () => {
    await brains();
    await signing({ url: 'https://chat.example/device', message: 'Sign in to ChatGPT and enter this code: ABCD-1234' });
    expect(screen.getByText('ABCD-1234')).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: 'Code from the sign-in page' })).toBeNull();
    await signing({ url: 'javascript:alert(1)', message: '' });
    expect(screen.queryByRole('link', { name: 'Open sign-in page' })).toBeNull();
  });

  it('says why it failed and lets the owner try again', async () => {
    await brains();
    await signing({ error: "Opening browser...\nPaste code here >\nIt isn't signed in.", url: '' });
    expect(screen.getByRole('alert').textContent).toBe("That did not work: It isn't signed in.");
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy();
  });

  it('tests a Qwen session with its provider address and model', async () => {
    const s = await brains({
      kind: 'qwen',
      providers: [{ id: 'openai', name: 'OpenAI-compatibel' }],
      baseUrl: 'https://openrouter.ai/api/v1',
      model: 'qwen3-coder-plus',
    });
    expect(screen.queryByRole('button', { name: 'Sign in' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Test session' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Use an API key' }));
    expect(screen.getByLabelText('Base URL')).toHaveProperty('value', 'https://openrouter.ai/api/v1');
    expect(screen.getByLabelText('Model')).toHaveProperty('value', 'qwen3-coder-plus');
    fireEvent.change(screen.getByLabelText('API key'), { target: { value: 'k-qwen' } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Save key' })));
    expect(last(s)).toMatchObject({
      name: 'acp.api_key',
      args: { name: 'claude-acp', key: 'k-qwen', provider: 'openai', baseUrl: 'https://openrouter.ai/api/v1', model: 'qwen3-coder-plus' },
    });
  });

  it('adds Qwen Token Plan with its address, and checks the key right after', async () => {
    const s = await brains({
      kind: 'opencode',
      providers: [
        { id: 'openrouter', name: 'OpenRouter', kept: true, refused: true },
        { id: 'qwen-token-plan', name: 'Qwen Token Plan' },
      ],
      planUrl: 'https://token-plan.example/v1',
    });
    expect(screen.getByRole('alert').textContent).toBe('OpenRouter did not accept the key. Paste a new one.');
    expect(screen.getAllByText('Key refused').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Use an API key' }));
    expect(screen.queryByLabelText('Base URL')).toBeNull();
    fireEvent.change(screen.getByRole('combobox', { name: 'Provider' }), { target: { value: 'qwen-token-plan' } });
    expect(screen.getByLabelText('Base URL')).toHaveProperty('value', 'https://token-plan.example/v1');
    fireEvent.change(screen.getByLabelText('API key'), { target: { value: 'k-plan' } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Save key' })));
    expect(last(s)).toMatchObject({ name: 'acp.api_key', args: { key: 'k-plan', provider: 'qwen-token-plan', baseUrl: 'https://token-plan.example/v1' } });
    await act(async () => s.answerAll());
    expect(last(s)).toMatchObject({ name: 'acp.check', args: { name: 'claude-acp' } });
  });

  it('says a signed-in account that gets no answer does not answer', async () => {
    await brains({ kind: 'gemini', state: 'signed_in', account: 'max@example.com', failing: true });
    expect(screen.getAllByText('Does not answer').length).toBeGreaterThan(0);
    expect(screen.getByRole('alert').textContent).toContain('Antigravity');
  });

  it('saves a key for the chosen provider and does not keep it on screen', async () => {
    const s = await brains({ api_key: false, providers: [{ id: 'anthropic', name: 'Anthropic' }, { id: 'openai', name: 'OpenAI' }] });
    expect(screen.queryByRole('button', { name: 'Sign in' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Use an API key' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Provider' }), { target: { value: 'openai' } });
    fireEvent.change(screen.getByLabelText('API key'), { target: { value: 'k-1' } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Save key' })));
    expect(last(s)).toMatchObject({ name: 'acp.api_key', args: { name: 'claude-acp', key: 'k-1', provider: 'openai' } });
    await act(async () => s.answerAll());
    expect(screen.queryByLabelText('API key')).toBeNull();
  });
});

describe('message selection', () => {
  const message = { id: 'm_1', conversation: 'c_1', role: 'agent', agent: 'a_1', at: 2, blocks: [{ kind: 'text', text: 'private words' }] };

  it('quotes a selection without changing the draft', async () => {
    await open([message]);
    patchDraft('c_1', { text: 'keep this draft' });
    selectMessage('private words');
    expect(screen.getByRole('toolbar', { name: 'Selection actions' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Quote' }));
    expect(getDraft('c_1').text).toBe('keep this draft');
    expect(getDraft('c_1').reply).toEqual({ message: 'm_1', quote: 'private words' });
    expect(screen.queryByRole('toolbar', { name: 'Selection actions' })).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('textbox', { name: /^Message/ })));
  });

  it('waits for the end of a drag before it shows the actions', async () => {
    await open([message]);
    fireEvent.pointerDown(document.body);
    selectMessage('private words');
    expect(screen.queryByRole('toolbar', { name: 'Selection actions' })).toBeNull();
    fireEvent.pointerUp(document.body);
    expect(await screen.findByRole('toolbar', { name: 'Selection actions' })).toBeTruthy();
  });

  it('takes a selection into Explain and Improve', async () => {
    await open([message]);
    selectMessage('private words');
    fireEvent.click(screen.getByRole('button', { name: 'Explain' }));
    expect(box().value).toContain('Explain the selected text');
    expect(box().value).toContain('private words');
    await waitFor(() => expect(document.activeElement).toBe(box()));
    selectMessage('private words');
    fireEvent.click(screen.getByRole('button', { name: 'Improve' }));
    expect(box().value).toContain('Improve the selected text');
    expect(getDraft('c_1').reply?.quote).toBe('private words');
  });

  it('takes a described selection into the composer and closes on Escape', async () => {
    await open([message]);
    selectMessage('private words');
    fireEvent.change(screen.getByRole('textbox', { name: 'Describe changes' }), { target: { value: 'fix this' } });
    fireEvent.click(screen.getByRole('button', { name: 'Describe changes' }));
    expect(box().value).toContain('fix this');
    expect(box().value).toContain('private words');
    selectMessage('private words');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('toolbar', { name: 'Selection actions' })).toBeNull();
  });
});

describe('keyboard', () => {
  it('goes to the agent filter on Ctrl+K', async () => {
    await open();
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    expect(document.activeElement).toBe(screen.getByRole('searchbox', { name: 'Search chats and messages' }));
  });

  it('finds an active @mention query in group chats', () => {
    expect(mentionAt('hi @ro', 6)).toEqual({ start: 3, query: 'ro' });
    expect(mentionAt('@', 1)).toEqual({ start: 0, query: '' });
    expect(mentionAt('mail@example.com', 16)).toBeNull();
    expect(mentionAt('hello @Robin ', 13)).toBeNull();
  });
});
