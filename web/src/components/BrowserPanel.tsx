import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, Globe, Hand, Keyboard, Play, Square, X } from 'lucide-react';
import { errorText } from '../lib/format';
import { useBrowserFrame } from '../lib/frames';
import { useWeave } from '../state/store';
import { msg, t } from '../i18n';

interface BrowserPanelProps {
  agentId: string;
  agentName: string;
  onClose: () => void;
}

const KEYS = new Set([
  'Enter',
  'Tab',
  'Escape',
  'Backspace',
  'Delete',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Home',
  'End',
  'PageUp',
  'PageDown',
]);

const KEY_BUTTONS: { key: string; label: string; name?: string }[] = [
  { key: 'Enter', label: 'Enter' },
  { key: 'Tab', label: 'Tab' },
  { key: 'Escape', label: msg('Esc'), name: 'Escape' },
  { key: 'Backspace', label: 'Backspace' },
  { key: 'ArrowLeft', label: '\u2190', name: msg('Left arrow') },
  { key: 'ArrowUp', label: '\u2191', name: msg('Up arrow') },
  { key: 'ArrowDown', label: '\u2193', name: msg('Down arrow') },
  { key: 'ArrowRight', label: '\u2192', name: msg('Right arrow') },
];

const WHEEL_EVERY_MS = 80;

/** What one key press sends, or null when it stays in this page. */
export function keyInput(e: {
  key: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  metaKey: boolean;
}): Record<string, unknown> | null {
  // Tab leaves the picture, so the keyboard never gets stuck in it. The button sends one.
  if (e.key === 'Tab') return null;
  const single = [...e.key].length === 1;
  const command = e.ctrlKey || e.metaKey || (e.altKey && !single);
  if (single && !command) return { kind: 'text', text: e.key };
  if (!single && !KEYS.has(e.key)) return null;
  const modifiers = [
    e.shiftKey && 'shift',
    e.ctrlKey && 'ctrl',
    e.altKey && 'alt',
    e.metaKey && 'meta',
  ].filter(Boolean);
  return { kind: 'key', key: e.key === ' ' ? 'Space' : e.key, ...(modifiers.length ? { modifiers } : {}) };
}

export const BrowserPanel: React.FC<BrowserPanelProps> = ({ agentId, agentName, onClose }) => {
  const { browserStates, cmd, demoMode, wsStatus } = useWeave();
  const state = browserStates[agentId];
  const frame = useBrowserFrame(agentId);
  const person = Boolean(state?.person);

  const imgRef = useRef<HTMLImageElement | null>(null);
  const [textInput, setTextInput] = useState('');
  const [hidden, setHidden] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const personRef = useRef(person);
  useEffect(() => {
    personRef.current = person;
    if (!person) setTextInput('');
  }, [person]);

  // The server forgets who was watching when the connection drops, so ask again on every connect.
  useEffect(() => {
    if (demoMode || wsStatus !== 'connected') return;
    let active = true;
    cmd('browser.watch', { agent: agentId, on: true, open: true, width: 1280, height: 800 })
      .then(() => active && setError(''))
      .catch((err) => active && setError(errorText(err, t('The browser is not available.'))));
    return () => {
      active = false;
    };
  }, [agentId, cmd, demoMode, wsStatus]);

  // Leaving the panel gives control back, or the agent would wait for a person who is gone.
  useEffect(() => {
    if (demoMode) return;
    return () => {
      if (personRef.current) cmd('browser.give', { agent: agentId }).catch(() => {});
      cmd('browser.watch', { agent: agentId, on: false }).catch(() => {});
    };
  }, [agentId, cmd, demoMode]);

  const run = useCallback(
    async (name: string, args: Record<string, unknown> = {}) => {
      if (demoMode) return false;
      try {
        await cmd(name, { agent: agentId, ...args });
        setError('');
        return true;
      } catch (err) {
        setError(errorText(err));
        return false;
      }
    },
    [agentId, cmd, demoMode]
  );

  const toggleTakeOver = async () => {
    setBusy(true);
    await run(person ? 'browser.give' : 'browser.take');
    setBusy(false);
  };

  const point = useCallback(
    (clientX: number, clientY: number) => {
      const rect = imgRef.current?.getBoundingClientRect();
      if (!rect?.width || !rect.height || !frame) return null;
      return {
        x: Math.round(((clientX - rect.left) / rect.width) * frame.width),
        y: Math.round(((clientY - rect.top) / rect.height) * frame.height),
      };
    },
    [frame]
  );
  const pointRef = useRef(point);
  pointRef.current = point;

  // React listens to the wheel passively, which would scroll this page as well.
  // Turns are added up and sent at most once every WHEEL_EVERY_MS.
  const hasFrame = Boolean(frame);
  useEffect(() => {
    const img = imgRef.current;
    if (!img || !person || demoMode) return;
    let total = 0;
    let at: { x: number; y: number } | null = null;
    let timer: number | undefined;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      total += e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      at = pointRef.current(e.clientX, e.clientY);
      if (timer !== undefined) return;
      timer = window.setTimeout(() => {
        timer = undefined;
        const dy = Math.max(-2000, Math.min(2000, Math.round(total)));
        total = 0;
        if (at && dy) void run('browser.input', { kind: 'wheel', ...at, dy });
      }, WHEEL_EVERY_MS);
    };
    img.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      img.removeEventListener('wheel', onWheel);
      window.clearTimeout(timer);
    };
  }, [person, hasFrame, demoMode, run]);

  const handleImageClick = (e: React.MouseEvent<HTMLImageElement>) => {
    const at = person ? point(e.clientX, e.clientY) : null;
    if (at) void run('browser.input', { kind: 'click', ...at });
  };

  const handleImageKey = (e: React.KeyboardEvent) => {
    if (!person || e.nativeEvent.isComposing) return;
    const input = keyInput(e);
    if (!input) return;
    e.preventDefault();
    e.stopPropagation();
    void run('browser.input', input);
  };

  const sendTypedText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!textInput || !person) return;
    const text = textInput;
    if (await run('browser.input', { kind: 'text', text })) {
      setTextInput((now) => (now === text ? '' : now));
    }
  };

  return (
    <section className="browser-panel" aria-label={t('Live browser for {agentName}', { agentName })}>
      <div className="browser-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <Globe size={15} style={{ color: 'var(--accent)', flexShrink: 0 }} />
          <strong style={{ fontSize: 13.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {t('{agentName} Browser', { agentName })}
          </strong>
          {person ? (
            <span className="badge badge-accent">{t('You have control')}</span>
          ) : state?.open ? (
            <span className="badge badge-ok">{t('Live')}</span>
          ) : (
            <span className="badge">{t('Idle')}</span>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            type="button"
            className={`btn btn-sm ${person ? 'btn-primary' : ''}`}
            disabled={busy || !state?.open || demoMode}
            onClick={toggleTakeOver}
          >
            {person ? <Play size={13} /> : <Hand size={13} />}
            <span>{person ? t('Hand back') : t('Take over')}</span>
          </button>
          <button type="button" className="btn-icon" onClick={onClose} aria-label={t('Close browser panel')}>
            <X size={16} />
          </button>
        </div>
      </div>

      {state?.asked && (
        <div className="alert-box info" style={{ margin: '10px 12px 0' }}>
          <strong>{t('Agent needs your help:')}</strong> {state.asked}
        </div>
      )}
      {error && (
        <div className="alert-box" role="alert" style={{ margin: '10px 12px 0' }}>
          {error}
        </div>
      )}

      <div className="browser-stage">
        {frame ? (
          <img
            ref={imgRef}
            src={frame.url}
            alt={
              person
                ? t('{agentName}\'s browser, under your control. Click, scroll or type. Press Tab to leave.', { agentName })
                : t('Live screen of {agentName}\'s browser', { agentName })
            }
            className={`browser-canvas ${person ? 'controlling' : ''}`}
            tabIndex={person ? 0 : undefined}
            onClick={handleImageClick}
            onKeyDown={handleImageKey}
          />
        ) : (
          <div className="empty-state" style={{ maxWidth: 320 }}>
            <Globe size={24} style={{ color: 'var(--ink-3)' }} />
            <div>
              <strong>{demoMode ? t('Live browser requires a connected server') : t('Browser is idle')}</strong>
              <p style={{ margin: '6px 0 0', fontSize: 12.5 }}>
                {demoMode
                  ? t('Connect Weave to a running server to watch the screen and take over logins or CAPTCHAs.')
                  : t('The screen appears here as soon as the agent opens a page.')}
              </p>
            </div>
          </div>
        )}
      </div>

      {person && (
        <div className="browser-controls">
          <form className="browser-type" onSubmit={sendTypedText} autoComplete="off">
            <Keyboard size={15} style={{ color: 'var(--ink-3)', flexShrink: 0 }} />
            <input
              type={hidden ? 'password' : 'text'}
              className="input"
              aria-label={t('Text for the field that has focus in the agent\'s browser')}
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              data-1p-ignore
              data-lpignore="true"
              placeholder={t('Type into the focused field')}
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
            />
            <button
              type="button"
              className="btn-icon"
              onClick={() => setHidden((h) => !h)}
              aria-pressed={!hidden}
              aria-label={t('Show typed text')}
              title={hidden ? t('Show typed text') : t('Hide typed text')}
            >
              {hidden ? <Eye size={15} /> : <EyeOff size={15} />}
            </button>
            <button type="submit" className="btn btn-sm btn-primary" disabled={!textInput}>
              {t('Type it')}
            </button>
          </form>
          <div className="browser-keys">
            {KEY_BUTTONS.map((k) => (
              <button
                key={k.key}
                type="button"
                className="btn btn-sm"
                aria-label={k.name && t(k.name)}
                title={k.name && t(k.name)}
                onClick={() => run('browser.input', { kind: 'key', key: k.key })}
              >
                {t(k.label)}
              </button>
            ))}
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => run('browser.record', { on: !state?.recording })}
            >
              <Square size={12} />
              <span>{state?.recording ? t('Stop recording ({steps})', { steps: state.steps || 0 }) : t('Record skill')}</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
