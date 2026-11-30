// Input dock: the big hold-to-talk button and, under it, the typed input.
import { useEffect, useRef, useState } from 'react';
import { createSpeechInput } from '../voice/stt.js';
import { stopSpeaking } from '../voice/tts.js';
import { vlog } from '../voice/debug.js';

const MicIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <rect x="9" y="2.5" width="6" height="12" rx="3" />
    <path d="M5 11a7 7 0 0 0 14 0M12 18v3.5" />
  </svg>
);

// hints: words the speech engine should expect (item names). hintsKey: when to rebuild.
export default function Mic({ config, hints = [], hintsKey = '', onTranscript, onNoise, onProvider, onOffline, placeholder }) {
  const input = useRef(null);
  const holding = useRef(false);
  const button = useRef(null);
  const [state, setState] = useState('idle'); // idle | listening | working
  const [hint, setHint] = useState('');
  const [interim, setInterim] = useState('');
  const [text, setText] = useState('');
  const [noVoice, setNoVoice] = useState(false);

  useEffect(() => {
    const speech = createSpeechInput({
      config,
      hints,
      onLevel: (level) => button.current?.style.setProperty('--level', level.toFixed(2)),
      onInterim: setInterim,
      onProvider: (provider, notice) => {
        if (provider === 'typed') setNoVoice(true);
        onProvider?.(provider === 'typed' ? 'browser' : provider, notice);
      },
    });
    input.current = speech;
    if (speech.mode === 'none') {
      setNoVoice(true);
      onProvider?.('browser', 'इस ब्राउज़र में आवाज़ पहचान नहीं — नीचे लिखो');
    } else if (speech.mode === 'browser' && config.stt !== 'browser') {
      onProvider?.('browser', '');
    }
    return () => speech.dispose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.stt, hintsKey]);

  // phase: idle -> starting -> listening -> working -> idle
  const phase = useRef('idle');
  const go = (p) => { phase.current = p; setState(p === 'starting' ? 'listening' : p); };

  async function down(e) {
    e.preventDefault();
    vlog('BUTTON PRESSED', { event: e.type, pointer: e.pointerType || 'keyboard', phase: phase.current });
    if (phase.current !== 'idle' || !input.current) return;
    holding.current = true;
    stopSpeaking();
    setHint('');
    go('starting');
    const ok = await input.current.press();
    if (!ok) {
      holding.current = false;
      go('idle');
      setNoVoice(true);
      return;
    }
    go('listening');
    if (!holding.current) finish(); // released while the mic was starting
  }

  async function finish() {
    go('working');
    const result = await input.current.release();
    vlog('voice result', result.kind === 'offline' ? { kind: 'offline' } : result);
    go('idle');
    if (result.kind === 'text') onTranscript(result.text, 'voice');
    else if (result.kind === 'noise') {
      onNoise();
      if (result.reason === 'quiet') setHint('आवाज़ बहुत धीमी आई — माइक के पास, ज़ोर से बोलो');
      else if (result.reason === 'empty') setHint('कोई शब्द पहचान में नहीं आया — दोबारा बोलो');
    }
    else if (result.kind === 'offline') onOffline?.(result.wav);
    else if (result.kind === 'short') setHint('बटन दबाकर रखो, बोलो, फिर छोड़ो');
    else if (result.kind === 'error') setHint('दोबारा दबाओ, या नीचे लिखो');
  }

  const release = (e) => {
    if (!holding.current) return;
    vlog('BUTTON RELEASED', { event: e?.type, phase: phase.current });
    holding.current = false;
    if (phase.current === 'listening') finish();
  };

  const submit = (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    stopSpeaking();
    onTranscript(text, 'typed');
    setText('');
  };

  const label = {
    idle: noVoice ? 'आवाज़ बंद · type below' : 'दबाकर बोलो · Hold to talk',
    listening: 'बोलो… छोड़ो तो भेजूँ',
    working: 'सुन रहा हूँ…',
  }[state];

  return (
    <>
      {interim && <p className="interim">“{interim}”</p>}
      <button
        ref={button}
        type="button"
        className={`mic${state === 'listening' ? ' on' : ''}`}
        aria-label="Hold to talk"
        disabled={noVoice || state === 'working'}
        onPointerDown={down}
        onPointerUp={release}
        onPointerLeave={release}
        onPointerCancel={release}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) down(e); }}
        onKeyUp={(e) => { if (e.key === ' ' || e.key === 'Enter') release(); }}
      >
        <MicIcon />
      </button>
      <span className="mic-label">{hint || label}</span>
      <form className="typed" onSubmit={submit}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder || 'या लिखो · or type: 20 kursi'} aria-label="Type an entry" autoComplete="off" />
        <button type="submit" aria-label="Send">↵</button>
      </form>
    </>
  );
}
