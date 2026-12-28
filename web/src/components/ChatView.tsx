import { Tabs } from './ui';
import { RoutineCard } from './RoutineCard';
import { question, questions } from '../lib/waiting';
import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  CornerDownRight,
  GitBranch,
  Menu,
  Monitor,
  Paperclip,
  Pin,
  Plus,
  Reply,
  RotateCcw,
  ShieldAlert,
  Smile,
  SmilePlus,
  Square,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import { emojiAsWords, findEmoji, shortcodeAt, smileyAt, toned, useBuiltinEmoji, useCustomEmoji, usedEmoji, type FoundEmoji } from '../lib/emoji';
import { chatPrefs } from '../lib/prefs';
import { copyText } from '../lib/clipboard';
import { mainOf, newestReply } from '../lib/chats';
import { getDraft, patchDraft, useDraft } from '../lib/drafts';
import { filesInWords, plainWords, putTokens } from '../lib/inlineFiles';
import { errorText, formatMoment, formatTime, shownTaskSteps, threadColorCss, threadName, threadTitle } from '../lib/format';
import { safeHttpUrl } from '../lib/url';
import { useWeave } from '../state/store';
import type { Agent, ApprovalRequest, Conversation, Message, MessageBlock } from '../types/protocol';
import { BrowserPanel } from './BrowserPanel';
import { chatCard, ComputerCard } from './ChatCards';
import { AgentDetails, GroupDetails } from './DetailsPanel';
import { EmojiPicker } from './EmojiPicker';
import { OwnEmoji } from './OwnEmoji';
import { DictateButton } from './DictateButton';
import { FileBlock } from './FileBlock';
import { WordFiles } from './InlineFile';
import { ComposerText } from './ComposerText';
import { LearnedStrip } from './ProposalsPanel';
import { ReadReply } from './AgentSpeech';
import { VoiceLiveView } from './VoiceLiveView';
import { WeftViewBlock } from './WeftViewBlock';
import { AppWindow, AudioWaveform } from 'lucide-react';
import { Markdown } from './Markdown';
import { SelectionToolbar, type MessageSelection, type SelectionAction } from './SelectionToolbar';
import { agentThreadState } from './ThreadLine';
import { AgentAvatar, GroupAvatar } from './AgentAvatar';
import { RoomIcon } from './GroupChatModal';
import { groupMessageBlocks, WorkGroup } from './WorkGroup';
import { HoldButton, useConfirm } from './ui';
import { msg, serverText, t } from '../i18n';
import { word } from '../i18n/words';

/** How a turn ended when it did not end well. */
const ENDED: Record<string, { label: string; badge: string }> = {
  failed: { label: msg('Failed'), badge: 'badge-bad' },
  cancelled: { label: msg('Stopped'), badge: '' },
  limit: { label: msg('Limit reached'), badge: 'badge-warn' },
};

/** The person's message that a failed answer belongs to, so it can be sent again. */
export function askedBefore(messages: Message[], failed: Message): Message | null {
  if (failed.routine) return null;
  for (let i = messages.findIndex((m) => m.id === failed.id) - 1; i >= 0; i -= 1) {
    const m = messages[i];
    if (m.role === 'person' && !m.answer) return m.deleted ? null : m;
  }
  return null;
}

/** The approvals that belong to this chat. One whose chat is not known shows everywhere, never nowhere. */
export function approvalsFor(
  approvals: Record<string, ApprovalRequest>,
  runs: Record<string, { conversation: string }>,
  conversation: string | undefined
): ApprovalRequest[] {
  return Object.values(approvals).filter((a) => {
    if (a.answered) return false;
    const run = runs[a.run];
    return !run || run.conversation === conversation;
  });
}

/** Finds an active `@query` right before the caret for group chat mentions. */
export function mentionAt(text: string, caret: number): { start: number; query: string } | null {
  const before = text.slice(0, caret);
  const match = /(?:^|\s)@([^\s@]{0,40})$/.exec(before);
  if (!match) return null;
  return { start: caret - match[1].length - 1, query: match[1] };
}

const REACTIONS = ['👍', '❤️', '😂', '🎉', '👀', '👎'];

/** The message above this one, leaving out what is not drawn. */
function previousShown(messages: Message[], index: number): Message | undefined {
  for (let i = index - 1; i >= 0; i -= 1) {
    if (!messages[i].answer) return messages[i];
  }
  return undefined;
}

/** A new day, or half an hour of silence, gets the time written above it. */
export function newMoment(before: number, now: number): boolean {
  return now - before > 30 * 60_000 || new Date(before).toDateString() !== new Date(now).toDateString();
}

interface ChatViewProps {
  onOpenMenu: () => void;
  onEditAgent: (agent: Agent) => void;
  onEditRoom: (conversation: Conversation) => void;
  onCreateAgent: () => void;
}

/** Your own message, with its files inside the words, and any other file below them. */
const PersonWords: React.FC<{ blocks: MessageBlock[]; render: (block: MessageBlock, idx: number) => React.ReactNode }> = ({ blocks, render }) => {
  const files = useMemo(() => filesInWords(blocks), [blocks]);
  const inside = new Set(files.values());
  return <WordFiles.Provider value={files}>{blocks.map((b, idx) => (inside.has(b) ? null : render(b, idx)))}</WordFiles.Provider>;
};

const CopyMessageButton: React.FC<{ blocks: MessageBlock[] }> = ({ blocks }) => {
  const [copied, setCopied] = useState(false);
  const text = blocks
    .filter((b) => b.kind === 'text' && b.text)
    .map((b) => emojiAsWords(plainWords(b.text || '')))
    .join('\n\n')
    .trim();
  if (!text) return null;

  const onCopy = async () => {
    if (await copyText(text)) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    }
  };

  return (
    <button
      type="button"
      className="btn-icon"
      style={{ width: 26, height: 26 }}
      onClick={onCopy}
      aria-label={copied ? t('Copied') : t('Copy')}
      title={copied ? t('Copied') : t('Copy')}
    >
      {copied ? <Check size={13} /> : <Copy size={13} />}
    </button>
  );
};

const ThoughtBlock: React.FC<{ text: string; start?: boolean }> = ({ text, start = false }) => {
  const [open, setOpen] = useState(start);
  return (
    <div className="thought-box">
      <button type="button" className="thought-toggle" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className="thought-toggle-left">
          {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          <span>{t('Reasoning')}</span>
        </span>
        <span className="field-hint">{open ? t('Hide') : t('Show')}</span>
      </button>
      {open && <div className="thought-content">{text}</div>}
    </div>
  );
};

const ToolBlock: React.FC<{ callId: string }> = ({ callId }) => {
  const { tools } = useWeave();
  const [open, setOpen] = useState(false);
  const tc = tools[callId];
  const label = tc
    ? tc.status === 'running'
      ? serverText(tc.doing || tc.title) || tc.name || t('Running tool')
      : serverText(tc.did || tc.title) || tc.name || t('Tool finished')
    : t('Tool call');

  const statusBadge = !tc
    ? ''
    : tc.status === 'running'
      ? 'badge-warn'
      : tc.status === 'failed' || tc.status === 'denied'
        ? 'badge-bad'
        : tc.status === 'cancelled'
          ? ''
          : 'badge-ok';

  return (
    <div className="tool-box">
      <button type="button" className="tool-toggle" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className="tool-toggle-left">
          <Terminal size={13} style={{ flexShrink: 0 }} />
          <span className="tool-title-text">{label}</span>
        </span>
        <span className={`badge ${statusBadge}`}>{word(tc?.status) || t('Details not loaded')}</span>
      </button>
      {open && !tc && (
        <div className="tool-detail field-hint">
          {t('The server did not send the input, output or result of this call.')}
        </div>
      )}
      {open && tc && (
        <div className="tool-detail">
          {tc.input !== undefined && (
            <>
              <div className="field-hint" style={{ marginBottom: 4 }}>
                {t('Input')}
              </div>
              <pre>{typeof tc.input === 'string' ? tc.input : JSON.stringify(tc.input, null, 2)}</pre>
            </>
          )}
          {tc.output !== undefined && (
            <>
              <div className="field-hint" style={{ margin: '8px 0 4px' }}>
                {t('Output')}
              </div>
              <pre>{typeof tc.output === 'string' ? tc.output : JSON.stringify(tc.output, null, 2)}</pre>
            </>
          )}
        </div>
      )}
    </div>
  );
};

const ApprovalCard: React.FC<{ req: ApprovalRequest }> = ({ req }) => {
  const { approveCall } = useWeave();
  const [busy, setBusy] = useState(false);
  const answer = async (allow: boolean, opts?: { always?: boolean; once?: boolean; every?: boolean }) => {
    setBusy(true);
    await approveCall(req.call, allow, opts);
    setBusy(false);
  };
  if (req.answered) {
    return (
      <div className="action-card">
        <div className="action-card-head">
          <span className="action-card-title">{serverText(req.title)}</span>
          <span className={`badge ${req.allowed ? 'badge-ok' : 'badge-bad'}`}>
            {req.allowed ? t('Allowed') : t('Denied')}
          </span>
        </div>
      </div>
    );
  }

  const detailStr =
    req.secret?.call ||
    (typeof req.detail === 'string'
      ? req.detail
      : req.detail
        ? JSON.stringify(req.detail, null, 2)
        : '');

  const yes = req.secret ? t('Allow for this agent') : serverText(req.yes) || t('Allow');

  return (
    <div className="action-card">
      <div className="action-card-head">
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          <ShieldAlert size={16} style={{ color: req.risky ? 'var(--bad)' : 'var(--warn)' }} />
          <span className="action-card-title">{serverText(req.title)}</span>
        </span>
        {req.risky && <span className="badge badge-bad">{t('Risky')}</span>}
      </div>
      {detailStr && <pre className="action-card-code">{detailStr}</pre>}
      {req.device && (
        <p className="action-card-note">
          {t('Approve on that device. This call runs on one of your own devices, so only that device can say yes. You can still deny it here.')}
        </p>
      )}
      <div className="action-card-footer">
        {req.device ? null : req.risky ? (
          <HoldButton label={yes} disabled={busy} onHeld={() => answer(true)} />
        ) : (
          <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => answer(true)}>
            {yes}
          </button>
        )}
        {req.secret && !req.device && (
          <>
            {!req.risky && (
              <button type="button" className="btn btn-sm" disabled={busy} onClick={() => answer(true, { once: true })}>
                {t('Allow once')}
              </button>
            )}
            {!req.risky && (
              <button type="button" className="btn btn-sm" disabled={busy} onClick={() => answer(true, { every: true })}>
                {t('Allow every agent')}
              </button>
            )}
          </>
        )}
        {!req.secret && !req.device && req.can_always && !req.risky && (
          <button
            type="button"
            className="btn btn-sm"
            disabled={busy}
            onClick={() => answer(true, { always: true })}
          >
            {t('Always allow')}
          </button>
        )}
        <button type="button" className="btn btn-sm" disabled={busy} onClick={() => answer(false)}>
          {serverText(req.no) || t('Deny')}
        </button>
      </div>
    </div>
  );
};

/** Whether the person has said nothing since this message. */
function unanswered(messages: Message[] = [], id: string): boolean {
  const at = messages.findIndex((m) => m.id === id);
  return at >= 0 && !messages.slice(at + 1).some((m) => m.role === 'person' && !m.deleted);
}

const InteractiveCardBlock: React.FC<{
  msg: Message;
  card: Record<string, unknown>;
}> = ({ msg, card }) => {
  const { cmd, act, sendMessage, pushToast, messagesByConv } = useWeave();
  const live = questions(messagesByConv[msg.conversation]).includes(card);
  const fieldId = useId();
  const type = String(card.type || '');
  const title = serverText(String(card.title || '')) || t('Action');
  const state = String(card.state || '');
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const Known = chatCard(type);
  if (Known) return <Known msg={msg} card={card} live={type === 'form' ? live : unanswered(messagesByConv[msg.conversation], msg.id)} />;
  if (type === 'routine') return <RoutineCard id={String(card.routine)} title={title} fresh={state === 'new'} />;
  if (type === 'choices') {
    const options = Array.isArray(card.options) ? (card.options as string[]) : [];
    const chosen = typeof card.chosen === 'string' ? card.chosen : '';
    return (
      <div className="action-card">
        <div className="action-card-title">{title}</div>
        {chosen ? (
          <span className="badge badge-ok">{t('Answered: {chosen}', { chosen })}</span>
        ) : (
          <div className="question-options" onKeyDown={e => {
            if (e.altKey || e.ctrlKey || e.metaKey || e.repeat || !/^[a-f]$/i.test(e.key)) return;
            e.preventDefault();
            e.currentTarget.querySelectorAll('button')[e.key.toUpperCase().charCodeAt(0) - 65]?.click();
          }}>
            {options.map((opt, index) => (
              <button
                key={opt}
                type="button"
                className="btn"
                aria-keyshortcuts={String.fromCharCode(65 + index)}
                disabled={busy || !live}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await sendMessage(msg.conversation, opt, {
                      answer: { message: msg.id, card: String(card.id || '') },
                    });
                  } catch (err) {
                    pushToast(t('Your answer did not arrive'), errorText(err), 'bad');
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <kbd>{String.fromCharCode(65 + index)}</kbd>{opt}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (type === 'secret_ask' || type === 'secret_new') {
    const fields =
      type === 'secret_ask' && Array.isArray(card.fields)
        ? (card.fields as { label?: string; kind?: string; masked?: boolean; save?: string }[])
        : [
            {
              label: String(card.name || t('Secret value')),
              kind: String(card.kind || 'key'),
              masked: true,
              save: String(card.name || ''),
            },
          ];

    if (state && state !== 'asking') {
      return (
        <div className="action-card">
          <div className="action-card-head">
            <span className="action-card-title">{title}</span>
            <span className="badge">{word(state)}</span>
          </div>
        </div>
      );
    }

    const submitSecret = async (e: React.FormEvent) => {
      e.preventDefault();
      setBusy(true);
      try {
        if (type === 'secret_ask') {
          await cmd('browser.secret', {
            agent: String(card.agent || msg.agent || ''),
            fields: fields.map((f, idx) => ({
              value: values[`f_${idx}`] || '',
              save: f.save || undefined,
            })),
          });
        } else {
          await cmd('secret.answer', {
            call: String(card.call || ''),
            name: String(card.name || ''),
            kind: String(card.kind || 'key'),
            value: values.f_0 || '',
          });
        }
        pushToast(t('Secret sent'), t('It went to the server, not into the chat.'), 'ok');
      } catch (err) {
        pushToast(t('Could not send the secret'), t('{reason} Enter it again.', { reason: errorText(err) }), 'bad');
      } finally {
        setValues({});
        setBusy(false);
      }
    };

    return (
      <form className="action-card" onSubmit={submitSecret} autoComplete="off">
        <div className="action-card-title">{title}</div>
        <span className="field-hint">
          {t('Values go directly to the sealed vault or browser field and never enter the chat or model.')}
        </span>
        {fields.map((f, idx) => (
          <div className="field" key={idx}>
            <label className="field-label" htmlFor={`${fieldId}-${idx}`}>
              {serverText(f.label) || t('Field {idx}', { idx: idx + 1 })}
            </label>
            <input
              id={`${fieldId}-${idx}`}
              autoComplete={f.masked === false ? 'off' : 'new-password'}
              type={f.masked === false ? 'text' : 'password'}
              className="input"
              required
              value={values[`f_${idx}`] || ''}
              onChange={(e) => setValues((prev) => ({ ...prev, [`f_${idx}`]: e.target.value }))}
            />
          </div>
        ))}
        <div className="action-card-footer">
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
            {type === 'secret_ask' ? t('Fill securely') : t('Save to vault')}
          </button>
          <button
            type="button"
            className="btn btn-sm"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setValues({});
              if (type === 'secret_ask') {
                await act(
                  'browser.secret',
                  { agent: String(card.agent || msg.agent || ''), fields: [] },
                  t('Your answer did not arrive')
                );
              } else {
                await act(
                  'secret.answer',
                  { call: String(card.call || ''), answer: 'not_now' },
                  t('Your answer did not arrive')
                );
              }
              setBusy(false);
            }}
          >
            {t('Not now')}
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="action-card">
      <div className="action-card-head">
        <span className="action-card-title">{title}</span>
        {state && <span className="badge">{word(state)}</span>}
      </div>
      {typeof card.why === 'string' && <p style={{ margin: 0, fontSize: 'var(--text-sm)' }}>{serverText(card.why)}</p>}
    </div>
  );
};

export const ChatView: React.FC<ChatViewProps> = ({ onOpenMenu, onEditAgent, onEditRoom, onCreateAgent }) => {
  const {
    demoMode,
    wsStatus,
    loaded,
    agents,
    conversations,
    activeConversationId,
    setActiveConversationId,
    messagesByConv,
    moreByConv,
    runs,
    tools,
    approvals,
    browserStates,
    openApp,
    sendMessage,
    sendDraft,
    uploadToDraft,
    cancelRun,
    loadConversationMessages,
    cmd,
    act,
    pushToast,
    defaults,
    teachFor,
    teach,
  } = useWeave();

  const draft = useDraft(activeConversationId);
  // What is open beside the chat: the agent's details, its computer, or nothing.
  const [side, setSide] = useState<'' | 'details' | 'computer'>('');
  type Info = 'details' | 'advanced' | 'computer';
  const [info, setInfo] = useState<Info>(() => {
    const saved = localStorage.getItem('weave.info');
    return saved === 'advanced' || saved === 'computer' ? saved : 'details';
  });
  const switchTab = (next: Info) => {
    localStorage.setItem('weave.info', next);
    setInfo(next);
    setSide(next === 'computer' ? 'computer' : 'details');
    setTeachStart(false);
    requestAnimationFrame(() => document.getElementById('agent-info-tab-' + next)?.focus());
  };
  const tabs = <Tabs<Info> name="agent-info" className="tabs-bar info-tabs" label={t('Agent settings')}
    value={side === 'computer' ? 'computer' : info === 'advanced' ? 'advanced' : 'details'}
    onChange={switchTab} tabs={[
      { id: 'details', label: t('Details') }, { id: 'computer', label: t('Computer') },
      { id: 'advanced', label: t('Advanced') },
    ]} />;
  const [teachStart, setTeachStart] = useState(false);
  const [voiceLive, setVoiceLive] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [opening, setOpening] = useState(false);
  const [openError, setOpenError] = useState('');
  const [retrying, setRetrying] = useState('');
  const [reacting, setReacting] = useState('');
  const prefs = chatPrefs.use();
  /** The `:name` being typed, and whether the list with all emoji is open. */
  const [emojiAsk, setEmojiAsk] = useState<{ start: number; query: string } | null>(null);
  const [emojiIdx, setEmojiIdx] = useState(0);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const closeEmoji = useCallback(() => setEmojiOpen(false), []);
  const { list: builtinEmoji } = useBuiltinEmoji(Boolean(emojiAsk));
  const ownEmoji = useCustomEmoji();
  const emojiMatches = useMemo(
    () => (emojiAsk ? findEmoji(emojiAsk.query, ownEmoji, builtinEmoji, 8) : []),
    [builtinEmoji, emojiAsk, ownEmoji]
  );
  const [mention, setMention] = useState<{ start: number; query: string } | null>(null);
  const [mentionIdx, setMentionIdx] = useState(0);
  const [dropping, setDropping] = useState(false);
  const [messageSelection, setMessageSelection] = useState<MessageSelection | null>(null);
  const { confirm, node: confirmNode } = useConfirm();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const atBottom = useRef(true);
  const shownConv = useRef<string | null>(null);
  /** Where the reader was before older messages came in above. */
  const keepPlace = useRef<{ conv: string; first?: string; height: number; top: number } | null>(null);

  const activeConv = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) || null,
    [conversations, activeConversationId]
  );

  useEffect(() => {
    if (side === 'computer' && activeConv?.room && !activeConv.room.room_browser) setSide('');
  }, [activeConv, side]);
  const activeAgent = useMemo(
    () => (activeConv && !activeConv.room ? agents.find((a) => a.id === activeConv.agent) || null : null),
    [agents, activeConv]
  );

  const browserId = activeConv?.room?.room_browser ? activeConv.id : activeAgent?.id;
  const browserAsked = browserId ? browserStates[browserId]?.asked || '' : '';
  // Opened from the card in the chat, so handing back also comes back to the chat.
  const helping = useRef('');
  useEffect(() => {
    if (side !== 'computer') helping.current = '';
    else if (helping.current && helping.current === browserId && !browserAsked) setSide('');
  }, [side, browserId, browserAsked]);

  const roomMembers = useMemo(() => {
    if (!activeConv?.room) return [];
    const ids = new Set(activeConv.room.members);
    return agents.filter((a) => ids.has(a.id));
  }, [activeConv, agents]);

  const mentionMatches = useMemo(() => {
    if (!mention || !roomMembers.length) return [];
    const q = mention.query.toLowerCase();
    return roomMembers.filter((a) => a.name.toLowerCase().includes(q));
  }, [mention, roomMembers]);

  const messages = useMemo(
    () => (activeConv ? messagesByConv[activeConv.id] || [] : []),
    [messagesByConv, activeConv]
  );

  const activeRun = useMemo(() => {
    if (!activeConv) return null;
    return (
      Object.values(runs).find(
        (r) => r.conversation === activeConv.id && !r.routine && !r.quiet
      ) || null
    );
  }, [runs, activeConv]);

  const activeApprovals = useMemo(
    () => approvalsFor(approvals, runs, activeConv?.id),
    [approvals, runs, activeConv]
  );

  // What the reader has in front of them counts as read, on every device.
  const newest = activeConv ? newestReply(messages)?.at || 0 : 0;
  const readId = activeConv?.id || '';
  const readAt = activeConv?.read || 0;
  useEffect(() => {
    if (!readId || newest <= readAt) return;
    const look = () => {
      if (document.visibilityState !== 'visible' || !document.hasFocus()) return;
      cmd('conversation.read', { conversation: readId, at: newest }).catch(() => undefined);
    };
    look();
    window.addEventListener('focus', look);
    return () => window.removeEventListener('focus', look);
  }, [readId, readAt, newest, cmd]);

  useEffect(() => {
    setMention(null);
    setMentionIdx(0);
    setEmojiAsk(null);
    setEmojiOpen(false);
    setMessageSelection(null);
  }, [activeConversationId]);

  useEffect(() => {
    let pointerHeld = false;
    const clear = () => setMessageSelection(null);
    const update = () => {
      // Wait for the end of a drag, so the toolbar never gets in its way.
      if (pointerHeld) return;
      const active = document.activeElement as HTMLElement | null;
      if (active?.closest('.selection-toolbar')) return;
      const selection = window.getSelection();
      if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
        clear();
        return;
      }
      const text = selection.toString().trim();
      const articleFor = (node: Node | null) => {
        const element = node instanceof Element ? node : node?.parentElement;
        return element?.closest<HTMLElement>('[data-message-id]') || null;
      };
      const anchor = articleFor(selection.anchorNode);
      const focus = articleFor(selection.focusNode);
      if (!text || !anchor || !focus || anchor !== focus) {
        clear();
        return;
      }
      const rect = selection.getRangeAt(0).getBoundingClientRect();
      setMessageSelection({
        messageId: anchor.dataset.messageId || '',
        text,
        left: rect.left,
        right: rect.right,
        top: rect.top,
        bottom: rect.bottom,
      });
    };
    const outside = (event: PointerEvent) => {
      const target = event.target as HTMLElement;
      if (target.closest('.selection-toolbar')) return;
      pointerHeld = true;
      clear();
    };
    const released = () => {
      if (!pointerHeld) return;
      pointerHeld = false;
      // A click that drops the selection does so just after this event.
      window.setTimeout(update, 0);
    };
    const keyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        clear();
        window.getSelection()?.removeAllRanges();
      }
    };
    document.addEventListener('selectionchange', update);
    document.addEventListener('pointerdown', outside);
    document.addEventListener('pointerup', released);
    document.addEventListener('pointercancel', released);
    window.addEventListener('keydown', keyDown);
    scrollRef.current?.addEventListener('scroll', clear);
    return () => {
      document.removeEventListener('selectionchange', update);
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('pointerup', released);
      document.removeEventListener('pointercancel', released);
      window.removeEventListener('keydown', keyDown);
      scrollRef.current?.removeEventListener('scroll', clear);
    };
  }, [activeConversationId]);

  // Follow new text only while the reader is at the bottom. Older messages never move what they read.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (shownConv.current !== activeConversationId) {
      shownConv.current = activeConversationId;
      atBottom.current = true;
      keepPlace.current = null;
    }
    const keep = keepPlace.current;
    if (keep && keep.conv === activeConversationId) {
      if (keep.first !== messages[0]?.id) {
        el.scrollTop = keep.top + (el.scrollHeight - keep.height);
        keepPlace.current = null;
        return;
      }
    }
    if (atBottom.current) el.scrollTop = el.scrollHeight;
  }, [activeConversationId, messages, activeApprovals, browserAsked]);

  const openId = activeConv?.partial && messages.length === 0 ? activeConv.id : '';
  const ready = demoMode || wsStatus === 'connected';
  const openChat = useCallback(async () => {
    if (!openId || !ready) return;
    setOpening(true);
    setOpenError('');
    try {
      await loadConversationMessages(openId);
    } catch (err) {
      setOpenError(errorText(err));
    } finally {
      setOpening(false);
    }
  }, [openId, ready, loadConversationMessages]);
  useEffect(() => {
    setOpenError('');
    void openChat();
  }, [openChat]);

  const loadOlder = async () => {
    const el = scrollRef.current;
    if (!activeConv || !el) return;
    setLoadingOlder(true);
    keepPlace.current = { conv: activeConv.id, first: messages[0]?.id, height: el.scrollHeight, top: el.scrollTop };
    try {
      await loadConversationMessages(activeConv.id, messages[0]?.id);
    } catch (err) {
      keepPlace.current = null;
      pushToast(t('Could not load earlier messages'), errorText(err), 'bad');
    } finally {
      setLoadingOlder(false);
    }
  };

  const handleSend = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!activeConv) return;
    setMention(null);
    setEmojiAsk(null);
    setEmojiOpen(false);
    atBottom.current = true;
    void sendDraft(activeConv.id);
  };

  /** Puts files in the words, where the caret is, and leaves it after them. */
  const addFiles = (files: File[]) => {
    if (!activeConv || !files.length) return;
    const box = textareaRef.current;
    const text = getDraft(activeConv.id).text;
    const at = box?.selectionStart ?? text.length;
    void uploadToDraft(activeConv.id, files, at);
    const now = getDraft(activeConv.id);
    const tokens = now.files.slice(-files.length).map((f) => f.token || '');
    const { caret } = putTokens(text, at, tokens);
    window.requestAnimationFrame(() => {
      textareaRef.current?.focus();
      textareaRef.current?.setSelectionRange(caret, caret);
    });
  };

  const pickMention = (agent: Agent) => {
    if (!activeConv || !mention) return;
    const caret = textareaRef.current?.selectionStart ?? draft.text.length;
    const before = draft.text.slice(0, mention.start);
    const after = draft.text.slice(caret);
    const insert = `@${agent.name} `;
    const next = `${before}${insert}${after}`;
    patchDraft(activeConv.id, { text: next, error: '' });
    setMention(null);
    setMentionIdx(0);
    window.requestAnimationFrame(() => {
      const pos = before.length + insert.length;
      textareaRef.current?.focus();
      textareaRef.current?.setSelectionRange(pos, pos);
    });
  };

  /** Puts an emoji where the caret is, over the `:name` that was typed for it. */
  const putEmoji = (text: string, start?: number) => {
    if (!activeConv) return;
    const now = getDraft(activeConv.id).text;
    const caret = textareaRef.current?.selectionStart ?? now.length;
    const from = start ?? caret;
    const insert = start === undefined ? text : `${text} `;
    patchDraft(activeConv.id, { text: now.slice(0, from) + insert + now.slice(caret), error: '' });
    setEmojiAsk(null);
    setEmojiOpen(false);
    window.requestAnimationFrame(() => {
      textareaRef.current?.focus();
      textareaRef.current?.setSelectionRange(from + insert.length, from + insert.length);
    });
  };
  const pickEmoji = (found: FoundEmoji) => {
    if (!emojiAsk) return;
    const text = 'own' in found ? `:${found.own.name}:` : toned(found.builtin, prefs.tone);
    if ('builtin' in found) usedEmoji(text);
    putEmoji(text, emojiAsk.start);
  };

  const closeSelection = () => {
    setMessageSelection(null);
    window.getSelection()?.removeAllRanges();
  };

  const quoteSelection = () => {
    if (!activeConv || !messageSelection) return;
    patchDraft(activeConv.id, { reply: { message: messageSelection.messageId, quote: messageSelection.text } });
    closeSelection();
    window.requestAnimationFrame(() => textareaRef.current?.focus());
  };

  const composeSelection = (action: SelectionAction, description: string) => {
    if (!activeConv || !messageSelection) return;
    const selected = messageSelection.text;
    const instruction =
      action === 'explain'
        ? t('Explain the selected text')
        : action === 'improve'
          ? t('Improve the selected text')
          : description;
    const addition = `${instruction}\n\n${selected}`;
    const text = draft.text.trim() ? `${draft.text}\n\n${addition}` : addition;
    patchDraft(activeConv.id, {
      text,
      reply: { message: messageSelection.messageId, quote: selected },
      error: '',
    });
    closeSelection();
    window.requestAnimationFrame(() => {
      textareaRef.current?.focus();
      textareaRef.current?.setSelectionRange(text.length, text.length);
    });
  };

  const retry = async (asked: Message, failed: Message) => {
    setRetrying(failed.id);
    try {
      await sendMessage(
        asked.conversation,
        asked.blocks
          .filter((b) => b.kind === 'text' && b.text)
          .map((b) => b.text)
          .join('\n\n'),
        {
          files: asked.blocks
            .filter((b) => b.kind === 'file' && b.file)
            .map((b) => ({
              file: b.file || '',
              name: b.name || t('Attachment'),
              mime: b.mime || 'application/octet-stream',
              size: b.size || 0,
            })),
        }
      );
    } catch (err) {
      pushToast(t('Retry failed'), errorText(err), 'bad');
    } finally {
      setRetrying('');
    }
  };

  const branchFrom = async (msg: Message) => {
    try {
      const res = await cmd<{ conversation?: { id: string } | string }>('conversation.branch', { message: msg.id });
      const id = typeof res?.conversation === 'string' ? res.conversation : res?.conversation?.id;
      if (id) setActiveConversationId(id);
    } catch (err) {
      pushToast(t('Branch failed'), errorText(err), 'bad');
    }
  };

  const removeMessage = async (msg: Message) => {
    const yes = await confirm({
      title: t('Delete this message?'),
      body: t('It disappears from this chat on all of your devices.'),
      action: t('Delete message'),
    });
    if (yes) await act('message.delete', { message: msg.id }, t('Could not delete the message'));
  };

  const react = (msg: Message, emoji: string, on: boolean) =>
    act('message.react', { message: msg.id, emoji, on }, t('Could not add the reaction'));

  const renderBlock = (msg: Message, block: MessageBlock, idx: number) => {
    if (block.parent) return null;
    if (block.kind === 'text' && block.text) {
      const steps = msg.role === 'person' ? shownTaskSteps(block.text) : null;
      if (steps !== null) {
        return (
          <div key={idx}>
            <p>{t('You showed a task in the browser. The agent writes it up as a skill.')}</p>
            <details>
              <summary>{t('Recorded steps')}</summary>
              <Markdown content={steps} />
            </details>
          </div>
        );
      }
      return <Markdown key={idx} content={block.text} />;
    }
    if (block.kind === 'thought' && block.text) {
      return <ThoughtBlock key={idx} text={block.text} start={prefs.thoughts === 'open'} />;
    }
    if (block.kind === 'tool' && block.call) {
      return <ToolBlock key={idx} callId={block.call} />;
    }
    if (block.kind === 'plan' && block.entries) {
      return (
        <div key={idx} className="panel-card" style={{ padding: '10px 12px', gap: 6 }}>
          <strong style={{ fontSize: 'var(--text-sm)' }}>{t('Plan')}</strong>
          {block.entries.map((entry, eIdx) => (
            <div key={eIdx} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 'var(--text-sm)' }}>
              <span
                className={`badge ${
                  entry.status === 'completed'
                    ? 'badge-ok'
                    : entry.status === 'in_progress'
                      ? 'badge-accent'
                      : ''
                }`}
              >
                {word(entry.status)}
              </span>
              <span>{entry.content}</span>
            </div>
          ))}
        </div>
      );
    }
    if (block.kind === 'file') {
      return <FileBlock key={idx} block={block} />;
    }
    if (block.kind === 'card' && block.card) {
      return <InteractiveCardBlock key={idx} msg={msg} card={block.card} />;
    }
    if (block.kind === 'view' && block.view) {
      const msgAgent = agents.find((a) => a.id === (msg.agent || activeConv?.agent));
      return (
        <WeftViewBlock
          key={block.view.id || idx}
          view={block.view}
          messageId={msg.id}
          conversationId={msg.conversation}
          accent={msgAgent?.color || 'periwinkle'}
          reply
        />
      );
    }
    if (block.kind === 'app' && block.app) {
      const chip = block.app;
      return (
        <button
          key={idx}
          type="button"
          className={`app-chip ${chip.gone ? 'gone' : ''}`}
          disabled={Boolean(chip.gone)}
          onClick={() => !chip.gone && openApp(chip.id)}
        >
          <AppWindow size={14} aria-hidden="true" />
          <span>{chip.name}</span>
          {chip.gone && <span className="field-hint">({t('removed')})</span>}
        </button>
      );
    }
    if (block.kind === 'notice' && block.text) {
      return (
        <div key={idx} className="field-hint">
          {serverText(block.text)}
        </div>
      );
    }
    return null;
  };

  // Leave live voice mode whenever switching conversations or opening a group chat.
  useEffect(() => {
    setVoiceLive(false);
  }, [activeConversationId]);

  // Ctrl+Shift+Space toggles live voice mode in a one-on-one chat.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!activeConv || e.defaultPrevented || e.isComposing || e.repeat || document.querySelector('[aria-modal="true"], [role="alertdialog"]')) return;
      if (activeRun && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key === '.') {
        e.preventDefault();
        void cancelRun(activeRun.run);
        return;
      }
      if (activeConv.room || !activeAgent) return;
      if (e.ctrlKey && e.shiftKey && !e.altKey && !e.metaKey && e.code === 'Space') {
        e.preventDefault();
        setVoiceLive((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeConv, activeAgent, activeRun, cancelRun]);

  // The agent settings ask for a lesson: show the computer with the teaching open.
  useEffect(() => {
    if (!teachFor || teachFor !== activeAgent?.id) return;
    setTeachStart(true);
    setSide('computer');
    teach('');
  }, [teachFor, teach, activeAgent?.id]);

  if (!activeConv) {
    return (
      <div className="main-stage">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="btn-icon mobile-menu-btn"
              onClick={onOpenMenu}
              aria-label={t('Open navigation')}
            >
              <Menu size={18} />
            </button>
            <h1 className="topbar-title">{t('Weave Workspace')}</h1>
          </div>
        </header>
        <div className="page-scroll">
          <div className="page-inner">
            <div className="empty-chat-stage">
              <AgentAvatar agent={{ id: 'weave', shape: 'Biscuit', color: 'periwinkle' }} size={96} />
              <h2 className="page-title" style={{ fontSize: 'var(--text-xl)' }}>
                {loaded ? t('Pick an agent or create one to begin') : t('Loading your chats...')}
              </h2>
              {loaded && <>
              <p className="page-desc" style={{ maxWidth: 440 }}>
                {t('Every agent gets its own memory, sealed secrets access, browser profile, and routines.')}
              </p>
              <button type="button" className="btn btn-primary" onClick={onCreateAgent}>
                <Plus size={15} />
                <span>{t('New agent')}</span>
              </button>
              </>}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const title = activeConv.room ? activeConv.room.name : activeAgent?.name || threadTitle(activeConv.title) || t('Chat');
  const isThread = Boolean(activeAgent && !activeConv.main && !activeConv.side);
  // Your own words wear the colour of the chat.
  const mine = { '--mine': threadColorCss(activeConv.room ? activeConv.room.color : activeAgent?.color) } as React.CSSProperties;
  const context = prefs.context && !activeConv.room ? activeConv.context : undefined;
  const contextUsed = context?.size ? Math.min(100, Math.ceil(((context.used || 0) / context.size) * 100)) : 0;
  const suggestion = defaults?.suggest !== false && !activeRun && !draft.text && !draft.files.length && !activeApprovals.length ? activeConv.suggestion : '';
  const liveState = activeAgent
    ? agentThreadState(activeAgent.id, runs, tools, approvals, conversations, messagesByConv)
    : 'idle';
  const main = activeAgent ? mainOf(conversations, activeAgent.id) : undefined;
  const replyTo = draft.reply ? messages.find((m) => m.id === draft.reply?.message) : undefined;
  const announce = activeApprovals.length
    ? t('Approval needed: {title}', { title: serverText(activeApprovals[activeApprovals.length - 1].title) })
    : browserAsked
    ? t('Needs you: {what}', { what: browserAsked })
    : activeRun
      ? t('{agent} is writing', { agent: agents.find((a) => a.id === activeRun.agent)?.name || t('The agent') })
      : messages[messages.length - 1]?.role === 'agent'
        ? t('Reply finished')
        : '';
  const browserOpen = browserId ? browserStates[browserId]?.open : false;

  const speaker = activeAgent || roomMembers.find(a => a.id === activeConv.room?.default) || roomMembers[0];
  if (voiceLive && speaker) {
    return (
      <div className="main-stage">
        <VoiceLiveView agent={speaker} conversation={activeConv} onEnd={() => setVoiceLive(false)} />
      </div>
    );
  }

  return (
    <div className="main-stage">
      <div className={`chat-split ${side ? `with-side with-${side}` : ''}`}>
        <div
          className={`chat-column ${dropping ? 'dropping' : ''}`}
          onDragOver={(e) => {
            if (!Array.from(e.dataTransfer?.types || []).includes('Files')) return;
            e.preventDefault();
            if (!dropping) setDropping(true);
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropping(false);
          }}
          onDrop={(e) => {
            setDropping(false);
            const files = Array.from(e.dataTransfer?.files || []);
            if (!files.length) return;
            e.preventDefault();
            addFiles(files);
          }}
        >
          {dropping && <div className="drop-note" aria-hidden="true">{t('Drop files to add them to your message')}</div>}
          <header className="stage-head">
            <button type="button" className="btn-icon stage-btn mobile-menu-btn" onClick={onOpenMenu} aria-label={t('Open navigation')}>
              <Menu size={19} />
            </button>
            {isThread && main && (
              <button type="button" className="btn-icon stage-btn" onClick={() => setActiveConversationId(main.id)} aria-label={t('Back to the main chat')} title={t('Back to the main chat')}>
                <ArrowLeft size={18} />
              </button>
            )}
            <h1 className="stage-title">
              <button
                type="button"
                className="stage-pill"
                aria-expanded={side === 'details'}
                title={t('Open details')}
                onClick={() => side ? setSide('') : activeAgent ? switchTab(info) : setSide('details')}
              >
                {activeAgent ? <AgentAvatar agent={activeAgent} size={26} state={liveState} /> : activeConv.room?.icon ? <RoomIcon icon={activeConv.room.icon} color={activeConv.room.color} size={26} /> : <GroupAvatar members={roomMembers} size={26} />}
                <span className="stage-name">{title}</span>
                {isThread && <span className="stage-thread">{threadName(activeConv)}</span>}
              </button>
            </h1>
            {browserId && (
              <button
                type="button"
                className="btn-icon stage-btn stage-computer"
                aria-pressed={side === 'computer'}
                aria-label={browserOpen ? t('Computer (live)') : t('Computer')}
                title={t('Watch or take over the agent\'s browser')}
                onClick={() => setSide(side === 'computer' ? '' : 'computer')}
              >
                <Monitor size={19} />
                {browserOpen && <span className="live-dot" aria-hidden="true" />}
              </button>
            )}
          </header>
          <div className="sr-only" role="status">
            {announce}
          </div>
          <div
            className={`messages-scroll ${prefs.replies === 'plain' ? 'plain-replies' : ''} ${prefs.vibrant ? '' : 'soft-mine'}`}
            style={mine}
            ref={scrollRef}
            tabIndex={0}
            role="region"
            aria-label={t('Messages')}
            onScroll={(e) => {
              const el = e.currentTarget;
              atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
            }}
          >
            <div className="messages-inner">
              {moreByConv[activeConv.id] && messages.length > 0 && (
                <div style={{ textAlign: 'center' }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={loadingOlder}
                    onClick={loadOlder}
                  >
                    {loadingOlder ? t('Loading...') : t('Load earlier messages')}
                  </button>
                </div>
              )}

              {openId && (openError || !ready) && (
                <div className="alert-box" role={openError ? 'alert' : undefined}>
                  <span>{openError || t('The messages load once the server is connected.')}</span>
                  {openError && (
                    <button type="button" className="btn btn-sm" onClick={() => void openChat()}>
                      {t('Try again')}
                    </button>
                  )}
                </div>
              )}
              {opening && messages.length === 0 && (
                <div className="field-hint" role="status" style={{ textAlign: 'center' }}>
                  {t('Loading messages...')}
                </div>
              )}

              {messages.length === 0 && !openId && (
                <div className="empty-chat-stage">
                  {activeAgent ? <AgentAvatar agent={activeAgent} size={96} state={liveState} /> : activeConv.room?.icon ? <RoomIcon icon={activeConv.room.icon} color={activeConv.room.color} size={96} /> : <GroupAvatar members={roomMembers} size={96} />}
                  {activeAgent ? <strong>{t("Hi, I'm {name}. What shall we start with?", { name: activeAgent.name })}</strong> : <>
                    <strong>{t('Start a conversation with {name}', { name: title })}</strong>
                    <span className="field-hint" style={{ maxWidth: 440 }}>
                      {t('Ask a question, drop a file, or delegate a task. Every tool action follows your permission rules.')}
                    </span>
                  </>}
                </div>
              )}

              {messages.map((msg, index) => {
                if (msg.answer) return null;
                const before = previousShown(messages, index);
                const pause = !before || newMoment(before.at, msg.at);

                if (msg.role === 'loom') {
                  const first = msg.blocks[0];
                  if (first?.kind === 'mark' && first.mark === 'thread') {
                    const there = conversations.find((c) => c.id === first.conversation);
                    return (
                      <div key={msg.id} className="msg-mark">
                        <button
                          type="button"
                          className="thread-pill"
                          disabled={!there}
                          onClick={() => there && setActiveConversationId(there.id)}
                        >
                          <GitBranch size={12} />
                          <span>
                            {there
                              ? t('Goes on in {title}', { title: threadName(there) })
                              : t('Went on in {title}, which is deleted', { title: first.title || t('Thread') })}
                          </span>
                        </button>
                      </div>
                    );
                  }
                  if (first?.kind === 'mark') {
                    return (
                      <div key={msg.id} className="msg-mark">
                        <span>
                          {first.mark === 'compacted'
                            ? t('Context compacted')
                            : first.mark === 'fresh'
                              ? t('Fresh session started')
                              : serverText(first.text) || word(first.mark)}
                        </span>
                      </div>
                    );
                  }
                  if (first?.kind === 'card' && first.card) {
                    return <InteractiveCardBlock key={msg.id} msg={msg} card={first.card} />;
                  }
                  return null;
                }

                if (msg.deleted) {
                  return (
                    <div key={msg.id} className="msg-mark">
                      <span>{t('Message deleted')}</span>
                    </div>
                  );
                }

                const senderAgent = msg.agent ? agents.find((a) => a.id === msg.agent) : activeAgent;
                const ended = msg.role === 'agent' ? ENDED[msg.status || ''] : undefined;
                const asked = ended ? askedBefore(messages, msg) : null;
                const named = Boolean(activeConv.room) && msg.role === 'agent' && (pause || before?.role !== 'agent' || before.agent !== msg.agent);
                const sender = msg.role === 'person' ? t('You') : senderAgent?.name || t('Agent');
                const faces = [...new Set((msg.reactions || []).map((r) => r.emoji))];

                return (
                  <React.Fragment key={msg.id}>
                  {pause && <div className="moment tabular">{formatMoment(msg.at)}</div>}
                  <article
                    data-message-id={msg.id}
                    className={`msg-row ${msg.role} ${named ? 'named' : ''} ${activeConv.room ? 'in-room' : ''}`}
                    aria-label={`${sender}, ${formatTime(msg.at)}`}
                    style={{ '--agent-color': threadColorCss(senderAgent?.color) } as React.CSSProperties}
                  >
                    {named && senderAgent && (
                      <div className="msg-head">
                        <AgentAvatar agent={senderAgent} size={28} state={msg.status === 'failed' ? 'failed' : msg.status === 'streaming' ? 'writing' : 'idle'} />
                        <span className="msg-sender">{sender}</span>
                      </div>
                    )}
                    {(msg.pinned || msg.routine_name || ended) && (
                      <div className="msg-notes">
                        {msg.pinned && <span className="badge">{t('Pinned')}</span>}
                        {msg.routine_name && <span className="badge">{t('Routine: {name}', { name: msg.routine_name })}</span>}
                        {ended && <span className={`badge ${ended.badge}`}>{t(ended.label)}</span>}
                      </div>
                    )}

                    {msg.reply && (
                      <div className="reply-banner msg-quote">
                        <span>{t('Replying to: {text}', {
                          text: msg.reply.deleted ? t('(deleted)') : msg.reply.text?.slice(0, 100) || '',
                        })}</span>
                      </div>
                    )}

                    {msg.role === 'person' ? (
                      <div className="msg-bubble">
                        <PersonWords blocks={msg.blocks} render={(b, idx) => renderBlock(msg, b, idx)} />
                      </div>
                    ) : (
                      <div className="msg-bubble">
                        {msg.blocks.length === 0 && msg.status === 'streaming' ? (
                          <span className="typing" role="img" aria-label={t('Thinking...')}><i /><i /><i /></span>
                        ) : (
                          groupMessageBlocks(msg.blocks, prefs.thoughts).map((group) =>
                            group.kind === 'other'
                              ? renderBlock(msg, group.block, group.index)
                              : <WorkGroup key={group.items[0]?.index} message={msg} items={group.items} />
                          )
                        )}
                        {msg.sources && msg.sources.length > 0 && (
                          <div className="attach-chips">
                            {msg.sources.map((s, sIdx) => {
                              const href = safeHttpUrl(s.url);
                              if (!href) {
                                return (
                                  <span key={sIdx} className="badge">
                                    {s.title || s.site || s.url}
                                  </span>
                                );
                              }
                              return (
                                <a
                                  key={sIdx}
                                  href={href}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="badge"
                                >
                                  {s.title || s.site || s.url}
                                </a>
                              );
                            })}
                          </div>
                        )}
                        {msg.learned && msg.learned.length > 0 && <LearnedStrip items={msg.learned} />}
                        {ended && (
                          <div className="turn-ended">
                            <span>
                              {serverText(msg.error) ||
                                (msg.status === 'cancelled'
                                  ? t('This reply was stopped before it was finished.')
                                  : msg.status === 'limit'
                                    ? t('The brain reached its usage limit.')
                                    : t('The agent could not finish this reply.'))}
                            </span>
                            {asked && (
                              <button
                                type="button"
                                className="btn btn-sm"
                                disabled={Boolean(retrying) || Boolean(activeRun)}
                                onClick={() => retry(asked, msg)}
                              >
                                <RotateCcw size={13} aria-hidden="true" />
                                <span>{retrying === msg.id ? t('Sending...') : t('Retry')}</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {faces.length > 0 && (
                      <div className="reactions">
                        {faces.map((emoji) => {
                          const by = (msg.reactions || []).filter((r) => r.emoji === emoji);
                          const own = by.some((r) => !agents.some((a) => a.id === r.by));
                          const names = by.map((r) => agents.find((a) => a.id === r.by)?.name || t('You')).join(', ');
                          return (
                            <button key={emoji} type="button" className={`reaction ${own ? 'own' : ''}`} aria-pressed={own} aria-label={`${emoji} ${names}`} title={names} onClick={() => void react(msg, emoji, !own)}>
                              {emoji}{by.length > 1 && <span className="tabular">{by.length}</span>}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {msg.status !== 'streaming' && (
                      <div className="msg-actions">
                        <span className="msg-time tabular">{formatTime(msg.at)}</span>
                        <button
                          type="button"
                          className="btn-icon"
                          aria-label={t('React')}
                          title={t('React')}
                          aria-haspopup="true"
                          aria-expanded={reacting === msg.id}
                          onClick={() => setReacting(reacting === msg.id ? '' : msg.id)}
                        >
                          <SmilePlus size={14} />
                        </button>
                        {reacting === msg.id && (
                          <span className="react-bar" role="group" aria-label={t('React')}>
                            {REACTIONS.map((emoji) => (
                              <button key={emoji} type="button" onClick={() => { setReacting(''); void react(msg, emoji, true); }}>{emoji}</button>
                            ))}
                          </span>
                        )}
                        {msg.role === 'agent' && senderAgent && <ReadReply agent={senderAgent} text={msg.blocks.filter(b => b.kind === 'text').map(b => b.text).join(' ')} />}
                        <CopyMessageButton blocks={msg.blocks} />
                        <button
                          type="button"
                          className="btn-icon"
                          onClick={() => patchDraft(activeConv.id, { reply: { message: msg.id } })}
                          aria-label={t('Reply to message')}
                          title={t('Reply')}
                        >
                          <Reply size={13} />
                        </button>
                        <button
                          type="button"
                          className="btn-icon"
                          onClick={() =>
                            act('message.pin', { message: msg.id, pinned: !msg.pinned }, t('Could not change the pin'))
                          }
                          aria-label={msg.pinned ? t('Unpin message') : t('Pin message')}
                          title={msg.pinned ? t('Unpin') : t('Pin')}
                        >
                          <Pin size={13} />
                        </button>
                        {!activeConv.room && (
                          <button
                            type="button"
                            className="btn-icon"
                              onClick={() => branchFrom(msg)}
                            aria-label={t('Branch chat from here')}
                            title={t('Branch from here')}
                          >
                            <GitBranch size={13} />
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn-icon"
                          onClick={() => removeMessage(msg)}
                          aria-label={t('Delete message')}
                          title={t('Delete')}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    )}
                  </article>
                  </React.Fragment>
                );
              })}

              {activeApprovals.map((req) => (
                <ApprovalCard key={req.call} req={req} />
              ))}
              {browserId && browserAsked && side !== 'computer' && (
                <ComputerCard key={browserId} agentId={browserId} onOpen={() => {
                  helping.current = browserId;
                  setSide('computer');
                }} />
              )}
            </div>
          </div>

          {messageSelection && activeConv && (
            <SelectionToolbar
              selection={messageSelection}
              onQuote={quoteSelection}
              onCompose={composeSelection}
              onClose={closeSelection}
            />
          )}

          <div className="composer-area">
            <form className="composer-inner" onSubmit={handleSend}>
              {draft.error && (
                <div className="alert-box" role="alert">
                  {draft.error}
                </div>
              )}
              {draft.reply && (
                <div className="reply-banner">
                  <span>
                    {replyTo?.role === 'person' ? t('Replying to your message') : t('Replying to the reply')}
                  </span>
                  <button
                    type="button"
                    className="btn-icon"
                    style={{ width: 24, height: 24 }}
                    onClick={() => patchDraft(activeConv.id, { reply: null })}
                    aria-label={t('Cancel reply')}
                  >
                    <X size={13} />
                  </button>
                </div>
              )}

              {draft.files.some((f) => !f.token) && (
                <div className="attach-chips">
                  {draft.files.filter((f) => !f.token).map((f) => (
                    <span key={f.file} className="attach-chip">
                      <Paperclip size={12} />
                      <span className="attach-name">{f.name}</span>
                      <button
                        type="button"
                        onClick={() => patchDraft(activeConv.id, (d) => ({ files: d.files.filter((x) => x.file !== f.file) }))}
                        aria-label={t('Remove {name}', { name: f.name })}
                      >
                        <X size={12} />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              {mention && mentionMatches.length > 0 && (
                <div className="mention-popover" role="listbox" aria-label={t('Mention an agent')}>
                  {mentionMatches.map((a, idx) => (
                    <button
                      key={a.id}
                      type="button"
                      role="option"
                      aria-selected={idx === mentionIdx}
                      className={`mention-item ${idx === mentionIdx ? 'active' : ''}`}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        pickMention(a);
                      }}
                    >
                      <span className="thread-swatch" style={{ background: threadColorCss(a.color) }} aria-hidden="true" />
                      <span>{a.name}</span>
                    </button>
                  ))}
                </div>
              )}

              {emojiAsk && emojiMatches.length > 0 && !mention && (
                <div className="mention-popover" role="listbox" aria-label={t('Emoji')}>
                  {emojiMatches.map((found, idx) => {
                    const name = 'own' in found ? found.own.name : found.builtin.names[0];
                    return (
                      <button
                        key={'own' in found ? found.own.id : found.builtin.text}
                        type="button"
                        role="option"
                        aria-selected={idx === emojiIdx}
                        className={`mention-item ${idx === emojiIdx ? 'active' : ''}`}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          pickEmoji(found);
                        }}
                      >
                        <span aria-hidden="true">{'own' in found ? <OwnEmoji id={found.own.id} name={name} /> : toned(found.builtin, prefs.tone)}</span>
                        <span>:{name}:</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {emojiOpen && <EmojiPicker onPick={(text) => putEmoji(text)} onClose={closeEmoji} />}

              {suggestion && (
                <button
                  type="button"
                  className="suggestion"
                  title={t('Put this in the message field')}
                  onClick={() => {
                    patchDraft(activeConv.id, { text: suggestion, error: '' });
                    textareaRef.current?.focus();
                  }}
                >
                  <CornerDownRight size={13} aria-hidden="true" />
                  <span>{suggestion}</span>
                </button>
              )}

              <div className="composer-box">
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  hidden
                  onChange={(e) => {
                    const files = Array.from(e.target.files || []);
                    addFiles(files);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  className="composer-attach-btn"
                  disabled={draft.uploading > 0}
                  onClick={() => fileInputRef.current?.click()}
                  aria-label={t('Attach files')}
                  title={t('Attach files')}
                >
                  <Plus size={20} />
                </button>
                <ComposerText
                  ref={textareaRef}
                  aria-label={t('Message {title}', { title })}
                  placeholder={question(messages) || activeApprovals.length ? t('Type your answer, or start a new topic') : t('Message {title}', { title })}
                  value={draft.text}
                  files={draft.files}
                  onFiles={addFiles}
                  onEdit={(typed, files, at) => {
                    const smiley = prefs.smileys && typed.length > draft.text.length ? smileyAt(typed, at) : null;
                    const val = smiley?.text ?? typed;
                    const caret = smiley?.caret ?? at;
                    patchDraft(activeConv.id, { text: val, files, error: '' });
                    if (smiley) window.requestAnimationFrame(() => textareaRef.current?.setSelectionRange(caret, caret));
                    setEmojiAsk(shortcodeAt(val, caret));
                    setEmojiIdx(0);
                    if (activeConv.room) {
                      const next = mentionAt(val, caret);
                      setMention(next);
                      setMentionIdx(0);
                    } else if (mention) {
                      setMention(null);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (mention && mentionMatches.length > 0) {
                      if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        setMentionIdx((i) => (i + 1) % mentionMatches.length);
                        return;
                      }
                      if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        setMentionIdx((i) => (i - 1 + mentionMatches.length) % mentionMatches.length);
                        return;
                      }
                      if (e.key === 'Enter' || e.key === 'Tab') {
                        e.preventDefault();
                        pickMention(mentionMatches[mentionIdx] || mentionMatches[0]);
                        return;
                      }
                      if (e.key === 'Escape') {
                        e.preventDefault();
                        setMention(null);
                        return;
                      }
                    }
                    if (emojiAsk && emojiMatches.length > 0 && !e.nativeEvent.isComposing) {
                      const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? emojiMatches.length - 1 : 0;
                      if (step) {
                        e.preventDefault();
                        setEmojiIdx((i) => (i + step) % emojiMatches.length);
                        return;
                      }
                      if (e.key === 'Enter' || e.key === 'Tab') {
                        e.preventDefault();
                        pickEmoji(emojiMatches[emojiIdx] || emojiMatches[0]);
                        return;
                      }
                      if (e.key === 'Escape') {
                        e.preventDefault();
                        setEmojiAsk(null);
                        return;
                      }
                    }
                    if (e.key === 'ArrowUp' && !e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey && !e.nativeEvent.isComposing &&
                      !draft.text && !draft.reply && !draft.files.length && !draft.uploading) {
                      const last = [...messages].reverse().find(m => m.role === 'person' && !m.answer && !('form' in m) && !m.deleted);
                      if (last?.blocks.length && last.blocks.every(b => b.kind === 'text')) {
                        e.preventDefault();
                        patchDraft(activeConv.id, { text: emojiAsWords(last.blocks.map(b => b.text).join('\n')), error: '' });
                        return;
                      }
                    }
                    // Enter also picks a word in Japanese, Chinese and Korean keyboards.
                    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
                      e.preventDefault();
                      handleSend();
                    }
                  }}
                />
                <div className="composer-end">
                  {prefs.emojiButton && (
                    <button type="button" className="composer-mic" data-emoji-toggle aria-label={t('Emoji')} title={t('Emoji')} aria-haspopup="dialog" aria-expanded={emojiOpen} onClick={() => setEmojiOpen((open) => !open)}>
                      <Smile size={18} />
                    </button>
                  )}
                  {!draft.text && (
                    <DictateButton
                      onText={(text) => {
                        patchDraft(activeConv.id, (d) => ({ text: d.text ? `${d.text} ${text}` : text, error: '' }));
                        textareaRef.current?.focus();
                      }}
                    />
                  )}
                  {activeRun && (
                    <button
                      type="button"
                      className="composer-stop"
                      onClick={() => cancelRun(activeRun.run)}
                      aria-label={t('Stop')}
                      title={t('Stop')}
                    >
                      <Square size={12} fill="currentColor" />
                    </button>
                  )}
                  {speaker && draft.uploading === 0 && !draft.text.trim() && draft.files.length === 0 ? (
                    <button
                      type="button"
                      className="composer-send composer-voice"
                      aria-label={t('Start voice mode')}
                      title={t('Start voice mode')}
                      onClick={() => setVoiceLive(true)}
                    >
                      <AudioWaveform size={17} />
                    </button>
                  ) : (
                    <button
                      type="submit"
                      className="composer-send"
                      aria-label={t('Send')}
                      title={t('Send')}
                      disabled={draft.uploading > 0 || (!draft.text.trim() && draft.files.length === 0)}
                    >
                      <ArrowUp size={17} />
                    </button>
                  )}
                </div>
              </div>

              {(draft.uploading > 0 || contextUsed > 0) && (
                <div className="composer-foot">
                  <span role="status">{draft.uploading > 0 ? t('Uploading...') : ''}</span>
                  {contextUsed > 0 && (
                    <span className={`context-line tabular ${contextUsed >= 80 ? 'full' : ''}`} title={t('How full the memory of this chat is')}>
                      {t('Context {percent}%', { percent: contextUsed })}
                    </span>
                  )}
                </div>
              )}
            </form>
          </div>
        </div>

        {side === 'computer' && browserId && (
          <BrowserPanel tabs={activeAgent ? tabs : undefined}
            key={browserId}
            agentId={browserId}
            agentName={activeAgent?.name || title}
            teachStart={!!activeAgent && teachStart}
            onClose={() => {
              setSide('');
              setTeachStart(false);
            }}
          />
        )}
        {side === 'details' && activeAgent && (
          <AgentDetails
            key={activeAgent.id}
            agent={activeAgent}
            conversation={activeConv}
            onClose={() => setSide('')}
            onEdit={() => onEditAgent(activeAgent)}
            tabs={tabs}
            tab={info === 'advanced' ? 'advanced' : 'details'}
            onTeach={() => {
              setTeachStart(true);
              setSide('computer');
            }}
          />
        )}
        {side === 'details' && activeConv.room && (
          <GroupDetails conversation={activeConv} members={roomMembers} onClose={() => setSide('')} onEdit={() => onEditRoom(activeConv)} />
        )}
      </div>
      {confirmNode}
    </div>
  );
};
