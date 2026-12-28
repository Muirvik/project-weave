import React, { useEffect, useRef, useState } from 'react';
import { Gauge, Languages, Square, Volume2 } from 'lucide-react';
import type { Agent, AgentVoice } from '../types/protocol';
import { t } from '../i18n';
import { browserUtterance, hasBrowserSpeechSynthesis, loadBrowserVoicePrefs, chooseSpeech, spokenPieces, speakableText } from '../lib/voice';
import { SetGroup, SetRow, SetSelect } from './SettingRows';
import { useWeave } from '../state/store';

let cancelCurrent: (() => void) | undefined;

export function ReadReply({ agent, text, sample = false }: { agent: Agent; text: string; sample?: boolean }) {
  const { pushToast } = useWeave();
  const [playing, setPlaying] = useState(false);
  const active = useRef(false);
  function stop() {
    if (!active.current) return;
    active.current = false;
    cancelCurrent = undefined;
    window.speechSynthesis.cancel();
    setPlaying(false);
  }
  useEffect(() => () => stop(), []);
  const words = speakableText(text);
  if (!hasBrowserSpeechSynthesis() || !words) return null;
  const label = playing ? t('Stop reading') : sample ? t('Listen') : t('Read aloud');
  function play() {
    if (active.current) return stop();
    cancelCurrent?.();
    cancelCurrent = stop;
    active.current = true;
    setPlaying(true);
    const pieces = spokenPieces(words);
    pieces.forEach((piece, index) => {
      const utter = browserUtterance(piece, agent.browser_voice, message => {
        if (!index) pushToast(t('Voice'), message, 'info');
      });
      utter.onend = () => { if (index === pieces.length - 1) stop(); };
      utter.onerror = () => {
        if (active.current) pushToast(t('Voice'), t('Speech playback failed.'), 'bad');
        stop();
      };
      window.speechSynthesis.speak(utter);
    });
  }
  return <button type="button" className={sample ? 'btn' : 'btn-icon'} title={label} aria-label={label} onClick={play}>
    {playing ? <Square size={14} /> : <Volume2 size={15} />}{sample && label}
  </button>;
}

export function AgentSpeech({ agent }: { agent: Agent }) {
  const { cmd } = useWeave();
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  useEffect(() => {
    if (!hasBrowserSpeechSynthesis()) return;
    const update = () => setVoices(window.speechSynthesis.getVoices());
    update();
    window.speechSynthesis.addEventListener?.('voiceschanged', update);
    return () => window.speechSynthesis.removeEventListener?.('voiceschanged', update);
  }, []);
  const current = agent.browser_voice || { name: '', lang: '', rate: 0 };
  const save = (patch: Partial<AgentVoice>) => {
    const next = { ...current, ...patch };
    return cmd('agent.update', { agent: agent.id, browser_voice: next.name || next.lang || next.rate ? next : null });
  };
  const langs = [...new Set([current.lang, 'nl-NL', 'nl-BE', 'en-GB', 'en-US', ...voices.map(v => v.lang)].filter(Boolean))].sort();
  const choices = voices.filter(v => !current.lang || v.lang === current.lang);
  const missing = chooseSpeech(voices, loadBrowserVoicePrefs(), agent.browser_voice).missing;
  const inherit = { value: '', label: t('Same as all agents') };
  return <SetGroup title={t('Voice')} id="voice">
    <SetSelect icon={<Languages size={17} />} label={t('Language')} value={current.lang}
      choices={[inherit, ...langs.map(value => ({ value, label: value }))]}
      onSave={lang => save({ lang, name: '' })} />
    <SetSelect icon={<Volume2 size={17} />} label={t('Voice')} value={current.name}
      about={missing ? t('This device will try another voice in the same language.') : t('Browser voices vary by device.')}
      choices={[{ ...inherit, label: current.lang ? t('Automatic') : inherit.label },
        ...(current.name && !choices.some(v => v.name === current.name) ? [{ value: current.name, label: current.name }] : []),
        ...choices.map(v => ({ value: v.name, label: v.name + ' (' + v.lang + ')' }))]}
      onSave={name => save({ name, lang: choices.find(v => v.name === name)?.lang || current.lang })} />
    <SetSelect icon={<Gauge size={17} />} label={t('Speed')} value={String(current.rate || '')}
      choices={[inherit, ...[8, 9, 10, 11, 12].map(rate => ({ value: String(rate), label: String(rate / 10) + '×' }))]}
      onSave={rate => save({ rate: Number(rate) })} />
    {hasBrowserSpeechSynthesis()
      ? <SetRow label={t('Voice sample')}><ReadReply agent={agent} text={t('Hello, I am {name}. This is how I sound.', { name: agent.name })} sample /></SetRow>
      : <SetRow label={t('This browser cannot read aloud.')} />}
  </SetGroup>;
}
