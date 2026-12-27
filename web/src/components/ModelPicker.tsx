import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, ShieldAlert, X } from 'lucide-react';
import { errorText } from '../lib/format';
import { msg, t } from '../i18n';
import { useWeave } from '../state/store';
import type { Agent, AgentOption, Conversation, PickerProgram, PickerResponse } from '../types/protocol';

export type OptionCategory = 'model' | 'thought_level' | 'mode';
export type OptionValues = Record<string, string | null | undefined>;
const EFFORT_LABEL = msg('Effort');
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

interface ModelChoiceControlsProps {
  program: PickerProgram;
  options?: AgentOption[];
  values: OptionValues;
  onChange: (id: string, value: string | null) => void;
  loading?: boolean;
  saving?: boolean;
  error?: string;
  onRetry?: () => void;
  allowFollowDefault?: boolean;
  showModelSelect?: boolean;
}

/** The three ACP categories stay visibly separate, especially mode. */
export const ModelChoiceControls: React.FC<ModelChoiceControlsProps> = ({
  program,
  options,
  values,
  onChange,
  loading = false,
  saving = false,
  error = '',
  onRetry,
  allowFollowDefault = false,
  showModelSelect = true,
}) => {
  const model = optionByCategory(options, 'model');
  const effort = optionByCategory(options, 'thought_level');
  const mode = optionByCategory(options, 'mode');
  const inherited = program.defaults || {};
  const shown = (option: AgentOption) => (allowFollowDefault ? values[option.id] || '' : optionValue(option, values, inherited));
  const defaultName = (option: AgentOption) => choiceLabel(option, optionValue(option, {}, inherited));

  const segmented = (option: AgentOption, label: string, isMode: boolean) => (
    <div className="opt-block">
      <div className="opt-head"><span>{label}</span></div>
      <div className="effort-track" role="group" aria-label={label}>
        {allowFollowDefault && (
          <button
            type="button"
            className={`effort-seg ${!shown(option) ? 'active' : ''}`}
            aria-pressed={!shown(option)}
            disabled={saving}
            onClick={() => onChange(option.id, null)}
          >
            {t('Follow default')}{defaultName(option) ? ` (${defaultName(option)})` : ''}
          </button>
        )}
        {option.options?.map((choice) => (
          <button
            type="button"
            key={choice.value}
            className={`effort-seg ${shown(option) === choice.value ? 'active' : ''} ${isMode && isRiskyMode(choice.value) ? 'is-warn' : ''}`}
            aria-pressed={shown(option) === choice.value}
            disabled={saving}
            title={choice.description}
            onClick={() => onChange(option.id, choice.value)}
          >
            {isMode ? choice.name : choiceLabel(option, choice.value)}
          </button>
        ))}
      </div>
      {isMode ? (
        <span className="mode-warn-note"><ShieldAlert size={13} />{t('Affects permissions and what the agent may change itself.')}</span>
      ) : (
        <span className="field-hint">{t('Higher takes longer and uses more usage.')}</span>
      )}
    </div>
  );

  const modelValue = model ? shown(model) : '';
  return (
    <div className="model-choice-controls">
      {showModelSelect && model && (
        <div className="field">
          <label className="field-label" htmlFor={`model-${program.name}`}>{t('Model')}</label>
          <select
            id={`model-${program.name}`}
            className="select"
            value={modelValue}
            disabled={saving}
            onChange={(event) => onChange(model.id, event.target.value || null)}
          >
            {(allowFollowDefault || !modelValue) && (
              <option value="">{t('Follow brain default ({label})', { label: defaultName(model) || program.title || program.name })}</option>
            )}
            {modelValue && !model.options?.some((choice) => choice.value === modelValue) && <option value={modelValue}>{modelValue}</option>}
            {model.options?.map((choice) => <option key={choice.value} value={choice.value}>{choice.name}</option>)}
          </select>
        </div>
      )}
      {loading ? (
        <div aria-busy="true">
          <div className="opt-skeleton-row">
            <span className="opt-skeleton-pill" />
            <span className="opt-skeleton-pill" />
            <span className="opt-skeleton-pill" />
          </div>
          <span className="field-hint">{t('Loading options...')}</span>
        </div>
      ) : error ? (
        <div className="alert-box" role="alert">
          <span>{t('Could not load model options.')} {error}</span>
          {onRetry && <button type="button" className="btn btn-sm" onClick={onRetry}>{t('Try again')}</button>}
        </div>
      ) : !options?.length ? (
        <span className="field-hint">{t('This brain has not told Weave its choices yet. They appear once it is signed in and has answered.')}</span>
      ) : (
        <>
          {effort?.options?.length
            ? segmented(effort, t(EFFORT_LABEL), false)
            : <span className="field-hint">{t('This model has no configurable effort.')}</span>}
          {mode?.options?.length ? <div className="opt-block-sep">{segmented(mode, t(MODE_LABEL), true)}</div> : null}
        </>
      )}
    </div>
  );
};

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

interface Draft {
  program: string;
  own: Record<string, string>;
}

function ownConfig(program: PickerProgram): Record<string, string> {
  return Object.fromEntries(Object.entries(program.config || {}).filter((entry): entry is [string, string] => Boolean(entry[1])));
}

const byName = (picker: PickerResponse | null, name: string) => picker?.programs.find((program) => program.name === name);

/** The model, effort and work mode of one direct chat, as a button in the message bar. */
export const ChatModelPicker: React.FC<{ agent: Agent; conversation: Conversation }> = ({ agent, conversation }) => {
  const { cmd, pushToast, defaults } = useWeave();
  const [open, setOpen] = useState(false);
  const [picker, setPicker] = useState<PickerResponse | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [showAll, setShowAll] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(0);
  const [place, setPlace] = useState<React.CSSProperties>({});
  const request = useRef(0);
  const chipRef = useRef<HTMLButtonElement | null>(null);
  const popRef = useRef<HTMLDivElement | null>(null);
  // The chip follows every change of the chat, its agent and the defaults.
  const inherits = useMemo(
    () => JSON.stringify([conversation.program, conversation.config, agent.acp_agent, agent.config, defaults.config]),
    [conversation.program, conversation.config, agent.acp_agent, agent.config, defaults.config]
  );

  useEffect(() => {
    const mine = ++request.current;
    setLoading(true);
    setError('');
    cmd<PickerResponse>('acp.picker', { agent: agent.id, conversation: conversation.id, editor: false, current_only: !open })
      .then((response) => {
        if (mine !== request.current || !Array.isArray(response?.programs)) return;
        setPicker(response);
        const current = byName(response, response.current) || response.programs[0];
        if (open && current) setDraft((old) => old || { program: current.name, own: ownConfig(current) });
      })
      .catch((err) => {
        if (mine === request.current && open) setError(errorText(err));
      })
      .finally(() => {
        if (mine === request.current) setLoading(false);
      });
    return () => {
      request.current += 1;
    };
  }, [cmd, agent.id, conversation.id, open, inherits, saved]);

  const close = useCallback((focusChip = false) => {
    setOpen(false);
    setDraft(null);
    setSearch('');
    setShowAll({});
    setError('');
    if (focusChip) chipRef.current?.focus();
  }, []);

  // The menu lives outside the chat column, which would cut it off, and sits right above the message bar.
  useLayoutEffect(() => {
    if (!open) return;
    const measure = () => {
      const box = (chipRef.current?.closest('.composer-box') || chipRef.current)?.getBoundingClientRect();
      if (!box) return;
      setPlace({ '--mp-left': `${Math.round(box.left)}px`, '--mp-bottom': `${Math.round(window.innerHeight - box.top + 8)}px` } as React.CSSProperties);
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    popRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close(true);
    };
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (!target?.closest('#modelPickerPopover, .model-chip-btn, .mode-pill-btn')) close();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [open, close]);

  const selected = draft ? byName(picker, draft.program) : undefined;
  const selectedModel = optionByCategory(selected?.options, 'model')?.id || 'model';
  const wantedModel = draft?.own[selectedModel] || selected?.defaults?.[selectedModel] || '';
  // The server already sent the choices that belong to the model a brain is on.
  const ready = Boolean(selected?.options?.length) && (!wantedModel || optionByCategory(selected?.options, 'model')?.value === wantedModel);
  const preview = useModelPreview(selected?.name || '', wantedModel, selected?.options, open && Boolean(selected) && picker?.preview !== false && !ready);
  const options = preview.options.length ? preview.options : selected?.options || [];

  const change = (id: string, value: string | null) => {
    if (!draft) return;
    const own = { ...draft.own };
    if (value) own[id] = value;
    else delete own[id];
    setDraft({ ...draft, own });
  };

  const chooseProgram = (program: PickerProgram, modelKey: string, model?: string) => {
    const same = draft?.program === program.name;
    const own: Record<string, string> = same && draft ? { ...draft.own } : ownConfig(program);
    if (model) own[modelKey] = model;
    setDraft({ program: program.name, own });
  };

  const move = async (program: string, config: Record<string, string>, said: string) => {
    setSaving(true);
    setError('');
    try {
      await cmd('conversation.move', { conversation: conversation.id, program, config });
      pushToast(t('Saved'), said, 'ok');
      setSaved((count) => count + 1);
      close();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  };

  const apply = () => {
    if (!draft || !selected || saving) return;
    const own = ownChoices(options, draft.own, selected.defaults);
    void move(draft.program, own, modelLabel(selected, own, options));
  };
  const reset = () => {
    if (!picker || saving) return;
    void move(agent.acp_agent || picker.chat || picker.current, {}, t('Back to default'));
  };

  const current = picker ? byName(picker, picker.current) || picker.programs[0] : undefined;
  const currentOwn = current ? ownConfig(current) : {};
  const currentLabel = modelLabel(current, currentOwn) || agent.acp_agent || t('Model');
  const currentMode = optionByCategory(current?.options, 'mode');
  const modeValue = optionValue(currentMode, currentOwn, current?.defaults);
  const customized = Object.keys(currentOwn).length > 0;
  const query = search.trim().toLowerCase();

  return (
    <>
      <button
        type="button"
        ref={chipRef}
        className="model-chip-btn"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${t('Model and effort')}: ${currentLabel}`}
        title={customized ? `${currentLabel}. ${t('Customized for this chat only')}` : currentLabel}
        onClick={() => (open ? close() : setOpen(true))}
      >
        {customized && <span className="model-override-dot" aria-hidden="true" />}
        <span className="model-chip-text">{currentLabel}</span>
        <ChevronDown size={12} />
      </button>
      {modeValue && (isRiskyMode(modeValue) || currentOwn[currentMode?.id || 'mode']) && (
        <button type="button" className={`mode-pill-btn ${isRiskyMode(modeValue) ? 'warn' : ''}`} onClick={() => setOpen(true)}>
          <ShieldAlert size={11} />
          <span>{choiceLabel(currentMode, modeValue)}</span>
        </button>
      )}
      {open && createPortal(
        <div id="modelPickerPopover" ref={popRef} style={place} tabIndex={-1} className="model-popover open" role="dialog" aria-label={t('Model and effort')}>
          <div className="mp-head">
            <div className="mp-head-left">
              <span className="mp-head-title">{t('Model and effort')}</span>
              <span className="badge">{t('This chat only')}</span>
            </div>
            <button type="button" className="btn-icon" onClick={() => close(true)} aria-label={t('Close dialog')}>
              <X size={14} />
            </button>
          </div>
          <div className="mp-search-wrap">
            <input
              type="search"
              className="input"
              aria-label={t('Search model or brain...')}
              placeholder={t('Search model or brain...')}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={(event) => {
                // Enter here must never send the message this popover floats above.
                if (event.key === 'Enter') event.preventDefault();
              }}
            />
          </div>
          <div className="mp-list">
            {(picker?.programs || []).map((program) => {
              const isSelected = draft?.program === program.name;
              const model = optionByCategory(isSelected ? options : program.options, 'model');
              const chosen = isSelected && draft ? optionValue(model, draft.own, program.defaults) : '';
              const title = program.title || program.name;
              const found = !query || `${title} ${program.name}`.toLowerCase().includes(query);
              const rows = (model?.options || []).filter((choice) => found || `${choice.name} ${choice.value}`.toLowerCase().includes(query));
              if (query && !found && !rows.length) return null;
              const all = showAll[program.name] || Boolean(query);
              const visible = all ? rows : rows.filter((choice, index) => index < 2 || choice.value === chosen);
              return (
                <div key={program.name}>
                  <div className="mp-brain-head">
                    <span>{title}</span>
                    {!query && rows.length > 2 && (
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowAll((old) => ({ ...old, [program.name]: !old[program.name] }))}>
                        {all ? t('Less') : t('All models')}
                      </button>
                    )}
                  </div>
                  {visible.map((choice) => (
                    <button
                      type="button"
                      key={choice.value}
                      className={`mp-model-row ${chosen === choice.value ? 'selected' : ''}`}
                      aria-pressed={chosen === choice.value}
                      onClick={() => chooseProgram(program, model?.id || 'model', choice.value)}
                    >
                      <span className="mp-model-meta">
                        <span className="mp-model-name">{choice.name}</span>
                        {choice.description && <span className="mp-model-desc">{choice.description}</span>}
                      </span>
                      {chosen === choice.value && <Check size={14} />}
                    </button>
                  ))}
                  {!rows.length && (
                    <button
                      type="button"
                      className={`mp-model-row ${isSelected ? 'selected' : ''}`}
                      aria-pressed={isSelected}
                      onClick={() => chooseProgram(program, 'model')}
                    >
                      <span className="mp-model-meta">
                        <span className="mp-model-name">{t('Use {brain}', { brain: title })}</span>
                        {!isSelected && <span className="mp-model-desc">{t('Shows its models once you pick it')}</span>}
                      </span>
                      {isSelected && <Check size={14} />}
                    </button>
                  )}
                </div>
              );
            })}
            {loading && !picker && <div className="field-hint">{t('Loading options...')}</div>}
          </div>
          {error && <div className="alert-box mp-error" role="alert">{error}</div>}
          {selected && draft && (
            <div className="mp-controls">
              <ModelChoiceControls
                program={selected}
                options={options}
                values={draft.own}
                onChange={change}
                loading={preview.loading}
                saving={saving}
                error={preview.error}
                onRetry={() => void preview.reload()}
                showModelSelect={false}
              />
            </div>
          )}
          <div className="mp-foot">
            <button type="button" className="btn btn-ghost btn-sm" disabled={saving || !picker} onClick={reset}>
              {t('Back to default')}
            </button>
            <button type="button" className="btn btn-primary btn-sm" disabled={saving || preview.loading || !selected} onClick={apply}>
              {saving ? t('Saving...') : t('Apply to chat')}
            </button>
          </div>
        </div>,
        document.body
      )}
    </>
  );
};
