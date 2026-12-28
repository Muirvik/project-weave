import React, { useEffect, useMemo, useState } from 'react';
import { KeyRound, Play, Trash2, Volume2 } from 'lucide-react';
import { errorText } from '../lib/format';
import {
  hasBrowserSpeechSynthesis,
  loadBrowserVoicePrefs,
  saveBrowserVoicePrefs,
  serverLanguage,
  serverVoiceSay,
  type BrowserVoicePrefs,
} from '../lib/voice';
import { useWeave } from '../state/store';
import type { VoiceEngine } from '../types/protocol';
import { SpoolMark } from './SpoolMark';
import { Dialog, LoadNote, TabPanel, Tabs, useLoad } from './ui';
import { msg, serverText, t } from '../i18n';

const LANGUAGES: { code: string; label: string; bcp: string }[] = [
  { code: 'nl', label: 'Nederlands', bcp: 'nl-NL' },
  { code: 'en', label: 'English', bcp: 'en-US' },
  { code: 'de', label: 'Deutsch', bcp: 'de-DE' },
  { code: 'fr', label: 'Français', bcp: 'fr-FR' },
  { code: 'es', label: 'Español', bcp: 'es-ES' },
  { code: 'auto', label: msg('Auto-detect'), bcp: 'nl-NL' },
];

/** What a server without its own list of engines can do. */
const CLOUD_DICTATION: VoiceEngine[] = [
  { id: 'deepgram', name: 'Deepgram', line: msg('Streaming transcription') },
  { id: 'elevenlabs', name: 'ElevenLabs', line: msg('Scribe realtime transcription') },
  { id: 'openai', name: 'OpenAI', line: msg('Realtime transcription') },
  { id: 'groq', name: 'Groq', line: msg('Fast Whisper after you pause') },
];

const CLOUD_SPEECH: VoiceEngine[] = [
  { id: 'elevenlabs', name: 'ElevenLabs', line: msg('Natural multilingual voices') },
  { id: 'deepgram', name: 'Deepgram', line: msg('Low-latency voices') },
  { id: 'openai', name: 'OpenAI', line: msg('Realtime speech voices') },
  { id: 'fish', name: 'Fish Audio', line: msg('Expressive voices') },
];

const OPENAI_VOICES = ['marin', 'cedar', 'alloy', 'ash', 'ballad', 'coral', 'echo', 'sage', 'shimmer', 'verse'];

/** Settings > Voice page: browser default (no key) or cloud services with server-sealed keys. */
export const VoiceSettings: React.FC = () => {
  const { voiceSettings, refreshVoice, session, demoMode, cmd, pushToast } = useWeave();
  const load = useLoad(refreshVoice);
  const [tab, setTab] = useState<'dictation' | 'speech' | 'live'>('dictation');

  const [prefs, setPrefs] = useState<BrowserVoicePrefs>(() => loadBrowserVoicePrefs());
  const [browserVoices, setBrowserVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [keyModal, setKeyModal] = useState<{ service: string; name: string } | null>(null);
  const [keyValue, setKeyValue] = useState('');
  const [saving, setSaving] = useState('');
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    if (!hasBrowserSpeechSynthesis()) return;
    const read = () => setBrowserVoices(window.speechSynthesis.getVoices() || []);
    read();
    window.speechSynthesis.addEventListener?.('voiceschanged', read);
    return () => window.speechSynthesis.removeEventListener?.('voiceschanged', read);
  }, []);

  const keys = useMemo(() => new Set(voiceSettings?.keys || []), [voiceSettings?.keys]);
  const serverDict = voiceSettings?.dictation;
  const serverSpeech = voiceSettings?.speech;
  const dictationEngines = voiceSettings?.engines?.dictation?.length ? voiceSettings.engines.dictation : CLOUD_DICTATION;
  const speechEngines = voiceSettings?.engines?.speech?.length ? voiceSettings.engines.speech : CLOUD_SPEECH;
  // Two services can share one key, so an engine names the key it uses.
  const keyOf = (svc: VoiceEngine) => svc.key || svc.id;
  const hasKeyFor = (svc?: VoiceEngine) => Boolean(svc && keys.has(keyOf(svc)));
  const askKey = (svc: VoiceEngine) => {
    setKeyValue('');
    setKeyModal({ service: keyOf(svc), name: svc.name });
  };
  // These have no fixed list of voices: without an ID they can't speak.
  const needsVoiceId = serverSpeech?.engine === 'elevenlabs' || serverSpeech?.engine === 'fish';

  const updatePrefs = (patch: Partial<BrowserVoicePrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveBrowserVoicePrefs(next);
      return next;
    });
  };

  const pickDictation = async (engine: string) => {
    if (engine === 'browser') {
      updatePrefs({ dictationMode: 'browser' });
      return;
    }
    const svc = dictationEngines.find((d) => d.id === engine);
    if (svc && !hasKeyFor(svc)) {
      askKey(svc);
      return;
    }
    setSaving(`dict-${engine}`);
    try {
      await cmd('voice.put', { dictation: { engine, language: serverLanguage(prefs.language) } });
      updatePrefs({ dictationMode: 'server' });
      await refreshVoice();
      pushToast(t('Voice setting saved'), undefined, 'ok');
    } catch (err) {
      pushToast(t('Could not save voice setting'), errorText(err), 'bad');
    } finally {
      setSaving('');
    }
  };

  const pickSpeech = async (engine: string) => {
    if (engine === 'browser') {
      updatePrefs({ speechMode: 'browser' });
      return;
    }
    const svc = speechEngines.find((d) => d.id === engine);
    if (svc && !hasKeyFor(svc)) {
      askKey(svc);
      return;
    }
    setSaving(`speech-${engine}`);
    try {
      await cmd('voice.put', { speech: { engine, speed: prefs.speed, read_aloud: prefs.readAloud } });
      updatePrefs({ speechMode: 'server' });
      await refreshVoice();
      pushToast(t('Voice setting saved'), undefined, 'ok');
    } catch (err) {
      pushToast(t('Could not save voice setting'), errorText(err), 'bad');
    } finally {
      setSaving('');
    }
  };

  const saveKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!keyModal || !keyValue.trim()) return;
    setSaving('key');
    try {
      await cmd('voice.key', { service: keyModal.service, key: keyValue.trim() });
      setKeyValue('');
      setKeyModal(null);
      await refreshVoice();
      pushToast(t('Voice key saved'), t('Stored sealed on the server. The browser never receives it again.'), 'ok');
    } catch (err) {
      pushToast(t('Could not save voice key'), errorText(err), 'bad');
    } finally {
      setSaving('');
    }
  };

  const removeKey = async (service: string) => {
    setSaving(`rm-${service}`);
    try {
      await cmd('voice.key', { service, key: '' });
      if (dictationEngines.some((d) => d.id === serverDict?.engine && keyOf(d) === service)) updatePrefs({ dictationMode: 'browser' });
      if (speechEngines.some((d) => d.id === serverSpeech?.engine && keyOf(d) === service)) updatePrefs({ speechMode: 'browser' });
      await refreshVoice();
      pushToast(t('Voice key removed'), undefined, 'info');
    } catch (err) {
      pushToast(t('Could not remove voice key'), errorText(err), 'bad');
    } finally {
      setSaving('');
    }
  };

  const notSaved = (err: unknown) => pushToast(t('Could not save voice setting'), errorText(err), 'bad');

  const changeLanguage = async (bcp: string) => {
    updatePrefs({ language: bcp });
    if (prefs.dictationMode === 'server' && serverDict?.engine) {
      await cmd('voice.put', { dictation: { language: serverLanguage(bcp) } }).catch(notSaved);
    }
  };

  const changeSpeed = async (speed: number) => {
    updatePrefs({ speed });
    if (prefs.speechMode === 'server' && serverSpeech?.engine) {
      await cmd('voice.put', { speech: { speed } }).catch(notSaved);
    }
  };

  const changeReadAloud = async (readAloud: BrowserVoicePrefs['readAloud']) => {
    updatePrefs({ readAloud });
    if (serverSpeech?.engine) {
      await cmd('voice.put', { speech: { read_aloud: readAloud } }).catch(notSaved);
    }
  };

  const changeLiveOption = async (patch: Partial<BrowserVoicePrefs>) => {
    updatePrefs(patch);
    const livePayload: Record<string, unknown> = {};
    if (patch.bargeIn !== undefined) livePayload.barge_in = patch.bargeIn;
    if (patch.captions !== undefined) livePayload.captions = patch.captions;
    if (patch.pauseMs !== undefined) livePayload.pause = patch.pauseMs / 1000;
    if (Object.keys(livePayload).length) {
      await cmd('voice.put', { live: livePayload }).catch(notSaved);
    }
  };

  const previewSpeech = async () => {
    const sample = prefs.language.startsWith('nl')
      ? 'Hallo! Dit is een korte stemtest vanuit Weave.'
      : 'Hello! This is a short voice test from Weave.';
    setTesting(true);
    try {
      if (prefs.speechMode === 'server' && serverSpeech?.engine && hasKeyFor(speechEngines.find((d) => d.id === serverSpeech.engine)) && session && !demoMode) {
        const blob = await serverVoiceSay(session.baseUrl, session.token, sample, {
          voice: serverSpeech.voice || undefined,
          speed: prefs.speed,
        });
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        audio.onended = () => URL.revokeObjectURL(url);
        audio.onerror = () => URL.revokeObjectURL(url);
        await audio.play();
        return;
      }
      if (!hasBrowserSpeechSynthesis()) {
        pushToast(t('Browser cannot speak aloud'), t('Add a cloud speech service key below to hear replies.'), 'bad');
        return;
      }
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(sample);
      utter.lang = prefs.language === 'auto' ? 'nl-NL' : prefs.language;
      utter.rate = prefs.speed;
      const chosen = browserVoices.find((v) => v.name === prefs.browserVoice);
      if (chosen) utter.voice = chosen;
      window.speechSynthesis.speak(utter);
    } catch (err) {
      pushToast(t('Voice preview failed'), errorText(err), 'bad');
    } finally {
      setTesting(false);
    }
  };

  const saveServerVoice = async (voice: string) => {
    if (voice === (serverSpeech?.voice || '')) return;
    try {
      await cmd('voice.put', { speech: { voice } });
      await refreshVoice();
      pushToast(t('Voice setting saved'), undefined, 'ok');
    } catch (err) {
      pushToast(t('Could not save voice setting'), errorText(err), 'bad');
    }
  };

  const pickModel = async (kind: 'dictation' | 'speech', engine: string, model: string) => {
    setSaving(`model-${engine}`);
    try {
      await cmd('voice.put', { [kind]: { engine, model } });
      await refreshVoice();
      pushToast(t('Voice setting saved'), undefined, 'ok');
    } catch (err) {
      notSaved(err);
    } finally {
      setSaving('');
    }
  };

  const tile = (kind: 'dictation' | 'speech', svc: VoiceEngine) => {
    const local = svc.icon === 'laptop';
    const hasKey = hasKeyFor(svc);
    const active =
      !local && (kind === 'dictation' ? prefs.dictationMode === 'server' && serverDict?.engine === svc.id : prefs.speechMode === 'server' && serverSpeech?.engine === svc.id);
    const models = svc.models || [];
    return (
      <div key={svc.id} className={`voice-tile ${active ? 'active' : ''} ${local ? 'local' : ''}`}>
        <div className="voice-tile-head">
          <SpoolMark entry={svc} small />
          <strong>{svc.name}</strong>
          {active ? <span className="badge badge-ok">{t('In use')}</span> : hasKey && !local ? <span className="badge">{t('Key saved')}</span> : null}
        </div>
        <span className="field-hint">{serverText(svc.line)}</span>
        {local ? (
          <span className="field-hint voice-local">{t('Runs on your computer, not in the browser')}</span>
        ) : (
          <>
            {active && models.length > 0 && (
              <select
                className="select"
                aria-label={t('Model of {name}', { name: svc.name })}
                value={svc.picked || models[0].id}
                disabled={saving === `model-${svc.id}`}
                onChange={(e) => void pickModel(kind, svc.id, e.target.value)}
              >
                {models.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            )}
            {!active && models.length > 0 && <span className="field-hint">{(models.find((m) => m.id === svc.picked) || models[0]).name}</span>}
            <div className="voice-tile-actions">
              {!active && (
                <button type="button" className="btn btn-sm" disabled={Boolean(saving)} onClick={() => void (kind === 'dictation' ? pickDictation(svc.id) : pickSpeech(svc.id))}>
                  {hasKey ? t('Use') : t('Add key')}
                </button>
              )}
              {hasKey && (
                <>
                  <button type="button" className="btn btn-sm" onClick={() => askKey(svc)}>
                    <KeyRound size={12} aria-hidden="true" />
                    <span>{t('Change key')}</span>
                  </button>
                  <button type="button" className="btn-icon" aria-label={t('Remove {name} key', { name: svc.name })} onClick={() => void removeKey(keyOf(svc))}>
                    <Trash2 size={13} />
                  </button>
                </>
              )}
            </div>
          </>
        )}
      </div>
    );
  };

  return (
    <div className="voice-settings-stack">
      <LoadNote load={load} empty={false} what={msg('voice settings')} />
      <Tabs
        name="voice"
        label={t('Voice')}
        className="filter-pills"
        tabClassName="pill-btn"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'dictation', label: t('Dictation') },
          { id: 'speech', label: t('Speech') },
          { id: 'live', label: t('Live') },
        ]}
      />
      <TabPanel name="voice" value={tab} className="tab-panel">

      {tab === 'dictation' && (
      <section className="panel-card">
        <h2 className="panel-title">{t('Listening (Speech to text)')}</h2>
        <p className="field-hint" style={{ margin: 0 }}>
          {t('Uses your browser by default without a key. Add a cloud key to route audio through your Weave server without exposing keys to the browser.')}
        </p>

        <div className="voice-tile-grid">
          <div className={`voice-tile ${prefs.dictationMode === 'browser' ? 'active' : ''}`}>
            <div className="voice-tile-head">
              <strong>{t('Browser (default)')}</strong>
              {prefs.dictationMode === 'browser' && <span className="badge badge-ok">{t('In use')}</span>}
            </div>
            <span className="field-hint">{t('No key required. Uses your browser speech recognition.')}</span>
            <div className="voice-tile-actions">
              <button
                type="button"
                className="btn btn-sm"
                disabled={prefs.dictationMode === 'browser'}
                onClick={() => void pickDictation('browser')}
              >
                {prefs.dictationMode === 'browser' ? t('In use') : t('Use')}
              </button>
            </div>
          </div>

          {dictationEngines.map((svc) => tile('dictation', svc))}
        </div>

        <div className="setting-row">
          <div>
            <label htmlFor="voice-lang"><strong>{t('Language')}</strong></label>
            <div className="field-hint">{t('Used for both listening and browser speech.')}</div>
          </div>
          <select
            id="voice-lang"
            className="select"
            value={prefs.language}
            onChange={(e) => void changeLanguage(e.target.value)}
          >
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.bcp}>{l.code === 'auto' ? t(l.label) : l.label}</option>
            ))}
          </select>
        </div>
      </section>
      )}

      {tab === 'speech' && (
      <section className="panel-card">
        <h2 className="panel-title">{t('Speaking (Text to speech)')}</h2>
        <div className="voice-tile-grid">
          <div className={`voice-tile ${prefs.speechMode === 'browser' ? 'active' : ''}`}>
            <div className="voice-tile-head">
              <strong>{t('Browser voice (default)')}</strong>
              {prefs.speechMode === 'browser' && <span className="badge badge-ok">{t('In use')}</span>}
            </div>
            <span className="field-hint">{t('No key required. Uses voices built into your browser.')}</span>
            <div className="voice-tile-actions">
              <button
                type="button"
                className="btn btn-sm"
                disabled={prefs.speechMode === 'browser'}
                onClick={() => void pickSpeech('browser')}
              >
                {prefs.speechMode === 'browser' ? t('In use') : t('Use')}
              </button>
            </div>
          </div>

          {speechEngines.map((svc) => tile('speech', svc))}
        </div>

        <div className="setting-row">
          <div>
            <label htmlFor="voice-pick"><strong>{t('Voice')}</strong></label>
            <div className="field-hint">
              {prefs.speechMode === 'server' && needsVoiceId
                ? t('This service needs a voice ID before it can speak. You find it on the voice page of the service.')
                : prefs.speechMode === 'server' && serverSpeech?.engine === 'deepgram'
                  ? t('Type a voice name, or leave it empty for the first one. These voices speak English.')
                  : t('Pick a voice and preview how it sounds.')}
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <datalist id="voice-pick-openai">
              {OPENAI_VOICES.map((v) => <option key={v} value={v} />)}
            </datalist>
            {prefs.speechMode === 'browser' ? (
              <select
                id="voice-pick"
                className="select"
                value={prefs.browserVoice}
                onChange={(e) => updatePrefs({ browserVoice: e.target.value })}
              >
                <option value="">{t('System default')}</option>
                {browserVoices.map((v) => (
                  <option key={`${v.name}-${v.lang}`} value={v.name}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
            ) : (
              <input
                // Starts again from what the server has when the service or its voice changes.
                key={`${serverSpeech?.engine}-${serverSpeech?.voice}`}
                id="voice-pick"
                className="input"
                list={serverSpeech?.engine === 'openai' ? 'voice-pick-openai' : undefined}
                defaultValue={serverSpeech?.voice || ''}
                placeholder={needsVoiceId ? t('Voice ID from the service') : t('Service default')}
                onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                onBlur={(e) => void saveServerVoice(e.target.value.trim())}
              />
            )}
            <button type="button" className="btn btn-sm" disabled={testing} onClick={() => void previewSpeech()}>
              <Play size={13} aria-hidden="true" />
              <span>{t('Test voice')}</span>
            </button>
          </div>
        </div>

        <div className="setting-row">
          <div>
            <label htmlFor="voice-speed"><strong>{t('Speed')}</strong></label>
            <div className="field-hint tabular">{prefs.speed.toFixed(1)}x</div>
          </div>
          <input
            id="voice-speed"
            type="range"
            min={0.8}
            max={1.2}
            step={0.1}
            value={prefs.speed}
            onChange={(e) => void changeSpeed(Number(e.target.value))}
          />
        </div>

        <div className="setting-row">
          <div>
            <label htmlFor="voice-read-aloud"><strong>{t('Read replies aloud')}</strong></label>
            <div className="field-hint">{t('Code blocks and raw links are skipped when speaking.')}</div>
          </div>
          <select
            id="voice-read-aloud"
            className="select"
            value={prefs.readAloud}
            onChange={(e) => void changeReadAloud(e.target.value as BrowserVoicePrefs['readAloud'])}
          >
            <option value="never">{t('Never')}</option>
            <option value="live">{t('Only in live voice')}</option>
            <option value="always">{t('Always')}</option>
          </select>
        </div>
      </section>
      )}

      {tab === 'live' && (
      <section className="panel-card">
        <h2 className="panel-title">
          <Volume2 size={15} aria-hidden="true" style={{ marginRight: 6, verticalAlign: -2 }} />
          {t('Live voice conversation')}
        </h2>
        <div className="setting-row">
          <div>
            <label htmlFor="voice-barge"><strong>{t('Talk over a reply to stop it')}</strong></label>
            <div className="field-hint">{t('Works when a listening service with a key is chosen. With the browser, use the Interrupt button.')}</div>
          </div>
          <input
            id="voice-barge"
            type="checkbox"
            role="switch"
            checked={prefs.bargeIn}
            onChange={(e) => void changeLiveOption({ bargeIn: e.target.checked })}
          />
        </div>
        <div className="setting-row">
          <div>
            <label htmlFor="voice-pause"><strong>{t('Send when I stop talking')}</strong></label>
            <div className="field-hint">{t('How long to wait in silence before sending your spoken turn.')}</div>
          </div>
          <select
            id="voice-pause"
            className="select"
            value={prefs.pauseMs}
            onChange={(e) => void changeLiveOption({ pauseMs: Number(e.target.value) })}
          >
            <option value={500}>{t('After 0.5 s')}</option>
            <option value={800}>{t('After 0.8 s')}</option>
            <option value={1200}>{t('After 1.2 s')}</option>
          </select>
        </div>
        <div className="setting-row">
          <div>
            <label htmlFor="voice-captions"><strong>{t('Show what is said')}</strong></label>
            <div className="field-hint">{t('Starting state for the Text button in live voice mode.')}</div>
          </div>
          <input
            id="voice-captions"
            type="checkbox"
            role="switch"
            checked={prefs.captions}
            onChange={(e) => void changeLiveOption({ captions: e.target.checked })}
          />
        </div>
      </section>
      )}
      </TabPanel>

      {keyModal && (
        <Dialog title={t('Add {name} API key', { name: keyModal.name })} onClose={() => setKeyModal(null)} width={420}>
          <form className="modal-form" onSubmit={saveKey}>
            <div className="field">
              <label className="field-label" htmlFor="voice-key-input">{t('API key')}</label>
              <input
                id="voice-key-input"
                type="password"
                className="input mono"
                data-autofocus
                required
                autoComplete="off"
                value={keyValue}
                onChange={(e) => setKeyValue(e.target.value)}
                placeholder={t('Paste your key')}
              />
              <span className="field-hint">
                {t('Sealed on the Weave server. Audio requests go through Weave so the key never returns to the browser.')}
              </span>
            </div>
            <div className="modal-foot">
              <button type="button" className="btn" onClick={() => setKeyModal(null)}>{t('Cancel')}</button>
              <button type="submit" className="btn btn-primary" disabled={saving === 'key' || !keyValue.trim()}>
                {saving === 'key' ? t('Saving...') : t('Save key')}
              </button>
            </div>
          </form>
        </Dialog>
      )}
    </div>
  );
};
