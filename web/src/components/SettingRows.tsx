import React, { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { errorText } from '../lib/format';
import { useWeave } from '../state/store';
import { t } from '../i18n';

export interface Choice {
  value: string;
  label: string;
}

/** A small heading with one card of rows below it. */
export const SetGroup: React.FC<{ title?: string; id?: string; children: React.ReactNode }> = ({ title, id, children }) => (
  <section className="set-group" data-setting-group={id}>
    {title && <h3>{title}</h3>}
    <div className="set-card">{children}</div>
  </section>
);

interface RowProps {
  icon?: React.ReactNode;
  label: string;
  about?: string;
}

const RowText: React.FC<RowProps & { htmlFor?: string }> = ({ icon, label, about, htmlFor }) => (
  <>
    {icon && <span className="set-icon" aria-hidden="true">{icon}</span>}
    <span className="set-text">
      {htmlFor ? <label htmlFor={htmlFor}>{label}</label> : <span>{label}</span>}
      {about && <small>{about}</small>}
    </span>
  </>
);

/** Label on the left, its value or control on the right. */
export const SetRow: React.FC<RowProps & { htmlFor?: string; error?: string; children?: React.ReactNode }> = ({ error, children, ...row }) => (
  <div className="set-row">
    <RowText {...row} />
    <span className="set-control">{children}</span>
    {error && <div className="alert-box set-error" role="alert">{error}</div>}
  </div>
);

/** A whole row that does something or goes somewhere. With `open` it unfolds in place. */
export const SetAction: React.FC<RowProps & { value?: React.ReactNode; danger?: boolean; open?: boolean; plain?: boolean; onClick: () => void }> = ({
  value,
  danger,
  open,
  plain,
  onClick,
  ...row
}) => (
  <button type="button" className={`set-row set-action ${danger ? 'danger' : ''}`} aria-expanded={open} onClick={onClick}>
    <RowText {...row} />
    <span className="set-control">
      {value !== undefined && <span className="set-value tabular">{value}</span>}
      {!plain && (open ? <ChevronDown size={15} aria-hidden="true" /> : <ChevronRight size={15} aria-hidden="true" />)}
    </span>
  </button>
);

/** Shows a choice right away, and puts it back when the server refuses it. */
function useSaved<T>(value: T, onSave: (value: T) => Promise<unknown>) {
  const [draft, setDraft] = useState(value);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => setDraft(value), [value]);
  const save = async (next: T) => {
    setDraft(next);
    setError('');
    setSaving(true);
    try {
      await onSave(next);
    } catch (err) {
      setDraft(value);
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  };
  return { draft, error, saving, save };
}

export const SetSelect: React.FC<RowProps & { value: string; choices: Choice[]; onSave: (value: string) => Promise<unknown> }> = ({ value, choices, onSave, ...row }) => {
  const id = useId();
  const { draft, error, saving, save } = useSaved(value, onSave);
  return (
    <SetRow {...row} htmlFor={id} error={error}>
      <select id={id} className="set-select" value={draft} disabled={saving} onChange={(event) => void save(event.target.value)}>
        {choices.map((choice) => <option key={choice.value} value={choice.value}>{choice.label}</option>)}
      </select>
    </SetRow>
  );
};

export const SetSwitch: React.FC<RowProps & { checked: boolean; onSave: (value: boolean) => Promise<unknown> }> = ({ checked, onSave, ...row }) => {
  const id = useId();
  const { draft, error, saving, save } = useSaved(checked, onSave);
  return (
    <SetRow {...row} htmlFor={id} error={error}>
      <input id={id} type="checkbox" role="switch" checked={draft} disabled={saving} onChange={(event) => void save(event.target.checked)} />
    </SetRow>
  );
};

interface TextProps {
  label: string;
  value: string;
  multiline?: boolean;
  required?: boolean;
  maxLength?: number;
  placeholder?: string;
  onSave: (value: string) => Promise<unknown>;
}

/** Saved when it loses focus, or when the window closes while it still has it. A refused text stays, to correct it. */
export const SetText: React.FC<TextProps> = ({ label, value, multiline, required, maxLength, placeholder, onSave }) => {
  const id = useId();
  const { pushToast } = useWeave();
  const [draft, setDraft] = useState(value);
  const [error, setError] = useState('');
  const now = useRef({ draft, value, onSave, sent: value, gone: false });
  now.current = { ...now.current, draft, value, onSave };
  useEffect(() => {
    setDraft(value);
    now.current.sent = value;
  }, [value]);

  const save = useRef(async () => {
    const state = now.current;
    const next = multiline ? state.draft : state.draft.trim();
    if (next === state.value || next === state.sent) return;
    if (required && !next) {
      setDraft(state.value);
      return;
    }
    state.sent = next;
    setError('');
    try {
      await state.onSave(next);
    } catch (err) {
      now.current.sent = now.current.value;
      if (now.current.gone) pushToast(t('Could not save the setting'), errorText(err), 'bad');
      else setError(errorText(err));
    }
  }).current;
  useEffect(() => {
    now.current.gone = false;
    return () => {
      void save();
      now.current.gone = true;
    };
  }, [save]);

  const shared = {
    id,
    value: draft,
    placeholder,
    maxLength,
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setDraft(event.target.value),
    onBlur: () => void save(),
  };
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>{label}</label>
      {multiline ? (
        <textarea {...shared} className="textarea" />
      ) : (
        <input
          {...shared}
          className="input"
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            void save();
          }}
        />
      )}
      {error && <div className="alert-box" role="alert">{error}</div>}
    </div>
  );
};
