import { normalizeBaseUrl, randomId } from './format';

export type WsConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'unauthorized';

export interface WsFrame {
  t: string;
  [key: string]: unknown;
}

interface PendingCmd {
  resolve: (value: unknown) => void;
  reject: (err: Error) => void;
  timer: number;
}

export interface WeaveSocketCallbacks {
  onStatus: (status: WsConnectionStatus, detail?: string) => void;
  onFrame: (frame: WsFrame) => void;
  onBinaryFrame: (head: WsFrame, bytes: Uint8Array) => void;
  getAfterSeq: () => number;
  getFrontConversation: () => string;
}

export class WeaveSocket {
  private ws: WebSocket | null = null;
  private baseUrl: string;
  private token: string;
  private cb: WeaveSocketCallbacks;
  private pending = new Map<string, PendingCmd>();
  private stopped = false;
  private reconnectDelay = 500;
  private reconnectTimer: number | null = null;
  private watchdogTimer: number | null = null;
  private lastActivity = 0;

  constructor(baseUrl: string, token: string, cb: WeaveSocketCallbacks) {
    this.baseUrl = normalizeBaseUrl(baseUrl);
    this.token = token;
    this.cb = cb;
  }

  private buildWsUrl(): string {
    if (this.baseUrl) {
      if (this.baseUrl.startsWith('https://')) {
        return `wss://${this.baseUrl.slice(8)}/ws`;
      }
      if (this.baseUrl.startsWith('http://')) {
        return `ws://${this.baseUrl.slice(7)}/ws`;
      }
    }
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws`;
  }

  start(): void {
    this.stopped = false;
    this.connect();
  }

  stop(): void {
    this.stopped = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.watchdogTimer !== null) {
      window.clearInterval(this.watchdogTimer);
      this.watchdogTimer = null;
    }
    if (this.ws) {
      this.ws.close(1000, 'client_stop');
      this.ws = null;
    }
    for (const [, p] of this.pending) {
      window.clearTimeout(p.timer);
      p.reject(new Error('Connection closed'));
    }
    this.pending.clear();
    this.cb.onStatus('disconnected');
  }

  private connect(): void {
    if (this.stopped) return;
    this.cb.onStatus('connecting');
    const url = this.buildWsUrl();
    const ws = new WebSocket(url);
    ws.binaryType = 'arraybuffer';
    this.ws = ws;

    ws.onopen = () => {
      this.lastActivity = Date.now();
      this.reconnectDelay = 500;
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
      const locale = navigator.language || 'en-US';
      this.sendRaw({
        t: 'hello',
        token: this.token,
        versions: [1, 2],
        after: this.cb.getAfterSeq(),
        device: {
          tz,
          locale,
          app: 'weave-web-0.1.0',
          active: !document.hidden,
          front: this.cb.getFrontConversation(),
        },
      });
    };

    ws.onmessage = (ev) => {
      this.lastActivity = Date.now();
      if (typeof ev.data === 'string') {
        try {
          const frame = JSON.parse(ev.data) as WsFrame;
          this.handleFrame(frame);
        } catch {
          // Ignore malformed JSON frames
        }
        return;
      }
      if (ev.data instanceof ArrayBuffer) {
        this.handleBinary(new Uint8Array(ev.data));
      }
    };

    ws.onerror = () => {
      // onclose follows
    };

    ws.onclose = (ev) => {
      if (this.ws === ws) this.ws = null;
      for (const [, p] of this.pending) {
        window.clearTimeout(p.timer);
        p.reject(new Error('Connection interrupted'));
      }
      this.pending.clear();

      if (this.stopped) return;
      if (ev.code === 4001) {
        this.cb.onStatus('unauthorized', 'Session token expired or revoked. Please sign in again.');
        return;
      }
      this.cb.onStatus('disconnected', `Disconnected (${ev.code}). Reconnecting...`);
      this.scheduleReconnect();
    };

    if (this.watchdogTimer === null) {
      this.watchdogTimer = window.setInterval(() => {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
          if (Date.now() - this.lastActivity > 75000) {
            this.ws.close(4000, 'stale');
          }
        }
      }, 15000);
    }
  }

  private scheduleReconnect(): void {
    if (this.stopped || this.reconnectTimer !== null) return;
    const jitter = Math.floor(Math.random() * this.reconnectDelay * 0.2);
    const delay = this.reconnectDelay + jitter;
    this.reconnectDelay = Math.min(30000, this.reconnectDelay * 2);
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }

  private handleFrame(frame: WsFrame): void {
    if (frame.t === 'welcome') {
      this.cb.onStatus('connected');
    }
    if (frame.t === 'result' && typeof frame.id === 'string') {
      const p = this.pending.get(frame.id);
      if (p) {
        this.pending.delete(frame.id);
        window.clearTimeout(p.timer);
        if (frame.ok) {
          p.resolve(frame.value);
        } else {
          const err = frame.error as { code?: string; message?: string } | undefined;
          p.reject(new Error(err?.message || err?.code || 'Command failed'));
        }
      }
    }
    this.cb.onFrame(frame);
  }

  private handleBinary(buf: Uint8Array): void {
    let nl = -1;
    for (let i = 0; i < buf.length; i++) {
      if (buf[i] === 10) {
        nl = i;
        break;
      }
    }
    if (nl < 0) return;
    try {
      const headText = new TextDecoder().decode(buf.slice(0, nl));
      const head = JSON.parse(headText) as WsFrame;
      const body = buf.slice(nl + 1);
      this.cb.onBinaryFrame(head, body);
    } catch {
      // Ignore malformed binary frames
    }
  }

  sendRaw(frame: WsFrame): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify(frame));
    return true;
  }

  cmd<T = unknown>(name: string, args: Record<string, unknown> = {}, timeoutMs = 45000): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
        reject(new Error('Not connected to server.'));
        return;
      }
      const id = randomId('q');
      const timer = window.setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`Command ${name} timed out.`));
      }, timeoutMs);
      this.pending.set(id, {
        resolve: resolve as (v: unknown) => void,
        reject,
        timer,
      });
      this.sendRaw({ t: 'cmd', id, name, args });
    });
  }
}
