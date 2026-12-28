import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from '../App';
import { applyChatFrame, EMPTY_CHAT } from '../state/chat';
import { WeaveProvider } from '../state/store';
import { WeftViewBlock } from './WeftViewBlock';
import {
  clearWatchedViews,
  getWatchedViews,
  publishWeftFrame,
  publishWeftInvalid,
} from '../lib/weft';
import { WeaveSocket } from '../lib/ws';
import type { WeftView } from '../types/protocol';

const designWeftMap = import.meta.glob('../../../design/weft.js', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const publicWeftMap = import.meta.glob('../../public/weft.js', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const designWeftSrc = Object.values(designWeftMap)[0] || '';
const publicWeftSrc = Object.values(publicWeftMap)[0] || '';

beforeAll(() => {
  // Load the real design/weft.js renderer into jsdom so tests exercise the actual engine.
  if (!window.weft && publicWeftSrc) {
    new Function(publicWeftSrc)();
  }
});

afterEach(() => {
  cleanup();
  clearWatchedViews();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.restoreAllMocks();
});

describe('Weft interactive views and apps', () => {
  it('keeps web/public/weft.js identical to design/weft.js', () => {
    expect(designWeftSrc.length).toBeGreaterThan(10_000);
    expect(publicWeftSrc).toBe(designWeftSrc);
  });

  it('announces weft v2 and view_frames in hello', () => {
    const sent: Record<string, unknown>[] = [];
    class FakeSocket {
      static OPEN = 1;
      readyState = 1;
      binaryType = 'arraybuffer';
      onopen: (() => void) | null = null;
      onmessage: ((ev: MessageEvent) => void) | null = null;
      onclose: ((ev: CloseEvent) => void) | null = null;
      constructor() {
        queueMicrotask(() => this.onopen?.());
      }
      send(raw: string) {
        sent.push(JSON.parse(raw));
      }
      close() {}
    }
    vi.stubGlobal('WebSocket', FakeSocket);
    const sock = new WeaveSocket('http://127.0.0.1:8790', 'tok_1', {
      onStatus: () => {},
      onFrame: () => {},
      onBinaryFrame: () => {},
      onMoved: () => {},
      getAfterSeq: () => 0,
      getFrontConversation: () => '',
    });
    sock.start();
    return waitFor(() => {
      const hello = sent.find((f) => f.t === 'hello');
      expect(hello).toMatchObject({ weft: 2, view_frames: true });
      sock.stop();
    });
  });

  it('applies streaming view frames and view.changed events in chat state', () => {
    const started = applyChatFrame(EMPTY_CHAT, {
      t: 'event',
      kind: 'run.started',
      run: 'r1',
      conversation: 'c1',
      agent: 'a1',
      message: 'm1',
      at: 1000,
    }).state;
    const withView = applyChatFrame(started, {
      t: 'view',
      run: 'r1',
      block: 0,
      view: { id: 'v1', v: 2, rev: 1, title: 'Board', tree: { id: 't1', t: 'text', runs: [{ text: 'First' }] } },
    }).state;
    expect(withView.messagesByConv.c1[0].blocks[0].kind).toBe('view');
    expect(withView.messagesByConv.c1[0].blocks[0].view?.rev).toBe(1);

    const updated = applyChatFrame(withView, {
      t: 'event',
      kind: 'view.changed',
      message: 'm1',
      view: 'v1',
      rev: 2,
      tree: { id: 't1', t: 'text', runs: [{ text: 'Second' }] },
    }).state;
    expect(updated.messagesByConv.c1[0].blocks[0].view?.rev).toBe(2);
    expect(updated.messagesByConv.c1[0].blocks[0].view?.tree).toEqual({
      id: 't1',
      t: 'text',
      runs: [{ text: 'Second' }],
    });
  });

  it('renders a view with design/weft.js, applies view.frame ops, view.invalid, confirm dialog and view.watch', async () => {
    window.history.replaceState(null, '', '/?demo=1');
    const winConfirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const view: WeftView = {
      id: 'v_live',
      v: 2,
      rev: 1,
      title: 'Counter',
      logic: true,
      tree: {
        id: 'root',
        t: 'box',
        s: { dir: 'col', gap: 8 },
        c: [
          { id: 'txt', t: 'text', runs: [{ text: 'Initial' }] },
          { id: 'fld', t: 'input', name: 'email', placeholder: 'Email' },
          {
            id: 'btn',
            t: 'box',
            press: { action: 'copy', value: 'Copied text', confirm: 'Copy this secret note?' },
            c: [{ id: 'btn_t', t: 'text', runs: [{ text: 'Copy with confirm' }] }],
          },
        ],
      },
    };

    render(
      <WeaveProvider>
        <WeftViewBlock view={view} messageId="m_1" conversationId="c_1" />
      </WeaveProvider>
    );

    expect(await screen.findByText('Initial')).toBeTruthy();
    expect(getWatchedViews()).toEqual([{ message: 'm_1', view: 'v_live' }]);

    // Apply an incremental view.frame with base + ops via weft.frame.
    act(() => {
      publishWeftFrame({
        t: 'view.frame',
        message: 'm_1',
        view: 'v_live',
        rev: 2,
        base: 1,
        ops: [{ op: 'runs', id: 'txt', runs: [{ text: 'Updated via ops' }] }],
      });
    });
    expect(await screen.findByText('Updated via ops')).toBeTruthy();

    // Apply view.invalid errors directly on the field.
    act(() => {
      publishWeftInvalid({
        message: 'm_1',
        view: 'v_live',
        node: 'root',
        errors: { fld: 'Fill this in' },
      });
    });
    expect(await screen.findByText('Fill this in')).toBeTruthy();

    // Clicking a button with confirm opens our own Dialog, never window.confirm.
    fireEvent.click(screen.getByText('Copy with confirm'));
    expect(winConfirm).not.toHaveBeenCalled();
    expect(await screen.findByText('Copy this secret note?')).toBeTruthy();
  });

  it('falls back to picture for views newer than supported Weft v2', () => {
    window.history.replaceState(null, '', '/?demo=1');
    const futureView: WeftView = {
      id: 'v_future',
      v: 99,
      title: 'Future Widget',
      picture: { file: 'abcdef0123456789abcdef0123456789', width: 400, height: 200 },
      tree: { id: 'r', t: 'text', runs: [{ text: 'Should not render directly' }] },
    };
    render(
      <WeaveProvider>
        <WeftViewBlock view={futureView} messageId="m_2" conversationId="c_1" />
      </WeaveProvider>
    );
    expect(screen.queryByText('Should not render directly')).toBeNull();
    expect(screen.getByText('Future Widget.jpg')).toBeTruthy();
  });

  it('lists, opens and removes saved apps from the Apps page', async () => {
    window.history.replaceState(null, '', '/?demo=1');
    render(
      <WeaveProvider>
        <App />
      </WeaveProvider>
    );

    // Open user menu and navigate to Apps.
    fireEvent.click(await screen.findByRole('button', { name: /Menu of/i }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /^Apps$/i }));

    expect(await screen.findByText('Server monitor')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^Open$/i }));
    expect(await screen.findByText('Checks run today')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /All apps/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Remove Server monitor/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Remove app/i }));
    expect(await screen.findByText('No saved apps yet')).toBeTruthy();
  });
});
