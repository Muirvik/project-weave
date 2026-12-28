import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Play, Plus, Trash2, X } from 'lucide-react';
import type { RoutineItem } from '../types/protocol';
import { browserTimeZone, errorText, formatTime } from '../lib/format';
import { DAYS, NEW_PLAN, planOk, readPlan, writePlan, type Plan, type PlanKind } from '../lib/schedule';
import { useWeave } from '../state/store';
import { useConfirm } from './ui';
import { msg, serverText, t } from '../i18n';
import { word } from '../i18n/words';

const KINDS: { value: PlanKind; label: string }[] = [
  { value: 'daily', label: msg('Every day') },
  { value: 'weekdays', label: msg('Every weekday') },
  { value: 'days', label: msg('On chosen days') },
  { value: 'every', label: msg('Every few minutes') },
];

const DAY_LABELS: Record<string, string> = {
  mon: msg('Mon'),
  tue: msg('Tue'),
  wed: msg('Wed'),
  thu: msg('Thu'),
  fri: msg('Fri'),
  sat: msg('Sat'),
  sun: msg('Sun'),
};

interface RunItem {
  run?: string;
  at: number;
  status: string;
  error?: string;
  said?: string;
}

interface RoutineEditorProps {
  routine?: RoutineItem;
  /** The agent a new routine belongs to. Without it the form asks. */
  agent?: string;
  onClose: () => void;
}

/** One form for a routine: on or off, what to do, when, a test and what happened before. */
export const RoutineEditor: React.FC<RoutineEditorProps> = ({ routine, agent, onClose }) => {
  const { agents, cmd, act, pushToast, refreshRoutines, runs } = useWeave();
  const { confirm, node } = useConfirm();
  const [name, setName] = useState(routine?.name || '');
  const [agentId, setAgentId] = useState(routine?.agent || agent || agents[0]?.id || '');
  const [prompt, setPrompt] = useState(routine?.prompt || '');
  const [plan, setPlan] = useState<Plan>(() => (routine ? readPlan(routine.schedule) : NEW_PLAN));
  const [tz, setTz] = useState(routine?.tz || browserTimeZone());
  const firstGate = typeof routine?.gate?.command === 'string' ? routine.gate.command : '';
  const [gate, setGate] = useState(firstGate);
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [next, setNext] = useState<number[]>([]);
  const [history, setHistory] = useState<RunItem[]>([]);
  const testing = Boolean(routine && Object.values(runs).some((run) => run.routine === routine.id));

  const schedule = useMemo(() => (planOk(plan) ? writePlan(plan) : undefined), [plan]);
  const edit = (change: Partial<Plan>) => {
    setTouched(true);
    setPlan((before) => ({ ...before, ...change }));
  };

  useEffect(() => {
    if (!schedule) {
      setNext([]);
      return;
    }
    let gone = false;
    const timer = window.setTimeout(() => {
      cmd<{ next?: number[] }>('routine.next', { schedule, tz })
        .then((res) => !gone && setNext(res?.next || []))
        .catch(() => !gone && setNext([]));
    }, 300);
    return () => {
      gone = true;
      window.clearTimeout(timer);
    };
  }, [schedule, tz, cmd]);

  useEffect(() => {
    if (!routine) return;
    let gone = false;
    cmd<{ runs?: RunItem[] }>('routine.runs', { id: routine.id, limit: 10 })
      .then((res) => !gone && setHistory(res?.runs || []))
      .catch(() => !gone && setHistory([]));
    return () => {
      gone = true;
    };
  }, [routine?.id, routine?.last?.at, routine?.last?.status, testing, cmd]);

  const ready = Boolean(name.trim() && !prompt.includes('[URL]') && prompt.trim() && agentId && planOk(plan));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await cmd('routine.put', {
        ...(routine ? { id: routine.id } : { on: true, notify: true }),
        name: name.trim(),
        agent: agentId,
        prompt: prompt.trim(),
        ...(schedule && (touched || !routine) ? { schedule } : {}),
        tz,
        ...(gate.trim() === firstGate ? {} : { gate: gate.trim() ? { command: gate.trim(), timeout: 60 } : null }),
      });
      await refreshRoutines().catch(() => undefined);
      pushToast(routine ? t('Routine saved') : t('Routine created'), name.trim(), 'ok');
      onClose();
    } catch (err) {
      setError(errorText(err, t('Could not save the routine.')));
      setSaving(false);
    }
  };

  const toggle = async () => {
    if (routine && (await act('routine.put', { id: routine.id, on: !routine.on }, t('Could not change the routine')))) {
      await refreshRoutines().catch(() => undefined);
    }
  };

  const test = async () => {
    if (routine && (await act('routine.run', { id: routine.id }, t('Run failed')))) {
      pushToast(t('Routine started'), routine.name, 'ok');
    }
  };

  const remove = async () => {
    if (!routine) return;
    const yes = await confirm({
      title: t('Delete {name}?', { name: routine.name }),
      body: t('The routine stops running and its settings are removed.'),
      action: t('Delete routine'),
    });
    if (yes && (await act('routine.delete', { id: routine.id }, t('Could not delete the routine')))) {
      await refreshRoutines().catch(() => undefined);
      onClose();
    }
  };

  return (
    <form className="routine-editor" onSubmit={save}>
      <div className="routine-head">
        <button type="button" className="btn-icon" onClick={onClose} aria-label={t('Back')} title={t('Back')}>
          <ArrowLeft size={17} />
        </button>
        <strong>{routine ? t('Routine') : t('New routine')}</strong>
        {routine && (
          <label className="routine-active">
            <span>{routine.on ? t('Active') : t('Paused')}</span>
            <input type="checkbox" role="switch" aria-label={t('Active')} checked={routine.on} onChange={() => void toggle()} />
          </label>
        )}
      </div>

      {!routine && <div className="templates" role="group" aria-label={t('Templates')}>
        {[
          { name: t('Morning overview'), prompt: t('Summarize my open tasks for today in order of priority.'), plan: NEW_PLAN },
          { name: t('Week in review'), prompt: t('Summarize this week’s decisions and list open questions.'), plan: { ...NEW_PLAN, kind: 'days', days: ['fri'], times: ['16:00'] } as Plan },
          { name: t('Watch a website'), prompt: t('Check [URL] for changes. Only report new information.'), plan: { ...NEW_PLAN, kind: 'every', minutes: 60 } as Plan },
        ].map(item => <button key={item.name} type="button" className="btn" onClick={() => {
          setName(item.name); setPrompt(item.prompt); edit(item.plan);
        }}>{item.name}</button>)}
      </div>}
      <div className="field">
        <label className="field-label" htmlFor="rt-name">{t('Name')}</label>
        <input id="rt-name" className="input" required value={name} onChange={(e) => setName(e.target.value)} placeholder={t('Morning check')} />
      </div>

      {!agent && (
        <div className="field">
          <label className="field-label" htmlFor="rt-agent">{t('Agent')}</label>
          <select id="rt-agent" className="select" value={agentId} onChange={(e) => setAgentId(e.target.value)}>
            {agents.length === 0 && <option value="">{t('Create an agent first.')}</option>}
            {agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </div>
      )}

      <div className="field">
        <label className="field-label" htmlFor="rt-prompt">{t('Instruction')}</label>
        <textarea
          id="rt-prompt"
          className="textarea"
          required
          rows={5}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder={t('Check the news on my topics and tell me what changed.')}
        />
      </div>

      <div className="field">
        <label className="field-label" htmlFor="rt-kind">{t('When to run')}</label>
        <select id="rt-kind" className="select" value={plan.kind} onChange={(e) => edit({ kind: e.target.value as PlanKind })}>
          {plan.kind === 'other' && <option value="other">{serverText(routine?.when) || t('Only by hand or a signal')}</option>}
          {KINDS.map((kind) => <option key={kind.value} value={kind.value}>{t(kind.label)}</option>)}
        </select>
      </div>

      {plan.kind === 'days' && (
        <div className="day-chips" role="group" aria-label={t('On chosen days')}>
          {DAYS.map((day) => (
            <button
              key={day}
              type="button"
              className={`day-chip ${plan.days.includes(day) ? 'active' : ''}`}
              aria-pressed={plan.days.includes(day)}
              onClick={() => edit({ days: plan.days.includes(day) ? plan.days.filter((one) => one !== day) : [...plan.days, day] })}
            >
              {t(DAY_LABELS[day] || day)}
            </button>
          ))}
        </div>
      )}

      {plan.kind === 'every' && (
        <div className="field">
          <label className="field-label" htmlFor="rt-every">{t('Minutes between runs (at least 5)')}</label>
          <input
            id="rt-every"
            className="input"
            type="number"
            min={5}
            max={10080}
            value={plan.minutes || ''}
            onChange={(e) => edit({ minutes: Number(e.target.value) })}
          />
        </div>
      )}

      {(plan.kind === 'daily' || plan.kind === 'weekdays' || plan.kind === 'days') && (
        <div className="time-chips">
          {plan.times.map((time, index) => (
            <span key={index} className="time-chip">
              <input
                type="time"
                className="input"
                aria-label={t('Time {number}', { number: index + 1 })}
                value={time}
                onChange={(e) => edit({ times: plan.times.map((one, at) => (at === index ? e.target.value : one)) })}
              />
              {plan.times.length > 1 && (
                <button type="button" className="btn-icon" aria-label={t('Remove {time}', { time })} onClick={() => edit({ times: plan.times.filter((_, at) => at !== index) })}>
                  <X size={13} />
                </button>
              )}
            </span>
          ))}
          <button type="button" className="btn btn-sm" onClick={() => edit({ times: [...plan.times, '12:00'] })}>
            <Plus size={13} />
            <span>{t('Add a time')}</span>
          </button>
        </div>
      )}

      {next.length > 0 && <p className="field-hint">{t('Next: {time}', { time: next.slice(0, 3).map((at) => formatTime(at)).join(', ') })}</p>}

      <details className="more-options">
        <summary>{t('More options')}</summary>
        <div className="more-options-body">
          <div className="field">
            <label className="field-label" htmlFor="rt-tz">{t('Time zone (IANA)')}</label>
            <input id="rt-tz" className="input" required value={tz} onChange={(e) => setTz(e.target.value)} />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="rt-gate">
              {t('Check first (optional shell command; the agent wakes only when it prints something)')}
            </label>
            <input id="rt-gate" className="input mono" value={gate} onChange={(e) => setGate(e.target.value)} placeholder="find /data/inbox -newer /data/.last-check" />
          </div>
        </div>
      </details>

      {error && <div className="alert-box" role="alert">{error}</div>}

      <div className="routine-actions">
        <button type="submit" className="btn btn-primary" disabled={saving || !ready}>
          {saving ? t('Saving...') : routine ? t('Save') : t('Create routine')}
        </button>
        {routine && (
          <>
            <button type="button" className="btn" onClick={() => void test()} disabled={testing}>
              <Play size={14} />
              <span>{testing ? t('Running...') : t('Test run')}</span>
            </button>
            <button type="button" className="btn-icon danger" onClick={() => void remove()} aria-label={t('Delete routine')} title={t('Delete routine')}>
              <Trash2 size={16} />
            </button>
          </>
        )}
      </div>

      {routine && (
        <section className="routine-history">
          <h3>{t('Run history')}</h3>
          {history.length === 0 && <p className="field-hint">{t('It has not run yet.')}</p>}
          {history.map((run, index) => (
            <div key={run.run || index} className="history-row">
              <span className={`history-mark ${run.status === 'failed' ? 'bad' : ''}`} aria-hidden="true" />
              <span className="history-text">
                <span>{word(run.status)}</span>
                {(run.error || run.said) && <span className="field-hint">{serverText(run.error) || run.said}</span>}
              </span>
              <span className="field-hint tabular">{formatTime(run.at)}</span>
            </div>
          ))}
        </section>
      )}
      {node}
    </form>
  );
};
