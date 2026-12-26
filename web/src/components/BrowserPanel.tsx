import React, { useEffect, useRef, useState } from 'react';
import { Globe, Hand, Keyboard, Play, Square, X } from 'lucide-react';
import { useWeave } from '../state/store';

interface BrowserPanelProps {
  agentId: string;
  agentName: string;
  onClose: () => void;
}

export const BrowserPanel: React.FC<BrowserPanelProps> = ({ agentId, agentName, onClose }) => {
  const { browserStates, browserFrames, cmd, demoMode, pushToast } = useWeave();
  const state = browserStates[agentId];
  const frame = browserFrames[agentId];

  const imgRef = useRef<HTMLImageElement | null>(null);
  const [textInput, setTextInput] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (demoMode) return;
    cmd('browser.watch', { agent: agentId, on: true, open: true, width: 1280, height: 800 }).catch(
      (err) => {
        pushToast('Browser view', err instanceof Error ? err.message : 'Browser unavailable', 'info');
      }
    );
    return () => {
      cmd('browser.watch', { agent: agentId, on: false }).catch(() => {});
    };
  }, [agentId, cmd, demoMode, pushToast]);

  const toggleTakeOver = async () => {
    if (demoMode) return;
    setBusy(true);
    try {
      if (state?.person) {
        await cmd('browser.give', { agent: agentId });
      } else {
        await cmd('browser.take', { agent: agentId });
      }
    } catch (err) {
      pushToast('Browser control', err instanceof Error ? err.message : 'Action failed', 'bad');
    } finally {
      setBusy(false);
    }
  };

  const handleImageClick = (e: React.MouseEvent<HTMLImageElement>) => {
    if (!state?.person || !frame || !imgRef.current || demoMode) return;
    const rect = imgRef.current.getBoundingClientRect();
    const x = Math.round(((e.clientX - rect.left) / rect.width) * frame.width);
    const y = Math.round(((e.clientY - rect.top) / rect.height) * frame.height);
    cmd('browser.input', { agent: agentId, kind: 'click', x, y }).catch(() => {});
  };

  const handleWheel = (e: React.WheelEvent<HTMLImageElement>) => {
    if (!state?.person || !frame || !imgRef.current || demoMode) return;
    const rect = imgRef.current.getBoundingClientRect();
    const x = Math.round(((e.clientX - rect.left) / rect.width) * frame.width);
    const y = Math.round(((e.clientY - rect.top) / rect.height) * frame.height);
    cmd('browser.input', { agent: agentId, kind: 'wheel', x, y, dy: Math.round(e.deltaY) }).catch(() => {});
  };

  const sendTypedText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!textInput || !state?.person || demoMode) return;
    try {
      await cmd('browser.input', { agent: agentId, kind: 'text', text: textInput });
      setTextInput('');
    } catch (err) {
      pushToast('Browser input', err instanceof Error ? err.message : 'Could not type', 'bad');
    }
  };

  const sendKey = (key: string) => {
    if (!state?.person || demoMode) return;
    cmd('browser.input', { agent: agentId, kind: 'key', key }).catch(() => {});
  };

  return (
    <section className="browser-panel" aria-label={`Live browser for ${agentName}`}>
      <div className="browser-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <Globe size={15} style={{ color: 'var(--accent)', flexShrink: 0 }} />
          <strong style={{ fontSize: 13.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {agentName} Browser
          </strong>
          {state?.person ? (
            <span className="badge badge-accent">You have control</span>
          ) : state?.open ? (
            <span className="badge badge-ok">Live</span>
          ) : (
            <span className="badge">Idle</span>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            type="button"
            className={`btn btn-sm ${state?.person ? 'btn-primary' : ''}`}
            disabled={busy || !state?.open || demoMode}
            onClick={toggleTakeOver}
          >
            {state?.person ? <Play size={13} /> : <Hand size={13} />}
            <span>{state?.person ? 'Hand back' : 'Take over'}</span>
          </button>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Close browser panel">
            <X size={16} />
          </button>
        </div>
      </div>

      {state?.asked && (
        <div className="alert-box info" style={{ margin: '10px 12px 0' }}>
          <strong>Agent needs your help:</strong> {state.asked}
        </div>
      )}

      <div className="browser-stage">
        {frame ? (
          <img
            ref={imgRef}
            src={frame.url}
            alt={`Live screen of ${agentName}'s browser`}
            className={`browser-canvas ${state?.person ? 'controlling' : ''}`}
            onClick={handleImageClick}
            onWheel={handleWheel}
          />
        ) : (
          <div className="empty-state" style={{ maxWidth: 320 }}>
            <Globe size={24} style={{ color: 'var(--ink-3)' }} />
            <div>
              <strong>{demoMode ? 'Live browser requires a connected server' : 'Browser is idle'}</strong>
              <p style={{ margin: '6px 0 0', fontSize: 12.5 }}>
                {demoMode
                  ? 'Connect Weave to a running server to watch live JPEG streams and take over logins or CAPTCHAs.'
                  : 'Frames appear here automatically as soon as the agent opens a page.'}
              </p>
            </div>
          </div>
        )}
      </div>

      {state?.person && (
        <form className="browser-controls" onSubmit={sendTypedText}>
          <Keyboard size={15} style={{ color: 'var(--ink-3)', flexShrink: 0 }} />
          <input
            type="text"
            className="input"
            style={{ flex: 1, minHeight: 30, padding: '5px 9px' }}
            placeholder="Type text into focused field..."
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
          />
          <button type="submit" className="btn btn-sm btn-primary">
            Type
          </button>
          <button type="button" className="btn btn-sm" onClick={() => sendKey('Enter')}>
            Enter
          </button>
          <button type="button" className="btn btn-sm" onClick={() => sendKey('Tab')}>
            Tab
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => cmd('browser.record', { agent: agentId, on: !state.recording }).catch(() => {})}
          >
            <Square size={12} />
            <span>{state.recording ? `Stop rec (${state.steps || 0})` : 'Record skill'}</span>
          </button>
        </form>
      )}
    </section>
  );
};
