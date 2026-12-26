import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { THREAD_COLORS, threadColorCss } from '../lib/format';
import { useWeave } from '../state/store';

interface GroupChatModalProps {
  onClose: () => void;
}

export const GroupChatModal: React.FC<GroupChatModalProps> = ({ onClose }) => {
  const { agents, cmd, setActiveConversationId, setSection, pushToast } = useWeave();
  const [name, setName] = useState('');
  const [selected, setSelected] = useState<string[]>(agents.slice(0, 2).map((a) => a.id));
  const [color, setColor] = useState('gold');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const toggleMember = (id: string) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selected.length < 2) {
      setError('Pick at least two agents for a group chat.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const res = await cmd<{ conversation?: { id: string } | string }>('room.create', {
        name: name.trim(),
        members: selected,
        color,
        default: selected[0],
      });
      const id = typeof res?.conversation === 'string' ? res.conversation : res?.conversation?.id;
      if (id) {
        setSection('chat');
        setActiveConversationId(id);
      }
      pushToast('Group chat created', name.trim(), 'ok');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create group chat.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="room-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <h2 id="room-modal-title" className="modal-title">
            New group chat
          </h2>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Close modal">
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="field">
            <label className="field-label" htmlFor="room-name">
              Room name
            </label>
            <input
              id="room-name"
              className="input"
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Homelab Squad"
            />
          </div>

          <div className="field">
            <span className="field-label">Members (select at least 2)</span>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {agents
                .filter((a) => !a.private)
                .map((a) => (
                  <label key={a.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13.5 }}>
                    <input
                      type="checkbox"
                      checked={selected.includes(a.id)}
                      onChange={() => toggleMember(a.id)}
                    />
                    <span className="thread-swatch" style={{ background: threadColorCss(a.color) }} />
                    <span>{a.name}</span>
                  </label>
                ))}
              {agents.filter((a) => !a.private).length < 2 && (
                <span className="field-hint">Create at least two non-secluded agents first.</span>
              )}
            </div>
          </div>

          <div className="field">
            <span className="field-label">Accent color</span>
            <div className="color-swatches">
              {THREAD_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`color-dot-btn ${color === c ? 'selected' : ''}`}
                  style={{ background: threadColorCss(c) }}
                  aria-label={`Select color ${c}`}
                  onClick={() => setColor(c)}
                />
              ))}
            </div>
          </div>

          {error && (
            <div className="alert-box" role="alert">
              {error}
            </div>
          )}

          <div className="modal-foot">
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={saving || !name.trim() || selected.length < 2}
            >
              {saving ? 'Creating...' : 'Create group chat'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
