import type {
  ActiveRun,
  ApprovalRequest,
  Conversation,
  Message,
  MessageBlock,
  ToolCallState,
} from '../types/protocol';
import { applyDeltaText } from '../lib/format';
import type { WsFrame } from '../lib/ws';
import { t } from '../i18n';

/**
 * Everything a chat shows, in one object, changed by one pure function. Runs,
 * messages and tool calls depend on each other, so they change together.
 */
export interface ChatState {
  messagesByConv: Record<string, Message[]>;
  /** Whether a chat has older messages on the server. Absent when not known yet. */
  moreByConv: Record<string, boolean>;
  runs: Record<string, ActiveRun>;
  tools: Record<string, ToolCallState>;
  approvals: Record<string, ApprovalRequest>;
  /** Live pieces of runs whose start has not reached us yet, until `synced` names them. */
  early: Record<string, WsFrame[]>;
}

export const EMPTY_CHAT: ChatState = {
  messagesByConv: {},
  moreByConv: {},
  runs: {},
  tools: {},
  approvals: {},
  early: {},
};

const EARLY_MOST = 400;

export interface ChatResult {
  state: ChatState;
  /** Words are missing from a live reply: connect again to get them. */
  gap: boolean;
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function byTime(a: Message, b: Message): number {
  return a.at - b.at;
}

function without<T>(map: Record<string, T>, key: string): Record<string, T> {
  if (!(key in map)) return map;
  const next = { ...map };
  delete next[key];
  return next;
}

export function putMessage(state: ChatState, conversation: string, message: Message): ChatState {
  const list = state.messagesByConv[conversation] || [];
  const at = list.findIndex((m) => m.id === message.id);
  const next = at >= 0 ? list.map((m, i) => (i === at ? message : m)) : [...list, message].sort(byTime);
  return { ...state, messagesByConv: { ...state.messagesByConv, [conversation]: next } };
}

/** Adds a page of history. A reply still being written keeps its live version. */
export function mergePage(state: ChatState, conversation: string, page: Message[], more: boolean): ChatState {
  const map = new Map<string, Message>();
  for (const m of state.messagesByConv[conversation] || []) map.set(m.id, m);
  for (const m of page) {
    if (map.get(m.id)?.status !== 'streaming' || m.status !== 'streaming') map.set(m.id, m);
  }
  return {
    ...state,
    messagesByConv: { ...state.messagesByConv, [conversation]: [...map.values()].sort(byTime) },
    moreByConv: { ...state.moreByConv, [conversation]: more },
  };
}

function withReply(state: ChatState, run: ActiveRun, at: number): ChatState {
  if (run.routine || run.quiet || run.worker || !run.message) return state;
  if (state.messagesByConv[run.conversation]?.some((m) => m.id === run.message)) return state;
  return putMessage(state, run.conversation, {
    id: run.message,
    conversation: run.conversation,
    role: 'agent',
    agent: run.agent,
    run: run.run,
    at,
    status: 'streaming',
    blocks: [],
  });
}

function changeBlock(
  state: ChatState,
  run: ActiveRun,
  index: number,
  change: (block: MessageBlock | undefined) => MessageBlock
): ChatState {
  const ready = withReply(state, run, Date.now());
  const message = ready.messagesByConv[run.conversation]?.find((m) => m.id === run.message);
  if (!message || message.status !== 'streaming') return ready;
  const blocks = [...message.blocks];
  while (blocks.length < index) blocks.push({ kind: 'text', text: '' });
  blocks[index] = change(blocks[index]);
  return putMessage(ready, run.conversation, { ...message, blocks });
}

function live(state: ChatState, frame: WsFrame): ChatResult {
  const run = state.runs[String(frame.run || '')];
  if (!run) {
    const id = String(frame.run || '');
    const waiting = state.early[id] || [];
    if (!id || waiting.length >= EARLY_MOST) return { state, gap: false };
    return { state: { ...state, early: { ...state.early, [id]: [...waiting, frame] } }, gap: false };
  }
  if (run.routine || run.quiet || run.worker) return { state, gap: false };
  const index = Number(frame.block ?? 0);
  if (!Number.isInteger(index) || index < 0 || index > 10_000) return { state, gap: false };

  if (frame.t === 'plan') {
    const entries = (frame.entries as MessageBlock['entries']) || [];
    return { state: changeBlock(state, run, index, () => ({ kind: 'plan', entries })), gap: false };
  }
  if (frame.t === 'card') {
    const card = frame.card as Record<string, unknown>;
    return { state: changeBlock(state, run, index, () => ({ kind: 'card', card })), gap: false };
  }
  if (frame.t === 'view') {
    const view = frame.view as MessageBlock['view'];
    if (!view) return { state, gap: false };
    return { state: changeBlock(state, run, index, () => ({ kind: 'view', view })), gap: false };
  }

  let gap = false;
  const kind = (text(frame.kind) as MessageBlock['kind']) || 'text';
  const next = changeBlock(state, run, index, (block) => {
    const have = block?.text || '';
    const grown = applyDeltaText(have, Number(frame.pos ?? 0), String(frame.text ?? ''));
    if (grown === null) gap = true;
    const parent = text(frame.parent) ?? block?.parent;
    return { ...block, kind, text: grown ?? have, ...(parent ? { parent } : {}) };
  });
  return { state: next, gap };
}

function startRun(state: ChatState, run: ActiveRun, at: number): ChatResult {
  let next = withReply({ ...state, runs: { ...state.runs, [run.run]: run } }, run, at);
  let gap = false;
  const waiting = next.early[run.run];
  if (waiting) {
    next = { ...next, early: without(next.early, run.run) };
    for (const frame of waiting) {
      const result = live(next, frame);
      next = result.state;
      gap = gap || result.gap;
    }
  }
  return { state: next, gap };
}

function readRun(raw: Record<string, unknown>): ActiveRun {
  return {
    run: String(raw.run || ''),
    conversation: String(raw.conversation || ''),
    agent: String(raw.agent || ''),
    message: String(raw.message || ''),
    answering: text(raw.answering),
    routine: text(raw.routine),
    quiet: Boolean(raw.quiet),
    worker: text(raw.worker),
  };
}

function event(state: ChatState, frame: WsFrame): ChatResult {
  const kind = String(frame.kind || '');
  const same = { state, gap: false };

  if (kind === 'message.created' || kind === 'message.updated') {
    const conversation = String(frame.conversation || '');
    const message = frame.message as Message | undefined;
    if (!conversation || !message?.id) return same;
    return { state: putMessage(state, conversation, message), gap: false };
  }

  if (kind === 'message.deleted') {
    const conversation = String(frame.conversation || '');
    const list = state.messagesByConv[conversation];
    if (!list) return same;
    const left = list.filter((m) => m.id !== frame.message);
    return { state: { ...state, messagesByConv: { ...state.messagesByConv, [conversation]: left } }, gap: false };
  }

  if (kind === 'conversation.deleted' || kind === 'conversation.cleared') {
    const id = String(frame.conversation || '');
    const runs = Object.fromEntries(Object.entries(state.runs).filter(([, run]) => run.conversation !== id));
    const tools = Object.fromEntries(Object.entries(state.tools).filter(([, call]) => state.runs[call.run]?.conversation !== id));
    const approvals = Object.fromEntries(Object.entries(state.approvals).filter(([, approval]) => state.runs[approval.run]?.conversation !== id));
    return {
      state: {
        ...state,
        messagesByConv: kind === 'conversation.cleared' ? { ...state.messagesByConv, [id]: [] } : without(state.messagesByConv, id),
        moreByConv: without(state.moreByConv, id),
        runs,
        tools,
        approvals,
      },
      gap: false,
    };
  }

  if (kind === 'run.started') {
    return startRun(state, readRun(frame), Number(frame.at || Date.now()));
  }

  if (kind === 'run.finished') {
    const id = String(frame.run || '');
    const run = state.runs[id];
    let next: ChatState = { ...state, runs: without(state.runs, id), early: without(state.early, id) };
    const open = Object.values(next.approvals).filter((a) => a.run === id && !a.answered);
    if (id && open.length > 0) {
      const approvals = { ...next.approvals };
      for (const a of open) delete approvals[a.call];
      next = { ...next, approvals };
    }
    // The finished reply came first, in `message.created`. This says why it ended.
    const reply = run && next.messagesByConv[run.conversation]?.find((m) => m.id === run.message);
    if (run && reply) {
      const status = (text(frame.status) as Message['status']) || 'done';
      const error = text(frame.error);
      // Still streaming at a good end: the server kept no reply, as when the
      // message went on in a thread of its own. What was shown goes too.
      if (reply.status === 'streaming' && status === 'done') {
        const list = next.messagesByConv[run.conversation].filter((m) => m.id !== reply.id);
        next = { ...next, messagesByConv: { ...next.messagesByConv, [run.conversation]: list } };
      } else {
        next = putMessage(next, run.conversation, { ...reply, status, ...(error ? { error } : {}) });
      }
    }
    return { state: next, gap: false };
  }

  if (kind === 'tool.started') {
    const call = String(frame.call || '');
    const id = String(frame.run || '');
    if (!call) return same;
    const next: ChatState = {
      ...state,
      tools: {
        ...state.tools,
        [call]: {
          call,
          run: id,
          tool: text(frame.tool) || 'other',
          title: text(frame.title) || '',
          name: text(frame.name) || '',
          doing: text(frame.doing) || text(frame.title) || t('Running tool'),
          did: text(frame.did) || text(frame.title) || t('Tool finished'),
          icon: text(frame.icon) || 'tool',
          input: frame.input,
          status: 'running',
        },
      },
    };
    const run = state.runs[id];
    if (typeof frame.block !== 'number' || frame.block < 0 || !run) return { state: next, gap: false };
    const parent = text(frame.parent);
    return {
      state: changeBlock(next, run, frame.block, () => ({ kind: 'tool', call, ...(parent ? { parent } : {}) })),
      gap: false,
    };
  }

  if (kind === 'tool.updated' || kind === 'tool.finished') {
    const call = String(frame.call || '');
    if (!call) return same;
    const old = state.tools[call];
    // A start from before our history: what it ended as is still worth keeping.
    if (!old && kind === 'tool.updated') return same;
    const base: ToolCallState = old || { call, run: String(frame.run || ''), status: 'done' };
    return {
      state: {
        ...state,
        tools: {
          ...state.tools,
          [call]: {
            ...base,
            status: kind === 'tool.finished' ? (text(frame.status) as ToolCallState['status']) || 'done' : base.status,
            title: text(frame.title) ?? base.title,
            doing: text(frame.doing) ?? base.doing,
            did: text(frame.did) ?? base.did,
            output: frame.output !== undefined ? frame.output : base.output,
          },
        },
      },
      gap: false,
    };
  }

  if (kind === 'approval.needed') {
    const request: ApprovalRequest = {
      run: String(frame.run || ''),
      call: String(frame.call || ''),
      tool: text(frame.tool),
      title: text(frame.title) || t('Approval required'),
      detail: frame.detail,
      can_always: Boolean(frame.can_always),
      risky: Boolean(frame.risky),
      yes: text(frame.yes),
      no: text(frame.no),
      secret: frame.secret as ApprovalRequest['secret'],
      device: text(frame.device),
      request: text(frame.request),
    };
    return { state: { ...state, approvals: { ...state.approvals, [request.call]: request } }, gap: false };
  }

  if (kind === 'approval.answered') {
    return { state: answerApproval(state, String(frame.call || ''), Boolean(frame.allow)), gap: false };
  }

  if (kind === 'view.changed') {
    const messageId = String(frame.message || '');
    const viewId = String(frame.view || '');
    if (!messageId || !viewId) return same;
    for (const [convId, list] of Object.entries(state.messagesByConv)) {
      const msg = list.find((m) => m.id === messageId);
      if (!msg) continue;
      let changed = false;
      const blocks = msg.blocks.map((block) => {
        if (block.kind !== 'view' || !block.view || block.view.id !== viewId) return block;
        changed = true;
        const next = { ...block.view } as Record<string, unknown>;
        for (const key of ['rev', 'v', 'tree', 'state', 'data', 'stopped', 'asks', 'data_errors', 'reminders', 'sounds', 'seqs', 'live', 'picture', 'picture_dark', 'answered']) {
          if (frame[key] !== undefined) next[key] = frame[key];
        }
        return { ...block, view: next as unknown as MessageBlock['view'] };
      });
      if (changed) return { state: putMessage(state, convId, { ...msg, blocks }), gap: false };
    }
    return same;
  }

  if (kind === 'app.changed') {
    const appId = String(frame.app || '');
    if (!appId) return same;
    let nextState = state;
    for (const [convId, list] of Object.entries(state.messagesByConv)) {
      for (const msg of list) {
        let changed = false;
        const blocks = msg.blocks.map((block) => {
          if (block.kind !== 'view' || !block.view || block.view.app?.id !== appId) return block;
          changed = true;
          if (frame.view && typeof frame.view === 'object') {
            return { ...block, view: { ...(frame.view as Record<string, unknown>), id: block.view.id } as unknown as MessageBlock['view'] };
          }
          const next = { ...block.view } as Record<string, unknown>;
          for (const key of ['rev', 'v', 'tree', 'state', 'data', 'stopped', 'asks', 'data_errors', 'reminders', 'sounds', 'seqs']) {
            if (frame[key] !== undefined) next[key] = frame[key];
          }
          return { ...block, view: next as unknown as MessageBlock['view'] };
        });
        if (changed) nextState = putMessage(nextState, convId, { ...msg, blocks });
      }
    }
    return { state: nextState, gap: false };
  }

  if (kind === 'app.removed') {
    const appId = String(frame.app || '');
    if (!appId) return same;
    let nextState = state;
    for (const [convId, list] of Object.entries(state.messagesByConv)) {
      for (const msg of list) {
        let changed = false;
        const blocks = msg.blocks.map((block) => {
          if (block.kind === 'view' && block.view?.app?.id === appId) {
            changed = true;
            const copy = { ...block.view };
            delete copy.app;
            return { ...block, view: copy };
          }
          if (block.kind === 'app' && block.app?.id === appId) {
            changed = true;
            return { ...block, app: { ...block.app, gone: true } };
          }
          return block;
        });
        if (changed) nextState = putMessage(nextState, convId, { ...msg, blocks });
      }
    }
    return { state: nextState, gap: false };
  }

  return same;
}

export function answerApproval(state: ChatState, call: string, allowed: boolean): ChatState {
  const old = state.approvals[call];
  if (!old) return state;
  return { ...state, approvals: { ...state.approvals, [call]: { ...old, answered: true, allowed } } };
}

export function snapshotChat(messages: Message[], conversations: Conversation[], partial: string[]): ChatState {
  const messagesByConv: Record<string, Message[]> = {};
  for (const m of messages) (messagesByConv[m.conversation] ||= []).push(m);
  for (const list of Object.values(messagesByConv)) list.sort(byTime);
  const moreByConv: Record<string, boolean> = {};
  const cut = new Set(partial);
  for (const c of conversations) moreByConv[c.id] = cut.has(c.id);
  return { ...EMPTY_CHAT, messagesByConv, moreByConv };
}

export function applyChatFrame(state: ChatState, frame: WsFrame): ChatResult {
  if (frame.t === 'delta' || frame.t === 'plan' || frame.t === 'card' || frame.t === 'view') return live(state, frame);
  if (frame.t === 'live') {
    const messageId = String(frame.message || '');
    const viewId = String(frame.view || '');
    if (!messageId || !viewId) return { state, gap: false };
    for (const [convId, list] of Object.entries(state.messagesByConv)) {
      const msg = list.find((m) => m.id === messageId);
      if (!msg) continue;
      let changed = false;
      const blocks = msg.blocks.map((block) => {
        if (block.kind !== 'view' || !block.view || block.view.id !== viewId || !block.view.live) return block;
        changed = true;
        return { ...block, view: { ...block.view, live: { ...block.view.live, updating: Boolean(frame.updating) } } };
      });
      if (changed) return { state: putMessage(state, convId, { ...msg, blocks }), gap: false };
    }
    return { state, gap: false };
  }
  if (frame.t === 'event') return event(state, frame);
  if (frame.t === 'synced') {
    let next: ChatState = { ...state, runs: {} };
    let gap = false;
    for (const raw of (frame.runs as Record<string, unknown>[]) || []) {
      const result = startRun(next, readRun(raw), Date.now());
      next = result.state;
      gap = gap || result.gap;
    }
    return { state: { ...next, early: {} }, gap };
  }
  return { state, gap: false };
}
