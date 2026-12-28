import { normalizeBaseUrl } from './format';
import { t } from '../i18n';
import type { AgentVoice, VoiceSettingsData, VoiceWire } from '../types/protocol';

export const CHROME_VOICE_NOTICE_KEY = 'weave.voice.chromeNotice.v1';
export const VOICE_BROWSER_PREF_KEY = 'weave.voice.browser.v1';

export interface BrowserVoicePrefs {
  /** 'browser' uses Web Speech API without a key; 'server' uses the cloud engine in Settings > Voice. */
  dictationMode: 'browser' | 'server';
  speechMode: 'browser' | 'server';
  language: string;
  browserVoice: string;
  speed: number;
  readAloud: 'never' | 'live' | 'always';
  bargeIn: boolean;
  pauseMs: number;
  captions: boolean;
}

export const DEFAULT_BROWSER_VOICE_PREFS: BrowserVoicePrefs = {
  dictationMode: 'browser',
  speechMode: 'browser',
  language: 'nl-NL',
  browserVoice: '',
  speed: 1.0,
  readAloud: 'live',
  bargeIn: true,
  pauseMs: 800,
  captions: true,
};

export function loadBrowserVoicePrefs(): BrowserVoicePrefs {
  try {
    const raw = localStorage.getItem(VOICE_BROWSER_PREF_KEY);
    if (!raw) return { ...DEFAULT_BROWSER_VOICE_PREFS };
    const parsed = JSON.parse(raw) as Partial<BrowserVoicePrefs>;
    return {
      ...DEFAULT_BROWSER_VOICE_PREFS,
      ...parsed,
      // The server takes tenths only.
      speed: typeof parsed.speed === 'number' ? Math.max(8, Math.min(12, Math.round(parsed.speed * 10))) / 10 : 1.0,
      pauseMs: parsed.pauseMs === 500 || parsed.pauseMs === 800 || parsed.pauseMs === 1200 ? parsed.pauseMs : 800,
    };
  } catch {
    return { ...DEFAULT_BROWSER_VOICE_PREFS };
  }
}

export function saveBrowserVoicePrefs(next: BrowserVoicePrefs): void {
  try {
    localStorage.setItem(VOICE_BROWSER_PREF_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage failures.
  }
}

/** The settings in the server's answer, as the app keeps them. */
export function voiceFromServer(wire: VoiceWire): VoiceSettingsData {
  return {
    ...(wire.settings || {}),
    keys: Object.entries(wire.keys || {})
      .filter(([, have]) => have === true)
      .map(([service]) => service),
    ...(wire.engines ? { engines: { dictation: wire.engines.dictation || [], speech: wire.engines.speech || [] } } : {}),
  };
}

/** The language as the server takes it: a two-letter code, or "" to detect it. */
export function serverLanguage(bcp: string): string {
  return bcp === 'auto' ? '' : bcp.split('-')[0];
}

export interface SpeechRecLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort?: () => void;
}

export type SpeechRecCtor = new () => SpeechRecLike;

export function getSpeechRecognitionCtor(): SpeechRecCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: SpeechRecCtor; webkitSpeechRecognition?: SpeechRecCtor };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function hasBrowserSpeechSynthesis(): boolean {
  return typeof window !== 'undefined' && typeof window.speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined';
}

export function isChromeBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /Chrome\//i.test(ua) && !/Edg\//i.test(ua) && !/OPR\//i.test(ua);
}

export function hasSeenChromeVoiceNotice(): boolean {
  try {
    return localStorage.getItem(CHROME_VOICE_NOTICE_KEY) === '1';
  } catch {
    return false;
  }
}

export function markChromeVoiceNoticeSeen(): void {
  try {
    localStorage.setItem(CHROME_VOICE_NOTICE_KEY, '1');
  } catch {
    // Ignore storage failures.
  }
}

/**
 * Strips fenced code blocks, inline code, raw URLs, Markdown tables and formatting marks
 * so replies are spoken cleanly without reading code or links aloud.
 */
export function speakableText(raw: string): string {
  if (!raw) return '';
  let text = raw
    // Remove fenced code blocks completely.
    .replace(/```[\s\S]*?```/g, ' ')
    // Remove unclosed trailing fence while streaming.
    .replace(/```[\s\S]*$/g, ' ')
    // Remove inline code spans.
    .replace(/`[^`]*`/g, ' ')
    // Replace Markdown links [label](url) with just their readable label.
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+|[^)\s]+)\)/g, '$1')
    // Remove bare URLs.
    .replace(/https?:\/\/\S+/gi, ' ')
    // Remove Markdown table divider lines and pipe-heavy table rows.
    .replace(/^\s*\|.*\|\s*$/gm, ' ')
    // Strip heading hashes, list markers, blockquote arrows and emphasis markers.
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/[*_~]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return text;
}

/** The longest piece spoken at once: the server takes 2000 bytes, and some browsers cut a long piece off. */
const MAX_SPOKEN = 400;

/** Cuts text that has no sentence end for a long time at a comma or a space. */
export function spokenPieces(text: string): string[] {
  const out: string[] = [];
  let rest = text.trim();
  while (rest.length > MAX_SPOKEN) {
    const head = rest.slice(0, MAX_SPOKEN);
    const comma = Math.max(head.lastIndexOf(', '), head.lastIndexOf('; '), head.lastIndexOf(': '));
    const space = head.lastIndexOf(' ');
    const cut = comma > MAX_SPOKEN / 3 ? comma + 1 : space > 0 ? space : MAX_SPOKEN;
    out.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) out.push(rest);
  return out;
}

/**
 * Splits a streaming text buffer into complete sentences ready to speak plus the trailing incomplete fragment.
 * A sentence ends at a mark with a space after it, so "3.5" and "example.com" stay whole, also while they arrive.
 */
export function extractCompleteSentences(cleanText: string): { ready: string[]; rest: string } {
  const ready: string[] = [];
  const re = /[.!?]+["')\]]*\s+|\n+/g;
  let from = 0;
  for (let match = re.exec(cleanText); match; match = re.exec(cleanText)) {
    const end = match.index + match[0].length;
    const piece = cleanText.slice(from, end).trim();
    // "1. " starts a list item: it belongs to what follows.
    if (/^\d+\.$/.test(piece)) continue;
    if (piece) ready.push(...spokenPieces(piece));
    from = end;
  }
  return { ready, rest: cleanText.slice(from) };
}

/** Resamples Float32 mono audio from inputRate to 24 kHz 16-bit PCM WAV bytes. */
export function encodeWav24kMono(samples: Float32Array, inputRate: number): Uint8Array {
  const targetRate = 24000;
  const ratio = inputRate / targetRate;
  const outLen = Math.max(1, Math.round(samples.length / ratio));
  const pcmBytes = outLen * 2;
  const buf = new ArrayBuffer(44 + pcmBytes);
  const view = new DataView(buf);
  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + pcmBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, targetRate, true);
  view.setUint32(28, targetRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, pcmBytes, true);

  for (let i = 0; i < outLen; i++) {
    const src = i * ratio;
    const lo = Math.floor(src);
    const hi = Math.min(samples.length - 1, lo + 1);
    const frac = src - lo;
    const sample = (samples[lo] || 0) * (1 - frac) + (samples[hi] || 0) * frac;
    const clamped = Math.max(-1, Math.min(1, sample));
    const int16 = clamped < 0 ? Math.round(clamped * 32768) : Math.round(clamped * 32767);
    view.setInt16(44 + i * 2, int16, true);
  }
  return new Uint8Array(buf);
}

/** Sends a 24 kHz mono WAV clip to POST /api/voice/hear (authenticated; key stays on server). */
export async function serverVoiceHear(
  baseUrl: string,
  token: string,
  wav: Uint8Array,
  language?: string,
  signal?: AbortSignal
): Promise<string> {
  const qs = language ? `?language=${encodeURIComponent(language)}` : '';
  const url = `${normalizeBaseUrl(baseUrl)}/api/voice/hear${qs}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'audio/wav',
    },
    body: new Blob([new Uint8Array(wav)], { type: 'audio/wav' }),
    signal,
  });
  let data: { text?: string; error?: { message?: string } | string } | null = null;
  try {
    data = (await res.json()) as { text?: string; error?: { message?: string } | string };
  } catch {
    // Non-JSON response
  }
  if (!res.ok) {
    const msg = typeof data?.error === 'string' ? data.error : data?.error?.message;
    throw new Error(msg || t('Voice transcription failed ({status}).', { status: res.status }));
  }
  return (data?.text || '').trim();
}

/** Sends text to POST /api/voice/say and returns a WAV Blob (authenticated; key stays on server). */
export async function serverVoiceSay(
  baseUrl: string,
  token: string,
  text: string,
  opts?: { voice?: string; speed?: number; signal?: AbortSignal }
): Promise<Blob> {
  const url = `${normalizeBaseUrl(baseUrl)}/api/voice/say`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      text,
      ...(opts?.voice ? { voice: opts.voice } : {}),
      ...(typeof opts?.speed === 'number' ? { speed: opts.speed } : {}),
    }),
    signal: opts?.signal,
  });
  if (!res.ok) {
    let message = '';
    try {
      const data = (await res.json()) as { error?: { message?: string } | string };
      message = typeof data?.error === 'string' ? data.error : data?.error?.message || '';
    } catch {
      // ignore
    }
    throw new Error(message || t('Speech synthesis failed ({status}).', { status: res.status }));
  }
  return await res.blob();
}

export interface SayFrame {
  conversation?: string;
  agent?: string;
  run?: string;
  text: string;
}

type SayListener = (frame: SayFrame) => void;
const sayListeners = new Set<SayListener>();

export function subscribeVoiceSay(fn: SayListener): () => void {
  sayListeners.add(fn);
  return () => {
    sayListeners.delete(fn);
  };
}

export function publishVoiceSay(frame: SayFrame): void {
  for (const fn of sayListeners) fn(frame);
}

export function chooseSpeech(voices: SpeechSynthesisVoice[], prefs: BrowserVoicePrefs, custom?: AgentVoice) {
  const name = custom?.name || (custom?.lang ? '' : prefs.browserVoice);
  const lang = custom?.lang || (prefs.language === 'auto' ? 'nl-NL' : prefs.language);
  const normalized = (s: string) => s.replaceAll('_', '-').toLowerCase();
  const compatible = voices.filter(v => normalized(v.lang).split('-')[0] === normalized(lang).split('-')[0]);
  const picked = (custom?.lang ? compatible : voices).find(v => name && v.name === name);
  const voice = picked || compatible.find(v => normalized(v.lang) === normalized(lang)) || compatible.find(v => v.default) || compatible[0];
  return { voice, lang: voice?.lang || lang, speed: custom?.rate ? custom.rate / 10 : prefs.speed, missing: !!name && !picked };
}

export function browserUtterance(text: string, custom: AgentVoice | undefined, notice: (message: string) => void) {
  const choice = chooseSpeech(window.speechSynthesis.getVoices(), loadBrowserVoicePrefs(), custom);
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = choice.lang;
  utter.rate = choice.speed;
  if (choice.voice) utter.voice = choice.voice;
  if (choice.missing) notice(choice.voice
    ? t('Voice unavailable here. Using {name} instead.', { name: choice.voice.name })
    : t('No matching voice here. The browser will try its default.'));
  return utter;
}
