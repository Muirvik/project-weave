import React, { useState } from 'react';
import { SlidersHorizontal, Trash2 } from 'lucide-react';
import { errorText } from '../lib/format';
import { useWeave } from '../state/store';
import type { Agent } from '../types/protocol';
import { ColorSwatches, Dialog, useConfirm } from './ui';
import { msg, t } from '../i18n';
import { AgentAvatar, LOOP_NAMES } from './AgentAvatar';
import { ModelChoiceControls, useModelPreview, optionByCategory } from './ModelPicker';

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
  shape: string;
  config: Record<string, string | null>;
  moveChat: boolean;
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
    shape: agent?.shape || '',
    config: { ...(agent?.config || {}) },
    moveChat: false,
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
  if (now.shape !== before.shape) out.shape = now.shape;
  if (now.isolated !== before.isolated) out.isolated = now.isolated;
  if (now.private !== before.private) out.private = now.private;
  return out;
}

function configChanges(before: AgentForm, now: AgentForm): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  for (const key of new Set([...Object.keys(before.config), ...Object.keys(now.config)])) {
    if (before.config[key] !== now.config[key]) out[key] = now.config[key] ?? null;
  }
  return out;
}

export const AgentModal: React.FC<AgentModalProps> = ({ agent, onClose }) => {
  const { programs, sandboxesAvailable, isOwner, cmd, pushToast, setActiveConversationId, setSection, openSettings, defaults, conversations } = useWeave();
  const [before] = useState(() => agentForm(agent));
  const [form, setForm] = useState(before);
  const [created, setCreated] = useState<{ id: string; conversation?: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const { confirm, node } = useConfirm();

  const set = <K extends keyof AgentForm>(key: K, value: AgentForm[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));
  const changes = changedAgentFields(before, form);
  const configDiff = configChanges(before, form);
  const configDirty = Object.keys(configDiff).length > 0;
  const dirty = Object.keys(changes).length > 0 || configDirty || form.moveChat;
  const customPermission = before.permission && !PERMISSIONS.some((p) => p.value === before.permission);

  const currentProgram = programs.find((program) => program.name === form.acp_agent);
  const ownOptions = agent?.acp_agent === form.acp_agent ? agent.options : undefined;
  const program = {
    name: form.acp_agent,
    title: currentProgram?.title,
    options: ownOptions,
    defaults: defaults.config?.[form.acp_agent],
    config: form.config,
  };
  const modelId = optionByCategory(ownOptions, 'model')?.id || 'model';
  const preview = useModelPreview(form.acp_agent, String(form.config[modelId] || ''), ownOptions, Boolean(form.acp_agent));
  const options = preview.options.length ? preview.options : ownOptions;

  const setConfig = (id: string, value: string | null) => {
    setForm((previous) => ({ ...previous, config: { ...previous.config, [id]: value } }));
  };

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
        const main = conversations.find((conversation) => conversation.agent === agent.id && conversation.main && !conversation.room);
        await cmd('agent.update', {
          agent: agent.id,
          ...changes,
          ...(configDirty ? { config: configDiff } : {}),
          ...(form.acp_agent !== before.acp_agent && main ? { conversation: main.id, move_chat: form.moveChat } : {}),
        });
      } else if (created) {
        // A previous create already succeeded. Retry only its update, never the create.
        await cmd('agent.update', {
          agent: created.id,
          ...changes,
          config: Object.keys(configDiff).length ? configDiff : form.config,
        });
        await openNewChat(created.id, created.conversation);
        setCreated(null);
      } else {
        // agent.create has no config field. The follow-up update is deliberately separate.
        const made = await cmd<{ agent?: { id?: string }; conversation?: string }>('agent.create', {
          name: form.name.trim(),
          color: form.color,
          shape: form.shape,
          ...changes,
        });
        const id = made?.agent?.id;
        if (!id) throw new Error(t('Could not save agent.'));
        setCreated({ id, conversation: made.conversation });
        if (configDirty || Object.keys(form.config).length > 0) {
          const config = Object.keys(configDiff).length ? configDiff : form.config;
          // If this fails, keep the form open and never create the agent a second time.
          await cmd('agent.update', { agent: id, config });
        }
        await openNewChat(id, made.conversation);
        setCreated(null);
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

  const previewAgent = {
    id: agent?.id || 'new-agent',
    color: form.color,
    shape: form.shape,
    drawing: agent?.drawing,
    picture: agent?.picture,
    name: form.name,
  };

  return (
    <>
      <Dialog title={agent ? t('Edit {name}', { name: agent.name }) : t('Create agent')} onClose={onClose} dirty={dirty} busy={saving}>
        <form onSubmit={handleSubmit} className="modal-form">
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <AgentAvatar agent={previewAgent} size={40} />
            <div className="field" style={{ flex: 1 }}>
              <label className="field-label" htmlFor="agent-name">{t('Name')}</label>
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
          </div>

          <div className="grid-2">
            <div className="field">
              <label className="field-label" htmlFor="agent-brain">{t('Brain (ACP program)')}</label>
              <select
                id="agent-brain"
                className="select"
                value={form.acp_agent}
                onChange={(e) => {
                  setForm((previous) => ({ ...previous, acp_agent: e.target.value, config: {}, moveChat: false }));
                }}
              >
                {!before.acp_agent && <option value="">{t('Follow instance default')}</option>}
                {before.acp_agent && !programs.some((p) => p.name === before.acp_agent) && <option value={before.acp_agent}>{before.acp_agent}</option>}
                {programs.map((p) => <option key={p.name} value={p.name}>{p.title || p.name}</option>)}
              </select>
            </div>

            <div className="field">
              <label className="field-label" htmlFor="agent-perm">{t('Permission mode')}</label>
              <select
                id="agent-perm"
                className="select"
                value={form.permission}
                onChange={(e) => set('permission', e.target.value)}
              >
                <option value="">{t('Follow instance default')}</option>
                {PERMISSIONS.map((p) => <option key={p.value} value={p.value}>{t(p.label)}</option>)}
                {customPermission && <option value={before.permission}>{t('Custom: {permission}', { permission: before.permission || '' })}</option>}
              </select>
            </div>
          </div>

          {form.acp_agent && (
            <div className="brain-config-box">
              <ModelChoiceControls
                program={program}
                options={options}
                values={form.config}
                onChange={setConfig}
                loading={preview.loading}
                error={preview.error}
                onRetry={() => void preview.reload()}
                allowFollowDefault
              />
              {agent && form.acp_agent !== before.acp_agent && (
                <label className="check-row">
                  <input type="checkbox" role="switch" checked={form.moveChat} onChange={(e) => set('moveChat', e.target.checked)} />
                  <span>{t('Also move current chat to {brain} (with summary)', { brain: currentProgram?.title || form.acp_agent })}</span>
                </label>
              )}
            </div>
          )}

          <div className="field">
            <label className="field-label" htmlFor="agent-backup">{t('Backup brain (used when the first one fails)')}</label>
            <select id="agent-backup" className="select" value={form.backup} onChange={(e) => set('backup', e.target.value)}>
              <option value="">{t('Follow instance default')}</option>
              <option value="none">{t('No backup')}</option>
              {before.backup && before.backup !== 'none' && !programs.some((p) => p.name === before.backup) && <option value={before.backup}>{before.backup}</option>}
              {programs.map((p) => <option key={p.name} value={p.name}>{p.title || p.name}</option>)}
            </select>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="agent-instructions">{t('Instructions')}</label>
            <textarea
              id="agent-instructions"
              className="textarea"
              value={form.instructions}
              onChange={(e) => set('instructions', e.target.value)}
              placeholder={t('Role, tone, limits and how it should work')}
            />
          </div>

          <ColorSwatches label={t('Thread color')} value={form.color} onChange={(c) => set('color', c)} />

          <div className="field">
            <span className="field-label">{t('Character')}</span>
            <div className="shape-grid">
              <button type="button" className={`shape-chip ${form.shape === '' ? 'active' : ''}`} onClick={() => set('shape', '')}>{t('Automatic')}</button>
              {LOOP_NAMES.map((name) => (
                <button type="button" key={name} className={`shape-chip ${form.shape === name ? 'active' : ''}`} onClick={() => set('shape', name)}>
                  <AgentAvatar agent={{ ...previewAgent, shape: name }} size={24} />
                  <span>{name}</span>
                </button>
              ))}
              {agent?.shape === 'picture' && <button type="button" className={`shape-chip ${form.shape === 'picture' ? 'active' : ''}`} onClick={() => set('shape', 'picture')}>{t('Picture')}</button>}
              {agent?.shape === 'drawn' && <button type="button" className={`shape-chip ${form.shape === 'drawn' ? 'active' : ''}`} onClick={() => set('shape', 'drawn')}>{t('Drawn')}</button>}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {sandboxesAvailable && isOwner && (
              <label className="check-row">
                <input type="checkbox" checked={form.isolated} onChange={(e) => set('isolated', e.target.checked)} />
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
              <button type="button" className="btn btn-sm" disabled={dirty || saving} onClick={() => { onClose(); openSettings(agent.id); }}>
                <SlidersHorizontal size={14} />
                <span>{t('Memory, threads, skills and tools')}</span>
              </button>
              {dirty && <span className="field-hint"> {t('Save your changes first.')}</span>}
            </div>
          )}

          {error && <div className="alert-box" role="alert">{error}</div>}

          <div className="modal-foot" style={{ justifyContent: agent ? 'space-between' : 'flex-end' }}>
            {agent && (
              <button type="button" className="btn btn-danger btn-sm" onClick={handleDelete} disabled={saving}>
                <Trash2 size={14} /><span>{t('Delete agent')}</span>
              </button>
            )}
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn" onClick={onClose} disabled={saving}>{t('Cancel')}</button>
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
