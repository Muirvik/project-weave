import type { MovedNotice } from '../types/protocol';
import { browserTimeZone, normalizeBaseUrl, randomId } from './format';
import { readMoved } from './moved';
import { locale, t } from '../i18n';

export type WsConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'unauthorized' | 'moved';

export interface WsFrame {
  t: string;
  [key: string]: unknown;
}

export class WeaveError extends Error {
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

interface Waiting {
  resolve: (value: unknown) => void;
  reject: (err: Error) => void;
  timer: number;
}

interface WaitingSend extends Waiting {
  frame: WsFrame;
}

export interface WeaveSocketCallbacks {
  onStatus: (status: WsConnectionStatus, detail?: string) => void;
  onFrame: (frame: WsFrame) => void;
  onBinaryFrame: (head: WsFrame, bytes: Uint8Array) => void;
  onMoved: (notice: MovedNotice | null) => void;
  getAfterSeq: () => number;
  getFrontConversation: () => string;
}

export const PING_EVERY_MS = 30_000;
export const STALE_AFTER_MS = 75_000;
const FIRST_DELAY_MS = 500;
const LONGEST_DELAY_MS = 30_000;
const SEND_TIMEOUT_MS = 30_000;
const ANSWER_WINDOW_MS = 2_500;
const RESYNC_GAP_MS = 5_000;

export class WeaveSocket {
  private ws: WebSocket | null = null;
  private baseUrl: string;
  private token: string;
  private cb: WeaveSocketCallbacks;
  private commands = new Map<string, Waiting>();
  private sends = new Map<string, WaitingSend>();
  private answers = new Map<string, Waiting>();
  private stopped = true;
  private ready = false;
  private reconnectDelay = FIRST_DELAY_MS;
  private reconnectTimer: number | null = null;
  private tickTimer: number | null = null;
  private lastActivity = 0;
  private lastPing = 0;
  private lastResync = 0;

  constructor(baseUrl: string, token: string, cb: WeaveSocketCallbacks) {
    this.baseUrl = normalizeBaseUrl(baseUrl);
    this.token = token;
    this.cb = cb;
  }

  private buildWsUrl(): string {
    if (/^https:\/\//i.test(this.baseUrl)) return `wss://${this.baseUrl.slice(8)}/ws`;
    if (/^http:\/\//i.test(this.baseUrl)) return `ws://${this.baseUrl.slice(7)}/ws`;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws`;
  }

  start(): void {
    if (!this.stopped) return;
    this.stopped = false;
    window.addEventListener('online', this.wake);
    document.addEventListener('visibilitychange', this.wakeWhenVisible);
    this.tickTimer = window.setInterval(() => this.tick(), 5_000);
    this.connect();
  }

  stop(): void {
    this.end();
    this.cb.onStatus('disconnected');
  }

  /** Ends for good, without a status of its own. */
  private end(): void {
    this.stopped = true;
    this.ready = false;
    window.removeEventListener('online', this.wake);
    document.removeEventListener('visibilitychange', this.wakeWhenVisible);
    if (this.reconnectTimer !== null) window.clearTimeout(this.reconnectTimer);
    if (this.tickTimer !== null) window.clearInterval(this.tickTimer);
    this.reconnectTimer = null;
    this.tickTimer = null;
    const ws = this.ws;
    this.ws = null;
    ws?.close(1000, 'client_stop');
    const closed = new WeaveError('closed', t('The connection was closed.'));
    this.rejectAll(this.commands, closed);
    this.rejectAll(this.answers, closed);
    this.rejectAll(this.sends, closed);
  }

  private rejectAll(map: Map<string, Waiting>, err: Error): void {
    for (const p of map.values()) {
      window.clearTimeout(p.timer);
      p.reject(err);
    }
    map.clear();
  }

  private wake = (): void => {
    if (this.stopped) return;
    if (!this.ws) {
      this.reconnectDelay = FIRST_DELAY_MS;
      this.connect();
    } else if (this.ready) {
      this.tick();
      this.ping();
    }
  };

  private wakeWhenVisible = (): void => {
    if (!document.hidden) this.wake();
  };

  private ping(): void {
    this.lastPing = Date.now();
    this.sendRaw({ t: 'ping', ts: this.lastPing });
  }

  private tick(): void {
    if (!this.ws) return;
    const now = Date.now();
    if (now - this.lastActivity > STALE_AFTER_MS) {
      // A dead network can hold back the close event, so move on at once.
      this.drop(this.ws, t('No answer from the server. Reconnecting...'));
      return;
    }
    if (this.ready && now - this.lastPing >= PING_EVERY_MS) this.ping();
  }

  private connect(): void {
    if (this.stopped || this.ws) return;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.cb.onStatus('connecting');
    let ws: WebSocket;
    try {
      ws = new WebSocket(this.buildWsUrl());
    } catch (err) {
      console.error('Weave: the live connection could not be opened.', err);
      this.cb.onStatus('disconnected', t('The live connection could not be opened.'));
      this.scheduleReconnect();
      return;
    }
    ws.binaryType = 'arraybuffer';
    this.ws = ws;
    this.ready = false;
    this.lastActivity = Date.now();

    ws.onopen = () => {
      if (this.ws !== ws) return;
      this.lastActivity = Date.now();
      this.lastPing = Date.now();
      this.sendRaw({
        t: 'hello',
        token: this.token,
        versions: [1, 2],
        weft: 2,
        view_frames: true,
        after: this.cb.getAfterSeq(),
        device: {
          tz: browserTimeZone(),
          // The language chosen here, which agents answer in when the person's words don't say.
          locale: locale(),
          app: 'weave-web-0.1.0',
          active: !document.hidden,
          front: this.cb.getFrontConversation(),
        },
      });
    };

    ws.onmessage = (ev) => {
      if (this.ws !== ws) return;
      this.lastActivity = Date.now();
      if (typeof ev.data === 'string') this.readText(ev.data);
      else if (ev.data instanceof ArrayBuffer) this.readBinary(new Uint8Array(ev.data));
    };

    ws.onclose = (ev) => {
      if (this.ws !== ws) return;
      this.closed(ev.code);
    };
  }

  private drop(ws: WebSocket, detail: string): void {
    if (this.ws !== ws) return;
    this.closed(4000, detail);
    ws.close(4000, 'stale');
  }

  private closed(code: number, detail?: string): void {
    this.ws = null;
    this.ready = false;
    const err = new WeaveError('interrupted', t('The connection was interrupted. Try again.'));
    this.rejectAll(this.commands, err);
    this.rejectAll(this.answers, err);
    if (this.stopped) return;
    if (code === 4001) {
      this.end();
      this.cb.onStatus('unauthorized', t('Your sign-in expired or was revoked. Please sign in again.'));
      return;
    }
    if (code === 4004) {
      this.end();
      this.cb.onStatus('moved', t('This server moved to a new address.'));
      this.cb.onMoved(null);
      return;
    }
    // Sends stay waiting: they go again, with the same client id, after `welcome`.
    this.cb.onStatus('disconnected', detail || t('Disconnected ({code}). Reconnecting...', { code }));
    this.scheduleReconnect();
  }

  private scheduleReconnect(): void {
    if (this.stopped || this.reconnectTimer !== null) return;
    const delay = this.reconnectDelay * (1 + Math.random() * 0.2);
    this.reconnectDelay = Math.min(LONGEST_DELAY_MS, this.reconnectDelay * 2);
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }

  /** Starts the connection again to fetch words a live reply is missing. */
  resync(): void {
    if (this.stopped || !this.ws || !this.ready) return;
    if (Date.now() - this.lastResync < RESYNC_GAP_MS) return;
    this.lastResync = Date.now();
    this.reconnectDelay = FIRST_DELAY_MS;
    const ws = this.ws;
    this.closed(4000, t('Catching up...'));
    ws.close(4000, 'gap');
  }

  private readText(data: string): void {
    let frame: WsFrame;
    try {
      frame = JSON.parse(data) as WsFrame;
    } catch (err) {
      console.error('Weave: a message from the server could not be read.', err);
      return;
    }
    if (!frame || typeof frame.t !== 'string') return;
    try {
      this.handleFrame(frame);
    } catch (err) {
      console.error(`Weave: a "${frame.t}" message could not be handled.`, err);
    }
  }

  private handleFrame(frame: WsFrame): void {
    if (frame.t === 'pong') return;
    if (frame.t === 'moved') {
      this.end();
      this.cb.onStatus('moved', t('This server moved to a new address.'));
      this.cb.onMoved(readMoved(frame));
      return;
    }
    if (frame.t === 'result' && typeof frame.id === 'string') {
      const p = this.take(this.commands, frame.id);
      if (frame.ok) p?.resolve(frame.value);
      else p?.reject(this.errorOf(frame.error));
      return;
    }
    if (frame.t === 'ack' && typeof frame.cid === 'string') {
      this.take(this.sends, frame.cid)?.resolve(frame);
      return;
    }
    if (frame.t === 'error') {
      // A server from before `ping` answers it with this. It is still an answer.
      if (frame.code === 'unknown_frame') {
        console.warn('Weave: the server does not know one of our messages.', frame.message);
        return;
      }
      if (typeof frame.ref === 'string') {
        const p = this.take(this.sends, frame.ref) || this.take(this.answers, frame.ref);
        if (p) {
          p.reject(this.errorOf(frame));
          return;
        }
      }
    }
    if (frame.t === 'welcome') {
      this.ready = true;
      this.reconnectDelay = FIRST_DELAY_MS;
      this.cb.onFrame(frame);
      this.cb.onStatus('connected');
      for (const p of this.sends.values()) this.sendRaw(p.frame);
      return;
    }
    if (frame.t === 'event' && frame.kind === 'approval.answered' && typeof frame.call === 'string') {
      this.take(this.answers, frame.call)?.resolve(undefined);
    }
    if (frame.t === 'event' && frame.kind === 'run.finished' && typeof frame.run === 'string') {
      this.take(this.answers, frame.run)?.resolve(undefined);
    }
    this.cb.onFrame(frame);
  }

  private take<W extends Waiting>(map: Map<string, W>, id: string): W | undefined {
    const p = map.get(id);
    if (p) {
      map.delete(id);
      window.clearTimeout(p.timer);
    }
    return p;
  }

  private errorOf(raw: unknown): WeaveError {
    const err = raw as { code?: string; message?: string } | undefined;
    return new WeaveError(err?.code || 'failed', err?.message || err?.code || t('The server refused this.'));
  }

  private readBinary(buf: Uint8Array): void {
    const nl = buf.indexOf(10);
    if (nl < 0) {
      console.error('Weave: a picture from the server had no header.');
      return;
    }
    try {
      const head = JSON.parse(new TextDecoder().decode(buf.subarray(0, nl))) as WsFrame;
      this.cb.onBinaryFrame(head, buf.slice(nl + 1));
    } catch (err) {
      console.error('Weave: a picture from the server could not be read.', err);
    }
  }

  sendRaw(frame: WsFrame): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify(frame));
    return true;
  }

  private offline(): WeaveError {
    return new WeaveError('offline', t('Not connected to the server. Try again once it is back.'));
  }

  /**
   * Sends a chat message and settles once the server stored or refused it. When
   * the connection drops first, it goes again with the same `cid`, which the
   * server counts once.
   */
  send(frame: WsFrame & { cid: string }): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      if (!this.ready || !this.sendRaw(frame)) {
        reject(this.offline());
        return;
      }
      const timer = window.setTimeout(() => {
        this.sends.delete(frame.cid);
        reject(new WeaveError('unconfirmed', t('The server did not confirm this message. Sending again is safe.')));
      }, SEND_TIMEOUT_MS);
      this.sends.set(frame.cid, { frame, timer, reject, resolve: () => resolve() });
    });
  }

  /** `approve` and `cancel` have no answer of their own when they work, only an `error` when they do not. */
  sendExpectingNoError(frame: WsFrame, ref: string): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      if (!this.ready || !this.sendRaw(frame)) {
        reject(this.offline());
        return;
      }
      this.take(this.answers, ref)?.resolve(undefined);
      const timer = window.setTimeout(() => {
        this.answers.delete(ref);
        resolve();
      }, ANSWER_WINDOW_MS);
      this.answers.set(ref, { timer, reject, resolve: () => resolve() });
    });
  }

  cmd<T = unknown>(name: string, args: Record<string, unknown> = {}, timeoutMs = 45_000): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const id = randomId('q');
      if (!this.ready || !this.sendRaw({ t: 'cmd', id, name, args })) {
        reject(this.offline());
        return;
      }
      const timer = window.setTimeout(() => {
        this.commands.delete(id);
        reject(new WeaveError('timeout', t('The server took too long to answer.')));
      }, timeoutMs);
      this.commands.set(id, { resolve: resolve as (v: unknown) => void, reject, timer });
    });
  }
}
