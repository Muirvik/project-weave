import React, { useState } from 'react';
import { Check, Copy, Link2, ShieldAlert, Ban } from 'lucide-react';
import { errorText } from '../lib/format';
import { useWeave } from '../state/store';
import type { PublicShare } from '../types/protocol';
import { Dialog } from './ui';
import { t } from '../i18n';

interface ShareDialogProps {
  file: string;
  name: string;
  mime?: string;
  onClose: () => void;
}

const EXPIRY_OPTIONS = [
  { days: 1, label: '1 day' },
  { days: 7, label: '7 days' },
  { days: 30, label: '30 days' },
  { days: 0, label: 'Until I stop' },
] as const;

/** Modal to create, copy and optionally revoke a public link for a single file snapshot. */
export const ShareDialog: React.FC<ShareDialogProps> = ({ file, name, mime, onClose }) => {
  const { cmd, pushToast } = useWeave();
  const [days, setDays] = useState<number>(7);
  const [creating, setCreating] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const [created, setCreated] = useState<{ share: PublicShare; url: string } | null>(null);
  const [revoked, setRevoked] = useState(false);
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState('');

  const createLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setErr('');
    try {
      const res = await cmd<{ share: PublicShare; token: string; path: string }>('share.create', {
        file,
        name,
        days,
      });
      const origin = typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '';
      setCreated({ share: res.share, url: `${origin}${res.path}` });
    } catch (e2) {
      setErr(errorText(e2, t('Could not create a public link.')));
    } finally {
      setCreating(false);
    }
  };

  const copyLink = async () => {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(created.url);
      setCopied(true);
      pushToast(t('Link copied'), undefined, 'ok');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      pushToast(t('Could not copy'), undefined, 'bad');
    }
  };

  const stopSharing = async () => {
    if (!created) return;
    setRevoking(true);
    setErr('');
    try {
      await cmd('share.revoke', { id: created.share.id });
      setRevoked(true);
      pushToast(t('Sharing stopped'), t('Anyone opening the old link now sees a 404 page.'), 'info');
    } catch (e2) {
      setErr(errorText(e2, t('Could not stop sharing this link.')));
    } finally {
      setRevoking(false);
    }
  };

  const isWebPage = mime === 'text/html' || mime === 'image/svg+xml';

  return (
    <Dialog title={t('Share "{name}"', { name })} onClose={onClose} width={460}>
      <div className="modal-form">
        <div className="alert-box info">
          <ShieldAlert size={15} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
          <span>
            {t('Anyone with this link can view this file without signing in. It shares only this exact snapshot, with no account, agent or chat details.')}
          </span>
        </div>

        {isWebPage && (
          <p className="field-hint" style={{ margin: 0 }}>
            {t('HTML and SVG files open in an isolated sandbox without network access, forms or cookies.')}
          </p>
        )}

        {err && <div className="alert-box" role="alert">{err}</div>}

        {!created ? (
          <form className="modal-form" onSubmit={createLink}>
            <div className="field">
              <label className="field-label" htmlFor="share-expiry">{t('Link expires')}</label>
              <select
                id="share-expiry"
                className="select"
                value={days}
                onChange={(e) => setDays(Number(e.target.value))}
              >
                {EXPIRY_OPTIONS.map((opt) => (
                  <option key={opt.days} value={opt.days}>
                    {opt.days === 1
                      ? t('1 day')
                      : opt.days === 0
                        ? t('Until I stop')
                        : t('{count} days', { count: opt.days })}
                  </option>
                ))}
              </select>
            </div>
            <div className="modal-foot">
              <button type="button" className="btn" onClick={onClose}>{t('Cancel')}</button>
              <button type="submit" className="btn btn-primary" disabled={creating}>
                <Link2 size={14} aria-hidden="true" />
                <span>{creating ? t('Creating link...') : t('Create public link')}</span>
              </button>
            </div>
          </form>
        ) : (
          <div className="modal-form">
            <div className="field">
              <label className="field-label" htmlFor="share-url-out">{t('Public link')}</label>
              <div className="share-link-box">
                <input
                  id="share-url-out"
                  type="text"
                  readOnly
                  className="input mono"
                  value={created.url}
                  onFocus={(e) => e.currentTarget.select()}
                />
                <button type="button" className="btn btn-primary" disabled={revoked} onClick={() => void copyLink()}>
                  {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                  <span>{copied ? t('Copied') : t('Copy link')}</span>
                </button>
              </div>
              <span className="field-hint">
                {revoked
                  ? t('This link has been revoked and no longer works.')
                  : t('Copy this link now. For safety, Weave only stores a hash and cannot show the link again later.')}
              </span>
            </div>
            <div className="modal-foot">
              {!revoked && (
                <button type="button" className="btn btn-danger" disabled={revoking} onClick={() => void stopSharing()}>
                  <Ban size={14} aria-hidden="true" />
                  <span>{revoking ? t('Stopping...') : t('Stop sharing')}</span>
                </button>
              )}
              <button type="button" className="btn" onClick={onClose}>{t('Done')}</button>
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
};
