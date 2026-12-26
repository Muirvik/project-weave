import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeSocket } from '../test/fakeSocket';
import { WeaveSocket } from './ws';

const make = () => {
  const cb = {
    onStatus: vi.fn(),
    onFrame: vi.fn(),
    onBinaryFrame: vi.fn(),
    onMoved: vi.fn(),
    getAfterSeq: () => 7,
    getFrontConversation: () => '',
  };
  const s = new WeaveSocket('https://weave.example', 'tok', cb);
  return { s, cb };
};
let made: WeaveSocket | null = null;

beforeEach(() => {
  vi.useFakeTimers();
  FakeSocket.all = [];
  vi.stubGlobal('WebSocket', FakeSocket);
});
afterEach(() => {
  made?.stop();
  made = null;
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function started() {
  const m = make();
  made = m.s;
  m.s.start();
  return m;
}

describe('WeaveSocket', () => {
  it('stays alive in a quiet tab for as long as the server answers its pings', () => {
    started();
    FakeSocket.last.welcome();
    for (let i = 0; i < 10; i += 1) {
      vi.advanceTimersByTime(30_000);
      FakeSocket.last.say({ t: 'pong' });
    }
    expect(FakeSocket.all).toHaveLength(1);
    expect(FakeSocket.last.of('ping').length).toBeGreaterThanOrEqual(8);
  });

  it('gives up on a silent server and connects again', () => {
    started();
    FakeSocket.last.welcome();
    vi.advanceTimersByTime(90_000);
    expect(FakeSocket.all.length).toBeGreaterThan(1);
    FakeSocket.last.open();
    expect(FakeSocket.last.of('hello')[0].after).toBe(7);
  });

  it('keeps waiting longer until a welcome, not just an open socket', () => {
    started();
    for (let i = 0; i < 5; i += 1) {
      FakeSocket.last.open();
      FakeSocket.last.hangUp(1011);
      vi.advanceTimersByTime(40_000);
    }
    const before = FakeSocket.all.length;
    FakeSocket.last.open();
    FakeSocket.last.hangUp(1011);
    vi.advanceTimersByTime(5_000);
    expect(FakeSocket.all).toHaveLength(before);
    window.dispatchEvent(new Event('online'));
    expect(FakeSocket.all).toHaveLength(before + 1);
  });

  it('refuses a send while offline and repeats an unconfirmed one with the same id', async () => {
    const { s } = started();
    await expect(s.send({ t: 'send', cid: 'm1' })).rejects.toMatchObject({ code: 'offline' });
    FakeSocket.last.welcome();
    const sending = s.send({ t: 'send', cid: 'm2' });
    FakeSocket.last.hangUp(1006);
    vi.advanceTimersByTime(1_000);
    FakeSocket.last.welcome();
    expect(FakeSocket.last.of('send')[0].cid).toBe('m2');
    FakeSocket.last.say({ t: 'ack', cid: 'm2' });
    await expect(sending).resolves.toBeUndefined();
  });

  it.each([
    [4001, 'unauthorized'],
    [4004, 'moved'],
  ])('stops for good on close code %i', (code, status) => {
    const { cb } = started();
    FakeSocket.last.welcome();
    FakeSocket.last.hangUp(code);
    vi.advanceTimersByTime(120_000);
    expect(FakeSocket.all).toHaveLength(1);
    expect(cb.onStatus).toHaveBeenLastCalledWith(status, expect.any(String));
  });

  it('logs a frame it cannot read and goes on', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { cb } = started();
    FakeSocket.last.welcome();
    FakeSocket.last.onmessage?.({ data: '{broken' });
    expect(log).toHaveBeenCalledOnce();
    FakeSocket.last.say({ t: 'snapshot', seq: 1 });
    expect(cb.onFrame).toHaveBeenLastCalledWith({ t: 'snapshot', seq: 1 });
  });
});
