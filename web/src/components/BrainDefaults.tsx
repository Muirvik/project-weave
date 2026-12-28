import React from 'react';
import { t } from '../i18n';
import { brainSignedOut } from '../lib/pool';
import { useWeave } from '../state/store';
import type { AcpProgram } from '../types/protocol';
import { ModelPickerLauncher, SignInFirst, choiceLabel, type Draft } from './ModelPicker';
import { ProgramIcon } from './ProgramIcon';

const BrainDefaultRow: React.FC<{ program: AcpProgram }> = ({ program }) => {
  const { defaults, cmd, refreshDefaults, setSection } = useWeave();
  const title = program.title || program.name;
  const saved = defaults.config?.[program.name] || {};
  const set = Object.values(saved).filter((value): value is string => Boolean(value) && value !== 'default');

  const put = async (next: Draft) => {
    const change: Record<string, string | null> = {};
    for (const key of new Set([...Object.keys(saved), ...Object.keys(next.own)])) {
      if ((saved[key] || '') !== (next.own[key] || '')) change[key] = next.own[key] || null;
    }
    if (!Object.keys(change).length) return;
    await cmd('defaults.put', { config: { [program.name]: change } });
    await refreshDefaults();
  };

  return (
    <div className="set-row" data-brain-default={program.name}>
      {brainSignedOut(program) ? (
        <SignInFirst title={title} onSignIn={() => setSection('brains')} />
      ) : (
        <>
          <span className="set-icon" aria-hidden="true"><ProgramIcon program={program.name} size={18} /></span>
          <span className="set-text">{title}</span>
          <span className="set-control">
            <ModelPickerLauncher
              only
              program={program.name}
              values={saved}
              name={title}
              label={set.length ? set.map((value) => choiceLabel(undefined, value)).join(' · ') : t('Its own default')}
              onCommit={put}
            />
          </span>
        </>
      )}
    </div>
  );
};

/** The model and thinking level each brain starts with, for every agent that has not chosen another. */
export const BrainDefaults: React.FC = () => {
  const { programs } = useWeave();
  if (!programs.length) return null;
  return (
    <section className="panel-card">
      <div>
        <h2 className="panel-title">{t('Defaults per brain')}</h2>
        <p className="field-hint">{t('Every agent and chat follows these, unless you pick something else there.')}</p>
      </div>
      <div className="set-list">
        {[...programs].sort((a, b) => Number(brainSignedOut(a)) - Number(brainSignedOut(b))).map((program) => <BrainDefaultRow key={program.name} program={program} />)}
      </div>
    </section>
  );
};
