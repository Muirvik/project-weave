import React, { createContext, useContext, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, ExternalLink, File as FileIcon, FileText, Film, Image as ImageIcon, Music, Share2 } from 'lucide-react';
import { fetchAuthBlob, fetchAuthBlobUrl } from '../lib/api';
import { errorText, formatBytes } from '../lib/format';
import { kindOfFile, type FileKind } from '../lib/inlineFiles';
import { useWeave } from '../state/store';
import type { MessageBlock } from '../types/protocol';
import { t } from '../i18n';
import { Dialog } from './ui';
import { ShareDialog } from './ShareDialog';

/** The files of the message being drawn that stand inside its words, by name. */
export const WordFiles = createContext<Map<string, MessageBlock> | null>(null);

const MOST_TEXT = 200_000;

export const KindIcon: React.FC<{ kind: FileKind; size?: number }> = ({ kind, size = 14 }) => {
  const Icon = kind === 'image' ? ImageIcon : kind === 'video' ? Film : kind === 'audio' ? Music : kind === 'other' ? FileIcon : FileText;
  return <Icon size={size} aria-hidden="true" />;
};

/** The small picture the server makes of an image, or '' while there is none. */
export function useThumb(block: MessageBlock): { url: string; failed: boolean } {
  const { session, demoMode } = useWeave();
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(false);
  const sha = block.file || '';
  const baseUrl = session?.baseUrl;
  const token = session?.token;
  const wanted = kindOfFile(block.mime, block.name) === 'image' && Boolean(sha) && !demoMode && baseUrl !== undefined && Boolean(token);

  useEffect(() => {
    if (!wanted || baseUrl === undefined || !token) return;
    let gone = false;
    let made = '';
    setFailed(false);
    fetchAuthBlobUrl(baseUrl, token, sha, true)
      .then((got) => {
        if (gone) {
          URL.revokeObjectURL(got);
          return;
        }
        made = got;
        setUrl(got);
      })
      .catch(() => {
        if (!gone) setFailed(true);
      });
    return () => {
      gone = true;
      if (made) URL.revokeObjectURL(made);
      setUrl('');
    };
  }, [wanted, sha, baseUrl, token]);
  return { url, failed };
}

/** Saves a file on the device. */
export function useDownload(block: MessageBlock): { download: () => Promise<void>; busy: boolean } {
  const { session, demoMode, pushToast } = useWeave();
  const [busy, setBusy] = useState(false);
  const name = block.name || t('Attachment');
  const download = async () => {
    if (demoMode || session?.baseUrl === undefined || !session?.token) {
      pushToast(t('Not available in the preview'), t('Connect to a server to download files.'), 'info');
      return;
    }
    setBusy(true);
    try {
      const url = await fetchAuthBlobUrl(session.baseUrl, session.token, block.file || '');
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
  return { download, busy };
}

/** A file opened over the chat: a picture, a player, or its text. */
export const FilePreview: React.FC<{ block: MessageBlock; onClose: () => void }> = ({ block, onClose }) => {
  const { session, demoMode } = useWeave();
  const [url, setUrl] = useState('');
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [sharing, setSharing] = useState(false);
  const { download, busy } = useDownload(block);
  const name = block.name || t('Attachment');
  const kind = kindOfFile(block.mime, block.name);
  const shows = kind !== 'other' && !(kind === 'text' && (block.size || 0) > MOST_TEXT);
  const baseUrl = session?.baseUrl;
  const token = session?.token;
  const sha = block.file || '';

  useEffect(() => {
    if (!shows || !sha || demoMode || baseUrl === undefined || !token) return;
    let gone = false;
    let made = '';
    fetchAuthBlob(baseUrl, token, sha)
      .then(async (blob) => {
        // Read the blob itself: the page's security rules refuse a fetch of its blob: address.
        const words = kind === 'text' ? await blob.text() : '';
        if (gone) return;
        setText(words);
        made = URL.createObjectURL(blob);
        setUrl(made);
      })
      .catch((err) => {
        if (!gone) setError(errorText(err));
      });
    return () => {
      gone = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [shows, sha, demoMode, baseUrl, token, kind]);

  // Outside the bubble it was opened from, whose colours are not the dialog's.
  if (sharing) return createPortal(<ShareDialog file={sha} name={name} mime={block.mime} onClose={() => setSharing(false)} />, document.body);
  return createPortal(
    <Dialog title={name} onClose={onClose} width={920}>
      <div className="file-view">
        {error ? (
          <div className="alert-box" role="alert">{t('Could not open {name}. {reason}', { name, reason: error })}</div>
        ) : !shows ? (
          <p className="field-hint">{t('There is no preview of this kind of file. Download it to open it.')}</p>
        ) : !url ? (
          <p className="field-hint" role="status">{t('Loading...')}</p>
        ) : kind === 'image' ? (
          <img src={url} alt={name} />
        ) : kind === 'video' ? (
          <video src={url} controls playsInline aria-label={name} />
        ) : kind === 'audio' ? (
          <audio src={url} controls aria-label={name} />
        ) : kind === 'pdf' ? (
          <a className="btn btn-primary" href={url} target="_blank" rel="noopener noreferrer">
            <ExternalLink size={14} aria-hidden="true" />
            <span>{t('Open in a new tab')}</span>
          </a>
        ) : (
          <pre tabIndex={0}>{text}</pre>
        )}
      </div>
      <div className="file-view-foot">
        <span className="field-hint tabular">{block.size ? formatBytes(block.size) : ''}</span>
        <button type="button" className="btn btn-sm" onClick={() => setSharing(true)} disabled={!sha}>
          <Share2 size={13} aria-hidden="true" />
          <span>{t('Share')}</span>
        </button>
        <button type="button" className="btn btn-sm" onClick={download} disabled={busy || !sha}>
          <Download size={13} aria-hidden="true" />
          <span>{t('Download')}</span>
        </button>
      </div>
    </Dialog>,
    document.body
  );
};

/** A file inside the words of a message: a small picture, its name and its size. */
export const InlineFile: React.FC<{ name: string }> = ({ name }) => {
  const block = useContext(WordFiles)?.get(name);
  return block ? <Chip block={block} name={name} /> : <>{name}</>;
};

const Chip: React.FC<{ block: MessageBlock; name: string }> = ({ block, name }) => {
  const [open, setOpen] = useState(false);
  const { url } = useThumb(block);
  return (
    <>
      <button type="button" className="inline-file" onClick={() => setOpen(true)} aria-label={t('Open {name}', { name })} title={name}>
        <span className="inline-file-pic">{url ? <img src={url} alt="" /> : <KindIcon kind={kindOfFile(block.mime, name)} />}</span>
        <span className="inline-file-name">{name}</span>
        {block.size ? <span className="inline-file-size tabular">{formatBytes(block.size)}</span> : null}
      </button>
      {open && <FilePreview block={block} onClose={() => setOpen(false)} />}
    </>
  );
};
