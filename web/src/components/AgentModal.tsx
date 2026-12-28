import React, { useEffect, useRef, useState } from 'react';
import { errorText } from '../lib/format';
import { brainSignedOut } from '../lib/pool';
import { t } from '../i18n';
import { useWeave } from '../state/store';
import type { Agent, AgentOption, PickerProgram } from '../types/protocol';
import { AgentLook } from './AgentLook';
import { AgentSettingsPanel } from './AgentSettingsPanel';
import { ModelPickerLauncher, modelLabel, useModelPreview, type Draft } from './ModelPicker';
import { Dialog } from './ui';

interface AgentModalProps {
  agent?: Agent | null;
  group?: string;
  onClose: () => void;
}

export interface AgentForm {
  name: string;
  acp_agent: string;
  backup: string;
  instructions: string;
  for: string;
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
    for: agent?.for || '',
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
  if (now.for !== before.for) out.for = now.for;
  if (now.acp_agent && now.acp_agent !== before.acp_agent) out.acp_agent = now.acp_agent;
  if (now.backup !== before.backup) out.backup = now.backup || null;
  if (now.permission !== before.permission) out.permission = now.permission || null;
  if (now.color !== before.color) out.color = now.color;
  if (now.shape !== before.shape) out.shape = now.shape;
  if (now.isolated !== before.isolated) out.isolated = now.isolated;
  if (now.private !== before.private) out.private = now.private;
  return out;
}

/** A new agent, or the settings of one that exists. */
export const AgentModal: React.FC<AgentModalProps> = ({ agent, group, onClose }) => {
  const { agents } = useWeave();
  // The one passed in is from when this opened. A save changes the one in the list.
  const now = agent ? agents.find((one) => one.id === agent.id) || agent : null;
  if (!now) return <NewAgent group={group} onClose={onClose} />;
  return (
    <Dialog title={t('Agent settings')} onClose={onClose} width={620}>
      <AgentSettingsPanel key={now.id} agent={now} onClose={onClose} />
    </Dialog>
  );
};

/** Who it is, what it does and what it runs on. The rest has a good start and waits in its settings. */
const NewAgent: React.FC<{ group?: string; onClose: () => void }> = ({ group, onClose }) => {
  const { programs, cmd, pushToast, setActiveConversationId, setSection, defaults, agents } = useWeave();
  const [before] = useState(() => agentForm());
  const [form, setForm] = useState(before);
  const [options, setOptions] = useState<AgentOption[]>();
  const [opened, setOpened] = useState(false);
  const [created, setCreated] = useState<{ id: string; conversation?: string } | null>(null);
  const [saving, setSaving] = useState(false);
  // Set at once, where `saving` waits for the next render: two quick presses make one agent.
  const busy = useRef(false);
  const [error, setError] = useState('');
  const [more, setMore] = useState(false);

  const set = <K extends keyof AgentForm>(key: K, value: AgentForm[K]) => setForm((prev) => ({ ...prev, [key]: value }));
  // Without a default brain it takes the one the newest agent runs on, or else a signed-in one.
  const usable = programs.filter((p) => !brainSignedOut(p));
  const newest = [...agents].sort((a, b) => (b.at || 0) - (a.at || 0)).find((a) => usable.some((p) => p.name === a.acp_agent));
  const auto = usable.find((p) => p.name === (defaults.brain || newest?.acp_agent)) || usable[0];
  const brain = form.acp_agent || auto?.name || '';
  // Without a brain it can't answer, so that choice may not hide.
  const noBrain = programs.length > 0 && !auto;
  useEffect(() => {
    if (noBrain) setMore(true);
  }, [noBrain]);
  const known = programs.find((p) => p.name === brain);
  const own = Object.fromEntries(Object.entries(form.config).filter((entry): entry is [string, string] => Boolean(entry[1])));

  // One look at the brain, for the name of the model it starts on. The model window does its own.
  const preview = useModelPreview(brain, own.model || '', undefined, Boolean(brain) && !opened);
  const program: PickerProgram = { name: brain, title: known?.title, defaults: defaults.config?.[brain] };
  const seen = options || (preview.options.length ? preview.options : undefined);
  const label = brain ? modelLabel(program, own, seen) : t('Choose a model');

  useEffect(() => {
    if (!opened && preview.options.length) setOptions(preview.options);
  }, [opened, preview.options]);

  const chooseModel = (next: Draft, _program: PickerProgram, nextOptions: AgentOption[]) => {
    setForm((prev) => ({ ...prev, acp_agent: next.program, config: next.own }));
    setOptions(nextOptions.length ? nextOptions : next.program === brain ? options : undefined);
  };

  // A new agent opens in its chat. It exists by now, so a failure here isn't the form's.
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

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy.current || !form.name.trim()) return;
    busy.current = true;
    setSaving(true);
    setError('');
    try {
      let made = created;
      if (!made) {
        const res = await cmd<{ agent?: { id?: string }; conversation?: string }>('agent.create', {
          name: form.name.trim(),
          color: form.color,
          shape: form.shape,
          instructions: form.instructions,
          ...(brain ? { acp_agent: brain } : {}),
          ...(group ? { group } : {}),
        });
        if (!res?.agent?.id) throw new Error(t('Could not save agent.'));
        made = { id: res.agent.id, conversation: res.conversation };
        // Kept, so a second press after an error only repeats what comes after this.
        setCreated(made);
        if (Object.keys(own).length) await cmd('agent.update', { agent: made.id, config: own });
      } else {
        await cmd('agent.update', { agent: made.id, ...changedAgentFields(before, form), ...(brain ? { acp_agent: brain } : {}), config: own });
      }
      await openNewChat(made.id, made.conversation);
      pushToast(t('Agent created'), form.name.trim(), 'ok');
      onClose();
    } catch (err) {
      setError(errorText(err, t('Could not save agent.')));
      setSaving(false);
      busy.current = false;
    }
  };

  const dirty = Object.keys(changedAgentFields(before, form)).length > 0 || Object.keys(own).length > 0;
  return (
    <Dialog title={t('New agent')} onClose={onClose} dirty={dirty} busy={saving} width={500}>
      <form onSubmit={submit} className="modal-form new-agent">
        <AgentLook onSurprise={(shape, color) => setForm(prev => ({ ...prev, shape, color }))} colors agent={{ id: 'new-agent', name: form.name, color: form.color, shape: form.shape }} onShape={(shape) => set('shape', shape)} onColor={(color) => set('color', color)} />
        <div className="field">
          <label className="field-label" htmlFor="agent-name">{t('Name')}</label>
          <input id="agent-name" className="input name-input" required autoFocus data-autofocus maxLength={80} value={form.name} onChange={(e) => set('name', e.target.value)} placeholder={t('Give it a name')} />
        </div>
        <details className="more-options" open={more} onToggle={(e) => setMore(e.currentTarget.open)}>
        <summary>{t('More options')}</summary>
        <div className="more-options-body">
        <div className="field">
          <label className="field-label" htmlFor="agent-instructions">{t('What does this agent do?')}</label>
          <textarea id="agent-instructions" className="textarea" rows={4} value={form.instructions} onChange={(e) => set('instructions', e.target.value)} placeholder={t('Role, tone, limits and how it should work')} />
        </div>
        <div className="field">
          <span className="field-label" aria-hidden="true">{t('Model')}</span>
          <ModelPickerLauncher program={brain} values={form.config} label={label} onOpen={() => setOpened(true)} onCommit={chooseModel} />
        </div>
        </div>
        </details>
        {error && <div className="alert-box" role="alert">{error}</div>}
        <div className="new-agent-actions">
          <button type="button" className="btn" disabled={saving} onClick={onClose}>{t('Cancel')}</button>
          <button type="submit" className="btn btn-primary" disabled={saving || !form.name.trim()}>
            {saving ? t('Saving...') : t('Create agent')}
          </button>
        </div>
      </form>
    </Dialog>
  );
};
