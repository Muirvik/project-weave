import React, { useEffect, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import { THREAD_COLORS, threadColorCss } from '../lib/format';
import { useWeave } from '../state/store';
import type { Agent } from '../types/protocol';

interface AgentModalProps {
  agent?: Agent | null;
  onClose: () => void;
}

export const AgentModal: React.FC<AgentModalProps> = ({ agent, onClose }) => {
  const { programs, sandboxesAvailable, isOwner, cmd, pushToast } = useWeave();

  const [name, setName] = useState(agent?.name || '');
  const [acpAgent, setAcpAgent] = useState(agent?.acp_agent || programs[0]?.name || '');
  const [backup, setBackup] = useState(agent?.backup || '');
  const [instructions, setInstructions] = useState(agent?.instructions || '');
  const [permission, setPermission] = useState(agent?.permission || 'ask');
  const [color, setColor] = useState(agent?.color || 'apricot');
  const [isolated, setIsolated] = useState(Boolean(agent?.isolated));
  const [secluded, setSecluded] = useState(Boolean(agent?.private));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      if (agent) {
        await cmd('agent.update', {
          agent: agent.id,
          name: name.trim(),
          acp_agent: acpAgent || undefined,
          backup: backup || null,
          instructions,
          permission,
          color,
          isolated: isOwner ? isolated : undefined,
          private: secluded,
        });
        pushToast('Agent updated', name.trim(), 'ok');
      } else {
        await cmd('agent.create', {
          name: name.trim(),
          acp_agent: acpAgent || undefined,
          backup: backup || undefined,
          instructions,
          permission,
          color,
          isolated: sandboxesAvailable ? isolated : undefined,
          private: secluded || undefined,
        });
        pushToast('Agent created', name.trim(), 'ok');
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save agent.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!agent) return;
    if (!window.confirm(`Delete agent "${agent.name}" and its browser profile?`)) return;
    setSaving(true);
    try {
      await cmd('agent.delete', { agent: agent.id });
      pushToast('Agent deleted', agent.name, 'info');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete agent.');
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="agent-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <h2 id="agent-modal-title" className="modal-title">
            {agent ? `Edit ${agent.name}` : 'Create agent'}
          </h2>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Close modal">
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="field">
            <label className="field-label" htmlFor="agent-name">
              Name
            </label>
            <input
              id="agent-name"
              className="input"
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Genie"
            />
          </div>

          <div className="grid-2">
            <div className="field">
              <label className="field-label" htmlFor="agent-brain">
                Brain (ACP program)
              </label>
              <select
                id="agent-brain"
                className="select"
                value={acpAgent}
                onChange={(e) => setAcpAgent(e.target.value)}
              >
                <option value="">Instance default</option>
                {programs.map((p) => (
                  <option key={p.name} value={p.name}>
                    {p.title || p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label className="field-label" htmlFor="agent-perm">
                Permission mode
              </label>
              <select
                id="agent-perm"
                className="select"
                value={permission}
                onChange={(e) => setPermission(e.target.value)}
              >
                <option value="ask">Ask before acting</option>
                <option value="auto">Allow read-only, ask writes</option>
                <option value="allow">Allow without asking</option>
              </select>
            </div>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="agent-backup">
              Backup brain (optional failover)
            </label>
            <select
              id="agent-backup"
              className="select"
              value={backup}
              onChange={(e) => setBackup(e.target.value)}
            >
              <option value="">Follow default</option>
              <option value="none">No backup</option>
              {programs.map((p) => (
                <option key={p.name} value={p.name}>
                  {p.title || p.name}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="agent-instructions">
              Instructions
            </label>
            <textarea
              id="agent-instructions"
              className="textarea"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Role, tone, guardrails, and operating procedures..."
            />
          </div>

          <div className="field">
            <span className="field-label">Thread color</span>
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

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {sandboxesAvailable && isOwner && (
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                <input
                  type="checkbox"
                  checked={isolated}
                  onChange={(e) => setIsolated(e.target.checked)}
                />
                <span>Run in an isolated container sandbox</span>
              </label>
            )}
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
              <input
                type="checkbox"
                checked={secluded}
                onChange={(e) => setSecluded(e.target.checked)}
              />
              <span>Secluded (cut off from shared memory, secrets, and other agents)</span>
            </label>
          </div>

          {error && (
            <div className="alert-box" role="alert">
              {error}
            </div>
          )}

          <div className="modal-foot" style={{ justifyContent: agent ? 'space-between' : 'flex-end' }}>
            {agent && (
              <button type="button" className="btn btn-danger btn-sm" onClick={handleDelete} disabled={saving}>
                <Trash2 size={14} />
                <span>Delete agent</span>
              </button>
            )}
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving || !name.trim()}>
                {saving ? 'Saving...' : agent ? 'Save changes' : 'Create agent'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
