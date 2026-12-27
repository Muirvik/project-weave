import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowUp, Lightbulb, Quote, WandSparkles } from 'lucide-react';
import { t } from '../i18n';

export interface MessageSelection {
  messageId: string;
  text: string;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export type SelectionAction = 'explain' | 'improve' | 'describe';

interface SelectionToolbarProps {
  selection: MessageSelection;
  onQuote: () => void;
  onCompose: (action: SelectionAction, description: string) => void;
  onClose: () => void;
}

/** The OpenBot-like actions for text selected inside one chat message. */
export const SelectionToolbar: React.FC<SelectionToolbarProps> = ({ selection, onQuote, onCompose, onClose }) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const [description, setDescription] = useState('');
  const [position, setPosition] = useState({ left: 8, top: 8 });

  useEffect(() => {
    setDescription('');
  }, [selection.messageId, selection.text]);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const width = rect.width || Math.min(360, Math.max(0, viewportWidth - 16));
    const height = rect.height || 48;
    const center = (selection.left + selection.right) / 2;
    const left = Math.max(8, Math.min(center - width / 2, viewportWidth - width - 8));
    const below = selection.bottom + 8;
    const top = below + height <= viewportHeight - 8 ? below : Math.max(8, selection.top - height - 8);
    setPosition({ left, top });
  }, [selection.left, selection.right, selection.top, selection.bottom]);

  const compose = (action: SelectionAction, text = '') => {
    onCompose(action, text);
    onClose();
  };

  return (
    <div
      ref={ref}
      className="selection-toolbar"
      role="toolbar"
      aria-label={t('Selection actions')}
      style={{ left: position.left, top: position.top }}
      onMouseDown={(e) => {
        const target = e.target as HTMLElement;
        if (!target.closest('input')) e.preventDefault();
      }}
    >
      <form
        className="selection-describe"
        onSubmit={(e) => {
          e.preventDefault();
          if (description.trim()) compose('describe', description.trim());
        }}
      >
        <input
          className="input"
          aria-label={t('Describe changes')}
          placeholder={t('Describe changes...')}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
        <button type="submit" className="btn btn-sm" aria-label={t('Describe changes')} title={t('Describe changes')} disabled={!description.trim()}>
          <ArrowUp size={13} />
        </button>
      </form>
      <button type="button" className="btn btn-sm" onClick={onQuote}>
        <Quote size={13} aria-hidden="true" />
        <span>{t('Quote')}</span>
      </button>
      <button type="button" className="btn btn-sm" onClick={() => compose('explain')}>
        <Lightbulb size={13} aria-hidden="true" />
        <span>{t('Explain')}</span>
      </button>
      <button type="button" className="btn btn-sm" onClick={() => compose('improve')}>
        <WandSparkles size={13} aria-hidden="true" />
        <span>{t('Improve')}</span>
      </button>
    </div>
  );
};
