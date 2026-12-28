import React, { useCallback, useEffect, useState } from 'react';
import { Ban, Link2, RefreshCw } from 'lucide-react';
import { errorText, formatTime } from '../lib/format';
import { useWeave } from '../state/store';
import type { PublicShare } from '../types/protocol';
import { t } from '../i18n';

function shareStatus(s: PublicShare, now: number): 'active' | 'expired' | 'revoked' {
  if (s.revoked_at > 0) return 'revoked';
  if (s.expires_at > 0 && now >= s.expires_at) return 'expired';
  return 'active';
}

/** Settings > Shared links: overview of all public links created by this user, with Stop sharing. */
export const SharedLinksPanel: React.FC = () => {
  const { cmd, pushToast } = useWeave();
  const [shares, setShares] = useState<PublicShare[]>([]);
  const [loading, setLoading] = useState(true);
  const [revoking, setRevoking] = useState('');
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setErr('');
    try {
      const res = await cmd<{ shares: PublicShare[] }>('share.list');
      setShares(res.shares || []);
    } catch (e) {
      setErr(errorText(e, t('Could not load shared links.')));
    } finally {
      setLoading(false);
    }
  }, [cmd]);

  useEffect(() => {
    void load();
  }, [load]);

  const revoke = async (id: string) => {
    setRevoking(id);
    try {
      const res = await cmd<{ share: PublicShare }>('share.revoke', { id });
      setShares((prev) => prev.map((s) => (s.id === id ? res.share : s)));
      pushToast(t('Sharing stopped'), t('Anyone opening the old link now sees a 404 page.'), 'info');
    } catch (e) {
      pushToast(t('Could not stop sharing this link.'), errorText(e), 'bad');
    } finally {
      setRevoking('');
    }
  };

  const now = Date.now();

  return (
    <section className="panel-card">
      <div className="import-head">
        <div>
          <h2 className="panel-title">
            <Link2 size={15} aria-hidden="true" style={{ marginRight: 6, verticalAlign: -2 }} />
            {t('Shared links')}
          </h2>
          <p className="field-hint" style={{ margin: '4px 0 0' }}>
            {t('Public links you created from files or HTML pages in chat. Agents can never create or change these links.')}
          </p>
        </div>
        <button type="button" className="btn btn-sm" disabled={loading} onClick={() => void load()}>
          <RefreshCw size={13} aria-hidden="true" />
          <span>{t('Refresh')}</span>
        </button>
      </div>

      {err && <div className="alert-box" role="alert">{err}</div>}

      {loading && shares.length === 0 ? (
        <p className="field-hint">{t('Loading...')}</p>
      ) : shares.length === 0 ? (
        <p className="field-hint">
          {t('No shared links yet. Use the Share button on any HTML page or file in a chat to create one.')}
        </p>
      ) : (
        <div className="share-list">
          {shares.map((s) => {
            const st = shareStatus(s, now);
            return (
              <div key={s.id} className="share-row">
                <div className="share-row-info">
                  <div className="share-row-head">
                    <strong>{s.name}</strong>
                    <span className={`badge ${st === 'active' ? 'badge-ok' : ''}`}>
                      {st === 'active' ? t('Active') : st === 'revoked' ? t('Stopped') : t('Expired')}
                    </span>
                    <span className="field-hint mono">{s.mime}</span>
                  </div>
                  <div className="field-hint">
                    {t('Created {when}', { when: formatTime(s.created_at) })}
                    {' · '}
                    {s.expires_at === 0
                      ? t('Until I stop')
                      : t('Expires {when}', { when: formatTime(s.expires_at) })}
                  </div>
                </div>
                {st === 'active' && (
                  <button
                    type="button"
                    className="btn btn-sm btn-danger"
                    disabled={revoking === s.id}
                    onClick={() => void revoke(s.id)}
                  >
                    <Ban size={13} aria-hidden="true" />
                    <span>{revoking === s.id ? t('Stopping...') : t('Stop sharing')}</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
