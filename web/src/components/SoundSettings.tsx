import React from 'react';
import { Play } from 'lucide-react';
import { soundPrefs, type SoundCue, type SoundPrefs } from '../lib/prefs';
import { previewSound } from '../lib/sounds';
import { useWeave } from '../state/store';
import { SetGroup, SetRow, SetSelect, SetSwitch } from './SettingRows';
import { msg, t } from '../i18n';

const CUES: { id: SoundCue; label: string; about?: string }[] = [
  { id: 'reply', label: msg('Reply finished') },
  { id: 'waiting', label: msg('An agent waits for you'), about: msg('For a question or an approval') },
  { id: 'other', label: msg('Message in a group') },
  { id: 'routine', label: msg('Routine finished') },
  { id: 'failed', label: msg('Something failed') },
  { id: 'sent', label: msg('Message sent') },
  { id: 'dictation', label: msg('Dictation on and off') },
];

export const SoundSettings: React.FC = () => {
  const { pushToast } = useWeave();
  const prefs = soundPrefs.use();
  const keep = async (patch: Partial<SoundPrefs>) => soundPrefs.set(patch);
  const off = prefs.mode === 'off';
  const listen = (cue: SoundCue) =>
    previewSound(cue).catch(() => pushToast(t('The sound could not be played'), t('Check if this browser may play sound.'), 'bad'));

  return (
    <>
      <SetGroup title={t('In this browser')}>
        <SetSelect
          label={t('Sounds')}
          value={prefs.mode}
          choices={[{ value: 'loom', label: 'Loom' }, { value: 'system', label: t('Simple tones') }, { value: 'off', label: t('Off') }]}
          onSave={(v) => keep({ mode: v as SoundPrefs['mode'] })}
        />
        <SetRow label={t('Volume')} htmlFor="sound-volume">
          <input
            id="sound-volume"
            type="range"
            min={0}
            max={100}
            step={5}
            disabled={off}
            value={Math.round(prefs.volume * 100)}
            onChange={(e) => soundPrefs.set({ volume: Number(e.target.value) / 100 })}
          />
          <span className="set-value tabular sound-level">{Math.round(prefs.volume * 100)}%</span>
        </SetRow>
        <SetSwitch label={t('Views can play sound')} about={t('Charts and small apps an agent draws in a chat')} checked={prefs.views} onSave={(views) => keep({ views })} />
      </SetGroup>
      {!off && (
        <SetGroup title={t('When')}>
          {CUES.map((cue) => (
            <SetRow key={cue.id} label={t(cue.label)} about={cue.about && t(cue.about)} htmlFor={`cue-${cue.id}`}>
              <button type="button" className="btn-icon" aria-label={t('Play {name}', { name: t(cue.label) })} onClick={() => void listen(cue.id)}>
                <Play size={14} />
              </button>
              <input id={`cue-${cue.id}`} type="checkbox" role="switch" checked={prefs.cues[cue.id]} onChange={(e) => soundPrefs.set({ cues: { ...prefs.cues, [cue.id]: e.target.checked } })} />
            </SetRow>
          ))}
        </SetGroup>
      )}
      {!off && (
        <SetGroup title={t('Quiet')}>
          <SetSwitch label={t('Silent while the chat is in front')} checked={prefs.in_front} onSave={(in_front) => keep({ in_front })} />
          <SetSwitch label={t('Quiet hours')} about={t('Sending and dictating still make their own sound')} checked={prefs.quiet.on} onSave={(on) => keep({ quiet: { ...prefs.quiet, on } })} />
          {prefs.quiet.on &&
            (['from', 'to'] as const).map((side) => (
              <SetRow key={side} label={side === 'from' ? t('From') : t('To')} htmlFor={`quiet-${side}`}>
                <input
                  id={`quiet-${side}`}
                  type="time"
                  className="set-select"
                  value={prefs.quiet[side]}
                  onChange={(e) => e.target.value && soundPrefs.set({ quiet: { ...prefs.quiet, [side]: e.target.value } })}
                />
              </SetRow>
            ))}
        </SetGroup>
      )}
    </>
  );
};
