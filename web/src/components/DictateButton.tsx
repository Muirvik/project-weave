import React, { useEffect, useRef, useState } from 'react';
import { Mic } from 'lucide-react';
import { playSound } from '../lib/sounds';
import { t, useLang } from '../i18n';

/** The part of the browser's speech recognition used here. Types for it are not in every TypeScript. */
interface Recognition {
  lang: string;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  abort: () => void;
  stop: () => void;
}
type Speech = { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };

/** Turns speech into text with the browser's own recognition. Without that there is no button. */
export const DictateButton: React.FC<{ onText: (text: string) => void }> = ({ onText }) => {
  const lang = useLang();
  const [listening, setListening] = useState(false);
  const active = useRef<Recognition | null>(null);
  const Maker = (window as unknown as Speech).SpeechRecognition || (window as unknown as Speech).webkitSpeechRecognition;

  useEffect(() => () => active.current?.abort(), []);
  if (!Maker) return null;

  const toggle = () => {
    if (active.current) {
      active.current.stop();
      return;
    }
    const recognition = new Maker();
    recognition.lang = lang === 'nl' ? 'nl-NL' : 'en-US';
    recognition.interimResults = false;
    const done = () => {
      if (active.current) playSound('dictation', { off: true });
      active.current = null;
      setListening(false);
    };
    recognition.onresult = (event) => {
      const text = Array.from(event.results).map((result) => result[0]?.transcript || '').join(' ').trim();
      if (text) onText(text);
    };
    recognition.onend = done;
    recognition.onerror = done;
    active.current = recognition;
    setListening(true);
    try {
      recognition.start();
      playSound('dictation');
    } catch {
      done();
    }
  };

  return (
    <button
      type="button"
      className={`composer-mic ${listening ? 'listening' : ''}`}
      aria-pressed={listening}
      aria-label={listening ? t('Stop dictating') : t('Dictate')}
      title={listening ? t('Stop dictating') : t('Dictate. Your browser turns the speech into text.')}
      onClick={toggle}
    >
      <Mic size={18} />
    </button>
  );
};
