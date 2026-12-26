import React, { useState } from 'react';
import { errorText, threadColorCss } from '../lib/format';
import { useWeave } from '../state/store';
import { ColorSwatches, Dialog } from './ui';
import { t } from '../i18n';

interface GroupChatModalProps {
  onClose: () => void;
}

export const GroupChatModal: React.FC<GroupChatModalProps> = ({ onClose }) => {
  const { agents, cmd, setActiveConversationId, setSection, pushToast } = useWeave();
  const eligible = agents.filter((a) => !a.private && !a.hidden);
  const [name, setName] = useState('');
  const [selected, setSelected] = useState<string[]>(() => eligible.slice(0, 2).map((a) => a.id));
  const [touched, setTouched] = useState(false);
  const [color, setColor] = useState('gold');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // An agent can be removed or secluded while this is open.
  const members = selected.filter((id) => eligible.some((a) => a.id === id));

  const toggleMember = (id: string) => {
    setTouched(true);
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (members.length < 2) {
      setError(t('Pick at least two agents for a group chat.'));
      return;
    }
    setSaving(true);
    setError('');
    try {
      const res = await cmd<{ conversation?: { id: string } | string }>('room.create', {
        name: name.trim(),
        members,
        color,
        default: members[0],
      });
      const id = typeof res?.conversation === 'string' ? res.conversation : res?.conversation?.id;
      if (id) {
        setSection('chat');
        setActiveConversationId(id);
      }
      pushToast(t('Group chat created'), name.trim(), 'ok');
      onClose();
    } catch (err) {
      setError(errorText(err, t('Could not create group chat.')));
      setSaving(false);
    }
  };

  return (
    <Dialog title={t('New group chat')} onClose={onClose} dirty={Boolean(name.trim()) || touched} busy={saving}>
      <form onSubmit={handleSubmit} className="modal-form">
        <div className="field">
          <label className="field-label" htmlFor="room-name">
            {t('Room name')}
          </label>
          <input
            id="room-name"
            className="input"
            required
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('Project team')}
          />
        </div>

        <fieldset className="field plain-fieldset">
          <legend className="field-label">{t('Members (select at least 2)')}</legend>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {eligible.map((a) => (
              <label key={a.id} className="check-row">
                <input type="checkbox" checked={members.includes(a.id)} onChange={() => toggleMember(a.id)} />
                <span className="thread-swatch" style={{ background: threadColorCss(a.color) }} aria-hidden="true" />
                <span>{a.name}</span>
              </label>
            ))}
            {eligible.length < 2 && (
              <span className="field-hint">{t('Create at least two agents that are not secluded first.')}</span>
            )}
          </div>
        </fieldset>

        <ColorSwatches label={t('Accent color')} value={color} onChange={setColor} />

        {error && (
          <div className="alert-box" role="alert">
            {error}
          </div>
        )}

        <div className="modal-foot">
          <button type="button" className="btn" onClick={onClose} disabled={saving}>
            {t('Cancel')}
          </button>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={saving || !name.trim() || members.length < 2}
          >
            {saving ? t('Creating...') : t('Create group chat')}
          </button>
        </div>
      </form>
    </Dialog>
  );
};
