import React, { useState } from 'react';
import { SlidersHorizontal, Trash2 } from 'lucide-react';
import { errorText } from '../lib/format';
import { useWeave } from '../state/store';
import type { Agent } from '../types/protocol';
import { ColorSwatches, Dialog, useConfirm } from './ui';
import { msg, t } from '../i18n';

interface AgentModalProps {
  agent?: Agent | null;
  onClose: () => void;
}

const PERMISSIONS = [
  { value: 'ask', label: msg('Ask before acting') },
  { value: 'auto', label: msg('Allow read-only, ask writes') },
  { value: 'allow', label: msg('Allow without asking') },
];

export interface AgentForm {
  name: string;
  acp_agent: string;
  backup: string;
  instructions: string;
  permission: string;
  color: string;
  isolated: boolean;
  private: boolean;
}

export function agentForm(agent?: Agent | null): AgentForm {
  return {
    name: agent?.name || '',
    acp_agent: agent?.acp_agent || '',
    backup: agent?.backup || '',
    instructions: agent?.instructions || '',
    permission: agent?.permission || '',
    color: agent?.color || (agent ? '' : 'apricot'),
    isolated: Boolean(agent?.isolated),
    private: Boolean(agent?.private),
  };
}

/** Only what the person changed. `null` puts a setting back to the instance default. */
export function changedAgentFields(before: AgentForm, now: AgentForm): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (now.name.trim() !== before.name) out.name = now.name.trim();
  if (now.instructions !== before.instructions) out.instructions = now.instructions;
  if (now.acp_agent && now.acp_agent !== before.acp_agent) out.acp_agent = now.acp_agent;
  if (now.backup !== before.backup) out.backup = now.backup || null;
  if (now.permission !== before.permission) out.permission = now.permission || null;
  if (now.color !== before.color) out.color = now.color;
  if (now.isolated !== before.isolated) out.isolated = now.isolated;
  if (now.private !== before.private) out.private = now.private;
  return out;
}

export const AgentModal: React.FC<AgentModalProps> = ({ agent, onClose }) => {
  const { programs, sandboxesAvailable, isOwner, cmd, pushToast, setActiveConversationId, setSection, openSettings } = useWeave();
  const [before] = useState(() => agentForm(agent));
  const [form, setForm] = useState(before);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const { confirm, node } = useConfirm();

  const set = <K extends keyof AgentForm>(key: K, value: AgentForm[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));
  const changes = changedAgentFields(before, form);
  const dirty = Object.keys(changes).length > 0;
  const customPermission = before.permission && !PERMISSIONS.some((p) => p.value === before.permission);

  // A new agent opens in its chat. The agent exists by now, so a failure here isn't the form's.
  const openNewChat = async (id: string, existing?: string) => {
    try {
      const res = existing
        ? { conversation: existing }
        : await cmd<{ conversation?: string | { id: string } }>('conversation.create', { agent: id });
      const chat = typeof res?.conversation === 'string' ? res.conversation : res?.conversation?.id;
      if (!chat) return;
      setActiveConversationId(chat);
      setSection('chat');
    } catch (err) {
      pushToast(t('Could not open the chat'), errorText(err), 'bad');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (agent && !dirty) {
      onClose();
      return;
    }
    setSaving(true);
    try {
      if (agent) {
        await cmd('agent.update', { agent: agent.id, ...changes });
      } else {
        // Null has no meaning for a new agent: what is left out follows the default.
        const made = await cmd<{ agent?: { id?: string }; conversation?: string }>('agent.create', { name: form.name.trim(), color: form.color, ...changes });
        if (made?.agent?.id) await openNewChat(made.agent.id, made.conversation);
      }
      pushToast(agent ? t('Agent updated') : t('Agent created'), form.name.trim(), 'ok');
      onClose();
    } catch (err) {
      setError(errorText(err, t('Could not save agent.')));
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!agent) return;
    const yes = await confirm({
      title: t('Delete {name}?', { name: agent.name }),
      body: t('This removes the agent with its chats and browser profile. It cannot be undone.'),
      action: t('Delete agent'),
    });
    if (!yes) return;
    setSaving(true);
    try {
      await cmd('agent.delete', { agent: agent.id });
      pushToast(t('Agent deleted'), agent.name, 'info');
      onClose();
    } catch (err) {
      setError(errorText(err, t('Could not delete agent.')));
      setSaving(false);
    }
  };

  return (
    <>
      <Dialog title={agent ? t('Edit {name}', { name: agent.name }) : t('Create agent')} onClose={onClose} dirty={dirty} busy={saving}>
        <form onSubmit={handleSubmit} className="modal-form">
          <div className="field">
            <label className="field-label" htmlFor="agent-name">
              {t('Name')}
            </label>
            <input
              id="agent-name"
              className="input"
              required
              maxLength={80}
              value={form.name}
              onChange={(e) => set('name', e.target.value)}
              placeholder={t('Research assistant')}
            />
          </div>

          <div className="grid-2">
            <div className="field">
              <label className="field-label" htmlFor="agent-brain">
                {t('Brain (ACP program)')}
              </label>
              <select
                id="agent-brain"
                className="select"
                value={form.acp_agent}
                onChange={(e) => set('acp_agent', e.target.value)}
              >
                {!before.acp_agent && <option value="">{t('Follow instance default')}</option>}
                {before.acp_agent && !programs.some((p) => p.name === before.acp_agent) && (
                  <option value={before.acp_agent}>{before.acp_agent}</option>
                )}
                {programs.map((p) => (
                  <option key={p.name} value={p.name}>
                    {p.title || p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label className="field-label" htmlFor="agent-perm">
                {t('Permission mode')}
              </label>
              <select
                id="agent-perm"
                className="select"
                value={form.permission}
                onChange={(e) => set('permission', e.target.value)}
              >
                <option value="">{t('Follow instance default')}</option>
                {PERMISSIONS.map((p) => (
                  <option key={p.value} value={p.value}>
                    {t(p.label)}
                  </option>
                ))}
                {customPermission && <option value={before.permission}>{t('Custom: {permission}', { permission: before.permission || '' })}</option>}
              </select>
            </div>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="agent-backup">
              {t('Backup brain (used when the first one fails)')}
            </label>
            <select
              id="agent-backup"
              className="select"
              value={form.backup}
              onChange={(e) => set('backup', e.target.value)}
            >
              <option value="">{t('Follow instance default')}</option>
              <option value="none">{t('No backup')}</option>
              {before.backup && before.backup !== 'none' && !programs.some((p) => p.name === before.backup) && (
                <option value={before.backup}>{before.backup}</option>
              )}
              {programs.map((p) => (
                <option key={p.name} value={p.name}>
                  {p.title || p.name}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="agent-instructions">
              {t('Instructions')}
            </label>
            <textarea
              id="agent-instructions"
              className="textarea"
              value={form.instructions}
              onChange={(e) => set('instructions', e.target.value)}
              placeholder={t('Role, tone, limits and how it should work')}
            />
          </div>

          <ColorSwatches label={t('Thread color')} value={form.color} onChange={(c) => set('color', c)} />

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {sandboxesAvailable && isOwner && (
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={form.isolated}
                  onChange={(e) => set('isolated', e.target.checked)}
                />
                <span>{t('Run in an isolated container sandbox')}</span>
              </label>
            )}
            <label className="check-row">
              <input type="checkbox" checked={form.private} onChange={(e) => set('private', e.target.checked)} />
              <span>{t('Secluded (cut off from shared memory, secrets, and other agents)')}</span>
            </label>
          </div>

          {agent && (
            <div>
              <button
                type="button"
                className="btn btn-sm"
                disabled={dirty || saving}
                onClick={() => {
                  onClose();
                  openSettings(agent.id);
                }}
              >
                <SlidersHorizontal size={14} />
                <span>{t('Memory, threads, skills and tools')}</span>
              </button>
              {dirty && <span className="field-hint"> {t('Save your changes first.')}</span>}
            </div>
          )}

          {error && (
            <div className="alert-box" role="alert">
              {error}
            </div>
          )}

          <div className="modal-foot" style={{ justifyContent: agent ? 'space-between' : 'flex-end' }}>
            {agent && (
              <button type="button" className="btn btn-danger btn-sm" onClick={handleDelete} disabled={saving}>
                <Trash2 size={14} />
                <span>{t('Delete agent')}</span>
              </button>
            )}
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn" onClick={onClose} disabled={saving}>
                {t('Cancel')}
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving || !form.name.trim()}>
                {saving ? t('Saving...') : agent ? t('Save changes') : t('Create agent')}
              </button>
            </div>
          </div>
        </form>
      </Dialog>
      {node}
    </>
  );
};
