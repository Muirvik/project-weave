import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  ChevronDown,
  ChevronRight,
  GitBranch,
  Globe,
  Menu,
  Paperclip,
  Pin,
  Plus,
  RefreshCw,
  Reply,
  Settings,
  ShieldAlert,
  Sparkles,
  Square,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import { uploadFile } from '../lib/api';
import { formatBytes, formatNumber, formatTime, threadColorCss } from '../lib/format';
import { useWeave } from '../state/store';
import type { Agent, ApprovalRequest, Message, MessageBlock, UploadedFile } from '../types/protocol';
import { BrowserPanel } from './BrowserPanel';
import { Markdown } from './Markdown';

interface ChatViewProps {
  onOpenMenu: () => void;
  onEditAgent: (agent: Agent) => void;
  onCreateAgent: () => void;
}

const ThoughtBlock: React.FC<{ text: string }> = ({ text }) => {
  const [open, setOpen] = useState(false);
  return (
    <div className="thought-box">
      <button type="button" className="thought-toggle" onClick={() => setOpen((o) => !o)}>
        <span className="thought-toggle-left">
          {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          <span>Reasoning</span>
        </span>
        <span className="field-hint">{open ? 'Hide' : 'Show'}</span>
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
      ? tc.doing || tc.title || tc.name || 'Running tool'
      : tc.did || tc.title || tc.name || 'Tool finished'
    : `Tool call ${callId}`;

  const statusBadge =
    tc?.status === 'running'
      ? 'badge-warn'
      : tc?.status === 'failed' || tc?.status === 'denied'
        ? 'badge-bad'
        : 'badge-ok';

  return (
    <div className="tool-box">
      <button type="button" className="tool-toggle" onClick={() => setOpen((o) => !o)}>
        <span className="tool-toggle-left">
          <Terminal size={13} style={{ flexShrink: 0 }} />
          <span className="tool-title-text">{label}</span>
        </span>
        <span className={`badge ${statusBadge}`}>{tc?.status || 'done'}</span>
      </button>
      {open && tc && (
        <div className="tool-detail">
          {tc.input !== undefined && (
            <>
              <div className="field-hint" style={{ marginBottom: 4 }}>
                Input
              </div>
              <pre>{typeof tc.input === 'string' ? tc.input : JSON.stringify(tc.input, null, 2)}</pre>
            </>
          )}
          {tc.output !== undefined && (
            <>
              <div className="field-hint" style={{ margin: '8px 0 4px' }}>
                Output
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
  if (req.answered) {
    return (
      <div className="action-card">
        <div className="action-card-head">
          <span className="action-card-title">{req.title}</span>
          <span className={`badge ${req.allowed ? 'badge-ok' : 'badge-bad'}`}>
            {req.allowed ? 'Allowed' : 'Denied'}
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

  return (
    <div className={`action-card ${req.risky ? 'risky' : ''}`}>
      <div className="action-card-head">
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          <ShieldAlert size={16} style={{ color: req.risky ? 'var(--bad)' : 'var(--warn)' }} />
          <span className="action-card-title">{req.title}</span>
        </span>
        {req.risky && <span className="badge badge-bad">Risky</span>}
      </div>
      {detailStr && <pre className="action-card-code">{detailStr}</pre>}
      <div className="action-card-footer">
        <button type="button" className="btn btn-primary btn-sm" onClick={() => approveCall(req.call, true)}>
          {req.yes || 'Allow'}
        </button>
        {req.secret && (
          <>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => approveCall(req.call, true, { once: true })}
            >
              Allow once
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => approveCall(req.call, true, { every: true })}
            >
              Allow every agent
            </button>
          </>
        )}
        {!req.secret && req.can_always && !req.risky && (
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => approveCall(req.call, true, { always: true })}
          >
            Always allow
          </button>
        )}
        <button type="button" className="btn btn-danger btn-sm" onClick={() => approveCall(req.call, false)}>
          {req.no || 'Deny'}
        </button>
      </div>
    </div>
  );
};

const InteractiveCardBlock: React.FC<{
  msg: Message;
  card: Record<string, unknown>;
}> = ({ msg, card }) => {
  const { cmd, sendMessage, pushToast } = useWeave();
  const type = String(card.type || '');
  const title = String(card.title || 'Action');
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
          <span className="badge badge-ok">Answered: {chosen}</span>
        ) : (
          <div className="action-card-footer">
            {options.map((opt) => (
              <button
                key={opt}
                type="button"
                className="btn btn-sm"
                onClick={() =>
                  sendMessage(msg.conversation, opt, {
                    answer: { message: msg.id, card: String(card.id || '') },
                  })
                }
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
              label: String(card.name || 'Secret value'),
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
            <span className="badge">{state}</span>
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
        pushToast('Secret submitted', 'Sent directly without entering chat.', 'ok');
      } catch (err) {
        pushToast('Secret error', err instanceof Error ? err.message : 'Failed', 'bad');
      } finally {
        setBusy(false);
      }
    };

    return (
      <form className="action-card" onSubmit={submitSecret}>
        <div className="action-card-title">{title}</div>
        <span className="field-hint">
          Values go directly to the sealed vault or browser field and never enter the chat or model.
        </span>
        {fields.map((f, idx) => (
          <div className="field" key={idx}>
            <label className="field-label">{f.label || `Field ${idx + 1}`}</label>
            <input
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
            {type === 'secret_ask' ? 'Fill securely' : 'Save to vault'}
          </button>
          <button
            type="button"
            className="btn btn-sm"
            disabled={busy}
            onClick={() =>
              type === 'secret_ask'
                ? cmd('browser.secret', { agent: String(card.agent || msg.agent || ''), fields: [] }).catch(() => {})
                : cmd('secret.answer', { call: String(card.call || ''), answer: 'not_now' }).catch(() => {})
            }
          >
            Not now
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="action-card">
      <div className="action-card-head">
        <span className="action-card-title">{title}</span>
        {state && <span className="badge">{state}</span>}
      </div>
      {typeof card.why === 'string' && <p style={{ margin: 0, fontSize: 13 }}>{card.why}</p>}
    </div>
  );
};

export const ChatView: React.FC<ChatViewProps> = ({ onOpenMenu, onEditAgent, onCreateAgent }) => {
  const {
    session,
    demoMode,
    agents,
    conversations,
    activeConversationId,
    setActiveConversationId,
    messagesByConv,
    runs,
    approvals,
    browserStates,
    sendMessage,
    cancelRun,
    loadConversationMessages,
    cmd,
    pushToast,
  } = useWeave();

  const [draft, setDraft] = useState('');
  const [attachments, setAttachments] = useState<UploadedFile[]>([]);
  const [uploading, setUploading] = useState(false);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [showBrowser, setShowBrowser] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  const activeConv = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) || null,
    [conversations, activeConversationId]
  );

  const activeAgent = useMemo(
    () => (activeConv && !activeConv.room ? agents.find((a) => a.id === activeConv.agent) || null : null),
    [agents, activeConv]
  );

  const agentThreads = useMemo(() => {
    if (!activeAgent) return [];
    return conversations
      .filter((c) => c.agent === activeAgent.id && !c.room && !c.side)
      .sort((a, b) => (b.main ? 1 : 0) - (a.main ? 1 : 0) || (b.at || 0) - (a.at || 0));
  }, [conversations, activeAgent]);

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

  const activeApprovals = useMemo(() => {
    const runIds = new Set(
      Object.values(runs)
        .filter((r) => activeConv && r.conversation === activeConv.id)
        .map((r) => r.run)
    );
    return Object.values(approvals).filter(
      (a) => !a.answered && (runIds.has(a.run) || demoMode)
    );
  }, [approvals, runs, activeConv, demoMode]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'auto' });
  }, [activeConversationId, messages.length]);

  useEffect(() => {
    if (activeConv?.partial && messages.length === 0) {
      loadConversationMessages(activeConv.id).catch(() => {});
    }
  }, [activeConv, messages.length, loadConversationMessages]);

  const handleUpload = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    if (demoMode) {
      pushToast('Upload unavailable in preview', 'Connect to a live Weave server to attach files.', 'info');
      return;
    }
    if (!session) return;
    setUploading(true);
    try {
      for (const file of Array.from(fileList)) {
        const uploaded = await uploadFile(session.baseUrl, session.token, file);
        setAttachments((prev) => [...prev, uploaded]);
      }
    } catch (err) {
      pushToast('Upload failed', err instanceof Error ? err.message : 'Could not upload file', 'bad');
    } finally {
      setUploading(false);
    }
  };

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!activeConv) return;
    const text = draft.trim();
    if (!text && attachments.length === 0) return;

    const filesToSend = [...attachments];
    const replyTarget = replyTo;
    setDraft('');
    setAttachments([]);
    setReplyTo(null);

    try {
      await sendMessage(activeConv.id, text, {
        files: filesToSend,
        reply: replyTarget ? { message: replyTarget.id } : undefined,
      });
    } catch (err) {
      setDraft(text);
      setAttachments(filesToSend);
      pushToast('Send failed', err instanceof Error ? err.message : 'Could not send message', 'bad');
    }
  };

  const handleNewChat = async () => {
    if (!activeAgent) return;
    try {
      const res = await cmd<{ conversation?: { id: string } | string }>('conversation.create', {
        agent: activeAgent.id,
        title: `Thread ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
      });
      const id = typeof res?.conversation === 'string' ? res.conversation : res?.conversation?.id;
      if (id) setActiveConversationId(id);
    } catch (err) {
      pushToast('New chat failed', err instanceof Error ? err.message : 'Failed', 'bad');
    }
  };

  const handleFreshSession = async () => {
    if (!activeConv) return;
    try {
      await cmd('conversation.fresh', { conversation: activeConv.id });
      pushToast('Fresh session', 'Next turn starts with a clean context window.', 'ok');
    } catch (err) {
      pushToast('Action failed', err instanceof Error ? err.message : 'Failed', 'bad');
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
          <strong style={{ fontSize: 12.5 }}>Plan</strong>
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
                {entry.status}
              </span>
              <span>{entry.content}</span>
            </div>
          ))}
        </div>
      );
    }
    if (block.kind === 'file') {
      return (
        <div key={idx} className="attach-chip">
          <Paperclip size={13} />
          <span>{block.name || 'Attachment'}</span>
          {block.size ? <span className="field-hint tabular">({formatBytes(block.size)})</span> : null}
        </div>
      );
    }
    if (block.kind === 'card' && block.card) {
      return <InteractiveCardBlock key={idx} msg={msg} card={block.card} />;
    }
    if (block.kind === 'notice' && block.text) {
      return (
        <div key={idx} className="field-hint">
          {block.text}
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
              aria-label="Open navigation"
            >
              <Menu size={18} />
            </button>
            <h1 className="topbar-title">Weave Workspace</h1>
          </div>
        </header>
        <div className="page-scroll">
          <div className="page-inner">
            <div className="empty-state" style={{ marginTop: 40 }}>
              <Sparkles size={26} style={{ color: 'var(--accent)' }} />
              <h2 className="page-title" style={{ fontSize: 18 }}>
                Pick an agent or create one to begin
              </h2>
              <p className="page-desc" style={{ maxWidth: 460 }}>
                Every agent gets its own memory, sealed secrets access, browser profile, and routines.
              </p>
              <button type="button" className="btn btn-primary" onClick={onCreateAgent}>
                <Plus size={15} />
                <span>Create agent</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const title = activeConv.room ? activeConv.room.name : activeAgent?.name || activeConv.title || 'Chat';
  const accentColor = activeConv.room
    ? threadColorCss(activeConv.room.color)
    : threadColorCss(activeAgent?.color);
  const ctxUsed = activeConv.context?.used || 0;
  const ctxSize = activeConv.context?.size || 0;
  const ctxPct = ctxSize > 0 ? Math.min(100, Math.round((ctxUsed / ctxSize) * 100)) : 0;
  const browserOpen = activeAgent ? browserStates[activeAgent.id]?.open : false;

  return (
    <div className="main-stage">
      <header className="topbar">
        <div className="topbar-left">
          <button
            type="button"
            className="btn-icon mobile-menu-btn"
            onClick={onOpenMenu}
            aria-label="Open navigation"
          >
            <Menu size={18} />
          </button>
          <span className="thread-bar" style={{ background: accentColor, height: 22 }} aria-hidden="true" />
          <div className="topbar-title-wrap">
            <h1 className="topbar-title">{title}</h1>
            <span className="topbar-sub tabular">
              {activeConv.room
                ? `${activeConv.room.members.length} agents in group chat`
                : [
                    activeConv.program || activeAgent?.acp_agent || 'default brain',
                    activeConv.model_now ? `model: ${activeConv.model_now}` : '',
                    ctxSize > 0 ? `context ${ctxPct}% (${formatNumber(ctxUsed)})` : '',
                  ]
                    .filter(Boolean)
                    .join(' | ')}
            </span>
          </div>
        </div>

        <div className="topbar-actions">
          {activeAgent && (
            <>
              <button
                type="button"
                className={`btn btn-sm ${showBrowser ? 'btn-primary' : ''}`}
                onClick={() => setShowBrowser((s) => !s)}
                title="Watch or take over the agent's browser"
              >
                <Globe size={14} />
                <span>{browserOpen ? 'Browser (live)' : 'Browser'}</span>
              </button>
              <button
                type="button"
                className="btn-icon"
                onClick={handleFreshSession}
                title="Start fresh context session"
                aria-label="Start fresh context session"
              >
                <RefreshCw size={15} />
              </button>
              <button
                type="button"
                className="btn-icon"
                onClick={() => onEditAgent(activeAgent)}
                title="Agent settings"
                aria-label="Agent settings"
              >
                <Settings size={15} />
              </button>
            </>
          )}
        </div>
      </header>

      {activeAgent && agentThreads.length > 0 && (
        <div className="thread-strip" aria-label="Conversation threads">
          {agentThreads.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`thread-pill ${t.id === activeConv.id ? 'active' : ''}`}
              onClick={() => setActiveConversationId(t.id)}
              title={t.title || (t.main ? 'Main chat' : 'Thread')}
            >
              <span>{t.main ? t.title || 'Main chat' : t.title || 'Branch'}</span>
            </button>
          ))}
          <button type="button" className="thread-pill" onClick={handleNewChat}>
            <Plus size={12} />
            <span>New thread</span>
          </button>
        </div>
      )}

      <div className={`chat-split ${showBrowser && activeAgent ? 'with-browser' : ''}`}>
        <div className="chat-column">
          <div className="messages-scroll" aria-live="polite">
            <div className="messages-inner">
              {messages.length >= 50 && (
                <div style={{ textAlign: 'center' }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={loadingOlder}
                    onClick={async () => {
                      setLoadingOlder(true);
                      await loadConversationMessages(activeConv.id, messages[0]?.id).catch(() => {});
                      setLoadingOlder(false);
                    }}
                  >
                    {loadingOlder ? 'Loading...' : 'Load earlier messages'}
                  </button>
                </div>
              )}

              {messages.length === 0 && (
                <div className="empty-state">
                  <Sparkles size={22} style={{ color: accentColor }} />
                  <strong>Start a conversation with {title}</strong>
                  <span className="field-hint">
                    Ask a question, drop a file, or delegate a task. Every tool action follows your permission rules.
                  </span>
                </div>
              )}

              {messages.map((msg) => {
                if (msg.answer) return null;

                if (msg.role === 'loom') {
                  const first = msg.blocks[0];
                  if (first?.kind === 'mark') {
                    return (
                      <div key={msg.id} className="msg-mark">
                        <span>
                          {first.mark === 'compacted'
                            ? 'Context compacted'
                            : first.mark === 'fresh'
                              ? 'Fresh session started'
                              : first.text || first.mark}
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
                      <span>Message deleted</span>
                    </div>
                  );
                }

                const senderAgent = msg.agent ? agents.find((a) => a.id === msg.agent) : activeAgent;
                const msgColor = threadColorCss(senderAgent?.color);

                return (
                  <article key={msg.id} className={`msg-row ${msg.role}`}>
                    <div className="msg-head">
                      <span className="msg-sender">
                        {msg.role === 'person'
                          ? 'You'
                          : msg.routine_name
                            ? `${senderAgent?.name || 'Agent'} (${msg.routine_name})`
                            : senderAgent?.name || 'Agent'}
                      </span>
                      <span className="tabular">{formatTime(msg.at)}</span>
                      {msg.pinned && <span className="badge">Pinned</span>}
                      {msg.status === 'streaming' && <span className="badge badge-accent">Writing...</span>}
                    </div>

                    {msg.reply && (
                      <div className="reply-banner" style={{ maxWidth: '85%' }}>
                        <span>Replying to: {msg.reply.deleted ? '(deleted)' : msg.reply.text?.slice(0, 100)}</span>
                      </div>
                    )}

                    {msg.role === 'person' ? (
                      <div className="msg-bubble">
                        {msg.blocks.map((b, idx) => renderBlock(msg, b, idx))}
                      </div>
                    ) : (
                      <div
                        className="msg-agent-body"
                        style={{ '--agent-color': msgColor } as React.CSSProperties}
                      >
                        {msg.blocks.length === 0 && msg.status === 'streaming' ? (
                          <span className="field-hint">Thinking...</span>
                        ) : (
                          msg.blocks.map((b, idx) => renderBlock(msg, b, idx))
                        )}
                        {msg.sources && msg.sources.length > 0 && (
                          <div className="attach-chips">
                            {msg.sources.map((s, sIdx) => (
                              <a
                                key={sIdx}
                                href={s.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="badge"
                              >
                                {s.title || s.site || s.url}
                              </a>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {msg.status !== 'streaming' && (
                      <div className="msg-actions">
                        <button
                          type="button"
                          className="btn-icon"
                          style={{ width: 26, height: 26 }}
                          onClick={() => setReplyTo(msg)}
                          aria-label="Reply to message"
                          title="Reply"
                        >
                          <Reply size={13} />
                        </button>
                        <button
                          type="button"
                          className="btn-icon"
                          style={{ width: 26, height: 26 }}
                          onClick={() =>
                            cmd('message.pin', { message: msg.id, pinned: !msg.pinned }).catch(() => {})
                          }
                          aria-label={msg.pinned ? 'Unpin message' : 'Pin message'}
                          title={msg.pinned ? 'Unpin' : 'Pin'}
                        >
                          <Pin size={13} />
                        </button>
                        {!activeConv.room && (
                          <button
                            type="button"
                            className="btn-icon"
                            style={{ width: 26, height: 26 }}
                            onClick={async () => {
                              try {
                                const res = await cmd<{ conversation?: { id: string } | string }>(
                                  'conversation.branch',
                                  { message: msg.id }
                                );
                                const id =
                                  typeof res?.conversation === 'string'
                                    ? res.conversation
                                    : res?.conversation?.id;
                                if (id) setActiveConversationId(id);
                              } catch (err) {
                                pushToast('Branch failed', err instanceof Error ? err.message : 'Failed', 'bad');
                              }
                            }}
                            aria-label="Branch chat from here"
                            title="Branch from here"
                          >
                            <GitBranch size={13} />
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn-icon"
                          style={{ width: 26, height: 26 }}
                          onClick={() => cmd('message.delete', { message: msg.id }).catch(() => {})}
                          aria-label="Delete message"
                          title="Delete"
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

              <div ref={endRef} />
            </div>
          </div>

          <div className="composer-area">
            <form className="composer-inner" onSubmit={handleSend}>
              {replyTo && (
                <div className="reply-banner">
                  <span>
                    Replying to {replyTo.role === 'person' ? 'your message' : 'agent reply'}
                  </span>
                  <button
                    type="button"
                    className="btn-icon"
                    style={{ width: 24, height: 24 }}
                    onClick={() => setReplyTo(null)}
                    aria-label="Cancel reply"
                  >
                    <X size={13} />
                  </button>
                </div>
              )}

              {attachments.length > 0 && (
                <div className="attach-chips">
                  {attachments.map((f) => (
                    <span key={f.file} className="attach-chip">
                      <Paperclip size={12} />
                      <span>{f.name}</span>
                      <button
                        type="button"
                        onClick={() => setAttachments((prev) => prev.filter((x) => x.file !== f.file))}
                        aria-label={`Remove ${f.name}`}
                      >
                        <X size={12} />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <div className="composer-box">
                <textarea
                  className="composer-textarea"
                  placeholder={`Message ${title}... (Enter to send, Shift+Enter for new line)`}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSend();
                    }
                  }}
                />
                <div className="composer-bar">
                  <div className="composer-tools">
                    <input
                      ref={fileInputRef}
                      type="file"
                      multiple
                      hidden
                      onChange={(e) => {
                        handleUpload(e.target.files);
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      className="btn-icon"
                      disabled={uploading}
                      onClick={() => fileInputRef.current?.click()}
                      aria-label="Attach files"
                      title="Attach files"
                    >
                      <Paperclip size={16} />
                    </button>
                    {uploading && <span className="field-hint">Uploading...</span>}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    {activeRun && (
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={() => cancelRun(activeRun.run)}
                      >
                        <Square size={12} />
                        <span>Stop</span>
                      </button>
                    )}
                    <button
                      type="submit"
                      className="btn btn-primary btn-sm"
                      disabled={!draft.trim() && attachments.length === 0}
                    >
                      <ArrowUp size={15} />
                      <span>Send</span>
                    </button>
                  </div>
                </div>
              </div>
            </form>
          </div>
        </div>

        {showBrowser && activeAgent && (
          <BrowserPanel
            agentId={activeAgent.id}
            agentName={activeAgent.name}
            onClose={() => setShowBrowser(false)}
          />
        )}
      </div>
    </div>
  );
};
