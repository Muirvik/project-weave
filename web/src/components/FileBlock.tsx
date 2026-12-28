import React, { useState } from 'react';
import { Download, Paperclip, Play, Share2 } from 'lucide-react';
import { formatBytes } from '../lib/format';
import { kindOfFile } from '../lib/inlineFiles';
import type { MessageBlock } from '../types/protocol';
import { FilePreview, useDownload, useThumb } from './InlineFile';
import { ShareDialog } from './ShareDialog';
import { t } from '../i18n';

const NONE: MessageBlock = { kind: 'file' };

/** A file to open, download or publicly share. `plain` leaves out the picture itself. */
export const FileBlock: React.FC<{ block: MessageBlock; plain?: boolean }> = ({ block, plain = false }) => {
  const [sharing, setSharing] = useState(false);
  const [open, setOpen] = useState(false);
  const { url: preview, failed } = useThumb(plain ? NONE : block);
  const { download, busy } = useDownload(block);
  const sha = block.file || '';
  const name = block.name || t('Attachment');
  const kind = kindOfFile(block.mime, block.name);

  return (
    <div className="file-block">
      {preview && (
        <button type="button" className="file-preview-btn" onClick={() => setOpen(true)} aria-label={t('Open {name}', { name })}>
          <img src={preview} alt={name} className="file-preview" />
        </button>
      )}
      <div className="file-block-row">
        <button type="button" className="attach-chip" onClick={download} disabled={busy || !sha} title={t('Download {name}', { name })}>
          <Paperclip size={13} aria-hidden="true" />
          <span className="attach-name">{name}</span>
          {block.size ? <span className="field-hint tabular">({formatBytes(block.size)})</span> : null}
          <Download size={13} aria-hidden="true" />
          <span className="sr-only">{t('Download')}</span>
        </button>
        {sha && !plain && (kind === 'video' || kind === 'audio' || kind === 'pdf' || kind === 'text') && (
          <button type="button" className="btn btn-sm" onClick={() => setOpen(true)} aria-label={t('Open {name}', { name })}>
            <Play size={13} aria-hidden="true" />
            <span>{t('Open')}</span>
          </button>
        )}
        {sha && (
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setSharing(true)}
            aria-label={t('Share {name}', { name })}
            title={t('Share publicly')}
          >
            <Share2 size={13} aria-hidden="true" />
            <span>{t('Share')}</span>
          </button>
        )}
      </div>
      {failed && <span className="field-hint">{t('The preview did not load.')}</span>}
      {open && <FilePreview block={block} onClose={() => setOpen(false)} />}
      {sharing && sha && (
        <ShareDialog file={sha} name={name} mime={block.mime} onClose={() => setSharing(false)} />
      )}
    </div>
  );
};
