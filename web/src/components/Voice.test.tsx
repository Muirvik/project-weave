import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { WeaveProvider } from '../state/store';
import { ChatView } from './ChatView';
import { VoiceSettings } from './VoiceSettings';
import {
  CHROME_VOICE_NOTICE_KEY,
  VOICE_BROWSER_PREF_KEY,
  encodeWav24kMono,
  extractCompleteSentences,
  speakableText,
  serverLanguage,
  spokenPieces,
  voiceFromServer,
} from '../lib/voice';

describe('Voice conversation helpers and UI', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/?demo=1');
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    localStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  it('strips code blocks, inline code, tables and raw URLs from spoken text', () => {
    const raw = [
      'Here is the check.',
      '```bash',
      'rm -rf /tmp/test',
      '```',
      'Use `curl` or read [the guide](https://example.com/guide) and https://example.com/raw.',
      '| Service | Status |',
      '| --- | --- |',
      '| Weave | Healthy |',
    ].join('\n');
    const clean = speakableText(raw);
    expect(clean).toContain('Here is the check.');
    expect(clean).toContain('the guide');
    expect(clean).not.toContain('rm -rf');
    expect(clean).not.toContain('curl');
    expect(clean).not.toContain('https://example.com');
    expect(clean).not.toContain('| Service |');
  });

  it('reads the settings and keys as the server sends them', () => {
    const got = voiceFromServer({
      settings: { dictation: { engine: 'groq', language: '' }, live: { barge_in: true, pause: 0.8, captions: true } },
      keys: { elevenlabs: false, deepgram: false, openai: false, groq: true, fish: false },
    });
    expect(got.keys).toEqual(['groq']);
    expect(got.dictation?.engine).toBe('groq');
    expect(voiceFromServer({}).keys).toEqual([]);
    expect(serverLanguage('auto')).toBe('');
    expect(serverLanguage('nl-NL')).toBe('nl');
  });

  it('splits streaming text sentence by sentence and keeps the trailing fragment', () => {
    const res = extractCompleteSentences('First sentence. Second one! Still typing');
    expect(res.ready).toEqual(['First sentence.', 'Second one!']);
    expect(res.rest).toBe('Still typing');
  });

  it('keeps numbers, addresses and list numbers whole, and cuts text without sentence ends', () => {
    expect(extractCompleteSentences('It costs 3.')).toEqual({ ready: [], rest: 'It costs 3.' });
    expect(extractCompleteSentences('It costs 3.5 euro at example.com. Next').ready).toEqual(['It costs 3.5 euro at example.com.']);
    expect(extractCompleteSentences('1. Open the page. 2. Press').ready).toEqual(['1. Open the page.']);
    const pieces = spokenPieces('many words without an end '.repeat(80));
    expect(pieces.length).toBeGreaterThan(4);
    expect(pieces.every((p) => p.length <= 400)).toBe(true);
    expect(pieces.join(' ')).toBe('many words without an end '.repeat(80).trim());
  });

  it('runs one recogniser at a time, restarts it when it ends, and stays off when the microphone is blocked', () => {
    vi.useFakeTimers();
    type Rec = { onend: (() => void) | null; onerror: ((ev: { error: string }) => void) | null };
    const made: Rec[] = [];
    class FakeSpeechRec {
      onresult = null;
      onerror: Rec['onerror'] = null;
      onend: Rec['onend'] = null;
      start = vi.fn();
      stop = vi.fn();
      abort = vi.fn();
      constructor() {
        made.push(this);
      }
    }
    (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition = FakeSpeechRec;
    try {
      render(
        <WeaveProvider>
          <ChatView onOpenMenu={() => {}} onEditAgent={() => {}} onEditRoom={() => {}} onCreateAgent={() => {}} />
        </WeaveProvider>
      );
      fireEvent.click(screen.getByRole('button', { name: 'Start voice mode' }));
      const first = made.length;
      const last = () => made[made.length - 1];
      act(() => last().onend?.());
      act(() => void vi.advanceTimersByTime(1000));
      expect(made.length).toBe(first + 1);
      // An old recogniser that ends late starts nothing.
      act(() => made[0].onend?.());
      act(() => void vi.advanceTimersByTime(1000));
      expect(made.length).toBe(first + 1);

      act(() => last().onerror?.({ error: 'not-allowed' }));
      act(() => last().onend?.());
      act(() => void vi.advanceTimersByTime(10000));
      expect(made.length).toBe(first + 1);
      expect(screen.getByRole('alert').textContent).toMatch(/blocked by the browser/);
    } finally {
      cleanup();
      vi.useRealTimers();
      delete (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition;
    }
  });

  it('encodes 24 kHz 16-bit mono WAV bytes with valid RIFF/WAVE header', () => {
    const samples = new Float32Array(4800);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.sin(i / 20) * 0.5;
    const wav = encodeWav24kMono(samples, 48000);
    expect(String.fromCharCode(...wav.slice(0, 4))).toBe('RIFF');
    expect(String.fromCharCode(...wav.slice(8, 12))).toBe('WAVE');
    const view = new DataView(wav.buffer);
    expect(view.getUint16(22, true)).toBe(1); // mono
    expect(view.getUint32(24, true)).toBe(24000); // 24 kHz
    expect(view.getUint16(34, true)).toBe(16); // 16-bit
    expect(wav.byteLength).toBe(44 + 2400 * 2);
  });

  it('shows wave voice button on empty 1-on-1 composer, opens live mode and cleans up on End', () => {
    const stopSpy = vi.fn();
    const abortSpy = vi.fn();
    class FakeSpeechRec {
      lang = 'nl-NL';
      continuous = false;
      interimResults = false;
      onresult = null;
      onerror = null;
      onend = null;
      start = vi.fn();
      stop = stopSpy;
      abort = abortSpy;
    }
    (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition = FakeSpeechRec;

    render(
      <WeaveProvider>
        <ChatView onOpenMenu={() => {}} onEditAgent={() => {}} onEditRoom={() => {}} onCreateAgent={() => {}} />
      </WeaveProvider>
    );

    const waveBtn = screen.getByRole('button', { name: 'Start voice mode' });
    expect(waveBtn).toBeTruthy();

    // Typing turns the wave button into the normal Send button.
    const box = screen.getByRole('textbox');
    fireEvent.change(box, { target: { value: 'Hello' } });
    expect(screen.queryByRole('button', { name: 'Start voice mode' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Send' })).toBeTruthy();

    // Clearing restores the wave button; clicking enters live voice mode.
    fireEvent.change(box, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Start voice mode' }));

    expect(screen.getByRole('button', { name: 'Text' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Mute' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'End' })).toBeTruthy();

    // Ending voice mode stops recognition and returns to chat composer.
    fireEvent.click(screen.getByRole('button', { name: 'End' }));
    expect(abortSpy).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Start voice mode' })).toBeTruthy();

    delete (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition;
  });

  it('renders VoiceSettings with browser defaults, language selection and cloud key modal', async () => {
    render(
      <WeaveProvider>
        <VoiceSettings />
      </WeaveProvider>
    );

    expect(screen.getByText('Browser (default)')).toBeTruthy();
    expect(screen.getByLabelText('Language')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Speech' }));
    expect(screen.getByText('Browser voice (default)')).toBeTruthy();
    expect(screen.getByLabelText('Read replies aloud')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Dictation' }));

    // Clicking Add key on Deepgram opens the sealed API key dialog.
    const addKeyBtns = screen.getAllByRole('button', { name: 'Add key' });
    fireEvent.click(addKeyBtns[0]);
    const input = await screen.findByLabelText('API key');
    fireEvent.change(input, { target: { value: 'fake-voice-key' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save key' }));
    expect((await screen.findAllByText('Key saved')).length).toBeGreaterThan(0);
  });
});
