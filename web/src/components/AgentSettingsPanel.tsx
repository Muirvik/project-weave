import React, { useCallback, useEffect, useState } from 'react';
import {
  Archive, ArchiveRestore, Bell, BellOff, BookOpen, Copy, Cpu, Eye, EyeOff, Files, Gauge, GraduationCap, Hourglass, KeyRound, LifeBuoy, Lock,
  MessageSquare, MessagesSquare, Monitor, Package, Pencil, Pin, PinOff, Plug, RefreshCw, RotateCcw, ShieldCheck, Sparkles, Split, Trash2, Type,
} from 'lucide-react';
import { mainOf } from '../lib/chats';
import { errorText, formatBytes, formatNumber, threadName, threadTitle } from '../lib/format';
import { useWeave } from '../state/store';
import type { Agent, AgentOption, Conversation, PickerProgram, PickerResponse } from '../types/protocol';
import { t } from '../i18n';
import { AgentSpeech } from './AgentSpeech';
import { AgentLook } from './AgentLook';
import { ModelPickerLauncher, modelLabel, type Draft } from './ModelPicker';
import { SetAction, SetGroup, SetRow, SetSelect, SetSwitch, SetText, type Choice } from './SettingRows';
import { useAgentActions } from './useAgentActions';

interface Summary {
  memories?: number;
  files?: number;
  bytes?: number;
}

type SwitchName = 'memory' | 'memory_review' | 'auto_title' | 'auto_threads';
const DAYS = [0, 7, 14, 30, 90, 180, 365];
const daysText = (days: number) => (days === 0 ? t('Never') : t('After {days} days', { days }));
const onOff = (on: boolean) => (on ? t('On') : t('Off'));
const sameAsAll = (now: string): Choice => ({ value: '', label: t('Same as all agents ({now})', { now }) });
const ICON = 17;

/** Everything about one agent, in one order: who it is, its brain, what it knows, what it does and its conversations. */
export const AgentSettingsPanel: React.FC<{ agent: Agent; onClose?: () => void }> = ({ agent, onClose }) => {
  const {
    defaults, programs, conversations, routines, skills, mcpServers, isOwner, sandboxesAvailable, cmd, pushToast,
    refreshRoutines, refreshSkills, refreshMcp, setSection, openBrains, openMemory, openSettings, teach,
  } = useWeave();
  const actions = useAgentActions();
  const [summary, setSummary] = useState<Summary>({});
  const [open, setOpen] = useState<'' | 'skills' | 'apps' | 'threads'>('');
  const [showArchive, setShowArchive] = useState(false);
  const [renaming, setRenaming] = useState<{ id: string; title: string } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let gone = false;
    cmd<Summary>('agent.summary', { agent: agent.id }).then((res) => !gone && setSummary(res || {})).catch(() => undefined);
    for (const refresh of [refreshRoutines, refreshSkills, refreshMcp]) void refresh().catch(() => undefined);
    return () => {
      gone = true;
    };
  }, [agent.id, cmd, refreshRoutines, refreshSkills, refreshMcp]);

  // The names of the models. An agent that has not run yet only knows their ids.
  const [named, setNamed] = useState<{ brain: string; options?: AgentOption[] }>({ brain: '' });
  useEffect(() => {
    let gone = false;
    const brain = agent.acp_agent || '';
    cmd<PickerResponse>('acp.picker', { agent: agent.id, editor: true, current_only: true })
      .then((res) => !gone && setNamed({ brain, options: res?.programs?.find((entry) => entry.name === brain)?.options }))
      .catch(() => undefined);
    return () => {
      gone = true;
    };
  }, [agent.id, agent.acp_agent, agent.config, cmd]);

  const put = useCallback((fields: Record<string, unknown>) => cmd('agent.update', { agent: agent.id, ...fields }), [cmd, agent.id]);
  /** For what is not a field: the reason a press did nothing is said above the panel. */
  const press = async (work: () => Promise<unknown>) => {
    setError('');
    try {
      await work();
      return true;
    } catch (err) {
      setError(errorText(err));
      return false;
    }
  };
  /** Goes to another page, which is under this window when it is one. */
  const leave = (go: () => void) => {
    go();
    onClose?.();
  };

  const brainName = (name?: string | null) => programs.find((program) => program.name === name)?.title || name || '';
  const main = mainOf(conversations, agent.id);
  const threads = conversations
    .filter((c) => c.agent === agent.id && !c.room && !c.side && !c.main)
    .sort((a, b) => (b.at || 0) - (a.at || 0));
  const archived = threads.filter((c) => c.archived).length;
  const program: PickerProgram = {
    name: agent.acp_agent || '',
    title: brainName(agent.acp_agent),
    options: (named.brain === agent.acp_agent && named.options) || agent.options,
    defaults: defaults.config?.[agent.acp_agent || ''],
  };

  const putModel = async (next: Draft) => {
    if (next.program !== agent.acp_agent) {
      // The chat that is open stays where it is. The row below offers to take it along.
      await put({ acp_agent: next.program, config: next.own, ...(main ? { conversation: main.id, move_chat: false } : {}) });
      return;
    }
    const was: Record<string, string> = agent.config || {};
    const config: Record<string, string | null> = {};
    for (const key of new Set([...Object.keys(was), ...Object.keys(next.own)])) {
      if ((was[key] || '') !== (next.own[key] || '')) config[key] = next.own[key] || null;
    }
    if (Object.keys(config).length) await put({ config });
  };

  const ownSwitch = (key: SwitchName, label: string, icon: React.ReactNode) => {
    const own = agent[key];
    return (
      <SetSelect
        icon={icon}
        label={label}
        value={own == null ? '' : own ? 'on' : 'off'}
        choices={[sameAsAll(onOff(defaults[key])), { value: 'on', label: t('On') }, { value: 'off', label: t('Off') }]}
        onSave={(value) => put({ [key]: value === '' ? null : value === 'on' })}
      />
    );
  };

  const off = new Set(agent.skills_off ?? defaults.skills_off);
  const setSkill = (name: string, on: boolean) => {
    const next = new Set(off);
    if (on) next.delete(name);
    else next.add(name);
    return put({ skills_off: [...next].sort() });
  };
  const has = (server: (typeof mcpServers)[number]) => Boolean(server.agents?.includes(agent.id));
  const setApp = async (server: (typeof mcpServers)[number], on: boolean) => {
    const others = (server.agents || []).filter((id) => id !== agent.id);
    await cmd('mcp.agents', { name: server.name, agents: on ? [...others, agent.id] : others });
    await refreshMcp();
  };

  const permissions: Choice[] = [
    sameAsAll(t('Ask before acting')),
    { value: 'ask', label: t('Ask before acting') },
    { value: 'auto', label: t('Allow read-only, ask writes') },
    { value: 'allow', label: t('Allow without asking') },
  ];
  if (agent.permission && !permissions.some((choice) => choice.value === agent.permission)) {
    permissions.push({ value: agent.permission, label: t('Custom: {permission}', { permission: agent.permission }) });
  }
  const days = [...new Set([...DAYS, ...(agent.archive_days == null ? [] : [agent.archive_days])])].sort((a, b) => a - b);
  const context = main?.context?.size ? Math.min(100, Math.round(((main.context.used || 0) / main.context.size) * 100)) : null;
  const toggle = (what: typeof open) => setOpen((now) => (now === what ? '' : what));

  const threadRow = (c: Conversation) =>
    renaming?.id === c.id ? (
      <form
        key={c.id}
        className="set-row"
        onSubmit={async (e) => {
          e.preventDefault();
          const title = renaming.title.trim();
          if (title && (await press(() => cmd('conversation.rename', { conversation: c.id, title })))) setRenaming(null);
        }}
      >
        <input
          className="input"
          autoFocus
          aria-label={t('Rename thread')}
          maxLength={120}
          value={renaming.title}
          onChange={(e) => setRenaming({ id: c.id, title: e.target.value })}
          onKeyDown={(e) => {
            if (e.key !== 'Escape') return;
            e.stopPropagation();
            setRenaming(null);
          }}
        />
        <button type="submit" className="btn btn-sm" disabled={!renaming.title.trim()}>{t('Save')}</button>
      </form>
    ) : (
      <div key={c.id} className="set-row">
        <button type="button" className="set-text" onClick={() => leave(() => actions.openConversation(c.id))}>{threadName(c)}</button>
        <button type="button" className="btn-icon" aria-label={t('Rename {name}', { name: threadName(c) })} title={t('Rename thread')} onClick={() => setRenaming({ id: c.id, title: threadTitle(c.title) })}>
          <Pencil size={14} />
        </button>
        <button
          type="button"
          className="btn-icon"
          aria-label={c.archived ? t('Take out of the archive') : t('Archive {name}', { name: threadName(c) })}
          title={c.archived ? t('Take out of the archive') : t('Archive thread')}
          onClick={() => void press(() => cmd('conversation.archive', { conversation: c.id, archived: !c.archived }))}
        >
          {c.archived ? <ArchiveRestore size={14} /> : <Archive size={14} />}
        </button>
      </div>
    );

  return (
    <div className="set-stack">
      <div className="set-identity">
        <AgentLook onSurprise={(shape, color) => void press(() => put({ shape, color }))} agent={agent} onShape={(shape) => void press(() => put({ shape }))} onColor={(color) => void press(() => put({ color }))} />
        <SetText label={t('Name')} value={agent.name} required maxLength={80} onSave={(name) => put({ name })} />
        <SetText label={t('Title')} value={agent.for || ''} maxLength={200} placeholder={t('What does this agent, in a line')} onSave={(value) => put({ for: value })} />
        <SetText label={t('Instructions')} value={agent.instructions || ''} multiline placeholder={t('Role, tone, limits and how it should work')} onSave={(instructions) => put({ instructions })} />
      </div>
      {error && <div className="alert-box" role="alert">{error}</div>}

      <SetGroup title={t('Brain')} id="brain">
        <SetRow icon={<Cpu size={ICON} />} label={t('Model')}>
          <ModelPickerLauncher agent={agent} program={agent.acp_agent || ''} values={agent.config} label={modelLabel(program, agent.config || {}) || t('Choose a model')} onCommit={putModel} />
        </SetRow>
        {main?.program && agent.acp_agent && main.program !== agent.acp_agent && (
          <SetRow icon={<MessageSquare size={ICON} />} label={t('The main chat still runs on {brain}', { brain: brainName(main.program) })} about={t('It gets a summary when it moves.')}>
            <button type="button" className="btn btn-sm" onClick={() => void press(() => put({ conversation: main.id, move_chat: true }))}>{t('Move it too')}</button>
          </SetRow>
        )}
        <SetSelect
          icon={<LifeBuoy size={ICON} />}
          label={t('Backup brain')}
          about={t('Takes over when the first one fails')}
          value={agent.backup || ''}
          choices={[
            sameAsAll(brainName(defaults.backup) || t('No backup')),
            { value: 'none', label: t('No backup') },
            ...(agent.backup && agent.backup !== 'none' && !programs.some((p) => p.name === agent.backup) ? [{ value: agent.backup, label: agent.backup }] : []),
            ...programs.map((p) => ({ value: p.name, label: p.title || p.name })),
          ]}
          onSave={(value) => put({ backup: value || null })}
        />
        {context !== null && (
          <SetRow icon={<Gauge size={ICON} />} label={t('Context in use')}>
            <progress className={`set-meter ${context >= 85 ? 'full' : ''}`} max={100} value={context} aria-label={t('Context in use')} />
            <span className="set-value tabular">{context}%</span>
          </SetRow>
        )}
        {main && (
          <SetAction
            plain
            icon={<RefreshCw size={ICON} />}
            label={t('Start a new conversation')}
            about={t('A clean context. The messages stay.')}
            onClick={() =>
              void press(() => cmd('conversation.fresh', { conversation: main.id })).then((ok) => {
                if (ok) pushToast(t('Fresh session'), t('Next turn starts with a clean context window.'), 'ok');
              })
            }
          />
        )}
      </SetGroup>

      <SetGroup title={t('Know')} id="know">
        {ownSwitch('memory', t('Memory'), <BookOpen size={ICON} />)}
        {ownSwitch('memory_review', t('Look back for lessons'), <Sparkles size={ICON} />)}
        <SetAction icon={<BookOpen size={ICON} />} label={t('Memories')} value={formatNumber(summary.memories || 0)} onClick={() => leave(() => openMemory('memory'))} />
        <SetAction icon={<Package size={ICON} />} label={t('Skills')} value={t('{count} on', { count: skills.filter((s) => !off.has(s.name)).length })} open={open === 'skills'} onClick={() => toggle('skills')} />
        {open === 'skills' && (
          <div className="set-nested">
            {skills.length === 0 && <p className="field-hint">{t('No skills yet')}</p>}
            {skills.map((s) => <SetSwitch key={s.name} label={s.name} about={s.description} checked={!off.has(s.name)} onSave={(on) => setSkill(s.name, on)} />)}
            {agent.skills_off != null && <SetAction plain label={t('Same as all agents again')} icon={<RotateCcw size={15} />} onClick={() => void press(() => put({ skills_off: null }))} />}
          </div>
        )}
        <SetRow icon={<Files size={ICON} />} label={t('Files')}>
          <span className="set-value tabular">{formatNumber(summary.files || 0)} ({formatBytes(summary.bytes || 0)})</span>
        </SetRow>
        <SetAction icon={<Plug size={ICON} />} label={t('Connected apps')} value={formatNumber(mcpServers.filter(has).length)} open={open === 'apps'} onClick={() => toggle('apps')} />
        {open === 'apps' && (
          <div className="set-nested">
            {mcpServers.map((server) => <SetSwitch key={server.name} label={server.name} checked={has(server)} onSave={(on) => setApp(server, on)} />)}
            <SetAction label={t('Connect apps')} onClick={() => leave(() => openBrains('mcp'))} />
          </div>
        )}
      </SetGroup>

      <SetGroup title={t('Do')} id="do">
        <SetSelect icon={<ShieldCheck size={ICON} />} label={t('Permission')} value={agent.permission || ''} choices={permissions} onSave={(value) => put({ permission: value || null })} />
        <SetAction icon={<Hourglass size={ICON} />} label={t('Routines')} value={formatNumber(routines.filter((one) => one.agent === agent.id).length)} onClick={() => leave(() => setSection('routines'))} />
        <SetSwitch icon={<Monitor size={ICON} />} label={t('Computer')} about={t('Its own browser and screen')} checked={agent.computer !== false} onSave={(computer) => put({ computer })} />
        {agent.computer !== false && (
          <SetAction icon={<GraduationCap size={ICON} />} label={t('Teach a task')} about={t('You do it once, it learns the steps')} onClick={() => leave(() => { teach(agent.id); void actions.openChat(agent.id); })} />
        )}
        {sandboxesAvailable && isOwner && (
          <SetSwitch icon={<Package size={ICON} />} label={t('Its own sandbox')} about={t('Closed off from the rest of the computer')} checked={Boolean(agent.isolated)} onSave={(isolated) => put({ isolated })} />
        )}
        <SetSwitch icon={<Lock size={ICON} />} label={t('Secluded')} about={t('No shared memory, secrets or other agents')} checked={Boolean(agent.private)} onSave={(value) => put({ private: value })} />
        {isOwner && <SetAction icon={<KeyRound size={ICON} />} label={t('Agent access')} value={t('sudo and SSH')} onClick={() => leave(() => openSettings(agent.id, 'access'))} />}
      </SetGroup>

      <AgentSpeech agent={agent} />

      <SetGroup title={t('Conversations')} id="conversations">
        {main && <SetAction icon={<MessageSquare size={ICON} />} label={t('Main chat')} onClick={() => leave(() => actions.openConversation(main.id))} />}
        <SetAction icon={<MessagesSquare size={ICON} />} label={t('Threads')} value={formatNumber(threads.length - archived)} open={open === 'threads'} onClick={() => toggle('threads')} />
        {open === 'threads' && (
          <div className="set-nested">
            {threads.filter((c) => showArchive || !c.archived).map(threadRow)}
            <SetAction plain label={t('New thread')} onClick={() => leave(() => void actions.newThread(agent.id))} />
            {archived > 0 && <SetAction plain label={showArchive ? t('Hide archive') : t('Archive ({count})', { count: archived })} onClick={() => setShowArchive((on) => !on)} />}
          </div>
        )}
        {ownSwitch('auto_title', t('Automatic titles'), <Type size={ICON} />)}
        {ownSwitch('auto_threads', t('New subject, new thread'), <Split size={ICON} />)}
        <SetSelect
          icon={<Archive size={ICON} />}
          label={t('Archive quiet threads')}
          value={agent.archive_days == null ? '' : String(agent.archive_days)}
          choices={[sameAsAll(daysText(defaults.archive_days)), ...days.map((d) => ({ value: String(d), label: daysText(d) }))]}
          onSave={(value) => put({ archive_days: value === '' ? null : Number(value) })}
        />
      </SetGroup>

      <SetGroup>
        <SetAction plain icon={agent.pinned ? <PinOff size={ICON} /> : <Pin size={ICON} />} label={agent.pinned ? t('Unpin') : t('Pin to top')} onClick={() => void actions.pin(agent)} />
        <SetAction plain icon={agent.muted ? <Bell size={ICON} /> : <BellOff size={ICON} />} label={agent.muted ? t('Unmute') : t('Mute notifications')} onClick={() => void actions.mute(agent)} />
        <SetAction plain icon={<Copy size={ICON} />} label={t('Duplicate')} onClick={() => actions.duplicate(agent)} />
        <SetAction plain icon={agent.hidden ? <Eye size={ICON} /> : <EyeOff size={ICON} />} label={agent.hidden ? t('Show in sidebar') : t('Hide from sidebar')} onClick={() => void actions.hide(agent)} />
        <SetAction plain danger icon={<Trash2 size={ICON} />} label={t('Delete agent')} onClick={() => void actions.remove(agent).then((gone) => gone && onClose?.())} />
      </SetGroup>
      {actions.node}
    </div>
  );
};
