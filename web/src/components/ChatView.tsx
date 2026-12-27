import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  GitBranch,
  Globe,
  Menu,
  Paperclip,
  Pencil,
  Pin,
  Plus,
  RefreshCw,
  Reply,
  RotateCcw,
  Settings,
  ShieldAlert,
  Square,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import { fetchAuthBlobUrl } from '../lib/api';
import { copyText } from '../lib/clipboard';
import { patchDraft, useDraft } from '../lib/drafts';
import { errorText, formatBytes, formatNumber, formatTime, threadColorCss, threadName, threadTitle } from '../lib/format';
import { safeHttpUrl } from '../lib/url';
import { useWeave } from '../state/store';
import type { Agent, ApprovalRequest, Message, MessageBlock } from '../types/protocol';
import { BrowserPanel } from './BrowserPanel';
import { Markdown } from './Markdown';
import { SelectionToolbar, type MessageSelection, type SelectionAction } from './SelectionToolbar';
import { agentThreadState, ThreadLine } from './ThreadLine';
import { AgentAvatar } from './AgentAvatar';
import { ChatModelPicker } from './ModelPicker';
import { groupMessageBlocks, WorkGroup } from './WorkGroup';
import { Dialog, HoldButton, useConfirm } from './ui';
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

interface ChatViewProps {
  onOpenMenu: () => void;
  onEditAgent: (agent: Agent) => void;
  onCreateAgent: () => void;
}

const ContextRing: React.FC<{ pct: number; used: number; size: number }> = ({ pct, used, size }) => {
  const r = 5.5;
  const c = 2 * Math.PI * r;
  const dash = c - (c * Math.min(100, Math.max(0, pct))) / 100;
  const stroke = pct >= 85 ? 'var(--bad)' : pct >= 65 ? 'var(--warn)' : 'var(--ink)';
  const label = t('context {ctxPct}% ({ctxUsed})', { ctxPct: pct, ctxUsed: `${formatNumber(used)} / ${formatNumber(size)}` });
  return (
    <span className="context-ring" title={label} aria-label={label}>
      <svg viewBox="0 0 14 14" aria-hidden="true">
        <circle cx="7" cy="7" r={r} fill="none" stroke="var(--border-strong)" strokeWidth="1.8" />
        <circle
          cx="7"
          cy="7"
          r={r}
          fill="none"
          stroke={stroke}
          strokeWidth="1.8"
          strokeDasharray={c}
          strokeDashoffset={dash}
          strokeLinecap="round"
        />
      </svg>
      <span>{pct}%</span>
    </span>
  );
};

const CopyMessageButton: React.FC<{ blocks: MessageBlock[] }> = ({ blocks }) => {
  const [copied, setCopied] = useState(false);
  const text = blocks
    .filter((b) => b.kind === 'text' && b.text)
    .map((b) => b.text)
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

const ThoughtBlock: React.FC<{ text: string }> = ({ text }) => {
  const [open, setOpen] = useState(false);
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

const FileBlock: React.FC<{ block: MessageBlock }> = ({ block }) => {
  const { session, demoMode, pushToast } = useWeave();
  const [preview, setPreview] = useState('');
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const sha = block.file || '';
  const name = block.name || t('Attachment');
  const isImage = /^image\/(png|jpe?g|gif|webp|avif)$/.test(block.mime || '');
  const baseUrl = session?.baseUrl;
  const token = session?.token;

  useEffect(() => {
    if (!isImage || !sha || demoMode || baseUrl === undefined || !token) return;
    let gone = false;
    let made = '';
    setFailed(false);
    fetchAuthBlobUrl(baseUrl, token, sha, true)
      .then((url) => {
        if (gone) {
          URL.revokeObjectURL(url);
          return;
        }
        made = url;
        setPreview(url);
      })
      .catch(() => {
        if (!gone) setFailed(true);
      });
    return () => {
      gone = true;
      if (made) URL.revokeObjectURL(made);
      setPreview('');
    };
  }, [isImage, sha, demoMode, baseUrl, token]);

  const download = async () => {
    if (demoMode || baseUrl === undefined || !token) {
      pushToast(t('Not available in the preview'), t('Connect to a server to download files.'), 'info');
      return;
    }
    setBusy(true);
    try {
      const url = await fetchAuthBlobUrl(baseUrl, token, sha);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
    } catch (err) {
      pushToast(t('Could not download {name}', { name }), errorText(err), 'bad');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="file-block">
      {preview && <img src={preview} alt={name} className="file-preview" />}
      <button type="button" className="attach-chip" onClick={download} disabled={busy || !sha} title={t('Download {name}', { name })}>
        <Paperclip size={13} aria-hidden="true" />
        <span className="attach-name">{name}</span>
        {block.size ? <span className="field-hint tabular">({formatBytes(block.size)})</span> : null}
        <Download size={13} aria-hidden="true" />
        <span className="sr-only">{t('Download')}</span>
      </button>
      {failed && <span className="field-hint">{t('The preview did not load.')}</span>}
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
    <div className={`action-card ${req.risky ? 'risky' : ''}`}>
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
        <button type="button" className="btn btn-danger btn-sm" disabled={busy} onClick={() => answer(false)}>
          {serverText(req.no) || t('Deny')}
        </button>
      </div>
    </div>
  );
};

const InteractiveCardBlock: React.FC<{
  msg: Message;
  card: Record<string, unknown>;
}> = ({ msg, card }) => {
  const { cmd, act, sendMessage, pushToast } = useWeave();
  const fieldId = useId();
  const type = String(card.type || '');
  const title = serverText(String(card.title || '')) || t('Action');
  const state = String(card.state || '');
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  if (type === 'choices') {
    const options = Array.isArray(card.options) ? (card.options as string[]) : [];
    const chosen = typeof card.chosen === 'string' ? card.chosen : '';
    return (
      <div className="action-card">
        <div className="action-card-title">{title}</div>
        {chosen ? (
          <span className="badge badge-ok">{t('Answered: {chosen}', { chosen })}</span>
        ) : (
          <div className="action-card-footer">
            {options.map((opt) => (
              <button
                key={opt}
                type="button"
                className="btn btn-sm"
                disabled={busy}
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
                {opt}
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
      {typeof card.why === 'string' && <p style={{ margin: 0, fontSize: 13 }}>{serverText(card.why)}</p>}
    </div>
  );
};

export const ChatView: React.FC<ChatViewProps> = ({ onOpenMenu, onEditAgent, onCreateAgent }) => {
  const {
    demoMode,
    wsStatus,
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
    sendMessage,
    sendDraft,
    uploadToDraft,
    cancelRun,
    loadConversationMessages,
    cmd,
    act,
    pushToast,
  } = useWeave();

  const draft = useDraft(activeConversationId);
  const [showBrowser, setShowBrowser] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [opening, setOpening] = useState(false);
  const [openError, setOpenError] = useState('');
  const [retrying, setRetrying] = useState('');
  const [showArchive, setShowArchive] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [mention, setMention] = useState<{ start: number; query: string } | null>(null);
  const [mentionIdx, setMentionIdx] = useState(0);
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

  const activeAgent = useMemo(
    () => (activeConv && !activeConv.room ? agents.find((a) => a.id === activeConv.agent) || null : null),
    [agents, activeConv]
  );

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

  const agentThreads = useMemo(() => {
    if (!activeAgent) return [];
    return conversations
      .filter((c) => c.agent === activeAgent.id && !c.room && !c.side)
      .sort((a, b) => (b.main ? 1 : 0) - (a.main ? 1 : 0) || (b.at || 0) - (a.at || 0));
  }, [conversations, activeAgent]);

  const archivedThreads = agentThreads.filter((c) => c.archived);
  const shownThreads = agentThreads.filter((c) => showArchive || !c.archived || c.id === activeConv?.id);
  const showThreadStrip = Boolean(activeAgent && (agentThreads.length > 1 || archivedThreads.length > 0));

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

  // Auto-size the composer textarea cleanly as text grows or resets.
  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const next = Math.min(200, Math.max(36, el.scrollHeight));
    el.style.height = `${next}px`;
    el.style.overflowY = el.scrollHeight > 200 ? 'auto' : 'hidden';
  }, [draft.text, activeConversationId]);

  useEffect(() => {
    setMention(null);
    setMentionIdx(0);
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
  }, [activeConversationId, messages, activeApprovals]);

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
    atBottom.current = true;
    void sendDraft(activeConv.id);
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

  const handleNewChat = async () => {
    if (!activeAgent) return;
    try {
      const res = await cmd<{ conversation?: { id: string } | string }>('conversation.create', {
        agent: activeAgent.id,
        // A thread next to the main chat, not in its place. It gets its title from the first message.
        beside: true,
      });
      const id = typeof res?.conversation === 'string' ? res.conversation : res?.conversation?.id;
      if (id) setActiveConversationId(id);
    } catch (err) {
      pushToast(t('New chat failed'), errorText(err), 'bad');
    }
  };

  const saveTitle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv || !renaming?.trim()) return;
    if (await act('conversation.rename', { conversation: activeConv.id, title: renaming.trim() }, t('Could not rename the thread'))) {
      setRenaming(null);
    }
  };

  const setArchived = async (archived: boolean) => {
    if (!activeConv) return;
    const done = await act(
      'conversation.archive',
      { conversation: activeConv.id, archived },
      archived ? t('Could not archive the thread') : t('Could not take the thread out of the archive')
    );
    if (!done || !archived) return;
    pushToast(t('Thread archived'), t('Say something in it and it comes back.'), 'ok');
    const main = agentThreads.find((c) => c.main);
    if (main) setActiveConversationId(main.id);
  };

  const handleFreshSession = async () => {
    if (!activeConv) return;
    try {
      await cmd('conversation.fresh', { conversation: activeConv.id });
      pushToast(t('Fresh session'), t('Next turn starts with a clean context window.'), 'ok');
    } catch (err) {
      pushToast(t('Action failed'), errorText(err), 'bad');
    }
  };

  const renderBlock = (msg: Message, block: MessageBlock, idx: number) => {
    if (block.parent) return null;
    if (block.kind === 'text' && block.text) {
      return <Markdown key={idx} content={block.text} />;
    }
    if (block.kind === 'thought' && block.text) {
      return <ThoughtBlock key={idx} text={block.text} />;
    }
    if (block.kind === 'tool' && block.call) {
      return <ToolBlock key={idx} callId={block.call} />;
    }
    if (block.kind === 'plan' && block.entries) {
      return (
        <div key={idx} className="panel-card" style={{ padding: '10px 12px', gap: 6 }}>
          <strong style={{ fontSize: 12.5 }}>{t('Plan')}</strong>
          {block.entries.map((entry, eIdx) => (
            <div key={eIdx} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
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
    if (block.kind === 'notice' && block.text) {
      return (
        <div key={idx} className="field-hint">
          {serverText(block.text)}
        </div>
      );
    }
    return null;
  };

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
            <div className="empty-chat-stage" style={{ marginTop: 48 }}>
              <ThreadLine color="periwinkle" state="idle" size="lg" />
              <h2 className="page-title" style={{ fontSize: 20 }}>
                {t('Pick an agent or create one to begin')}
              </h2>
              <p className="page-desc" style={{ maxWidth: 440 }}>
                {t('Every agent gets its own memory, sealed secrets access, browser profile, and routines.')}
              </p>
              <button type="button" className="btn btn-primary" onClick={onCreateAgent}>
                <Plus size={15} />
                <span>{t('Create agent')}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const title = activeConv.room ? activeConv.room.name : activeAgent?.name || threadTitle(activeConv.title) || t('Chat');
  const isThread = Boolean(activeAgent && !activeConv.main && !activeConv.side);
  const accentColor = activeConv.room
    ? threadColorCss(activeConv.room.color)
    : threadColorCss(activeAgent?.color);
  const liveState = activeAgent
    ? agentThreadState(activeAgent.id, runs, tools, approvals, conversations, messagesByConv)
    : 'idle';
  const brainName = activeConv.program || activeAgent?.acp_agent || t('default brain');
  const ctxUsed = activeConv.context?.used || 0;
  const ctxSize = activeConv.context?.size || 0;
  const ctxPct = ctxSize > 0 ? Math.min(100, Math.round((ctxUsed / ctxSize) * 100)) : 0;
  const replyTo = draft.reply ? messages.find((m) => m.id === draft.reply?.message) : undefined;
  const announce = activeApprovals.length
    ? t('Approval needed: {title}', { title: serverText(activeApprovals[activeApprovals.length - 1].title) })
    : activeRun
      ? t('{agent} is writing', { agent: agents.find((a) => a.id === activeRun.agent)?.name || t('The agent') })
      : messages[messages.length - 1]?.role === 'agent'
        ? t('Reply finished')
        : '';
  const browserOpen = activeAgent ? browserStates[activeAgent.id]?.open : false;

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
          {activeAgent ? <AgentAvatar agent={activeAgent} size={26} state={liveState} /> : <ThreadLine color={activeConv.room?.color} state={liveState} />}
          <div className="topbar-title-wrap">
            <div className="topbar-title-row">
              <h1 className="topbar-title">{isThread ? threadName(activeConv) : title}</h1>
              {activeConv.room ? (
                <span className="topbar-chip tabular">
                  {t('{members} agents in group chat', { members: activeConv.room.members.length })}
                </span>
              ) : (
                <span className="topbar-chip">
                  {activeConv.model_now
                    ? `${brainName} (${t('model: {model_now}', { model_now: activeConv.model_now })})`
                    : brainName}
                </span>
              )}
            </div>
            {isThread && <span className="topbar-sub">{title}</span>}
          </div>
        </div>

        <div className="topbar-actions">
          {ctxSize > 0 && <ContextRing pct={ctxPct} used={ctxUsed} size={ctxSize} />}
          {activeAgent && (
            <>
              <button
                type="button"
                className={`btn btn-sm browser-toggle-btn ${showBrowser ? 'btn-primary' : ''}`}
                aria-pressed={showBrowser}
                aria-label={browserOpen ? t('Browser (live)') : t('Browser')}
                onClick={() => setShowBrowser((s) => !s)}
                title={t('Watch or take over the agent\'s browser')}
              >
                <Globe size={13} />
                <span>{browserOpen ? t('Browser (live)') : t('Browser')}</span>
              </button>
              {isThread ? (
                <>
                  <button
                    type="button"
                    className="btn-icon"
                    onClick={() => setRenaming(threadTitle(activeConv.title))}
                    title={t('Rename thread')}
                    aria-label={t('Rename thread')}
                  >
                    <Pencil size={15} />
                  </button>
                  <button
                    type="button"
                    className="btn-icon"
                    onClick={() => setArchived(!activeConv.archived)}
                    title={activeConv.archived ? t('Take out of the archive') : t('Archive thread')}
                    aria-label={activeConv.archived ? t('Take out of the archive') : t('Archive thread')}
                  >
                    {activeConv.archived ? <ArchiveRestore size={15} /> : <Archive size={15} />}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="btn-icon"
                  onClick={handleNewChat}
                  title={t('New thread')}
                  aria-label={t('New thread')}
                >
                  <Plus size={15} />
                </button>
              )}
              <button
                type="button"
                className="btn-icon"
                onClick={handleFreshSession}
                title={t('Start fresh context session')}
                aria-label={t('Start fresh context session')}
              >
                <RefreshCw size={15} />
              </button>
              <button
                type="button"
                className="btn-icon"
                onClick={() => onEditAgent(activeAgent)}
                title={t('Agent settings')}
                aria-label={t('Agent settings')}
              >
                <Settings size={15} />
              </button>
            </>
          )}
        </div>
      </header>

      {showThreadStrip && (
        <div className="thread-strip" role="group" aria-label={t('Threads')}>
          {shownThreads.map((thread) => (
            <button
              key={thread.id}
              type="button"
              className={`thread-pill ${thread.id === activeConv.id ? 'active' : ''}`}
              aria-current={thread.id === activeConv.id ? 'true' : undefined}
              onClick={() => setActiveConversationId(thread.id)}
              title={threadName(thread)}
            >
              {thread.archived ? <Archive size={12} aria-label={t('Archived')} /> : null}
              <span>{threadName(thread)}</span>
            </button>
          ))}
          <button type="button" className="thread-pill" onClick={handleNewChat}>
            <Plus size={12} />
            <span>{t('New thread')}</span>
          </button>
          {archivedThreads.length > 0 && (
            <button type="button" className="thread-pill" aria-pressed={showArchive} onClick={() => setShowArchive((s) => !s)}>
              <Archive size={12} />
              <span>
                {showArchive ? t('Hide archive') : t('Archive ({count})', { count: archivedThreads.length })}
              </span>
            </button>
          )}
        </div>
      )}

      <div className={`chat-split ${showBrowser && activeAgent ? 'with-browser' : ''}`}>
        <div className="chat-column">
          <div className="sr-only" role="status">
            {announce}
          </div>
          <div
            className="messages-scroll"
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
                  {activeAgent ? <AgentAvatar agent={activeAgent} size={56} state={liveState} /> : <ThreadLine color={activeConv.room?.color} state={liveState} size="lg" />}
                  <strong>{t('Start a conversation with {name}', { name: title })}</strong>
                  <span className="field-hint" style={{ maxWidth: 440 }}>
                    {t('Ask a question, drop a file, or delegate a task. Every tool action follows your permission rules.')}
                  </span>
                </div>
              )}

              {messages.map((msg) => {
                if (msg.answer) return null;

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
                const msgColor = threadColorCss(senderAgent?.color);

                return (
                  <article key={msg.id} data-message-id={msg.id} className={`msg-row ${msg.role}`}>
                    <div className="msg-head">
                      {msg.role === 'agent' && senderAgent ? (
                        <AgentAvatar agent={senderAgent} size={22} state={msg.status === 'failed' ? 'failed' : msg.status === 'streaming' ? liveState : 'idle'} />
                      ) : null}
                      <span className="msg-sender">
                        {msg.role === 'person'
                          ? t('You')
                          : msg.routine_name
                            ? `${senderAgent?.name || t('Agent')} (${msg.routine_name})`
                            : senderAgent?.name || t('Agent')}
                      </span>
                      <span className="tabular">{formatTime(msg.at)}</span>
                      {msg.pinned && <span className="badge">{t('Pinned')}</span>}
                      {msg.status === 'streaming' && <span className="badge badge-accent">{t('Writing...')}</span>}
                      {ended && <span className={`badge ${ended.badge}`}>{t(ended.label)}</span>}
                    </div>

                    {msg.reply && (
                      <div className="reply-banner" style={{ maxWidth: '85%' }}>
                        <span>{t('Replying to: {text}', {
                          text: msg.reply.deleted ? t('(deleted)') : msg.reply.text?.slice(0, 100) || '',
                        })}</span>
                      </div>
                    )}

                    {msg.role === 'person' ? (
                      <div className="msg-bubble">
                        {msg.blocks.map((b, idx) => renderBlock(msg, b, idx))}
                      </div>
                    ) : (
                      <div
                        className="msg-agent-wrap"
                        style={{ '--agent-color': msgColor } as React.CSSProperties}
                      >
                        <span
                          className={`msg-spine ${msg.status === 'streaming' ? 'streaming' : ''}`}
                          aria-hidden="true"
                        />
                        {msg.blocks.length === 0 && msg.status === 'streaming' ? (
                          <span className="field-hint">{t('Thinking...')}</span>
                        ) : (
                          groupMessageBlocks(msg.blocks).map((group) =>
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

                    {msg.status !== 'streaming' && (
                      <div className="msg-actions">
                        <CopyMessageButton blocks={msg.blocks} />
                        <button
                          type="button"
                          className="btn-icon"
                          style={{ width: 26, height: 26 }}
                          onClick={() => patchDraft(activeConv.id, { reply: { message: msg.id } })}
                          aria-label={t('Reply to message')}
                          title={t('Reply')}
                        >
                          <Reply size={13} />
                        </button>
                        <button
                          type="button"
                          className="btn-icon"
                          style={{ width: 26, height: 26 }}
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
                            style={{ width: 26, height: 26 }}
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
                          style={{ width: 26, height: 26 }}
                          onClick={() => removeMessage(msg)}
                          aria-label={t('Delete message')}
                          title={t('Delete')}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}

              {activeApprovals.map((req) => (
                <ApprovalCard key={req.call} req={req} />
              ))}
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

              {draft.files.length > 0 && (
                <div className="attach-chips">
                  {draft.files.map((f) => (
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

              <div className="composer-box">
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  hidden
                  onChange={(e) => {
                    const files = Array.from(e.target.files || []);
                    if (files.length) void uploadToDraft(activeConv.id, files);
                    e.target.value = '';
                  }}
                />
                <textarea
                  ref={textareaRef}
                  rows={1}
                  className="composer-textarea"
                  aria-label={t('Message {title}', { title })}
                  placeholder={t('Message {title}', { title })}
                  value={draft.text}
                  onChange={(e) => {
                    const val = e.target.value;
                    patchDraft(activeConv.id, { text: val, error: '' });
                    if (activeConv.room) {
                      const next = mentionAt(val, e.target.selectionStart ?? val.length);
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
                    // Enter also picks a word in Japanese, Chinese and Korean keyboards.
                    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
                      e.preventDefault();
                      handleSend();
                    }
                  }}
                />

                <div className="composer-bar">
                  <div className="composer-bar-left">
                    <button
                      type="button"
                      className="composer-attach-btn"
                      disabled={draft.uploading > 0}
                      onClick={() => fileInputRef.current?.click()}
                      aria-label={t('Attach files')}
                      title={t('Attach files')}
                    >
                      <Paperclip size={16} />
                    </button>
                    {!activeConv.room && activeAgent && <ChatModelPicker key={`${activeConv.id}:${activeConv.program || ''}:${activeAgent.id}`} agent={activeAgent} conversation={activeConv} />}
                  </div>
                  <div className="composer-end">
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
                  <button
                    type="submit"
                    className="composer-send"
                    aria-label={t('Send')}
                    title={t('Send')}
                    disabled={draft.uploading > 0 || (!draft.text.trim() && draft.files.length === 0)}
                  >
                    <ArrowUp size={17} />
                  </button>
                  </div>
                </div>
              </div>

              <div className="composer-foot">
                {draft.uploading > 0 ? (
                  <span role="status">{t('Uploading...')}</span>
                ) : (
                  <span>{t('Enter to send, Shift+Enter for a new line')}</span>
                )}
                {activeConv.room && <span>{t('Type @ to mention an agent')}</span>}
              </div>
            </form>
          </div>
        </div>

        {showBrowser && activeAgent && (
          <BrowserPanel
            key={activeAgent.id}
            agentId={activeAgent.id}
            agentName={activeAgent.name}
            onClose={() => setShowBrowser(false)}
          />
        )}
      </div>
      {confirmNode}
      {renaming !== null && (
        <Dialog title={t('Rename thread')} onClose={() => setRenaming(null)} width={420}>
          <form className="modal-form" onSubmit={saveTitle}>
            <div className="field">
              <label className="field-label" htmlFor="thread-title">
                {t('Title')}
              </label>
              <input
                id="thread-title"
                className="input"
                data-autofocus
                required
                maxLength={120}
                value={renaming}
                onChange={(e) => setRenaming(e.target.value)}
              />
              <span className="field-hint">{t('A title of your own is never changed automatically.')}</span>
            </div>
            <div className="modal-foot">
              <button type="button" className="btn" onClick={() => setRenaming(null)}>
                {t('Cancel')}
              </button>
              <button type="submit" className="btn btn-primary" disabled={!renaming.trim()}>
                {t('Save')}
              </button>
            </div>
          </form>
        </Dialog>
      )}
    </div>
  );
};
