import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppWindow, BookmarkPlus, Globe, ShieldAlert } from 'lucide-react';
import type { WeftView } from '../types/protocol';
import { fetchAuthBlobUrl, uploadFile } from '../lib/api';
import { errorText, randomId } from '../lib/format';
import { safeHttpUrl } from '../lib/url';
import {
  collectWeftFileShas,
  ensureWeft,
  getWeft,
  setViewVisible,
  subscribeWeftFrame,
  subscribeWeftInvalid,
  viewKey,
  viewNeedsWatch,
  WEFT_VERSION,
  type WeftPress,
} from '../lib/weft';
import { useWeave } from '../state/store';
import { FileBlock } from './FileBlock';
import { Dialog, useConfirm } from './ui';
import { t } from '../i18n';

interface WeftViewBlockProps {
  view: WeftView;
  messageId?: string;
  conversationId?: string;
  appId?: string;
  accent?: string;
  reply?: boolean;
  onOpenApp?: (appId: string) => void;
}

/** Renders a Weft interactive view using design/weft.js in an isolated container. */
export const WeftViewBlock: React.FC<WeftViewBlockProps> = ({
  view,
  messageId,
  conversationId,
  appId,
  accent,
  reply = true,
  onOpenApp,
}) => {
  const { session, demoMode, theme, cmd, sendMessage, pushToast, openApp } = useWeave();
  const { confirm, node: confirmNode } = useConfirm();

  const hostRef = useRef<HTMLDivElement | null>(null);
  const [weftReady, setWeftReady] = useState(() => Boolean(getWeft()));
  const [fileUrls, setFileUrls] = useState<Record<string, string>>({});
  const [filteredTree, setFilteredTree] = useState<Record<string, unknown> | null>(null);
  const filtersRef = useRef<Record<string, unknown>>({});
  const sortRef = useRef<Record<string, string>>({});
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  const [appName, setAppName] = useState(view.title || '');
  const [savingApp, setSavingApp] = useState(false);

  const tooNew = typeof view.v === 'number' && view.v > WEFT_VERSION;
  const unsupported = tooNew || !view.tree || typeof view.tree !== 'object';

  useEffect(() => {
    if (weftReady || unsupported) return;
    let gone = false;
    void ensureWeft().then((api) => {
      if (!gone && api) setWeftReady(true);
    });
    return () => {
      gone = true;
    };
  }, [weftReady, unsupported]);

  // Reset local filter override whenever a newer server revision arrives.
  useEffect(() => {
    setFilteredTree(null);
  }, [view.rev, view.tree]);

  // Fetch authenticated blob URLs for any files referenced by the view tree.
  const shasKey = useMemo(() => collectWeftFileShas(filteredTree || view.tree).sort().join(','), [filteredTree, view.tree]);
  const baseUrl = session?.baseUrl;
  const token = session?.token;

  useEffect(() => {
    if (!shasKey || demoMode || baseUrl === undefined || !token) {
      setFileUrls({});
      return;
    }
    const shas = shasKey.split(',').filter(Boolean);
    let gone = false;
    const created: string[] = [];
    const next: Record<string, string> = {};
    Promise.all(
      shas.map(async (sha) => {
        try {
          const url = await fetchAuthBlobUrl(baseUrl, token, sha);
          if (gone) {
            URL.revokeObjectURL(url);
            return;
          }
          created.push(url);
          next[sha] = url;
        } catch {
          // Leave missing so weft.js draws its own unavailable placeholder.
        }
      })
    ).then(() => {
      if (!gone) setFileUrls(next);
    });
    return () => {
      gone = true;
      for (const url of created) URL.revokeObjectURL(url);
    };
  }, [shasKey, demoMode, baseUrl, token]);

  const targetArgs = useCallback((): Record<string, unknown> => {
    if (appId) return { app: appId };
    return { message: messageId || '', view: view.id };
  }, [appId, messageId, view.id]);

  // Keep view.watch active only while the view is actually on screen.
  const shouldWatch = Boolean(!appId && messageId && !unsupported && viewNeedsWatch(view));
  useEffect(() => {
    if (!shouldWatch || !messageId) return;
    const el = hostRef.current;
    if (!el) return;
    if (typeof IntersectionObserver !== 'function') {
      setViewVisible(messageId, view.id, true);
      return () => setViewVisible(messageId, view.id, false);
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((entry) => entry.isIntersecting);
        setViewVisible(messageId, view.id, visible);
      },
      { threshold: 0.01 }
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      setViewVisible(messageId, view.id, false);
    };
  }, [shouldWatch, messageId, view.id]);

  const runPress = useCallback(
    async (press: WeftPress, value: unknown, nodeId?: string) => {
      if (press.confirm) {
        const ok = await confirm({
          title: t('Confirm action'),
          body: String(press.confirm),
          action: t('Continue'),
        });
        if (!ok) return;
      }

      if (press.filter) {
        const nextFilters = { ...filtersRef.current };
        if (value === null || value === '' || value === 'All') delete nextFilters[press.filter];
        else nextFilters[press.filter] = value;
        filtersRef.current = nextFilters;
        try {
          const res = await cmd<{ tree?: Record<string, unknown> }>('view.filter', {
            ...targetArgs(),
            filters: nextFilters,
            sort: sortRef.current,
          });
          if (res?.tree) setFilteredTree(res.tree);
        } catch (err) {
          pushToast(t('Could not filter the view'), errorText(err), 'bad');
        }
        return;
      }

      if (press.keep) {
        try {
          await cmd('view.keep', { ...targetArgs(), name: press.keep, value });
        } catch (err) {
          pushToast(t('Could not save field'), errorText(err), 'bad');
        }
        return;
      }

      if (press.handler) {
        try {
          await cmd('view.event', {
            ...targetArgs(),
            node: nodeId || '',
            handler: press.handler,
            value: value === undefined ? null : value,
            scheme: theme,
          });
        } catch (err) {
          pushToast(t('View action failed'), errorText(err), 'bad');
        }
        return;
      }

      if (press.action === 'open') {
        const url = safeHttpUrl(typeof value === 'string' ? value : '');
        if (url) window.open(url, '_blank', 'noopener,noreferrer');
        else pushToast(t('Blocked unsafe link'), t('Only http and https links can be opened.'), 'bad');
        return;
      }

      if (press.action === 'copy') {
        const text = typeof value === 'string' ? value : value == null ? '' : JSON.stringify(value);
        try {
          await navigator.clipboard.writeText(text);
          pushToast(t('Copied'), undefined, 'ok');
        } catch {
          pushToast(t('Could not copy'), undefined, 'bad');
        }
        return;
      }

      if (press.action === 'reply') {
        const text = typeof value === 'string' ? value : value == null ? '' : JSON.stringify(value);
        if (appId) {
          try {
            await cmd('view.action', {
              app: appId,
              action: 'reply',
              value: text,
              ...(nodeId ? { node: nodeId } : {}),
            });
            pushToast(t('Sent to chat'), undefined, 'ok');
          } catch (err) {
            pushToast(t('Could not send reply'), errorText(err), 'bad');
          }
          return;
        }
        if (!conversationId || !messageId) return;
        const files = press.drop && Array.isArray(value) ? value : undefined;
        try {
          await sendMessage(conversationId, files ? t('Shared files from view') : text, {
            answer: {
              message: messageId,
              view: view.id,
              node: nodeId || '',
              ...(files ? { files } : {}),
            },
          });
        } catch (err) {
          pushToast(t('Could not send reply'), errorText(err), 'bad');
        }
        return;
      }

      if (press.action) {
        const files = press.drop && Array.isArray(value) ? value : undefined;
        try {
          await cmd('view.action', {
            ...targetArgs(),
            action: press.action,
            value: files ? (press.value ?? null) : (value === undefined ? null : value),
            ...(nodeId ? { node: nodeId } : {}),
            ...(files ? { files } : {}),
          });
        } catch (err) {
          pushToast(t('View action failed'), errorText(err), 'bad');
        }
      }
    },
    [appId, cmd, confirm, conversationId, messageId, pushToast, sendMessage, targetArgs, theme, view.id]
  );

  const runPressRef = useRef(runPress);
  runPressRef.current = runPress;

  const upload = useCallback(
    async (file: File) => {
      if (demoMode) {
        return {
          file: randomId('f'),
          name: file.name,
          mime: file.type || 'application/octet-stream',
          size: file.size,
        };
      }
      if (!session) throw new Error(t('Sign in first.'));
      return uploadFile(session.baseUrl, session.token, file);
    },
    [demoMode, session]
  );

  const uploadRef = useRef(upload);
  uploadRef.current = upload;

  const liveActRef = useRef((command: string, live: Record<string, unknown>) => {
    const id = typeof live.id === 'string' ? live.id : view.live?.id || '';
    if (!id) return;
    cmd(command, { id }).catch((err) => pushToast(t('Live view action failed'), errorText(err), 'bad'));
  });
  liveActRef.current = (command: string, live: Record<string, unknown>) => {
    const id = typeof live.id === 'string' ? live.id : view.live?.id || '';
    if (!id) return;
    cmd(command, { id }).catch((err) => pushToast(t('Live view action failed'), errorText(err), 'bad'));
  };

  // Render the view via design/weft.js whenever view, theme, or blob files update.
  useEffect(() => {
    if (unsupported || !weftReady) return;
    const api = getWeft();
    const root = hostRef.current;
    if (!api || !root) return;
    const renderView = filteredTree ? { ...view, tree: filteredTree } : view;
    api.render(renderView, root, {
      accent: accent || 'periwinkle',
      files: fileUrls,
      message: messageId,
      reply,
      sound: true,
      tiles: '/tiles/{z}/{x}/{y}',
      upload: (file) => uploadRef.current(file),
      live: view.live ? { act: (command, live) => liveActRef.current(command, live) } : undefined,
      onPress: (press, value, nodeId) => {
        void runPressRef.current(press, value, nodeId);
        // Always handle presses in Weave so confirm uses our own Dialog, never window.confirm.
        return true;
      },
    });
  }, [unsupported, weftReady, view, filteredTree, accent, fileUrls, messageId, reply, theme]);

  // Apply fast view.frame updates (including base + ops) and view.invalid errors directly on the mounted root.
  const busKey = useMemo(() => viewKey({ app: appId, message: messageId, view: view.id }), [appId, messageId, view.id]);
  useEffect(() => {
    if (unsupported) return;
    const unsubFrame = subscribeWeftFrame(busKey, (frame) => {
      const api = getWeft();
      const root = hostRef.current;
      if (api && root) api.frame(root, frame);
    });
    const unsubInvalid = subscribeWeftInvalid(busKey, (payload) => {
      const api = getWeft();
      const root = hostRef.current;
      if (api && root && payload.errors) api.invalid(root, payload.errors);
    });
    return () => {
      unsubFrame();
      unsubInvalid();
    };
  }, [busKey, unsupported]);

  const handleAllow = async (host: string, allow: boolean) => {
    try {
      await cmd('view.allow', { ...targetArgs(), host, allow });
    } catch (err) {
      pushToast(t('Could not update permission'), errorText(err), 'bad');
    }
  };

  const handleSaveApp = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = appName.trim();
    if (!clean || !messageId) return;
    setSavingApp(true);
    try {
      await cmd('app.save', { message: messageId, view: view.id, name: clean });
      setSaveDialogOpen(false);
      pushToast(t('Saved as app'), clean, 'ok');
    } catch (err) {
      pushToast(t('Could not save app'), errorText(err), 'bad');
    } finally {
      setSavingApp(false);
    }
  };

  if (unsupported) {
    const pic = (theme === 'dark' ? view.picture_dark || view.picture : view.picture || view.picture_dark) || null;
    return (
      <div className="weft-fallback">
        {pic?.file ? (
          <FileBlock
            block={{
              kind: 'file',
              file: pic.file,
              name: `${view.title || view.id || 'view'}.jpg`,
              mime: 'image/jpeg',
              width: pic.width,
              height: pic.height,
            }}
          />
        ) : (
          <div className="panel-card" style={{ padding: '12px 14px', gap: 4 }}>
            <strong style={{ fontSize: 'var(--text-sm)' }}>{view.title || t('Interactive view')}</strong>
            <span className="field-hint">
              {tooNew
                ? t('This view needs a newer version of Weave. Showing the picture when available.')
                : t('This view could not be displayed.')}
            </span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="weft-shell" data-weft-block={view.id}>
      {!appId && messageId && (
        <div className="weft-bar">
          <span className="weft-bar-title">
            <AppWindow size={13} aria-hidden="true" />
            <span>{view.title || t('Interactive view')}</span>
          </span>
          <div className="weft-bar-actions">
            {view.app ? (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => (onOpenApp ? onOpenApp(view.app!.id) : openApp(view.app!.id))}
              >
                <AppWindow size={13} aria-hidden="true" />
                <span>{t('Open app')}</span>
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setAppName(view.title || '');
                  setSaveDialogOpen(true);
                }}
              >
                <BookmarkPlus size={13} aria-hidden="true" />
                <span>{t('Save as app')}</span>
              </button>
            )}
          </div>
        </div>
      )}

      <div
        ref={hostRef}
        className="weft-host"
        data-weft-theme={view.scheme || theme}
      />

      {view.stopped && (
        <div className="alert-box" role="status" style={{ marginTop: 8 }}>
          <ShieldAlert size={14} aria-hidden="true" />
          <span>{t('This interactive view stopped: {reason}', { reason: view.stopped })}</span>
        </div>
      )}

      {view.asks && view.asks.length > 0 && (
        <div className="weft-asks">
          {view.asks.map((ask, idx) => (
            <div key={`${ask.host}-${idx}`} className="weft-ask-row">
              <div className="weft-ask-info">
                <Globe size={14} aria-hidden="true" />
                <span>
                  {t('Allow this view to read {host}?', { host: ask.host })}
                  {ask.often ? <span className="field-hint"> ({ask.often})</span> : null}
                </span>
              </div>
              <div className="weft-ask-actions">
                <button type="button" className="btn btn-sm" onClick={() => void handleAllow(ask.host, false)}>
                  {t('Not now')}
                </button>
                <button type="button" className="btn btn-sm btn-primary" onClick={() => void handleAllow(ask.host, true)}>
                  {t('Allow')}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {saveDialogOpen && (
        <Dialog title={t('Save as app')} onClose={() => setSaveDialogOpen(false)} width={420}>
          <form className="modal-form" onSubmit={handleSaveApp}>
            <div className="field">
              <label className="field-label" htmlFor="weft-app-name">
                {t('App name')}
              </label>
              <input
                id="weft-app-name"
                className="input"
                data-autofocus
                required
                maxLength={60}
                value={appName}
                onChange={(e) => setAppName(e.target.value)}
                placeholder={t('e.g. Budget tracker')}
              />
              <span className="field-hint">
                {t('Saved apps stay in your Apps list and keep one shared state wherever they are open.')}
              </span>
            </div>
            <div className="modal-foot">
              <button type="button" className="btn" onClick={() => setSaveDialogOpen(false)}>
                {t('Cancel')}
              </button>
              <button type="submit" className="btn btn-primary" disabled={savingApp || !appName.trim()}>
                {savingApp ? t('Saving...') : t('Save app')}
              </button>
            </div>
          </form>
        </Dialog>
      )}
      {confirmNode}
    </div>
  );
};
