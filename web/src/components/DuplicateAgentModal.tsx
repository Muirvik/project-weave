import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Copy, Shield } from 'lucide-react';
import type { Agent, MemoryItem, RoutineItem } from '../types/protocol';
import { copyOfAgent, freeName } from '../lib/chats';
import { errorText } from '../lib/format';
import { useWeave } from '../state/store';
import { Dialog } from './ui';
import { t } from '../i18n';

type StepKey = 'agent' | 'memories' | 'routines' | 'skills' | 'chats';
type StepState = { status: 'idle' | 'done' | 'failed'; error?: string };

interface DuplicateAgentModalProps {
  agent: Agent;
  onClose: () => void;
  onDone: (newAgentId: string, mainChat?: string) => void;
}

/** Strips any secret bindings from a routine gate so secrets are never copied. */
export function stripGateSecrets(gate: Record<string, unknown> | null | undefined): Record<string, unknown> | undefined {
  if (!gate || typeof gate !== 'object') return undefined;
  const copy = { ...gate };
  delete copy.secrets;
  return copy;
}

/** Asks which parts of an agent to duplicate, never copies secrets, and retries partial failures without creating a second agent. */
export const DuplicateAgentModal: React.FC<DuplicateAgentModalProps> = ({ agent, onClose, onDone }) => {
  const { agents, conversations, routines, memories, refreshRoutines, refreshMemories, cmd, pushToast } = useWeave();

  const [name, setName] = useState(() => freeName(agent.name, agents.map((a) => a.name)));
  const [includeMemories, setIncludeMemories] = useState(true);
  const [includeRoutines, setIncludeRoutines] = useState(true);
  const [includeSkills, setIncludeSkills] = useState(Boolean(agent.skills_off && agent.skills_off.length > 0));
  const [includeChats, setIncludeChats] = useState(false);

  const [running, setRunning] = useState(false);
  const [createdId, setCreatedId] = useState<string | null>(null);
  const createdIdRef = useRef<string | null>(null);
  const [steps, setSteps] = useState<Record<StepKey, StepState>>({
    agent: { status: 'idle' },
    memories: { status: 'idle' },
    routines: { status: 'idle' },
    skills: { status: 'idle' },
    chats: { status: 'idle' },
  });
  // How far each part got, so a retry goes on where it stopped and copies nothing twice.
  const settledRef = useRef(false);
  const memoriesDoneRef = useRef(0);
  const routinesDoneRef = useRef(0);
  const stepsRef = useRef(steps);
  stepsRef.current = steps;

  const [ownMemories, setOwnMemories] = useState<MemoryItem[]>(() =>
    memories.filter((m) => m.agent === agent.id && !m.shared)
  );
  const [ownRoutines, setOwnRoutines] = useState<RoutineItem[]>(() =>
    routines.filter((r) => r.agent === agent.id)
  );

  useEffect(() => {
    let gone = false;
    cmd<{ memories?: MemoryItem[] }>('memory.list', { agent: agent.id, limit: 500 })
      .then((res) => {
        if (!gone && Array.isArray(res?.memories)) {
          setOwnMemories(res.memories.filter((m) => m.agent === agent.id && !m.shared));
        }
      })
      .catch(() => {
        if (!gone) setOwnMemories(memories.filter((m) => m.agent === agent.id && !m.shared));
      });
    cmd<{ routines?: RoutineItem[] }>('routine.list', { secrets: false })
      .then((res) => {
        if (!gone && Array.isArray(res?.routines)) {
          setOwnRoutines(res.routines.filter((r) => r.agent === agent.id));
        }
      })
      .catch(() => {
        if (!gone) setOwnRoutines(routines.filter((r) => r.agent === agent.id));
      });
    return () => {
      gone = true;
    };
  }, [agent.id, cmd, memories, routines]);

  const ownChatsCount = useMemo(
    () => conversations.filter((c) => c.agent === agent.id && !c.room && !c.side && !c.routine).length,
    [conversations, agent.id]
  );
  // The copy's main chat, so it opens at once instead of a new, empty one.
  const mainRef = useRef<string | undefined>(undefined);
  const hasOwnSkills = Array.isArray(agent.skills_off);

  const setStep = (key: StepKey, next: StepState) => {
    stepsRef.current = { ...stepsRef.current, [key]: next };
    setSteps(stepsRef.current);
  };

  const hasFailures = Object.values(steps).some((s) => s.status === 'failed');

  const runDuplicate = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const targetName = name.trim();
    if (!targetName || running) return;
    setRunning(true);

    try {
      let targetId = createdIdRef.current;

      // Step 1: Create the agent and apply core instructions/settings once. Never create a second agent on retry.
      if (!targetId) {
        try {
          const made = await cmd<{ agent?: { id?: string } }>('agent.create', copyOfAgent(agent, targetName));
          targetId = made?.agent?.id || null;
          if (!targetId) throw new Error(t('The server did not return the new agent id.'));
          createdIdRef.current = targetId;
          setCreatedId(targetId);
        } catch (err) {
          setStep('agent', { status: 'failed', error: errorText(err) });
          return;
        }
      }
      if (!settledRef.current) {
        try {
          const rest: Record<string, unknown> = {
            ...(agent.permission ? { permission: agent.permission } : {}),
            ...(agent.code_mode === undefined ? {} : { code_mode: agent.code_mode }),
            ...(agent.config && Object.keys(agent.config).length ? { config: agent.config } : {}),
            ...(agent.for ? { for: agent.for } : {}),
            ...(agent.memory !== undefined ? { memory: agent.memory } : {}),
            ...(agent.memory_review !== undefined ? { memory_review: agent.memory_review } : {}),
            ...(agent.auto_title !== undefined ? { auto_title: agent.auto_title } : {}),
            ...(agent.auto_threads !== undefined ? { auto_threads: agent.auto_threads } : {}),
            ...(agent.archive_days !== undefined ? { archive_days: agent.archive_days } : {}),
          };
          if (Object.keys(rest).length > 0) {
            await cmd('agent.update', { agent: targetId, ...rest });
          }
          settledRef.current = true;
          setStep('agent', { status: 'done' });
        } catch (err) {
          setStep('agent', { status: 'failed', error: errorText(err) });
          return;
        }
      }

      let failedAny = false;

      // Step 2: Copy agent-owned memories (if chosen and not already done).
      if (includeMemories && ownMemories.length > 0 && stepsRef.current.memories.status !== 'done') {
        try {
          for (const item of ownMemories.slice(memoriesDoneRef.current)) {
            await cmd('memory.put', {
              agent: targetId,
              text: item.text,
              ...(item.site ? { site: item.site } : {}),
              essential: Boolean(item.essential),
            });
            memoriesDoneRef.current += 1;
          }
          setStep('memories', { status: 'done' });
          void refreshMemories().catch(() => undefined);
        } catch (err) {
          setStep('memories', { status: 'failed', error: errorText(err) });
          failedAny = true;
        }
      }

      // Step 3: Copy routines (always disabled, without any gate secrets).
      if (includeRoutines && ownRoutines.length > 0 && stepsRef.current.routines.status !== 'done') {
        try {
          for (const rt of ownRoutines.slice(routinesDoneRef.current)) {
            const safeGate = stripGateSecrets(rt.gate);
            await cmd('routine.put', {
              name: rt.name,
              agent: targetId,
              ...(rt.prompt ? { prompt: rt.prompt } : {}),
              ...(rt.schedule ? { schedule: rt.schedule } : {}),
              ...(rt.hook ? { webhook: true } : {}),
              ...(rt.tz ? { tz: rt.tz } : {}),
              on: false,
              notify: rt.notify !== false,
              catch_up: Boolean(rt.catch_up),
              ...(rt.script_only ? { script_only: true } : {}),
              ...(safeGate ? { gate: safeGate } : {}),
              ...(rt.gate_may ? { gate_may: rt.gate_may } : {}),
              ...(rt.event ? { event: rt.event } : {}),
              // A step the agent does itself becomes the copy's.
              ...(rt.flow?.length
                ? { flow: rt.flow.map((step) => (step.agent === agent.id ? { ...step, agent: targetId } : step)) }
                : {}),
              ...(rt.model ? { model: rt.model } : {}),
              ...(rt.effort ? { effort: rt.effort } : {}),
            });
            routinesDoneRef.current += 1;
          }
          setStep('routines', { status: 'done' });
          void refreshRoutines().catch(() => undefined);
        } catch (err) {
          setStep('routines', { status: 'failed', error: errorText(err) });
          failedAny = true;
        }
      }

      // Step 4: Copy per-agent skill toggles (`skills_off`) if the agent has its own list.
      if (includeSkills && hasOwnSkills && stepsRef.current.skills.status !== 'done') {
        try {
          await cmd('agent.update', { agent: targetId, skills_off: agent.skills_off || [] });
          setStep('skills', { status: 'done' });
        } catch (err) {
          setStep('skills', { status: 'failed', error: errorText(err) });
          failedAny = true;
        }
      }

      // Step 5: Copy conversations and messages via server command `agent.copy_chats`.
      if (includeChats && ownChatsCount > 0 && stepsRef.current.chats.status !== 'done') {
        try {
          const copied = await cmd<{ main?: string }>('agent.copy_chats', { from: agent.id, to: targetId });
          mainRef.current = copied?.main;
          setStep('chats', { status: 'done' });
        } catch (err) {
          setStep('chats', { status: 'failed', error: errorText(err) });
          failedAny = true;
        }
      }

      if (!failedAny) {
        pushToast(t('{name} is ready', { name: targetName }), t('Duplicated with your chosen items. Secrets were not copied.'), 'ok');
        onDone(targetId, mainRef.current);
      } else {
        pushToast(
          t('Some parts could not be copied'),
          t('Retry copies only the failed parts into the same new agent.'),
          'bad'
        );
      }
    } finally {
      setRunning(false);
    }
  };

  const stepMeta = (key: StepKey) => {
    const s = steps[key];
    if (s.status === 'done') {
      return (
        <span className="dup-step-ok">
          <CheckCircle2 size={13} aria-hidden="true" />
          <span>{t('Copied')}</span>
        </span>
      );
    }
    if (s.status === 'failed') {
      return (
        <span className="dup-step-bad" role="alert">
          <AlertCircle size={13} aria-hidden="true" />
          <span>{s.error || t('Failed')}</span>
        </span>
      );
    }
    return null;
  };

  return (
    <Dialog title={t('Duplicate {name}', { name: agent.name })} onClose={onClose} width={480}>
      <form className="modal-form" onSubmit={runDuplicate}>
        <div className="field">
          <label className="field-label" htmlFor="dup-name">
            {t('New agent name')}
          </label>
          <input
            id="dup-name"
            className="input"
            data-autofocus
            required
            maxLength={80}
            disabled={Boolean(createdId) || running}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        <div className="dup-options">
          <div className="dup-option">
            <label className="check-row">
              <input type="checkbox" checked disabled />
              <span>
                <strong>{t('Instructions and settings')}</strong>
                <span className="field-hint" style={{ display: 'block' }}>
                  {t('Always included: instructions, brain, model, effort, look and permissions.')}
                </span>
              </span>
            </label>
            {stepMeta('agent')}
          </div>

          <div className="dup-option">
            <label className="check-row">
              <input
                type="checkbox"
                checked={includeMemories && ownMemories.length > 0}
                disabled={ownMemories.length === 0 || steps.memories.status === 'done' || running}
                onChange={(e) => setIncludeMemories(e.target.checked)}
              />
              <span>
                <strong>{t('Memory ({count})', { count: ownMemories.length })}</strong>
                <span className="field-hint" style={{ display: 'block' }}>
                  {ownMemories.length > 0
                    ? t('Copies this agent\'s own notes. Shared notes already apply to every agent.')
                    : t('This agent has no notes of its own yet.')}
                </span>
              </span>
            </label>
            {stepMeta('memories')}
          </div>

          <div className="dup-option">
            <label className="check-row">
              <input
                type="checkbox"
                checked={includeRoutines && ownRoutines.length > 0}
                disabled={ownRoutines.length === 0 || steps.routines.status === 'done' || running}
                onChange={(e) => setIncludeRoutines(e.target.checked)}
              />
              <span>
                <strong>{t('Routines ({count})', { count: ownRoutines.length })}</strong>
                <span className="field-hint" style={{ display: 'block' }}>
                  {ownRoutines.length > 0
                    ? t('Copied paused so nothing runs before you review it. Secret bindings in scripts are omitted.')
                    : t('This agent has no routines.')}
                </span>
              </span>
            </label>
            {stepMeta('routines')}
          </div>

          <div className="dup-option">
            <label className="check-row">
              <input
                type="checkbox"
                checked={includeSkills && hasOwnSkills}
                disabled={!hasOwnSkills || steps.skills.status === 'done' || running}
                onChange={(e) => setIncludeSkills(e.target.checked)}
              />
              <span>
                <strong>{t('Own skill selection')}</strong>
                <span className="field-hint" style={{ display: 'block' }}>
                  {hasOwnSkills
                    ? t('Copies which skills are turned on or off for this agent.')
                    : t('This agent follows your shared skill list, which the copy gets automatically.')}
                </span>
              </span>
            </label>
            {stepMeta('skills')}
          </div>

          <div className="dup-option">
            <label className="check-row">
              <input
                type="checkbox"
                checked={includeChats && ownChatsCount > 0}
                disabled={ownChatsCount === 0 || steps.chats.status === 'done' || running}
                onChange={(e) => setIncludeChats(e.target.checked)}
              />
              <span>
                <strong>{t('Conversations ({count})', { count: ownChatsCount })}</strong>
                <span className="field-hint" style={{ display: 'block' }}>
                  {ownChatsCount > 0
                    ? t('Copies this agent\'s main chat and threads. Channels are not copied.')
                    : t('This agent has no conversations to copy.')}
                </span>
              </span>
            </label>
            {stepMeta('chats')}
          </div>
        </div>

        <div className="alert-box info">
          <Shield size={15} aria-hidden="true" style={{ flexShrink: 0, marginTop: 1 }} />
          <span>{t('Secrets, passwords, sign-in sessions and browser profiles are never copied.')}</span>
        </div>

        <div className="modal-foot">
          {createdId && hasFailures ? (
            <>
              <button type="button" className="btn" disabled={running} onClick={() => onDone(createdId, mainRef.current)}>
                {t('Open created agent anyway')}
              </button>
              <button type="submit" className="btn btn-primary" disabled={running}>
                <Copy size={14} aria-hidden="true" />
                <span>{running ? t('Retrying...') : t('Retry failed parts')}</span>
              </button>
            </>
          ) : (
            <>
              <button type="button" className="btn" disabled={running} onClick={onClose}>
                {t('Cancel')}
              </button>
              <button type="submit" className="btn btn-primary" disabled={running || !name.trim()}>
                <Copy size={14} aria-hidden="true" />
                <span>{running ? t('Duplicating...') : t('Duplicate agent')}</span>
              </button>
            </>
          )}
        </div>
      </form>
    </Dialog>
  );
};
