import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, LogIn, Plus, Search, ShieldAlert, X } from 'lucide-react';
import { errorText } from '../lib/format';
import { msg, t } from '../i18n';
import { brainSignedOut } from '../lib/pool';
import { useWeave } from '../state/store';
import type { AcpProgram, Agent, AgentOption, Conversation, Defaults, PickerProgram, PickerResponse } from '../types/protocol';
import { ProgramIcon } from './ProgramIcon';

export type OptionCategory = 'model' | 'thought_level' | 'mode';
export type OptionValues = Record<string, string | null | undefined>;
const EFFORT_LABEL = msg('Thinking level');
const MODE_LABEL = msg('Work mode');

/** The effort names the programs send are English. The rest is shown as it came. */
const EFFORT_NAMES: Record<string, string> = {
  none: msg('Off'),
  minimal: msg('Minimal'),
  low: msg('Low'),
  medium: msg('Medium'),
  high: msg('High'),
  xhigh: msg('Extra high'),
  max: msg('Maximum'),
  default: msg('Default'),
};

/** Modes in which the agent may change things without asking. */
export const isRiskyMode = (value: string): boolean => /accept|bypass|auto|yolo|full|danger|dontask|edit/i.test(value);

export function optionByCategory(options: AgentOption[] | undefined, category: OptionCategory): AgentOption | undefined {
  return options?.find((option) => option.category === category || (!option.category && option.id === category));
}

export function choiceLabel(option: AgentOption | undefined, value: string | null | undefined): string {
  if (!value) return '';
  if (!option || option.category === 'thought_level') {
    const known = EFFORT_NAMES[value.toLowerCase()];
    if (known) return t(known);
  }
  return option?.options?.find((choice) => choice.value === value)?.name || value;
}

/** What a session really runs on: the own choice, then the inherited one, then what the program starts on. */
export function optionValue(option: AgentOption | undefined, own: OptionValues, inherited: OptionValues = {}): string {
  if (!option) return '';
  const offered = (value: string | null | undefined): value is string =>
    Boolean(value) && (!option.options?.length || option.options.some((choice) => choice.value === value));
  if (offered(own[option.id])) return own[option.id] as string;
  if (offered(inherited[option.id])) return inherited[option.id] as string;
  return option.value || '';
}

export function modelLabel(program: PickerProgram | undefined, own: OptionValues, options = program?.options): string {
  if (!program) return '';
  const model = optionByCategory(options, 'model');
  const effort = optionByCategory(options, 'thought_level');
  const inherited = program.defaults || {};
  const modelName = model
    ? choiceLabel(model, optionValue(model, own, inherited))
    : own.model || inherited.model || program.default_label || program.title || program.name;
  const effortName = choiceLabel(effort, optionValue(effort, own, inherited));
  return [modelName || program.title || program.name, effortName].filter(Boolean).join(' · ');
}

/** Only what differs from the inherited choice is this chat's own, so a later default still reaches it. */
export function ownChoices(options: AgentOption[] | undefined, own: OptionValues, inherited: OptionValues = {}): Record<string, string> {
  const next: Record<string, string> = {};
  for (const [id, value] of Object.entries(own)) {
    if (!value || value === inherited[id]) continue;
    const option = options?.find((item) => item.id === id);
    if (options?.length && !option) continue;
    if (option?.options?.length && !option.options.some((choice) => choice.value === value)) continue;
    next[id] = value;
  }
  return next;
}

/** In place of a brain's choices while nobody is signed in there: what to do, and not an error. */
export const SignInFirst: React.FC<{ title: string; onSignIn: () => void }> = ({ title, onSignIn }) => (
  <div className="sign-in-first">
    <span className="field-hint">{t('Sign in to {brain} first. Then you can pick a model here.', { brain: title })}</span>
    <button type="button" className="btn btn-sm" aria-label={`${t('Sign in')}: ${title}`} onClick={onSignIn}>
      <LogIn size={13} />
      <span>{t('Sign in')}</span>
    </button>
  </div>
);

/** Loads dependent ACP options without sending a prompt. The server runs one preview per device at a time. */
export function useModelPreview(program: string, model: string, initial: AgentOption[] | undefined, enabled = true) {
  const { cmd } = useWeave();
  const [options, setOptions] = useState<AgentOption[]>(initial || []);
  const [loading, setLoading] = useState(enabled && Boolean(program));
  const [error, setError] = useState('');
  const request = useRef(0);
  const shownFor = useRef(program);
  const initialRef = useRef(initial);
  initialRef.current = initial;

  const reload = useCallback(async () => {
    const mine = ++request.current;
    setError('');
    if (!enabled || !program) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const response = await cmd<{ options?: AgentOption[] }>('acp.models', { program, ...(model ? { model } : {}) });
      if (mine === request.current) setOptions(response?.options || []);
    } catch (err) {
      // A newer preview replaced this one. The known choices stay on screen.
      if (mine === request.current && (err as { code?: string })?.code !== 'canceled') setError(errorText(err));
    } finally {
      if (mine === request.current) setLoading(false);
    }
  }, [cmd, enabled, program, model]);

  useEffect(() => {
    // Another model of the same brain keeps its list in place while the new effort levels load.
    if (shownFor.current !== program || !enabled) setOptions(initialRef.current || []);
    shownFor.current = program;
    void reload();
    return () => {
      request.current += 1;
    };
  }, [reload, program, enabled]);

  return { options, loading, error, reload };
}

export interface Draft {
  program: string;
  own: Record<string, string>;
}

/** What the window needs for a form without an agent: every brain, with only the form's own choices. */
function pickerFromPrograms(programs: AcpProgram[], defaults: Defaults, current: string, values: OptionValues = {}): PickerResponse {
  const usable = programs.find((program) => !brainSignedOut(program)) || programs[0];
  const selected = current || usable?.name || '';
  return {
    current: selected,
    chat: '',
    preview: true,
    programs: programs.map((program) => ({
      name: program.name,
      title: program.title,
      defaults: defaults.config?.[program.name] || {},
      config: program.name === selected ? Object.fromEntries(Object.entries(values).map(([id, value]) => [id, value || null])) : {},
    })),
  };
}

const byName = (picker: PickerResponse | null, name: string) => picker?.programs.find((program) => program.name === name);

function ownConfig(program: PickerProgram): Record<string, string> {
  return Object.fromEntries(Object.entries(program.config || {}).filter((entry): entry is [string, string] => Boolean(entry[1])));
}

/** The model a brain starts on without a choice, as far as the server told. */
function defaultModelOf(program: PickerProgram, model: AgentOption | undefined, own: OptionValues): string {
  const inherited = program.defaults?.[model?.id || 'model'];
  if (inherited) return inherited;
  if (!own[model?.id || 'model'] && model?.value) return model.value;
  const label = program.default_label || '';
  return label ? model?.options?.find((choice) => label === choice.name || label.startsWith(`${choice.name} · `))?.value || '' : '';
}

const WIDTH = 440;
const HEIGHT = 480;

/** Opening, closing and placing the menu. It lives outside its form or panel, which would cut it off. */
function usePickerMenu(beside = false) {
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<React.CSSProperties>({});
  const chipRef = useRef<HTMLButtonElement | null>(null);
  const popRef = useRef<HTMLDivElement | null>(null);

  const close = useCallback((focusChip = false) => {
    setOpen(false);
    if (focusChip) chipRef.current?.focus();
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    const measure = () => {
      if (window.innerWidth <= 900) {
        setPlace({});
        return;
      }
      const box = chipRef.current?.getBoundingClientRect();
      if (!box) return;
      const height = Math.min(HEIGHT, window.innerHeight - 24);
      const left = beside && box.left >= WIDTH + 24 ? box.left - WIDTH - 12 : Math.max(12, Math.min(box.left, window.innerWidth - WIDTH - 12));
      const top = beside && box.left >= WIDTH + 24 ? box.top - 40 : box.bottom + 6;
      setPlace({
        '--mp-left': `${Math.round(left)}px`,
        '--mp-top': `${Math.round(Math.max(12, Math.min(top, window.innerHeight - height - 12)))}px`,
        '--mp-max': `${height}px`,
      } as React.CSSProperties);
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [open, beside]);

  useEffect(() => {
    if (!open) return;
    popRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close(true);
    };
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target && !popRef.current?.contains(target) && !chipRef.current?.contains(target)) close();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [open, close]);

  return { open, setOpen, close, place, chipRef, popRef };
}

type Menu = ReturnType<typeof usePickerMenu>;

const PickerMenu: React.FC<{ menu: Menu; note?: string; children: React.ReactNode }> = ({ menu, note, children }) => {
  // Keys stay in here: a dialog below would close itself on the same Escape.
  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      menu.close(true);
      return;
    }
    if (event.key !== 'Tab' || !menu.popRef.current) return;
    event.stopPropagation();
    const items = Array.from(menu.popRef.current.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), select:not([disabled])'));
    const first = items[0];
    const final = items[items.length - 1];
    if (event.shiftKey && (document.activeElement === first || document.activeElement === menu.popRef.current)) {
      event.preventDefault();
      final?.focus();
    } else if (!event.shiftKey && document.activeElement === final) {
      event.preventDefault();
      first?.focus();
    }
  };
  return createPortal(
    <div id="modelPickerPopover" ref={menu.popRef} style={menu.place} tabIndex={-1} className="model-popover" role="dialog" aria-label={t('Choose a model')} onKeyDown={onKeyDown}>
      <div className="mp-head">
        <span className="mp-head-title">{t('Choose a model')}</span>
        {note && <span className="badge">{note}</span>}
        <button type="button" className="btn-icon" onClick={() => menu.close(true)} aria-label={t('Close')} title={t('Close')}>
          <X size={15} />
        </button>
      </div>
      {children}
    </div>,
    document.body
  );
};

interface ModelPickerWindowProps {
  picker: PickerResponse;
  draft: Draft;
  /** Only the brain itself, for its defaults. */
  only?: boolean;
  saving?: boolean;
  error?: string;
  onChoose: (draft: Draft, program: PickerProgram, options: AgentOption[]) => void;
  onLeave: () => void;
  /** What stands below the choices. It gets the choices of the picked model. */
  foot?: (program: PickerProgram, options: AgentOption[], loading: boolean) => React.ReactNode;
}

/** The one model window: brains on the left, the models of one on the right, how hard it thinks below. */
const ModelPickerWindow: React.FC<ModelPickerWindowProps> = ({ picker, draft, only = false, saving = false, error = '', onChoose, onLeave, foot }) => {
  const { programs, setSection } = useWeave();
  const [search, setSearch] = useState('');
  // Looking at a brain does not choose it. A model does.
  const [viewed, setViewed] = useState(draft.program);
  const isOut = (name: string) => {
    const known = programs.find((program) => program.name === name);
    return Boolean(known && brainSignedOut(known));
  };
  const selected = byName(picker, viewed) || picker.programs[0];
  const chosen = selected?.name === draft.program;
  const own = !selected ? {} : chosen ? draft.own : ownConfig(selected);
  const known = optionByCategory(selected?.options, 'model');
  const wanted = own[known?.id || 'model'] || selected?.defaults?.[known?.id || 'model'] || '';
  // The server already sent the choices that belong to the model a brain is on.
  const ready = Boolean(known?.value) && (!wanted || known?.value === wanted);
  const signedOut = Boolean(selected && isOut(selected.name));
  const preview = useModelPreview(selected?.name || '', wanted, selected?.options, Boolean(selected) && picker.preview !== false && !ready && !signedOut);
  const options = preview.options.length ? preview.options : selected?.options || [];

  if (!selected) return <div className="mp-list"><p className="field-hint">{t('No ACP brains installed yet')}</p></div>;

  const title = selected.title || selected.name;
  const version = programs.find((program) => program.name === selected.name)?.version;
  const model = optionByCategory(options, 'model');
  const effort = optionByCategory(options, 'thought_level');
  const mode = optionByCategory(options, 'mode');
  const modelValue = chosen ? optionValue(model, own, selected.defaults) : '';
  const standard = defaultModelOf(selected, model, own);
  const query = search.trim().toLowerCase();
  const fits = (choice: { name: string; value: string }) => !query || `${choice.name} ${choice.value}`.toLowerCase().includes(query);
  const rows = signedOut ? [] : (model?.options || []).filter(fits);
  const elsewhere = !query || only
    ? []
    : picker.programs
        .filter((program) => program.name !== selected.name && !isOut(program.name))
        .flatMap((program) => {
          const option = optionByCategory(program.options, 'model');
          return (option?.options || []).filter(fits).map((choice) => ({ program, id: option?.id || 'model', choice }));
        });
  const rail = [...picker.programs].sort((a, b) => Number(isOut(a.name)) - Number(isOut(b.name)));

  const choose = (program: PickerProgram, id?: string, value?: string) => {
    const next: Record<string, string> = program.name === draft.program ? { ...draft.own } : ownConfig(program);
    if (id) {
      if (value) next[id] = value;
      else delete next[id];
    }
    setViewed(program.name);
    onChoose({ program: program.name, own: next }, program, program.name === selected.name ? options : program.options || []);
  };
  const level = (option: AgentOption, label: string, risky: boolean) => {
    const value = optionValue(option, own, selected.defaults);
    const warn = risky && isRiskyMode(value);
    return (
      <div className="mp-level">
        <label htmlFor={`mp-${option.id}`}>{label}</label>
        <select id={`mp-${option.id}`} className="select" value={value} disabled={saving || preview.loading} onChange={(event) => choose(selected, option.id, event.target.value || undefined)}>
          <option value="">{t('Follow default')}</option>
          {!option.options?.some((choice) => choice.value === value) && <option value={value}>{value ? choiceLabel(option, value) : t('Default')}</option>}
          {option.options?.map((choice) => (
            <option key={choice.value} value={choice.value}>
              {risky ? choice.name : choiceLabel(option, choice.value)}
              {selected.defaults?.[option.id] === choice.value ? ` (${t('default')})` : ''}
            </option>
          ))}
        </select>
        {warn && (
          <span className="mode-warn-note">
            <ShieldAlert size={13} />
            {t('Affects permissions and what the agent may change itself.')}
          </span>
        )}
      </div>
    );
  };

  return (
    <>
      <div className="mp-body">
        {!only && (
          <div className="mp-rail" role="group" aria-label={t('Brains')}>
            {rail.map((program) => {
              const name = program.title || program.name;
              const out = isOut(program.name);
              return (
                <button
                  type="button"
                  key={program.name}
                  className={`mp-brain ${program.name === selected.name ? 'active' : ''} ${out ? 'signed-out' : ''}`}
                  title={out ? t('{brain} (not signed in)', { brain: name }) : name}
                  aria-label={name}
                  aria-pressed={program.name === selected.name}
                  onClick={() => {
                    setViewed(program.name);
                    setSearch('');
                  }}
                >
                  <ProgramIcon program={program.name} size={20} />
                </button>
              );
            })}
            <button
              type="button"
              className="mp-brain mp-add"
              aria-label={t('Add a brain')}
              title={t('Add a brain')}
              onClick={() => {
                onLeave();
                setSection('brains');
              }}
            >
              <Plus size={18} />
            </button>
          </div>
        )}
        <div className="mp-main">
          <div className="mp-title">
            <strong>{title}</strong>
            {version && <small>{version}</small>}
          </div>
          {!signedOut && (
            <div className="mp-search">
              <Search size={14} aria-hidden="true" />
              <input
                type="search"
                className="input"
                aria-label={t('Search models')}
                placeholder={t('Search models')}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') event.preventDefault();
                }}
              />
            </div>
          )}
          <div className="mp-list" role="radiogroup" aria-label={t('Models')} aria-busy={preview.loading}>
            {signedOut ? (
              <SignInFirst
                title={title}
                onSignIn={() => {
                  onLeave();
                  setSection('brains');
                }}
              />
            ) : (
              <>
                {rows.map((choice) => (
                  <label key={choice.value} className="mp-model">
                    <input type="radio" name="mp-model" checked={modelValue === choice.value} disabled={saving} onChange={() => choose(selected, model?.id, choice.value)} />
                    <span className="mp-model-text">
                      <span>{choice.name}</span>
                      {choice.description && <small>{choice.description}</small>}
                    </span>
                    {choice.value === standard && <span className="badge">{t('default')}</span>}
                  </label>
                ))}
                {!model?.options?.length && !preview.loading && !query && (
                  <label className="mp-model">
                    <input type="radio" name="mp-model" checked={chosen} disabled={saving} onChange={() => choose(selected)} />
                    <span className="mp-model-text">
                      <span>{t('Use {brain}', { brain: title })}</span>
                      {!preview.error && <small>{t('This brain does not say which models it has.')}</small>}
                    </span>
                  </label>
                )}
                {elsewhere.map(({ program, id, choice }) => (
                  <label key={`${program.name} ${choice.value}`} className="mp-model">
                    <input type="radio" name="mp-model" checked={false} disabled={saving} onChange={() => { setSearch(''); choose(program, id, choice.value); }} />
                    <ProgramIcon program={program.name} size={16} />
                    <span className="mp-model-text">
                      <span>{choice.name}</span>
                      <small>{program.title || program.name}</small>
                    </span>
                  </label>
                ))}
                {query && !rows.length && !elsewhere.length && <p className="field-hint">{t('Nothing found.')}</p>}
                {preview.loading && !options.length && <p className="field-hint" role="status">{t('Loading options...')}</p>}
                {preview.error && (
                  <div className="alert-box alert-stack" role="alert">
                    <span>{preview.error}</span>
                    <button type="button" className="btn btn-sm" onClick={() => void preview.reload()}>{t('Try again')}</button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
      {error && <div className="alert-box mp-error" role="alert">{error}</div>}
      {chosen && !signedOut && (effort?.options?.length || mode?.options?.length) ? (
        <div className="mp-levels">
          {effort?.options?.length ? level(effort, t(EFFORT_LABEL), false) : null}
          {mode?.options?.length ? level(mode, t(MODE_LABEL), true) : null}
        </div>
      ) : null}
      {foot?.(selected, options, preview.loading)}
    </>
  );
};

interface ModelPickerLauncherProps {
  id?: string;
  /** Without one, for a form that has no agent yet. */
  agent?: Agent | null;
  program: string;
  values?: OptionValues;
  label: string;
  /** Said to a screen reader before the label. */
  name?: string;
  only?: boolean;
  onOpen?: () => void;
  /** A choice counts right away. What it throws is shown, and the choice goes back. */
  onCommit: (draft: Draft, program: PickerProgram, options: AgentOption[]) => void | Promise<void>;
}

/** A row that says the model and opens the one model window to choose another. */
export const ModelPickerLauncher: React.FC<ModelPickerLauncherProps> = ({ id, agent, program, values, label, name, only = false, onOpen, onCommit }) => {
  const { cmd, agents, programs, defaults } = useWeave();
  const menu = usePickerMenu();
  const { open, close } = menu;
  const [picker, setPicker] = useState<PickerResponse | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const start = useRef({ agent, program, values, programs, defaults, any: agents[0]?.id });
  start.current = { agent, program, values, programs, defaults, any: agents[0]?.id };

  // Loaded once per opening, so a save that comes back does not reset what is on screen.
  const agentId = agent?.id;
  useEffect(() => {
    if (!open) return;
    let gone = false;
    const now = start.current;
    setError('');
    const show = (response: PickerResponse) => {
      const current = byName(response, response.current) || response.programs[0];
      setPicker(response);
      setDraft({ program: current?.name || '', own: current ? ownConfig(current) : {} });
    };
    // What a brain starts with is not its own default here: it is the choice itself.
    const blank = pickerFromPrograms(now.programs, only ? { ...now.defaults, config: {} } : now.defaults, now.program, now.values);
    if (!agentId) show(blank);
    const ask = agentId || now.any;
    if (ask) {
      cmd<PickerResponse>('acp.picker', { agent: ask, editor: true, current_only: false })
        .then((response) => {
          if (gone || !Array.isArray(response?.programs)) return;
          if (agentId) {
            show(response);
            return;
          }
          // Another agent only lends the lists. What it runs on itself says nothing here.
          setPicker({
            ...blank,
            programs: blank.programs.map((entry) => ({
              ...entry,
              options: byName(response, entry.name)?.options?.map((option) => ({ ...option, value: undefined })),
            })),
          });
        })
        .catch((err) => {
          if (!gone && agentId) setError(errorText(err));
        });
    }
    return () => {
      gone = true;
    };
  }, [open, agentId, only, cmd]);

  const commit = async (next: Draft, chosen: PickerProgram, options: AgentOption[]) => {
    const old = draft;
    setDraft(next);
    setSaving(true);
    setError('');
    try {
      await onCommit(next, chosen, options);
    } catch (err) {
      setDraft(old);
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <button
        type="button"
        id={id}
        ref={menu.chipRef}
        className="model-trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${name || t('Model')}: ${label}`}
        onClick={() => {
          if (open) close();
          else {
            onOpen?.();
            menu.setOpen(true);
          }
        }}
      >
        <ProgramIcon program={program} size={18} />
        <span className="model-chip-text">{label}</span>
        <ChevronDown size={14} aria-hidden="true" />
      </button>
      {open && (
        <PickerMenu menu={menu}>
          {picker && draft ? (
            <ModelPickerWindow
              picker={only ? { ...picker, programs: picker.programs.filter((entry) => entry.name === program) } : picker}
              draft={draft}
              only={only}
              saving={saving}
              error={error}
              onChoose={(next, chosen, options) => void commit(next, chosen, options)}
              onLeave={() => close()}
              foot={(chosen) =>
                chosen.name === draft.program && Object.keys(draft.own).length > 0 ? (
                  <div className="mp-foot">
                    <button type="button" className="btn btn-ghost btn-sm" disabled={saving} onClick={() => void commit({ program: draft.program, own: {} }, chosen, [])}>
                      {t('Back to default')}
                    </button>
                  </div>
                ) : null
              }
            />
          ) : (
            <div className="mp-list">
              {error ? <div className="alert-box" role="alert">{error}</div> : <p className="field-hint" role="status">{t('Loading options...')}</p>}
            </div>
          )}
        </PickerMenu>
      )}
    </>
  );
};

/** The model, effort and work mode of one direct chat, as a button. */
export const ChatModelPicker: React.FC<{ agent: Agent; conversation: Conversation }> = ({ agent, conversation }) => {
  const { cmd, pushToast, defaults } = useWeave();
  const menu = usePickerMenu(true);
  const { open, close } = menu;
  const [picker, setPicker] = useState<PickerResponse | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(0);
  // The chip follows every change of the chat, its agent and the defaults.
  const inherits = useMemo(
    () => JSON.stringify([conversation.program, conversation.config, agent.acp_agent, agent.config, defaults.config]),
    [conversation.program, conversation.config, agent.acp_agent, agent.config, defaults.config]
  );

  useEffect(() => {
    let gone = false;
    setError('');
    if (!open) setDraft(null);
    cmd<PickerResponse>('acp.picker', { agent: agent.id, conversation: conversation.id, editor: false, current_only: !open })
      .then((response) => {
        if (gone || !Array.isArray(response?.programs)) return;
        setPicker(response);
        const current = byName(response, response.current) || response.programs[0];
        if (open && current) setDraft((old) => old || { program: current.name, own: ownConfig(current) });
      })
      .catch((err) => {
        if (!gone && open) setError(errorText(err));
      });
    return () => {
      gone = true;
    };
  }, [cmd, agent.id, conversation.id, open, inherits, saved]);

  const move = async (program: string, config: Record<string, string>, said: string) => {
    setSaving(true);
    setError('');
    try {
      await cmd('conversation.move', { conversation: conversation.id, program, config });
      pushToast(t('Saved'), said, 'ok');
      setSaved((count) => count + 1);
      close(true);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  };

  const current = picker ? byName(picker, picker.current) || picker.programs[0] : undefined;
  const currentOwn = current ? ownConfig(current) : {};
  const currentLabel = modelLabel(current, currentOwn) || agent.acp_agent || t('Model');
  const currentMode = optionByCategory(current?.options, 'mode');
  const modeValue = optionValue(currentMode, currentOwn, current?.defaults);
  const customized = Object.keys(currentOwn).length > 0;

  return (
    <>
      <button
        type="button"
        ref={menu.chipRef}
        className="model-chip-btn"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${t('Model')}: ${currentLabel}`}
        title={customized ? `${currentLabel}. ${t('Customized for this chat only')}` : currentLabel}
        onClick={() => (open ? close() : menu.setOpen(true))}
      >
        <ProgramIcon program={current?.name || agent.acp_agent || ''} size={15} />
        {customized && <span className="model-override-dot" aria-hidden="true" />}
        <span className="model-chip-text">{currentLabel}</span>
        <ChevronDown size={12} />
      </button>
      {modeValue && (isRiskyMode(modeValue) || currentOwn[currentMode?.id || 'mode']) && (
        <button type="button" className={`mode-pill-btn ${isRiskyMode(modeValue) ? 'warn' : ''}`} onClick={() => menu.setOpen(true)}>
          <ShieldAlert size={11} />
          <span>{choiceLabel(currentMode, modeValue)}</span>
        </button>
      )}
      {open && (
        <PickerMenu menu={menu} note={t('This chat only')}>
          {picker && draft ? (
            <ModelPickerWindow
              picker={picker}
              draft={draft}
              saving={saving}
              error={error}
              onChoose={(next) => setDraft(next)}
              onLeave={() => close()}
              foot={(program, options, loading) => (
                <div className="mp-foot">
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    disabled={saving}
                    onClick={() => void move(agent.acp_agent || picker.chat || picker.current, {}, t('Back to default'))}
                  >
                    {t('Back to default')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={saving || loading || program.name !== draft.program}
                    onClick={() => {
                      const own = ownChoices(options, draft.own, program.defaults);
                      void move(draft.program, own, modelLabel(program, own, options));
                    }}
                  >
                    {saving ? t('Saving...') : t('Apply to chat')}
                  </button>
                </div>
              )}
            />
          ) : (
            <div className="mp-list">
              {error ? <div className="alert-box" role="alert">{error}</div> : <p className="field-hint" role="status">{t('Loading options...')}</p>}
            </div>
          )}
        </PickerMenu>
      )}
    </>
  );
};
