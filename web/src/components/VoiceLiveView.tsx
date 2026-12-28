import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MessageSquareText, Mic, MicOff, PhoneOff, Settings, VolumeX } from 'lucide-react';
import type { Agent, Conversation, Message } from '../types/protocol';
import { errorText } from '../lib/format';
import {
  encodeWav24kMono,
  extractCompleteSentences,
  getSpeechRecognitionCtor,
  hasBrowserSpeechSynthesis,
  hasSeenChromeVoiceNotice,
  isChromeBrowser,
  loadBrowserVoicePrefs,
  markChromeVoiceNoticeSeen,
  serverVoiceHear,
  serverVoiceSay,
  speakableText,
  spokenPieces,
  subscribeVoiceSay,
  type SpeechRecLike,
} from '../lib/voice';
import { useWeave } from '../state/store';
import { AgentAvatar } from './AgentAvatar';
import { t } from '../i18n';

interface VoiceLiveViewProps {
  agent: Agent;
  conversation: Conversation;
  onEnd: () => void;
}

type VoiceStatus = 'listening' | 'thinking' | 'speaking' | 'muted' | 'error';

function formatElapsed(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/**
 * Full-stage Live Voice mode (docs/voice.md):
 * character, status, elapsed timer, live transcript words, Text, Mute, End.
 * Defaults to browser speech/recognition with zero key; uses server /api/voice/* when a cloud service is active.
 */
export const VoiceLiveView: React.FC<VoiceLiveViewProps> = ({ agent, conversation, onEnd }) => {
  const {
    session,
    demoMode,
    voiceSettings,
    messagesByConv,
    runs,
    sendMessage,
    openSettings,
  } = useWeave();

  const prefs = useMemo(() => loadBrowserVoicePrefs(), []);
  const keys = useMemo(() => new Set(voiceSettings?.keys || []), [voiceSettings?.keys]);
  const useServerHear = Boolean(
    prefs.dictationMode === 'server' &&
      voiceSettings?.dictation?.engine &&
      keys.has(voiceSettings.dictation.engine) &&
      session &&
      !demoMode
  );
  const useServerSay = Boolean(
    prefs.speechMode === 'server' &&
      voiceSettings?.speech?.engine &&
      keys.has(voiceSettings.speech.engine) &&
      session &&
      !demoMode
  );

  const [status, setStatus] = useState<VoiceStatus>('listening');
  const [muted, setMuted] = useState(false);
  const [showText, setShowText] = useState(prefs.captions);
  const [elapsed, setElapsed] = useState(0);
  const [heardWords, setHeardWords] = useState('');
  const [agentWords, setAgentWords] = useState('');
  const [error, setError] = useState('');
  const [capabilityNote, setCapabilityNote] = useState('');
  const [chromeNotice, setChromeNotice] = useState(false);

  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const speakingRef = useRef(false);
  const closedRef = useRef(false);
  const recRef = useRef<SpeechRecLike | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const procRef = useRef<ScriptProcessorNode | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string>('');
  const abortRef = useRef<AbortController | null>(null);
  const speakQueueRef = useRef<string[]>([]);
  const speakingActiveRef = useRef(false);
  // Each stop starts a new turn of playback, so a piece that was stopped can't touch what comes after it.
  const playTurnRef = useRef(0);
  const endPieceRef = useRef<(() => void) | null>(null);
  // The browser's recogniser won't work until the person acts (microphone blocked, or it keeps failing).
  const recBlockedRef = useRef(false);
  const recFailsRef = useRef(0);
  const restartTimerRef = useRef<number | null>(null);
  const pauseTimerRef = useRef<number | null>(null);
  const pendingHeardRef = useRef('');
  const spokenPrefixRef = useRef<{ msgId: string; len: number }>({ msgId: '', len: 0 });
  const initialMsgCountRef = useRef<number>((messagesByConv[conversation.id] || []).length);

  // Elapsed timer m:ss
  useEffect(() => {
    const id = window.setInterval(() => setElapsed((n) => n + 1), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Show one-time Chrome/Google disclosure when using browser speech recognition in Chrome.
  useEffect(() => {
    if (!useServerHear && isChromeBrowser() && !hasSeenChromeVoiceNotice()) {
      setChromeNotice(true);
      markChromeVoiceNoticeSeen();
    }
  }, [useServerHear]);

  // Stop all playback immediately (used on barge-in, Stop, chat switch, sign-out, or error).
  const stopPlayback = useCallback(() => {
    playTurnRef.current += 1;
    speakQueueRef.current = [];
    speakingActiveRef.current = false;
    speakingRef.current = false;
    abortRef.current?.abort();
    abortRef.current = null;
    if (audioElRef.current) {
      // Clearing the source fires an error event, which isn't a failure here.
      audioElRef.current.onended = null;
      audioElRef.current.onerror = null;
      audioElRef.current.pause();
      audioElRef.current.removeAttribute('src');
      audioElRef.current = null;
    }
    endPieceRef.current?.();
    endPieceRef.current = null;
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = '';
    }
    if (hasBrowserSpeechSynthesis()) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }, []);

  // The person cuts the reply off: the rest of that same reply stays unspoken too.
  const interrupt = useCallback(() => {
    spokenPrefixRef.current.len = Number.POSITIVE_INFINITY;
    stopPlayback();
  }, [stopPlayback]);

  // Full cleanup of mic, audio context, recognition and playback.
  const stopEverything = useCallback(() => {
    closedRef.current = true;
    if (pauseTimerRef.current !== null) {
      window.clearTimeout(pauseTimerRef.current);
      pauseTimerRef.current = null;
    }
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    pendingHeardRef.current = '';
    stopPlayback();
    try {
      recRef.current?.abort?.();
      recRef.current?.stop();
    } catch {
      // ignore
    }
    recRef.current = null;
    try {
      procRef.current?.disconnect();
    } catch {
      // ignore
    }
    procRef.current = null;
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) track.stop();
      streamRef.current = null;
    }
  }, [stopPlayback]);

  // End voice mode if user signs out.
  useEffect(() => {
    if (!session && !demoMode) {
      stopEverything();
      onEnd();
    }
  }, [session, demoMode, stopEverything, onEnd]);

  // Always clean up when conversation changes or component unmounts.
  useEffect(() => {
    closedRef.current = false;
    return () => {
      stopEverything();
    };
  }, [conversation.id, stopEverything]);

  const sendSpokenTurn = useCallback(
    async (raw: string) => {
      const clean = raw.trim();
      if (!clean || closedRef.current) return;
      setHeardWords(clean);
      setAgentWords('');
      setError('');
      setStatus('thinking');
      try {
        await sendMessage(conversation.id, clean, { live: true });
      } catch (err) {
        setError(errorText(err, t('Could not send your spoken message.')));
        setStatus('error');
      }
    },
    [conversation.id, sendMessage]
  );

  // Resume browser recognition after speech finishes (anti-echo loop safeguard).
  const resumeRecognitionRef = useRef<() => void>(() => {});

  const pumpSpeechQueue = useCallback(async () => {
    if (speakingActiveRef.current || closedRef.current) return;
    if (prefs.readAloud === 'never') {
      speakQueueRef.current = [];
      return;
    }
    const next = speakQueueRef.current.shift();
    if (!next) {
      speakingRef.current = false;
      if (closedRef.current) return;
      if (mutedRef.current) {
        setStatus('muted');
      } else {
        setStatus(recBlockedRef.current ? 'error' : 'listening');
        resumeRecognitionRef.current();
      }
      return;
    }
    const turn = playTurnRef.current;
    speakingActiveRef.current = true;
    speakingRef.current = true;
    setStatus('speaking');

    // Prevent browser recognition from hearing its own TTS output.
    if (!useServerHear && recRef.current) {
      const rec = recRef.current;
      recRef.current = null;
      try {
        rec.abort?.();
        rec.stop();
      } catch {
        // ignore
      }
    }

    try {
      if (useServerSay && session) {
        const ctrl = new AbortController();
        abortRef.current = ctrl;
        const blob = await serverVoiceSay(session.baseUrl, session.token, next, {
          voice: voiceSettings?.speech?.voice || undefined,
          speed: prefs.speed,
          signal: ctrl.signal,
        });
        if (closedRef.current || turn !== playTurnRef.current) return;
        const url = URL.createObjectURL(blob);
        audioUrlRef.current = url;
        await new Promise<void>((resolve, reject) => {
          const el = new Audio(url);
          audioElRef.current = el;
          endPieceRef.current = resolve;
          el.onended = () => resolve();
          el.onerror = () => reject(new Error(t('Audio playback failed.')));
          el.play().catch(reject);
        });
        if (turn !== playTurnRef.current) return;
        endPieceRef.current = null;
        URL.revokeObjectURL(url);
        audioUrlRef.current = '';
        audioElRef.current = null;
      } else {
        if (!hasBrowserSpeechSynthesis()) {
          setCapabilityNote(t('Your browser cannot speak replies aloud. Replies are shown as text, or add a speech service in Settings > Voice.'));
          speakingActiveRef.current = false;
          speakingRef.current = false;
          speakQueueRef.current = [];
          return;
        }
        await new Promise<void>((resolve) => {
          endPieceRef.current = resolve;
          const utter = new SpeechSynthesisUtterance(next);
          utter.lang = prefs.language === 'auto' ? 'nl-NL' : prefs.language;
          utter.rate = prefs.speed;
          const voices = window.speechSynthesis.getVoices() || [];
          const picked = voices.find((v) => v.name === prefs.browserVoice) || voices.find((v) => v.lang.toLowerCase().startsWith(utter.lang.slice(0, 2).toLowerCase()));
          if (picked) utter.voice = picked;
          utter.onend = () => resolve();
          utter.onerror = () => resolve();
          window.speechSynthesis.speak(utter);
        });
      }
    } catch (err) {
      if (!closedRef.current && turn === playTurnRef.current && (err as { name?: string })?.name !== 'AbortError') {
        setError(errorText(err, t('Speech playback failed.')));
      }
    } finally {
      if (!closedRef.current && turn === playTurnRef.current) {
        speakingActiveRef.current = false;
        void pumpSpeechQueue();
      }
    }
  }, [prefs.browserVoice, prefs.language, prefs.readAloud, prefs.speed, session, useServerHear, useServerSay, voiceSettings?.speech?.voice]);

  const enqueueSpeech = useCallback(
    (sentence: string) => {
      const clean = speakableText(sentence);
      if (!clean) return;
      speakQueueRef.current.push(clean);
      void pumpSpeechQueue();
    },
    [pumpSpeechQueue]
  );

  // Listen to server `say` frames (short live progress updates from agents).
  useEffect(() => {
    return subscribeVoiceSay((frame) => {
      if (frame.conversation && frame.conversation !== conversation.id) return;
      if (!frame.text) return;
      setAgentWords(frame.text);
      for (const s of spokenPieces(speakableText(frame.text))) enqueueSpeech(s);
    });
  }, [conversation.id, enqueueSpeech]);

  // Stream agent reply sentence-by-sentence as it arrives.
  const activeRun = useMemo(
    () => Object.values(runs).find((r) => r.conversation === conversation.id && !r.routine && !r.quiet) || null,
    [runs, conversation.id]
  );

  const messages: Message[] = messagesByConv[conversation.id] || [];
  const newestAgentMsg = useMemo(() => {
    if (messages.length <= initialMsgCountRef.current) return null;
    for (let i = messages.length - 1; i >= initialMsgCountRef.current; i--) {
      if (messages[i].role === 'agent') return messages[i];
    }
    return null;
  }, [messages]);

  useEffect(() => {
    if (!newestAgentMsg) return;
    const raw = newestAgentMsg.blocks
      .filter((b) => b.kind === 'text' && b.text)
      .map((b) => b.text || '')
      .join('\n');
    const clean = speakableText(raw);
    if (clean) setAgentWords(clean);

    if (spokenPrefixRef.current.msgId !== newestAgentMsg.id) {
      spokenPrefixRef.current = { msgId: newestAgentMsg.id, len: 0 };
    }
    if (spokenPrefixRef.current.len > clean.length) return;
    const unspoken = clean.slice(spokenPrefixRef.current.len);
    if (!unspoken) return;

    if (newestAgentMsg.status === 'streaming') {
      const { ready, rest } = extractCompleteSentences(unspoken);
      if (ready.length > 0) {
        spokenPrefixRef.current.len = clean.length - rest.length;
        for (const s of ready) enqueueSpeech(s);
      }
    } else if (newestAgentMsg.status === 'done' || !newestAgentMsg.status) {
      spokenPrefixRef.current.len = clean.length;
      const { ready, rest } = extractCompleteSentences(unspoken);
      for (const s of ready) enqueueSpeech(s);
      for (const s of spokenPieces(rest)) enqueueSpeech(s);
    }
  }, [newestAgentMsg, enqueueSpeech]);

  useEffect(() => {
    if (muted) return;
    if (activeRun && !speakingRef.current) {
      setStatus('thinking');
    } else if (!activeRun && !speakingRef.current) {
      setStatus((cur) => (cur === 'error' ? cur : 'listening'));
    }
  }, [activeRun, muted]);

  const sendTurnRef = useRef(sendSpokenTurn);
  sendTurnRef.current = sendSpokenTurn;
  const sessionRef = useRef(session);
  sessionRef.current = session;

  // Start microphone / speech recognition loop.
  useEffect(() => {
    if (muted) {
      if (!speakingRef.current) setStatus('muted');
      return;
    }

    if (useServerHear && sessionRef.current) {
      // Server-side cloud dictation: capture mic with echoCancellation, simple silence VAD, POST /api/voice/hear.
      if (!navigator.mediaDevices?.getUserMedia) {
        setError(t('Your browser does not allow microphone recording on this page.'));
        setStatus('error');
        return;
      }
      let cancelled = false;
      const chunks: Float32Array[] = [];
      let quietBefore: Float32Array | null = null;
      let speechStarted = false;
      let lastLoud = 0;

      navigator.mediaDevices
        .getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
        .then((stream) => {
          if (cancelled || closedRef.current) {
            stream.getTracks().forEach((tr) => tr.stop());
            return;
          }
          streamRef.current = stream;
          const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          const ctx = new AudioCtx();
          audioCtxRef.current = ctx;
          const src = ctx.createMediaStreamSource(stream);
          const proc = ctx.createScriptProcessor(4096, 1, 1);
          procRef.current = proc;
          proc.onaudioprocess = (ev) => {
            if (mutedRef.current || closedRef.current) return;
            const input = ev.inputBuffer.getChannelData(0);
            let sum = 0;
            for (let i = 0; i < input.length; i++) sum += input[i] * input[i];
            const rms = Math.sqrt(sum / input.length);
            const now = Date.now();
            if (rms > 0.025) {
              if (speakingRef.current && prefs.bargeIn) {
                interrupt();
                setStatus('listening');
              }
              if (!speakingRef.current) {
                // The moment before the voice got loud holds the start of the first word.
                if (!speechStarted && quietBefore) chunks.push(quietBefore);
                quietBefore = null;
                speechStarted = true;
                lastLoud = now;
                chunks.push(new Float32Array(input));
              }
            } else if (speechStarted) {
              chunks.push(new Float32Array(input));
            } else {
              quietBefore = new Float32Array(input);
            }
            if (!speechStarted) return;
            const total = chunks.reduce((acc, c) => acc + c.length, 0);
            // A pause ends the turn, and so does 90 seconds of sound: the server takes at most 120.
            if (now - lastLoud < prefs.pauseMs && total < ctx.sampleRate * 90) return;
            speechStarted = false;
            const merged = new Float32Array(total);
            let off = 0;
            for (const c of chunks) {
              merged.set(c, off);
              off += c.length;
            }
            chunks.length = 0;
            const who = sessionRef.current;
            if (!who) return;
            const language = prefs.language === 'auto' ? undefined : prefs.language.split('-')[0];
            setStatus('thinking');
            serverVoiceHear(who.baseUrl, who.token, encodeWav24kMono(merged, ctx.sampleRate), language)
              .then((text) => {
                if (text) void sendTurnRef.current(text);
                else if (!closedRef.current && !mutedRef.current) setStatus('listening');
              })
              .catch((err) => {
                if (!closedRef.current) {
                  setError(errorText(err, t('Could not transcribe your speech.')));
                  setStatus('error');
                }
              });
          };
          src.connect(proc);
          proc.connect(ctx.destination);
          setStatus('listening');
        })
        .catch((err) => {
          if (!cancelled) {
            setError(errorText(err, t('Microphone access was denied or unavailable.')));
            setStatus('error');
          }
        });

      return () => {
        cancelled = true;
        try {
          procRef.current?.disconnect();
        } catch {
          // ignore
        }
        procRef.current = null;
        if (audioCtxRef.current) {
          audioCtxRef.current.close().catch(() => undefined);
          audioCtxRef.current = null;
        }
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((tr) => tr.stop());
          streamRef.current = null;
        }
      };
    }

    // Browser default mode: Web Speech API recognition (no key needed).
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setCapabilityNote(
        t('This browser does not support built-in speech recognition. Use Chrome, Edge or Safari, or add a cloud dictation service in Settings > Voice.')
      );
      recBlockedRef.current = true;
      setStatus('error');
      return;
    }

    recBlockedRef.current = false;
    recFailsRef.current = 0;
    const startRec = () => {
      // One recogniser at a time: a second one makes the browser stop the first, over and over.
      if (closedRef.current || mutedRef.current || speakingRef.current || recBlockedRef.current || recRef.current) return;
      try {
        const rec = new Ctor();
        rec.lang = prefs.language === 'auto' ? 'nl-NL' : prefs.language;
        rec.continuous = true;
        rec.interimResults = true;
        rec.onresult = (ev) => {
          // Words that arrive while the reply plays are the reply itself.
          if (recRef.current !== rec || closedRef.current || mutedRef.current || speakingRef.current) return;
          recFailsRef.current = 0;
          let interim = '';
          let finalPart = '';
          for (let i = ev.resultIndex; i < ev.results.length; i++) {
            const chunk = ev.results[i][0]?.transcript || '';
            if (ev.results[i].isFinal) finalPart += chunk;
            else interim += chunk;
          }
          const combined = [pendingHeardRef.current, finalPart, interim].filter(Boolean).join(' ').trim();
          if (combined) setHeardWords(combined);
          if (finalPart.trim()) {
            pendingHeardRef.current = [pendingHeardRef.current, finalPart.trim()].filter(Boolean).join(' ');
          }
          if (pauseTimerRef.current !== null) window.clearTimeout(pauseTimerRef.current);
          pauseTimerRef.current = window.setTimeout(() => {
            pauseTimerRef.current = null;
            const toSend = (pendingHeardRef.current || interim).trim();
            pendingHeardRef.current = '';
            if (toSend) void sendTurnRef.current(toSend);
          }, prefs.pauseMs);
        };
        rec.onerror = (ev) => {
          if (closedRef.current) return;
          if (ev.error === 'no-speech' || ev.error === 'aborted') return;
          if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed' || ev.error === 'audio-capture') {
            recBlockedRef.current = true;
            setError(t('Microphone access was blocked by the browser. Allow the microphone and try again.'));
            setStatus('error');
          } else {
            recFailsRef.current += 1;
            if (recFailsRef.current >= 3) {
              recBlockedRef.current = true;
              setStatus('error');
            }
            setError(t('Browser speech recognition stopped ({reason}).', { reason: ev.error || 'unknown' }));
          }
        };
        rec.onend = () => {
          if (recRef.current !== rec) return;
          recRef.current = null;
          if (closedRef.current || mutedRef.current || speakingRef.current || recBlockedRef.current) return;
          restartTimerRef.current = window.setTimeout(() => {
            restartTimerRef.current = null;
            startRec();
          }, 200 + 800 * recFailsRef.current);
        };
        recRef.current = rec;
        rec.start();
        setStatus((cur) => (cur === 'thinking' ? cur : 'listening'));
      } catch (err) {
        recRef.current = null;
        recBlockedRef.current = true;
        setError(errorText(err, t('Could not start browser speech recognition.')));
        setStatus('error');
      }
    };

    resumeRecognitionRef.current = startRec;
    startRec();

    return () => {
      if (restartTimerRef.current !== null) {
        window.clearTimeout(restartTimerRef.current);
        restartTimerRef.current = null;
      }
      const rec = recRef.current;
      recRef.current = null;
      try {
        rec?.abort?.();
        rec?.stop();
      } catch {
        // ignore
      }
    };
  }, [interrupt, muted, prefs.bargeIn, prefs.language, prefs.pauseMs, useServerHear]);

  const statusText =
    status === 'speaking'
      ? t('Speaking')
      : status === 'thinking'
        ? t('Thinking')
        : status === 'muted'
          ? t('Muted')
          : status === 'error'
            ? t('Attention needed')
            : t('Listening');

  const avatarState =
    status === 'speaking' ? 'writing' : status === 'thinking' ? 'thinking' : status === 'error' ? 'failed' : 'idle';

  const handleEnd = () => {
    stopEverything();
    onEnd();
  };

  return (
    <section className="voice-live-stage" aria-label={t('Live voice with {name}', { name: agent.name })}>
      <header className="voice-live-head">
        <div className="voice-live-meta">
          <strong>{agent.name}</strong>
          <span className={`badge ${status === 'error' ? 'badge-bad' : status === 'speaking' ? 'badge-ok' : ''}`}>
            {statusText}
          </span>
          <span className="field-hint tabular">{formatElapsed(elapsed)}</span>
        </div>
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => {
            stopEverything();
            openSettings('', 'voice');
          }}
        >
          <Settings size={14} aria-hidden="true" />
          <span>{t('Voice settings')}</span>
        </button>
      </header>

      <div className="voice-live-body">
        <div className="voice-live-character">
          <AgentAvatar agent={agent} size={120} state={avatarState} />
        </div>

        {chromeNotice && (
          <div className="alert-box info voice-live-notice" role="status">
            <span>{t('Chrome may send browser speech recognition audio to Google for transcription. You can switch to another service in Settings > Voice.')}</span>
            <button type="button" className="btn btn-sm" onClick={() => setChromeNotice(false)}>
              {t('Got it')}
            </button>
          </div>
        )}

        {capabilityNote && (
          <div className="alert-box info voice-live-notice" role="status">
            {capabilityNote}
          </div>
        )}

        {error && (
          <div className="alert-box voice-live-notice" role="alert">
            {error}
          </div>
        )}

        {showText && (
          <div className="voice-live-words" aria-live="polite">
            {heardWords && <p className="voice-words-user">{heardWords}</p>}
            {agentWords ? (
              <p className="voice-words-agent">{agentWords}</p>
            ) : (
              <p className="field-hint">{t('Speak naturally. Your words and the reply stay in the chat after you end.')}</p>
            )}
          </div>
        )}
      </div>

      <footer className="voice-live-controls">
        <button
          type="button"
          className={`btn ${showText ? 'btn-primary' : ''}`}
          aria-pressed={showText}
          onClick={() => setShowText((v) => !v)}
        >
          <MessageSquareText size={16} aria-hidden="true" />
          <span>{t('Text')}</span>
        </button>

        {status === 'speaking' && (
          <button
            type="button"
            className="btn"
            onClick={() => {
              interrupt();
              if (muted) {
                setStatus('muted');
              } else {
                setStatus('listening');
                resumeRecognitionRef.current();
              }
            }}
          >
            <VolumeX size={16} aria-hidden="true" />
            <span>{t('Interrupt')}</span>
          </button>
        )}

        <button
          type="button"
          className={`btn ${muted ? 'btn-primary' : ''}`}
          aria-pressed={muted}
          onClick={() => setMuted((m) => !m)}
        >
          {muted ? <MicOff size={16} aria-hidden="true" /> : <Mic size={16} aria-hidden="true" />}
          <span>{muted ? t('Unmute microphone') : t('Mute')}</span>
        </button>

        <button type="button" className="btn btn-danger" onClick={handleEnd}>
          <PhoneOff size={16} aria-hidden="true" />
          <span>{t('End')}</span>
        </button>
      </footer>
    </section>
  );
};
