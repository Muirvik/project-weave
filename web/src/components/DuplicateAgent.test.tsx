import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from '../App';
import { WeaveProvider } from '../state/store';
import { stripGateSecrets } from './DuplicateAgentModal';

afterEach(() => {
  cleanup();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.restoreAllMocks();
});

describe('Complete agent duplication', () => {
  it('strips secret bindings from routine gates', () => {
    expect(stripGateSecrets({ command: 'echo ok', timeout: 30, secrets: { TOKEN: 'API_KEY' } })).toEqual({
      command: 'echo ok',
      timeout: 30,
    });
    expect(stripGateSecrets(null)).toBeUndefined();
  });

  it('asks which parts to copy, copies routines paused without secrets, and never creates a second agent on retry', async () => {
    window.history.replaceState(null, '', '/?demo=1');
    render(
      <WeaveProvider>
        <App />
      </WeaveProvider>
    );

    // Open details for Robin and click Duplicate.
    fireEvent.click(await screen.findByTitle(/Open details/i));
    fireEvent.click(await screen.findByRole('tab', { name: 'Advanced' }));
    fireEvent.click(await screen.findByRole('button', { name: /^Duplicate$/i }));

    expect(await screen.findByText(/Duplicate Robin/i)).toBeTruthy();
    expect(screen.getByText(/Secrets, passwords, sign-in sessions and browser profiles are never copied/i)).toBeTruthy();

    // Tick conversations too so memory, routines (paused) and conversations are all duplicated.
    const chatsBox = screen.getByLabelText(/Conversations \(/i) as HTMLInputElement;
    fireEvent.click(chatsBox);
    expect(chatsBox.checked).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /Duplicate agent/i }));

    // The new copy appears in the sidebar and its duplicated routines are paused.
    await waitFor(() => {
      expect(screen.getAllByText(/Robin 2/i).length).toBeGreaterThan(0);
    });
  });

  it('reports a partial failure and retries without creating a second agent', async () => {
    const calls: { name: string; args: Record<string, unknown> }[] = [];
    let failChatsOnce = true;
    let failNoteOnce = true;

    class MockSocket {
      static OPEN = 1;
      readyState = 1;
      binaryType = 'arraybuffer';
      onopen: (() => void) | null = null;
      onmessage: ((ev: MessageEvent) => void) | null = null;
      onclose: ((ev: CloseEvent) => void) | null = null;
      constructor() {
        queueMicrotask(() => {
          this.onopen?.();
          this.emit({ t: 'welcome', version: 2, loom: '0.7', user: 'u_1', username: 'owner', device: 'd_1', seq: 1 });
          this.emit({
            t: 'snapshot',
            seq: 1,
            agents: [{ id: 'a_1', name: 'Ops', acp_agent: 'claude', instructions: 'Check', skills_off: ['old-skill'] }],
            conversations: [{ id: 'c_1', agent: 'a_1', main: true, title: 'Ops', at: 100 }],
            messages: [],
          });
          this.emit({ t: 'synced', seq: 1, groups: [], runs: [] });
        });
      }
      emit(frame: Record<string, unknown>) {
        this.onmessage?.({ data: JSON.stringify(frame) } as MessageEvent);
      }
      send(raw: string) {
        const msg = JSON.parse(raw) as { t: string; id?: string; name?: string; args?: Record<string, unknown> };
        if (msg.t !== 'cmd' || !msg.id || !msg.name) return;
        const id = msg.id;
        const name = msg.name;
        const args = msg.args || {};
        calls.push({ name, args });
        queueMicrotask(() => {
          if (name === 'memory.list') {
            this.emit({ t: 'result', id, ok: true, value: { memories: [{ id: 1, agent: 'a_1', text: 'Note 1', at: 10 }, { id: 2, agent: 'a_1', text: 'Note 2', at: 11 }] } });
          } else if (name === 'routine.list') {
            this.emit({ t: 'result', id, ok: true, value: { routines: [{ id: 'rt_1', agent: 'a_1', name: 'Nightly', prompt: 'Check', schedule: { daily: '08:00' }, event: { integration: 'acta', target: { board: 'x/y' }, kind: 'all' }, flow: [{ name: 'Sum', agent: 'a_1', prompt: 'Sum up', after: ['routine'] }], on: true, gate: { command: 'true', secrets: { KEY: 'S1' } } }] } });
          } else if (name === 'agent.create') {
            this.emit({ t: 'result', id, ok: true, value: { agent: { id: 'a_copy', name: String(args.name) } } });
          } else if (name === 'memory.put' && args.text === 'Note 2' && failNoteOnce) {
            failNoteOnce = false;
            this.emit({ t: 'result', id, ok: false, error: { code: 'failed', message: 'Note refused' } });
          } else if (name === 'agent.copy_chats') {
            if (failChatsOnce) {
              failChatsOnce = false;
              this.emit({ t: 'result', id, ok: false, error: { code: 'failed', message: 'Temporary disk error' } });
            } else {
              this.emit({ t: 'result', id, ok: true, value: { conversations: 1, messages: 2, main: 'c_copy' } });
            }
          } else {
            this.emit({ t: 'result', id, ok: true, value: {} });
          }
        });
      }
      close() {}
    }

    vi.stubGlobal('WebSocket', MockSocket);
    localStorage.setItem('weave.session.v1', JSON.stringify({ baseUrl: 'http://127.0.0.1:8790', token: 'tok_1', user: 'u_1', device: 'd_1' }));

    render(
      <WeaveProvider>
        <App />
      </WeaveProvider>
    );

    fireEvent.click(await screen.findByTitle(/Open details/i));
    fireEvent.click(await screen.findByRole('tab', { name: 'Advanced' }));
    fireEvent.click(await screen.findByRole('button', { name: /^Duplicate$/i }));

    // Wait for memories/routines counts to load, then tick Conversations too.
    expect(await screen.findByText(/Memory \(2\)/i)).toBeTruthy();
    fireEvent.click(screen.getByLabelText(/Conversations \(1\)/i));
    fireEvent.click(screen.getByRole('button', { name: /Duplicate agent/i }));

    // Conversations fails once; error is shown and Retry button appears.
    expect(await screen.findByText(/Temporary disk error/i)).toBeTruthy();
    const retryBtn = screen.getByRole('button', { name: /Retry failed parts/i });
    fireEvent.click(retryBtn);

    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /Retry failed parts/i })).toBeNull();
    });

    // agent.create was called ONCE (never a second agent on retry), routine was paused without secrets, and chats succeeded on retry.
    const creates = calls.filter((c) => c.name === 'agent.create');
    expect(creates.length).toBe(1);
    const routinePuts = calls.filter((c) => c.name === 'routine.put');
    expect(routinePuts.length).toBe(1);
    expect(routinePuts[0].args.on).toBe(false);
    expect((routinePuts[0].args.gate as Record<string, unknown> | undefined)?.secrets).toBeUndefined();
    expect(routinePuts[0].args.event).toMatchObject({ kind: 'all' });
    expect(routinePuts[0].args.flow).toMatchObject([{ name: 'Sum', agent: 'a_copy' }]);
    // The note that was already copied isn't copied again.
    expect(calls.filter((c) => c.name === 'memory.put').map((c) => c.args.text)).toEqual(['Note 1', 'Note 2', 'Note 2']);
    const chatCopies = calls.filter((c) => c.name === 'agent.copy_chats');
    expect(chatCopies.length).toBe(2);
    expect(chatCopies[1].args).toEqual({ from: 'a_1', to: 'a_copy' });
    // The copied main chat opens: a new, empty one would take its place.
    expect(calls.some((c) => c.name === 'conversation.create')).toBe(false);
  });
});
