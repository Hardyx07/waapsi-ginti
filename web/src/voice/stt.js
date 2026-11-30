// Speech-to-text provider chain:
//   server (Wispr or Deepgram, chosen by /api/config) -> browser recognition -> typing.
// If a server call fails, the next press uses browser recognition and the UI
// shows a small notice.
import { transcribe } from '../api.js';
import { canRecord, createRecorder, SILENCE_RMS } from './recorder.js';

const Recognition = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
export const browserRecognitionAvailable = () => Boolean(Recognition);

const SHORT_PRESS_MS = 300;

// Browser recognition: start on press, stop on release.
function createBrowserRecognizer({ onInterim }) {
  let rec = null;
  let finals = [];
  let interim = '';
  let error = null;
  let ended = null;

  return {
    start() {
      finals = [];
      interim = '';
      error = null;
      rec = new Recognition();
      rec.lang = 'hi-IN';
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      rec.onresult = (e) => {
        interim = '';
        for (let i = e.resultIndex; i < e.results.length; i += 1) {
          const text = e.results[i][0].transcript;
          if (e.results[i].isFinal) finals[i] = text;
          else interim += text;
        }
        onInterim?.([...finals.filter(Boolean), interim].join(' ').trim());
      };
      rec.onerror = (e) => { error = e.error; };
      ended = new Promise((resolve) => { rec.onend = resolve; });
      rec.start();
    },
    async stop() {
      if (!rec) return { transcript: '', error: 'not-started' };
      try { rec.stop(); } catch { /* already stopped */ }
      await Promise.race([ended, new Promise((r) => setTimeout(r, 4000))]);
      const transcript = [...finals.filter(Boolean), interim].join(' ').trim();
      rec = null;
      return { transcript, error };
    },
    abort() { try { rec?.abort(); } catch { /* ignore */ } },
  };
}

// Returns an object with press()/release()/dispose(). release() resolves to
//   { kind: 'text', text } | { kind: 'noise' } | { kind: 'short' } | { kind: 'error', message }
export function createSpeechInput({ config, booking, onLevel, onInterim, onProvider }) {
  let mode = config.stt !== 'browser' && canRecord() ? 'server' : 'browser';
  if (mode === 'browser' && !Recognition) mode = 'none';
  const recorder = canRecord() ? createRecorder({ onLevel }) : null;
  const recognizer = Recognition ? createBrowserRecognizer({ onInterim }) : null;
  const hints = [...new Set(booking.items.flatMap((i) => [i.hi, i.en]))];
  let active = null;
  let pressedAt = 0;
  // After a failed server call, only the NEXT press uses browser recognition;
  // then the server is tried again (a network blip must not disable it for good).
  let retryServer = false;

  const fallBack = (message, { once = false } = {}) => {
    mode = Recognition ? 'browser' : 'none';
    retryServer = once && Recognition !== null;
    onProvider?.(mode === 'browser' ? 'browser' : 'typed', message);
  };
  const backToServer = () => {
    if (!retryServer) return;
    retryServer = false;
    mode = 'server';
    onProvider?.(config.stt, '');
  };

  return {
    get mode() { return mode; },
    async press() {
      pressedAt = performance.now();
      if (mode === 'server') {
        try {
          await recorder.start();
          active = 'server';
          return true;
        } catch {
          fallBack('माइक नहीं मिला — ब्राउज़र से सुन रहे हैं');
        }
      }
      if (mode === 'browser') {
        try {
          recognizer.start();
          active = 'browser';
          return true;
        } catch {
          mode = 'none';
          onProvider?.('typed', 'आवाज़ नहीं चल रही — नीचे लिखो');
        }
      }
      active = null;
      return false;
    },
    async release() {
      const held = performance.now() - pressedAt;
      const was = active;
      active = null;
      if (was === 'server') {
        let rec;
        try {
          rec = await recorder.stop();
        } catch {
          return { kind: 'noise' };
        }
        if (held < SHORT_PRESS_MS) return { kind: 'short' };
        if (!rec.wav || rec.peak < SILENCE_RMS) return { kind: 'noise' };
        if (!navigator.onLine) return { kind: 'offline', wav: rec.wav };
        try {
          const text = await transcribe(rec.wav, hints);
          return text.trim() ? { kind: 'text', text } : { kind: 'noise' };
        } catch (err) {
          // Network dropped mid-call: keep the recording for later.
          if (!navigator.onLine || err instanceof TypeError) return { kind: 'offline', wav: rec.wav };
          fallBack('सर्वर से आवाज़ नहीं पहचानी — अगली बार ब्राउज़र से', { once: true });
          return { kind: 'error', message: 'stt failed' };
        }
      }
      if (was === 'browser') {
        const { transcript, error } = await recognizer.stop();
        onInterim?.('');
        backToServer();
        if (held < SHORT_PRESS_MS) return { kind: 'short' };
        if (error === 'not-allowed' || error === 'service-not-allowed') {
          mode = 'none';
          onProvider?.('typed', 'माइक की इजाज़त नहीं मिली — नीचे लिखो');
          return { kind: 'error', message: error };
        }
        if (error === 'network' && !transcript) {
          // Not the speaker's fault: say so instead of "आवाज़ साफ़ नहीं आई".
          if (mode === 'browser') onProvider?.('browser', 'ब्राउज़र की पहचान को नेट चाहिए — नीचे लिख सकते हो');
          return { kind: 'error', message: 'network' };
        }
        return transcript ? { kind: 'text', text: transcript } : { kind: 'noise' };
      }
      return { kind: 'error', message: 'no mic' };
    },
    dispose() {
      recorder?.release();
      recognizer?.abort();
    },
  };
}
