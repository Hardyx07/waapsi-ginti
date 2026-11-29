// Small shared pieces of UI.
import { useEffect, useState } from 'react';
import { hasHindiVoice, onVoiceChange } from '../voice/tts.js';

const STT_NAMES = { wispr: 'Wispr', deepgram: 'Deepgram', browser: 'ब्राउज़र' };

export function Link({ to, navigate, className, children }) {
  const onClick = (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    navigate(to);
  };
  return <a href={to} className={className} onClick={onClick}>{children}</a>;
}

export function Header({ title, sub, back, navigate, children }) {
  return (
    <header className="top">
      {back && (
        <button type="button" className="back" aria-label="वापस / Back" onClick={() => navigate(back)}>
          ‹
        </button>
      )}
      <div className="top-title">
        <h1>{title}</h1>
        {sub && <small>{sub}</small>}
      </div>
      {children}
    </header>
  );
}

// "सुनना: Deepgram · AI: Gemini · आवाज़: हिंदी"
export function StatusBar({ config, sttOverride, notice, queued = 0 }) {
  const [voice, setVoice] = useState(hasHindiVoice());
  useEffect(() => onVoiceChange(setVoice), []);
  const stt = sttOverride || config.stt;
  return (
    <div className="statusbar" role="status">
      <span>सुनना: <b>{STT_NAMES[stt] || stt}</b></span>
      <span>AI: <b className={config.llm ? '' : 'off'}>{config.llm ? 'Gemini' : 'key not set'}</b></span>
      <span>आवाज़: <b className={voice ? '' : 'off'}>{voice ? 'हिंदी' : 'बीप'}</b></span>
      {queued > 0 && <span className="queued">⏳ {queued} एंट्री नेट का इंतज़ार कर रही हैं</span>}
      {notice && <span className="notice">{notice}</span>}
    </div>
  );
}

export function Bilingual({ hi, en }) {
  return (
    <span className="bi">
      <span className="hi">{hi}</span>
      <small>{en}</small>
    </span>
  );
}
