import React, { useImperativeHandle, useLayoutEffect, useRef } from 'react';
import { editDraft, kindOfFile, placesIn, type DraftFile } from '../lib/inlineFiles';
import { KindIcon } from './InlineFile';

interface Props extends Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange'> {
  value: string;
  files: DraftFile[];
  onEdit: (text: string, files: DraftFile[], caret: number) => void;
  onFiles: (files: File[]) => void;
  ref?: React.Ref<HTMLTextAreaElement>;
}

/**
 * The box a message is typed in, with its files inside the words. The words are a plain text
 * box; once there is a file, a layer under it draws the same text with the files as chips.
 */
export const ComposerText: React.FC<Props> = ({ value, files, onEdit, onFiles, ref, ...rest }) => {
  const box = useRef<HTMLTextAreaElement | null>(null);
  const layer = useRef<HTMLDivElement | null>(null);
  const caret = useRef<number | null>(null);
  useImperativeHandle(ref, () => box.current as HTMLTextAreaElement, []);
  const places = placesIn(value);
  const chips = places.length > 0;

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const size = () => {
      el.style.height = 'auto';
      el.style.height = `${Math.min(200, Math.max(36, el.scrollHeight))}px`;
      el.style.overflowY = el.scrollHeight > 200 ? 'auto' : 'hidden';
      if (layer.current) {
        layer.current.style.width = `${el.clientWidth}px`;
        layer.current.style.height = `${el.clientHeight}px`;
        layer.current.scrollTop = el.scrollTop;
      }
    };
    size();
    if (caret.current !== null) {
      el.setSelectionRange(caret.current, caret.current);
      caret.current = null;
    }
    if (!chips || typeof ResizeObserver === 'undefined') return;
    let width = el.clientWidth;
    const watch = new ResizeObserver(() => {
      if (el.clientWidth === width) return;
      width = el.clientWidth;
      size();
    });
    watch.observe(el);
    return () => watch.disconnect();
  }, [value, chips]);

  const drawn: React.ReactNode[] = [];
  let last = 0;
  for (const p of places) {
    drawn.push(value.slice(last, p.start));
    const file = files.find((f) => f.token === p.token);
    const size = p.token.lastIndexOf('\u00a0', p.token.length - 3);
    // The size is a number and a unit, with a hard space between them.
    const cut = p.token.lastIndexOf('\u00a0', size - 1);
    drawn.push(
      <span key={p.start} className={`composer-chip ${file?.file ? '' : 'loading'}`}>
        <span className="composer-chip-pic">
          {file?.preview ? <img src={file.preview} alt="" /> : <KindIcon kind={kindOfFile(file?.mime, file?.name)} size={13} />}
        </span>
        {p.token.slice(0, cut)}
        <span className="composer-chip-size">{p.token.slice(cut)}</span>
      </span>
    );
    last = p.end;
  }
  drawn.push(value.slice(last));

  return (
    <div className={`composer-text ${chips ? 'with-files' : ''}`}>
      {chips && (
        <div ref={layer} className="composer-textarea composer-layer" aria-hidden="true">
          {drawn}
          {'\n'}
        </div>
      )}
      <textarea
        {...rest}
        ref={box}
        rows={1}
        className="composer-textarea"
        value={value}
        onChange={(e) => {
          const typed = e.target.value;
          const next = editDraft(value, typed, files, e.target.selectionStart ?? typed.length);
          if (next.text !== typed) caret.current = next.caret;
          onEdit(next.text, next.files, next.caret);
        }}
        onScroll={(e) => {
          if (layer.current) layer.current.scrollTop = e.currentTarget.scrollTop;
        }}
        onSelect={(e) => {
          // A file is picked as a whole, so the next key replaces or removes all of it.
          const el = e.currentTarget;
          let { selectionStart: from, selectionEnd: to } = el;
          for (const p of places) {
            if (from > p.start && from < p.end) from = p.start;
            if (to > p.start && to < p.end) to = p.end;
          }
          if (from !== el.selectionStart || to !== el.selectionEnd) el.setSelectionRange(from, to, el.selectionDirection);
        }}
        onPaste={(e) => {
          const given = Array.from(e.clipboardData?.files || []);
          if (!given.length) return;
          // Text copied from a document comes with a picture of itself: the text is what is meant.
          if (e.clipboardData.getData('text/html') && e.clipboardData.getData('text/plain')) return;
          e.preventDefault();
          onFiles(given);
        }}
      />
    </div>
  );
};
