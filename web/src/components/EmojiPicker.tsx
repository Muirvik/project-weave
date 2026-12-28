import React, { useEffect, useRef, useState } from 'react';
import { EMOJI_GROUPS, findEmoji, recentEmoji, toned, useBuiltinEmoji, useCustomEmoji, usedEmoji, type BuiltinEmoji } from '../lib/emoji';
import { chatPrefs } from '../lib/prefs';
import { OwnEmoji } from './OwnEmoji';
import { t } from '../i18n';

const words = (name: string) => name.replace(/_/g, ' ');

/** All emoji with a search field. `ownToo` is off where only a plain emoji fits, like a reaction. */
export const EmojiPicker: React.FC<{ ownToo?: boolean; onPick: (text: string) => void; onClose: () => void }> = ({ ownToo = true, onPick, onClose }) => {
  const { list, failed } = useBuiltinEmoji(true);
  const customs = useCustomEmoji();
  const own = ownToo ? customs : [];
  const { tone } = chatPrefs.use();
  const [query, setQuery] = useState('');
  const [recent] = useState(recentEmoji);
  const box = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const away = (event: PointerEvent) => {
      const target = event.target as HTMLElement;
      if (!box.current?.contains(target) && !target.closest('[data-emoji-toggle]')) onClose();
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [onClose]);

  const pick = (text: string) => {
    if (!text.startsWith(':')) usedEmoji(text);
    onPick(text);
  };
  const plain = (e: BuiltinEmoji) => {
    const text = toned(e, tone);
    return <button key={e.text} type="button" title={words(e.names[0])} aria-label={words(e.names[0])} onClick={() => pick(text)}>{text}</button>;
  };
  const picture = (e: (typeof own)[number]) => (
    <button key={e.id} type="button" title={`:${e.name}:`} aria-label={e.name} onClick={() => pick(`:${e.name}:`)}><OwnEmoji id={e.id} name={e.name} /></button>
  );
  const found = query.trim() ? findEmoji(query.trim().toLowerCase(), own, list, 60) : null;
  const group = (label: string, items: React.ReactNode[]) =>
    items.length > 0 && (
      <section key={label}>
        <h4>{label}</h4>
        <div className="emoji-grid">{items}</div>
      </section>
    );

  return (
    <div
      ref={box}
      className="emoji-picker"
      role="dialog"
      aria-label={t('Emoji')}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return;
        e.stopPropagation();
        onClose();
      }}
    >
      <input type="search" className="input" autoFocus value={query} placeholder={t('Search emoji')} aria-label={t('Search emoji')} onChange={(e) => setQuery(e.target.value)} />
      <div className="emoji-scroll">
        {failed && <p className="field-hint">{t('The emoji could not be loaded.')}</p>}
        {found ? (
          found.length ? group(t('Found'), found.map((e) => ('own' in e ? picture(e.own) : plain(e.builtin)))) : <p className="field-hint">{t('Nothing found')}</p>
        ) : (
          <>
            {group(t('Recently used'), recent.map((text) => <button key={text} type="button" onClick={() => pick(text)}>{text}</button>))}
            {group(t('Your emoji'), own.map(picture))}
            {EMOJI_GROUPS.map((g) => group(t(g.label), list.filter((e) => e.group === g.id).map(plain)))}
          </>
        )}
      </div>
    </div>
  );
};
