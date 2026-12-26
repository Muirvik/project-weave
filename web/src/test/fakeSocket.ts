type Frame = Record<string, unknown> & { t: string };

/** Stands in for the browser's WebSocket. A test plays the server by hand. */
export class FakeSocket {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;
  static all: FakeSocket[] = [];
  static get last(): FakeSocket {
    return FakeSocket.all[FakeSocket.all.length - 1];
  }

  binaryType = 'blob';
  readyState = 0;
  sent: Frame[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((ev: { data: unknown }) => void) | null = null;
  onclose: ((ev: { code: number }) => void) | null = null;

  constructor(public url: string) {
    FakeSocket.all.push(this);
  }
  send(data: string): void {
    this.sent.push(JSON.parse(data) as Frame);
  }
  close(): void {
    this.readyState = 3;
  }

  open(): void {
    this.readyState = 1;
    this.onopen?.();
  }
  say(frame: Frame): void {
    this.onmessage?.({ data: JSON.stringify(frame) });
  }
  hangUp(code: number): void {
    this.readyState = 3;
    this.onclose?.({ code });
  }
  welcome(extra: Record<string, unknown> = {}): void {
    this.open();
    this.say({ t: 'welcome', user: 'u_1', username: 'robin', owner: true, ...extra });
  }
  of(t: string): Frame[] {
    return this.sent.filter((f) => f.t === t);
  }
  /** Answers every command so far that has no answer yet. */
  answered = new Set<unknown>();
  answerAll(values: Record<string, unknown> = {}): void {
    for (const f of this.of('cmd')) {
      if (this.answered.has(f.id)) continue;
      this.answered.add(f.id);
      this.say({ t: 'result', id: f.id, ok: true, value: values[String(f.name)] ?? {} });
    }
  }
}
