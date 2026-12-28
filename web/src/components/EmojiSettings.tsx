import React, { useRef, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { uploadFile } from '../lib/api';
import { cleanEmojiName, HANDS, useCustomEmoji } from '../lib/emoji';
import { errorText } from '../lib/format';
import { chatPrefs } from '../lib/prefs';
import { useWeave } from '../state/store';
import type { CustomEmoji } from '../types/protocol';
import { Dialog } from './ui';
import { OwnEmoji } from './OwnEmoji';
import { SetGroup, SetRow, SetSwitch } from './SettingRows';
import { msg, t } from '../i18n';

const MOST = 200;
const TONES = [msg('No skin tone'), msg('Light'), msg('Medium light'), msg('Medium'), msg('Medium dark'), msg('Dark')];

export const EmojiSettings: React.FC = () => {
  const { cmd, demoMode, pushToast, session } = useWeave();
  const own = useCustomEmoji();
  const prefs = chatPrefs.use();
  const picker = useRef<HTMLInputElement | null>(null);
  /** The picture being added, or the emoji being renamed. */
  const [edit, setEdit] = useState<{ file: File } | { emoji: CustomEmoji } | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [deleted, setDeleted] = useState<CustomEmoji | null>(null);

  const start = (next: { file: File } | { emoji: CustomEmoji }) => {
    setError('');
    setName('file' in next ? cleanEmojiName(next.file.name.replace(/\.[^.]+$/, '')) : next.emoji.name);
    setEdit(next);
  };
  const picked = (file?: File) => {
    if (!file) return;
    if (!/^image\/(png|jpeg)$/.test(file.type) || file.size > 256 * 1024) {
      pushToast(t('This picture cannot be used'), t('Use a PNG or JPEG of at most 256 KB.'), 'bad');
      return;
    }
    start({ file });
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!edit) return;
    setBusy(true);
    setError('');
    try {
      if ('emoji' in edit) await cmd('emoji.rename', { emoji: edit.emoji.id, name });
      else {
        if (!demoMode && !session) throw new Error(t('Sign in first.'));
        const file = demoMode ? 'f_demo' : (await uploadFile(session!.baseUrl, session!.token, edit.file)).file;
        await cmd('emoji.add', { file, name });
      }
      setEdit(null);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };
  const act = async (work: () => Promise<unknown>, after: () => void) => {
    try {
      await work();
      after();
    } catch (err) {
      pushToast(t('Could not change the emoji'), errorText(err), 'bad');
    }
  };

  return (
    <>
      <SetGroup title={t('Your emoji')}>
        <SetRow label={t('{count} of {most}', { count: own.length, most: MOST })} about={t('Type :name: in a message to use one')}>
          <button type="button" className="btn btn-sm" disabled={own.length >= MOST} onClick={() => picker.current?.click()}>
            <Plus size={13} aria-hidden="true" />
            <span>{t('Add')}</span>
          </button>
          <input
            ref={picker}
            type="file"
            accept="image/png,image/jpeg"
            hidden
            aria-label={t('Picture for the emoji')}
            onChange={(e) => {
              picked(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </SetRow>
        {own.map((emoji) => (
          <SetRow key={emoji.id} icon={<OwnEmoji id={emoji.id} name={emoji.name} />} label={`:${emoji.name}:`}>
            <button type="button" className="btn-icon" aria-label={t('Rename {name}', { name: emoji.name })} onClick={() => start({ emoji })}><Pencil size={14} /></button>
            <button
              type="button"
              className="btn-icon"
              aria-label={t('Delete {name}', { name: emoji.name })}
              onClick={() => void act(() => cmd('emoji.delete', { emoji: emoji.id }), () => setDeleted(emoji))}
            >
              <Trash2 size={14} />
            </button>
          </SetRow>
        ))}
        {deleted && !own.some((e) => e.id === deleted.id) && (
          <SetRow label={t('Deleted :{name}:', { name: deleted.name })}>
            <button type="button" className="btn btn-sm" onClick={() => void act(() => cmd('emoji.restore', { emoji: deleted.id }), () => setDeleted(null))}>{t('Undo')}</button>
          </SetRow>
        )}
      </SetGroup>
      <SetGroup title={t('In this browser')}>
        <SetRow label={t('Skin tone')}>
          <span className="tone-pick" role="group" aria-label={t('Skin tone')}>
            {HANDS.map((hand, tone) => (
              <button key={hand} type="button" aria-label={t(TONES[tone])} aria-pressed={prefs.tone === tone} onClick={() => chatPrefs.set({ tone })}>{hand}</button>
            ))}
          </span>
        </SetRow>
        <SetSwitch label={t('Turn :) into 🙂')} checked={prefs.smileys} onSave={async (smileys) => chatPrefs.set({ smileys })} />
        <SetSwitch label={t('Emoji button next to the message field')} checked={prefs.emojiButton} onSave={async (emojiButton) => chatPrefs.set({ emojiButton })} />
      </SetGroup>
      {edit && (
        <Dialog title={'file' in edit ? t('New emoji') : t('Rename emoji')} onClose={() => setEdit(null)} width={400}>
          <form className="modal-form" onSubmit={save}>
            <div className="field">
              <label className="field-label" htmlFor="emoji-name">{t('Name')}</label>
              <input id="emoji-name" className="input" data-autofocus maxLength={32} value={name} onChange={(e) => setName(cleanEmojiName(e.target.value))} />
              <span className="field-hint">{t('Small letters, numbers and _')}</span>
            </div>
            {error && <div className="alert-box" role="alert">{error}</div>}
            <div className="modal-foot">
              <button type="button" className="btn" onClick={() => setEdit(null)}>{t('Cancel')}</button>
              <button type="submit" className="btn btn-primary" disabled={busy || name.length < 2}>{busy ? t('Saving...') : t('Save')}</button>
            </div>
          </form>
        </Dialog>
      )}
    </>
  );
};
