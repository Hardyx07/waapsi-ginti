// Composer bar (WhatsApp-style): text field + one round button. Empty field
// -> hold the button to talk; typing -> the button becomes Send.
import { useEffect, useRef, useState } from 'react';
import { createSpeechInput } from '../voice/stt.js';
import { stopSpeaking } from '../voice/tts.js';
import { vlog } from '../voice/debug.js';
import Icon from './icons.jsx';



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
      onLevel: (level) => (button.current?.closest('form') || button.current)?.style.setProperty('--level', level.toFixed(2)),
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
    listening: 'बोलो… छोड़ो तो भेजूँ',
    working: 'सुन रहा हूँ…',
  }[state];
  const typing = text.trim().length > 0;

  return (
    <div className="composer-wrap">
      {hint && <p className="hint" role="status">{hint}</p>}
      <form className={`typed composer ${state}`} onSubmit={submit}>
        {state === 'idle' ? (
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={placeholder || (noVoice ? 'लिखो · type: 20 kursi' : 'बोलो या लिखो · hold mic or type')}
            aria-label="Type an entry"
            autoComplete="off"
            enterKeyHint="send"
          />
        ) : (
          <div className="rec" aria-live="polite">
            <span className="rec-dot" aria-hidden="true" />
            <span className="rec-text">{interim ? `“${interim}”` : label}</span>
            <span className="rec-level" aria-hidden="true"><i /></span>
          </div>
        )}
        {typing && state === 'idle' ? (
          <button type="submit" className="round send" aria-label="भेजो / Send"><Icon name="send" size={22} /></button>
        ) : (
          <button
            ref={button}
            type="button"
            className={`round mic${state === 'listening' ? ' on' : ''}`}
            aria-label="Hold to talk · दबाकर बोलो"
            title="दबाकर बोलो · Hold to talk"
            disabled={noVoice || state === 'working'}
            onPointerDown={down}
            onPointerUp={release}
            onPointerLeave={release}
            onPointerCancel={release}
            onContextMenu={(e) => e.preventDefault()}
            onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) down(e); }}
            onKeyUp={(e) => { if (e.key === ' ' || e.key === 'Enter') release(); }}
          >
            <Icon name="mic" size={24} />
          </button>
        )}
      </form>
    </div>
  );
}
