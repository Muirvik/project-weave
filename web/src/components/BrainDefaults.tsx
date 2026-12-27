import React, { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { errorText } from '../lib/format';
import { t } from '../i18n';
import { useWeave } from '../state/store';
import type { AcpProgram } from '../types/protocol';
import { loginBadge } from './BrainLogin';
import { choiceLabel, ModelChoiceControls, optionByCategory, useModelPreview } from './ModelPicker';

type Values = Record<string, string | null>;

/** Mounted for one brain at a time: the server prepares only one preview per device. */
const BrainDefaultEditor: React.FC<{
  program: AcpProgram;
  values: Values;
  saving: boolean;
  onChange: (id: string, value: string | null) => void;
}> = ({ program, values, saving, onChange }) => {
  const [modelId, setModelId] = useState('model');
  const preview = useModelPreview(program.name, String(values[modelId] || ''), undefined);
  const foundId = optionByCategory(preview.options, 'model')?.id;
  if (foundId && foundId !== modelId) setModelId(foundId);
  return (
    <ModelChoiceControls
      program={{ name: program.name, title: program.title, options: preview.options }}
      options={preview.options}
      values={values}
      onChange={onChange}
      loading={preview.loading}
      saving={saving}
      error={preview.error}
      onRetry={() => void preview.reload()}
      allowFollowDefault
    />
  );
};

const BrainDefaultCard: React.FC<{ program: AcpProgram; open: boolean; onToggle: () => void }> = ({ program, open, onToggle }) => {
  const { defaults, cmd, pushToast, refreshDefaults } = useWeave();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const saved: Values = defaults.config?.[program.name] || {};
  const title = program.title || program.name;
  const set = Object.values(saved).filter((value): value is string => Boolean(value));
  const badge = loginBadge(program.login);

  const put = async (change: Values | null) => {
    setSaving(true);
    setError('');
    try {
      await cmd('defaults.put', { config: { [program.name]: change } });
      await refreshDefaults();
      pushToast(t('Saved'), title, 'ok');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="brain-default-card" data-brain-default={program.name}>
      <div className="brain-default-head">
        <div>
          <strong>{title}</strong>
          <div className="field-hint">
            {set.length ? set.filter((value) => value !== 'default' || set.length === 1).map((value) => choiceLabel(undefined, value)).join(' · ') : t('Uses what the brain itself starts with')}
          </div>
        </div>
        <span className={`badge ${badge.badge}`}>{badge.label}</span>
      </div>
      <div className="brain-default-actions">
        <button type="button" className="btn btn-sm" aria-expanded={open} aria-label={`${open ? t('Close') : t('Change')}: ${title}`} onClick={onToggle}>
          {open ? t('Close') : t('Change')}
        </button>
        {set.length > 0 && (
          <button type="button" className="btn btn-ghost btn-sm" disabled={saving} onClick={() => void put(null)}>
            <RotateCcw size={13} /><span>{t('Reset')}</span>
          </button>
        )}
      </div>
      {error && <div className="alert-box" role="alert">{t('Could not save: {error}', { error })}</div>}
      {open && <BrainDefaultEditor program={program} values={saved} saving={saving} onChange={(id, value) => void put({ [id]: value })} />}
    </div>
  );
};

export const BrainDefaults: React.FC = () => {
  const { programs } = useWeave();
  const [openName, setOpenName] = useState('');
  if (!programs.length) return null;
  return (
    <section className="panel-card brain-defaults-panel">
      <div>
        <h2 className="panel-title">{t('Defaults per brain')}</h2>
        <p className="field-hint">{t('Every agent and chat follows these defaults unless you pick another model or effort.')}</p>
      </div>
      <div className="grid-2 brain-defaults-grid">
        {programs.map((program) => (
          <BrainDefaultCard
            key={program.name}
            program={program}
            open={openName === program.name}
            onToggle={() => setOpenName((name) => (name === program.name ? '' : program.name))}
          />
        ))}
      </div>
    </section>
  );
};
