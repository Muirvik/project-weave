import { soundPrefs, type SoundCue, type SoundPrefs } from './prefs';

const FILES: Record<string, string> = {
  reply: 'loom-reply.wav',
  other: 'loom-reply.wav',
  waiting: 'loom-waiting.wav',
  routine: 'loom-routine.wav',
  failed: 'loom-failed.wav',
  sent: 'loom-sent.wav',
  dictation: 'loom-dictation-on.wav',
  'dictation-off': 'loom-dictation-off.wav',
};

/** Two short tones, for who wants a plain computer sound. The browser has no way to play the one of the system. */
const TONES: Record<string, [number, number]> = {
  reply: [660, 880],
  other: [660, 880],
  waiting: [880, 660],
  routine: [520, 660],
  failed: [330, 220],
  sent: [740, 740],
  dictation: [520, 780],
  'dictation-off': [780, 520],
};

const minutes = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5));

/** Quiet hours may run past midnight. The same two times mean the whole day. */
export function isQuiet(quiet: SoundPrefs['quiet'], now = new Date()): boolean {
  if (!quiet.on) return false;
  const at = now.getHours() * 60 + now.getMinutes();
  const from = minutes(quiet.from);
  const to = minutes(quiet.to);
  if (from === to) return true;
  return from < to ? at >= from && at < to : at >= from || at < to;
}

/** What a person does themselves (sending, dictating) only follows its own switch. */
export function mayPlay(prefs: SoundPrefs, cue: SoundCue, about: { inFront?: boolean; muted?: boolean } = {}, now = new Date()): boolean {
  if (prefs.mode === 'off' || !prefs.cues[cue]) return false;
  if (cue === 'sent' || cue === 'dictation') return true;
  return !about.muted && !(about.inFront && prefs.in_front) && !isQuiet(prefs.quiet, now);
}

let tones: AudioContext | null = null;

function playTone(name: string, volume: number): void {
  const Ctor = window.AudioContext;
  if (!Ctor) return;
  tones ??= new Ctor();
  void tones.resume();
  const [first, second] = TONES[name];
  [first, second].forEach((pitch, index) => {
    const at = tones!.currentTime + index * 0.12;
    const wave = tones!.createOscillator();
    const gain = tones!.createGain();
    wave.frequency.value = pitch;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(volume * 0.25, at + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.14);
    wave.connect(gain).connect(tones!.destination);
    wave.start(at);
    wave.stop(at + 0.16);
  });
}

/** Plays a cue as it is set, also when its switch is off: the play button uses this. */
export async function previewSound(name: SoundCue | 'dictation-off'): Promise<void> {
  const { mode, volume } = soundPrefs.get();
  if (mode === 'system') return playTone(name, volume);
  const audio = new Audio(`/sounds/${FILES[name]}`);
  audio.volume = volume;
  await audio.play();
}

let last = { cue: '', at: 0 };

/** Plays a cue when the settings allow it. Browsers refuse sound until the first click, and that is fine. */
export function playSound(cue: SoundCue, about: { inFront?: boolean; muted?: boolean; off?: boolean } = {}): void {
  if (!mayPlay(soundPrefs.get(), cue, about)) return;
  const now = Date.now();
  if (last.cue === cue && now - last.at < 900 && cue !== 'dictation') return;
  last = { cue, at: now };
  void previewSound(about.off ? 'dictation-off' : cue).catch(() => undefined);
}
