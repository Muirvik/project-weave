import React, { useCallback, useEffect, useState } from 'react';
import { AppWindow, ArrowLeft, Menu, Trash2 } from 'lucide-react';
import type { SavedApp, WeftView } from '../types/protocol';
import { errorText, formatTime } from '../lib/format';
import { useWeave } from '../state/store';
import { WeftViewBlock } from './WeftViewBlock';
import { LoadNote, useConfirm, useLoad } from './ui';
import { msg, t } from '../i18n';

/** The person's saved interactive apps (`app.list`, `app.open`, `app.close`, `app.remove`). */
export const AppsView: React.FC<{ onOpenMenu: () => void }> = ({ onOpenMenu }) => {
  const { apps, agents, activeAppId, openApp, refreshApps, cmd, pushToast } = useWeave();
  const load = useLoad(refreshApps);
  const { confirm, node: confirmNode } = useConfirm();

  const [opened, setOpened] = useState<{ app: SavedApp; view: WeftView } | null>(null);
  const [openingId, setOpeningId] = useState('');
  const [openError, setOpenError] = useState('');

  const closeOpened = useCallback(
    (id?: string) => {
      const target = id || opened?.app.id;
      if (target) cmd('app.close', { app: target }).catch(() => undefined);
      setOpened(null);
      setOpenError('');
      openApp(null);
    },
    [cmd, openApp, opened?.app.id]
  );

  const handleOpen = useCallback(
    async (idOrName: string) => {
      setOpeningId(idOrName);
      setOpenError('');
      try {
        const res = await cmd<{ app?: SavedApp; view?: WeftView }>('app.open', { app: idOrName });
        if (res?.app && res?.view) {
          setOpened({ app: res.app, view: res.view });
        } else {
          setOpenError(t('This app has no view to display.'));
        }
      } catch (err) {
        setOpenError(errorText(err, t('Could not open the app.')));
      } finally {
        setOpeningId('');
      }
    },
    [cmd]
  );

  // Open an app automatically when navigated here via a chat app chip.
  useEffect(() => {
    if (!activeAppId) return;
    if (opened?.app.id === activeAppId) return;
    void handleOpen(activeAppId);
  }, [activeAppId, handleOpen, opened?.app.id]);

  // Close the server session handle when leaving the Apps screen.
  useEffect(() => {
    const id = opened?.app.id;
    if (!id) return;
    return () => {
      cmd('app.close', { app: id }).catch(() => undefined);
    };
  }, [cmd, opened?.app.id]);

  const handleRemove = async (app: SavedApp) => {
    const yes = await confirm({
      title: t('Remove {name}?', { name: app.name }),
      body: t('The app will be removed from your Apps list. Views already in chats stay as they are.'),
      action: t('Remove app'),
    });
    if (!yes) return;
    try {
      await cmd('app.remove', { app: app.id });
      if (opened?.app.id === app.id) closeOpened(app.id);
      pushToast(t('App removed'), app.name, 'info');
      void refreshApps().catch(() => undefined);
    } catch (err) {
      pushToast(t('Could not remove the app'), errorText(err), 'bad');
    }
  };

  const agentOf = (id?: string) => agents.find((a) => a.id === id);

  return (
    <div className="main-stage">
      <header className="topbar">
        <div className="topbar-left">
          <button type="button" className="btn-icon mobile-menu-btn" onClick={onOpenMenu} aria-label={t('Open navigation')}>
            <Menu size={18} />
          </button>
          <div className="topbar-title-wrap">
            <h1 className="topbar-title">{opened ? opened.app.name : t('Apps')}</h1>
            <span className="topbar-sub">
              {opened
                ? opened.app.title || t('Interactive app')
                : t('Interactive views saved from your chats')}
            </span>
          </div>
        </div>
        {opened && (
          <div className="topbar-actions">
            <button type="button" className="btn btn-sm" onClick={() => closeOpened()}>
              <ArrowLeft size={14} aria-hidden="true" />
              <span>{t('All apps')}</span>
            </button>
            <button type="button" className="btn btn-sm btn-danger" onClick={() => void handleRemove(opened.app)}>
              <Trash2 size={14} aria-hidden="true" />
              <span>{t('Remove')}</span>
            </button>
          </div>
        )}
      </header>

      <div className="page-scroll">
        <div className="page-inner">
          {openError && (
            <div className="alert-box" role="alert">
              {openError}
            </div>
          )}

          {opened ? (
            <section className="panel-card">
              <WeftViewBlock
                view={opened.view}
                appId={opened.app.id}
                accent={agentOf(opened.app.agent)?.color || 'periwinkle'}
                reply={false}
              />
            </section>
          ) : (
            <>
              <LoadNote load={load} empty={apps.length === 0} what={msg('apps')} />
              {apps.length === 0 && !load.loading && !load.error ? (
                <div className="empty-state">
                  <AppWindow size={24} style={{ color: 'var(--ink-3)' }} aria-hidden="true" />
                  <div>
                    <strong>{t('No saved apps yet')}</strong>
                    <p style={{ margin: '6px 0 0', fontSize: 'var(--text-sm)' }}>
                      {t('Save an interactive view from any chat to open it here anytime.')}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="apps-grid">
                  {apps.map((app) => {
                    const owner = agentOf(app.agent);
                    return (
                      <article key={app.id} className="panel-card app-card">
                        <div className="app-card-head">
                          <div className="app-card-title">
                            <AppWindow size={16} aria-hidden="true" />
                            <strong>{app.name}</strong>
                          </div>
                          {app.at ? <span className="field-hint tabular">{formatTime(app.at)}</span> : null}
                        </div>
                        {app.title && app.title !== app.name && (
                          <p className="field-hint" style={{ margin: 0 }}>{app.title}</p>
                        )}
                        <div className="app-card-meta">
                          {owner && <span className="badge">{owner.name}</span>}
                          {app.logic && <span className="badge">{t('Interactive')}</span>}
                        </div>
                        <div className="app-card-actions">
                          <button
                            type="button"
                            className="btn btn-sm btn-primary"
                            disabled={openingId === app.id}
                            onClick={() => void handleOpen(app.id)}
                          >
                            {openingId === app.id ? t('Opening...') : t('Open')}
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => void handleRemove(app)}
                            aria-label={t('Remove {name}', { name: app.name })}
                          >
                            <Trash2 size={14} aria-hidden="true" />
                            <span>{t('Remove')}</span>
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>
      {confirmNode}
    </div>
  );
};
