import React, { useState } from 'react';
import { Pencil, Shuffle } from 'lucide-react';
import { t } from '../i18n';
import { AgentAvatar, LOOP_NAMES } from './AgentAvatar';
import { THREAD_COLORS } from '../lib/format';
import { ColorSwatches } from './ui';

interface AgentLookProps {
  agent: { id: string; name: string; color?: string; shape?: string; drawing?: number[][]; picture?: string };
  onSurprise: (shape: string, color: string) => void;
  onShape: (shape: string) => void;
  onColor: (color: string) => void;
  /** Colours always in sight, the characters behind the face. */
  colors?: boolean;
}

/** The face of an agent. A press on it shows the characters and colours to choose from. */
export const AgentLook: React.FC<AgentLookProps> = ({ agent, onSurprise, onShape, onColor, colors = false }) => {
  const [open, setOpen] = useState(false);
  const [had] = useState(agent.shape);
  const shape = agent.shape || '';
  const other = [
    { id: '', label: t('Automatic'), on: true },
    { id: 'picture', label: t('Picture'), on: had === 'picture' || Boolean(agent.picture) },
    { id: 'drawn', label: t('Drawn'), on: had === 'drawn' || Boolean(agent.drawing?.length) },
  ].filter((entry) => entry.on);
  return (
    <div className="look">
      <button type="button" className="look-face" aria-expanded={open} aria-label={t('Change how {name} looks', { name: agent.name || t('Agent') })} onClick={() => setOpen((on) => !on)}>
        <AgentAvatar agent={agent} size={96} />
        <span className="look-pencil" aria-hidden="true"><Pencil size={13} /></span>
      </button>
      {open && <button type="button" className="btn btn-ghost" onClick={() => {
        const choices = LOOP_NAMES.filter(name => name !== shape);
        const colors = THREAD_COLORS.filter(name => name !== agent.color);
        onSurprise(choices[Math.floor(Math.random()*choices.length)], colors[Math.floor(Math.random()*colors.length)]);
      }}><Shuffle size={16} />{t('Surprise me')}</button>}
      {open && (
        <div className="shape-grid" role="group" aria-label={t('Character')}>
          {LOOP_NAMES.map((name) => (
            <button type="button" key={name} title={name} aria-label={name} aria-pressed={shape === name} className={`shape-chip ${shape === name ? 'active' : ''}`} onClick={() => onShape(name)}>
              <AgentAvatar agent={{ ...agent, shape: name }} size={38} />
            </button>
          ))}
          {other.map((entry) => (
            <button type="button" key={entry.id} aria-pressed={shape === entry.id} className={`shape-chip is-text ${shape === entry.id ? 'active' : ''}`} onClick={() => onShape(entry.id)}>{entry.label}</button>
          ))}
        </div>
      )}
      {(open || colors) && <ColorSwatches avatar label={t('Color')} value={agent.color || ''} onChange={onColor} />}
    </div>
  );
};
